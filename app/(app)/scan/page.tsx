import { ReceiptUploadForm } from "@/components/receipt/ReceiptUploadForm";

export default function ScanPage() {
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          Scan Struk
        </h1>
        <p className="text-sm text-muted">
          Ambil foto dari kamera atau pilih gambar struk dari galeri perangkat.
        </p>
      </div>

      <ReceiptUploadForm />
    </div>
  );
}
