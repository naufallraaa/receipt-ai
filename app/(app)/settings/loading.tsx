export default function SettingsLoading() {
  return (
    <div
      className="mx-auto max-w-xl space-y-6"
      role="status"
      aria-live="polite"
    >
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          Pengaturan
        </h1>
        <p className="text-sm text-muted">Memuat informasi akun...</p>
      </div>
      <div className="h-40 rounded-[10px] border border-hairline bg-surface p-6" />
      <div className="h-36 rounded-[10px] border border-hairline bg-surface p-6" />
    </div>
  );
}
