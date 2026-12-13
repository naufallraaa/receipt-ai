export default function ConfirmReceiptLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          Konfirmasi Struk
        </h1>
        <p className="text-sm text-muted">
          Memuat foto struk dan hasil ekstraksi...
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="h-80 rounded-[10px] border border-hairline bg-surface p-4 lg:col-span-5" />
        <div className="h-96 rounded-[10px] border border-hairline bg-surface p-5 lg:col-span-7" />
      </div>
    </div>
  );
}
