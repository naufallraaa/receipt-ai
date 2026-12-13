export default function ScanLoading() {
  return (
    <div
      className="mx-auto max-w-xl space-y-6"
      role="status"
      aria-live="polite"
    >
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          Scan Struk
        </h1>
        <p className="text-sm text-muted">Menyiapkan halaman pemindaian...</p>
      </div>
      <div className="h-48 rounded-[10px] border border-hairline bg-surface p-6" />
    </div>
  );
}
