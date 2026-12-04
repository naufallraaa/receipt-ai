export default function ReceiptsLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          Riwayat Struk
        </h1>
        <p role="status" className="text-sm text-muted">
          Memuat daftar struk...
        </p>
      </div>

      <div className="h-28 rounded-[10px] border border-hairline bg-surface p-5">
        <div className="h-4 w-40 rounded bg-subtle" />
        <div className="mt-3 h-9 w-full rounded bg-subtle" />
      </div>

      <div className="divide-y divide-hairline rounded-[10px] border border-hairline bg-surface">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-4 px-5 py-4"
          >
            <div className="space-y-2">
              <div className="h-4 w-36 rounded bg-subtle" />
              <div className="h-3 w-24 rounded bg-subtle" />
            </div>
            <div className="h-4 w-20 rounded bg-subtle" />
          </div>
        ))}
      </div>
    </div>
  );
}
