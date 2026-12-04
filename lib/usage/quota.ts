import { hasSupabaseAdminConfig } from "@/lib/supabase/config";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import { getTodayWibIso } from "@/lib/validators/receipt";

const DEFAULT_USER_DAILY_LIMIT = 10;
const DEFAULT_GLOBAL_DAILY_LIMIT = 200;

export interface ScanLimits {
  userDailyLimit: number;
  globalDailyLimit: number;
}

export interface DailyUsageSummary {
  dayWib: string;
  userUsed: number;
  userLimit: number;
  userRemaining: number;
  globalAvailable: boolean;
}

export interface QuotaConsumeResult {
  allowed: boolean;
  reason: "OK" | "USER_LIMIT_REACHED" | "GLOBAL_LIMIT_REACHED" | "UNAUTHORIZED";
  userRemaining: number;
  globalRemaining: number;
}

function parsePositiveIntEnv(
  rawValue: string | undefined,
  fallback: number
): number {
  if (!rawValue) {
    return fallback;
  }
  const parsed = Number.parseInt(rawValue.trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
}

export function getScanLimits(): ScanLimits {
  return {
    userDailyLimit: parsePositiveIntEnv(
      process.env.DAILY_SCAN_LIMIT_PER_USER,
      DEFAULT_USER_DAILY_LIMIT
    ),
    globalDailyLimit: parsePositiveIntEnv(
      process.env.DAILY_SCAN_LIMIT_GLOBAL,
      DEFAULT_GLOBAL_DAILY_LIMIT
    ),
  };
}

/**
 * Reads the authenticated user's daily scan quota and global availability (WIB day).
 * Never exposes other users' raw totals to the client.
 */
export async function getDailyUsageForUser(
  userId: string
): Promise<DailyUsageSummary> {
  const { userDailyLimit, globalDailyLimit } = getScanLimits();
  const dayWib = getTodayWibIso();

  if (hasSupabaseAdminConfig()) {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("usage_counters")
      .select("user_id, scan_count")
      .eq("day", dayWib);

    if (error) {
      throw new Error(`Gagal membaca kuota pemakaian harian: ${error.message}`);
    }

    let userUsed = 0;
    let globalUsed = 0;
    for (const row of data ?? []) {
      const count =
        typeof row.scan_count === "number" && row.scan_count > 0
          ? row.scan_count
          : 0;
      globalUsed += count;
      if (row.user_id === userId) {
        userUsed = count;
      }
    }

    return {
      dayWib,
      userUsed,
      userLimit: userDailyLimit,
      userRemaining: Math.max(0, userDailyLimit - userUsed),
      globalAvailable: globalUsed < globalDailyLimit,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("usage_counters")
    .select("scan_count")
    .eq("user_id", userId)
    .eq("day", dayWib)
    .maybeSingle();

  if (error) {
    throw new Error(`Gagal membaca kuota pemakaian harian: ${error.message}`);
  }

  const userUsed =
    typeof data?.scan_count === "number" && data.scan_count > 0
      ? data.scan_count
      : 0;

  return {
    dayWib,
    userUsed,
    userLimit: userDailyLimit,
    userRemaining: Math.max(0, userDailyLimit - userUsed),
    globalAvailable: true,
  };
}

/**
 * Atomically checks and increments per-user and global daily scan limits via Postgres RPC.
 */
export async function consumeDailyScanQuota(
  userId: string
): Promise<QuotaConsumeResult> {
  const { userDailyLimit, globalDailyLimit } = getScanLimits();

  if (!hasSupabaseAdminConfig()) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi untuk pengecekan kuota harian."
    );
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("consume_scan_quota", {
    p_user_id: userId,
    p_user_limit: userDailyLimit,
    p_global_limit: globalDailyLimit,
  });

  if (error) {
    throw new Error(`Gagal memeriksa kuota scan harian: ${error.message}`);
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row.allowed !== "boolean") {
    throw new Error("Respons fungsi kuota scan harian tidak valid.");
  }

  const reason =
    row.reason === "USER_LIMIT_REACHED" ||
    row.reason === "GLOBAL_LIMIT_REACHED" ||
    row.reason === "UNAUTHORIZED"
      ? row.reason
      : "OK";

  return {
    allowed: row.allowed,
    reason,
    userRemaining:
      typeof row.user_remaining === "number"
        ? Math.max(0, row.user_remaining)
        : 0,
    globalRemaining:
      typeof row.global_remaining === "number"
        ? Math.max(0, row.global_remaining)
        : 0,
  };
}
