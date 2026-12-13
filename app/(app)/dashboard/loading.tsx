export default function DashboardLoading() {
  return (
    <div className="space-y-6 pb-20" role="status" aria-live="polite">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          Ringkasan Pengeluaran
        </h1>
        <p className="text-sm text-muted">Memuat ringkasan pengeluaran...</p>
      </div>

      <div className="h-28 rounded-[10px] border border-hairline bg-surface p-5" />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="h-64 rounded-[10px] border border-hairline bg-surface p-5" />
        <div className="h-64 rounded-[10px] border border-hairline bg-surface p-5" />
      </div>
    </div>
  );
}
