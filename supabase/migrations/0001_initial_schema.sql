-- ReceiptAI Initial Schema, RLS Policies, Quota RPC, and Private Storage Policies
-- Aligns with docs/design.md (Part A.3) and Supabase Postgres best practices.

-- 1. Public users table synchronized from auth.users
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  created_at timestamptz not null default now()
);

alter table public.users enable row level security;

create policy "users_select_own"
  on public.users
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "users_update_own"
  on public.users
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email)
  values (new.id, coalesce(new.email, new.id::text || '@unknown.local'))
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Receipts table
create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  merchant text,
  purchase_date date,
  subtotal integer check (subtotal is null or subtotal >= 0),
  tax integer not null default 0 check (tax >= 0),
  service_charge integer not null default 0 check (service_charge >= 0),
  discount integer not null default 0 check (discount >= 0),
  total integer check (total is null or total >= 0),
  category text check (
    category is null or category in (
      'Makanan & Minuman',
      'Belanja Harian',
      'Transportasi',
      'Kesehatan',
      'Hiburan',
      'Tagihan & Utilitas',
      'Pendidikan',
      'Belanja Online/Fashion',
      'Lainnya'
    )
  ),
  image_path text not null,
  image_hash text,
  status text not null default 'draft' check (status in ('draft', 'confirmed')),
  ai_model text,
  ai_confidence numeric(4, 3),
  ai_raw_json jsonb,
  validation_warnings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create index if not exists idx_receipts_user_date
  on public.receipts (user_id, purchase_date desc);

create index if not exists idx_receipts_user_category
  on public.receipts (user_id, category);

create index if not exists idx_receipts_user_hash
  on public.receipts (user_id, image_hash)
  where image_hash is not null;

alter table public.receipts enable row level security;

create policy "receipts_select_own"
  on public.receipts
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "receipts_insert_own"
  on public.receipts
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "receipts_update_own"
  on public.receipts
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "receipts_delete_own"
  on public.receipts
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Receipt items table
create table if not exists public.receipt_items (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts(id) on delete cascade,
  name text not null,
  qty integer not null default 1 check (qty > 0),
  unit_price integer check (unit_price is null or unit_price >= 0),
  subtotal integer check (subtotal is null or subtotal >= 0),
  position integer not null default 0 check (position >= 0)
);

create index if not exists idx_receipt_items_receipt
  on public.receipt_items (receipt_id, position);

alter table public.receipt_items enable row level security;

create policy "receipt_items_select_own"
  on public.receipt_items
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.receipts r
      where r.id = receipt_id
        and r.user_id = (select auth.uid())
    )
  );

create policy "receipt_items_insert_own"
  on public.receipt_items
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.receipts r
      where r.id = receipt_id
        and r.user_id = (select auth.uid())
    )
  );

create policy "receipt_items_update_own"
  on public.receipt_items
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.receipts r
      where r.id = receipt_id
        and r.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.receipts r
      where r.id = receipt_id
        and r.user_id = (select auth.uid())
    )
  );

create policy "receipt_items_delete_own"
  on public.receipt_items
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.receipts r
      where r.id = receipt_id
        and r.user_id = (select auth.uid())
    )
  );

-- 4. Usage counters table (Asia/Jakarta daily scan rate limit)
create table if not exists public.usage_counters (
  user_id uuid not null references public.users(id) on delete cascade,
  day date not null,
  scan_count integer not null default 0 check (scan_count >= 0),
  primary key (user_id, day)
);

create index if not exists idx_usage_counters_day
  on public.usage_counters (day);

alter table public.usage_counters enable row level security;

create policy "usage_counters_select_own"
  on public.usage_counters
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Atomic scan quota check + increment. Callable only by server service_role.
create or replace function public.consume_scan_quota(
  p_user_id uuid,
  p_user_limit integer,
  p_global_limit integer
)
returns table (
  allowed boolean,
  reason text,
  user_remaining integer,
  global_remaining integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Asia/Jakarta')::date;
  v_user_count integer := 0;
  v_global_count integer := 0;
begin
  if p_user_id is null then
    return query select false, 'UNAUTHORIZED'::text, 0, 0;
    return;
  end if;

  -- Serialize daily quota checks across concurrent scan requests for the same WIB day.
  perform pg_advisory_xact_lock(hashtext('receiptai_scan_quota:' || v_day::text));

  select coalesce(sum(uc.scan_count), 0)::integer
    into v_global_count
    from public.usage_counters uc
   where uc.day = v_day;

  if v_global_count >= p_global_limit then
    select coalesce(uc.scan_count, 0)::integer
      into v_user_count
      from public.usage_counters uc
     where uc.user_id = p_user_id
       and uc.day = v_day;

    return query
      select false,
             'GLOBAL_LIMIT_REACHED'::text,
             greatest(0, p_user_limit - v_user_count),
             0;
    return;
  end if;

  select coalesce(uc.scan_count, 0)::integer
    into v_user_count
    from public.usage_counters uc
   where uc.user_id = p_user_id
     and uc.day = v_day;

  if v_user_count >= p_user_limit then
    return query
      select false,
             'USER_LIMIT_REACHED'::text,
             0,
             greatest(0, p_global_limit - v_global_count);
    return;
  end if;

  insert into public.usage_counters (user_id, day, scan_count)
  values (p_user_id, v_day, 1)
  on conflict (user_id, day)
  do update set scan_count = public.usage_counters.scan_count + 1;

  return query
    select true,
           'OK'::text,
           greatest(0, p_user_limit - (v_user_count + 1)),
           greatest(0, p_global_limit - (v_global_count + 1));
end;
$$;

revoke all on function public.consume_scan_quota(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_scan_quota(uuid, integer, integer) to service_role;

-- 5. Private storage bucket & RLS policies for receipt images
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

create policy "receipts_storage_select_own"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "receipts_storage_insert_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "receipts_storage_update_own"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "receipts_storage_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
