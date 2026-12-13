import type { FeedbackSummary } from "@/lib/ai/feedback";

interface AiFeedbackCardProps {
  feedback: FeedbackSummary;
}

export function AiFeedbackCard({ feedback }: AiFeedbackCardProps) {
  return (
    <section
      aria-labelledby="ai-feedback-heading"
      className="rounded-[10px] border border-hairline bg-surface p-6"
    >
      <div className="space-y-1">
        <h2
          id="ai-feedback-heading"
          className="text-base font-semibold text-ink"
        >
          Akurasi AI & Feedback Loop
        </h2>
        <p className="text-xs leading-relaxed text-muted">
          Perbandingan hasil ekstraksi awal AI terhadap data akhir yang Anda
          konfirmasi.
        </p>
      </div>

      {feedback.evaluatedReceipts === 0 ? (
        <p className="mt-4 rounded-[6px] border border-hairline bg-subtle px-4 py-3 text-sm text-muted">
          Belum ada struk hasil pembacaan AI yang dikonfirmasi. Metrik akurasi
          per field akan tampil otomatis setelah Anda menyimpan struk pertama.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 rounded-[6px] border border-hairline bg-canvas p-3.5 sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted">Struk dievaluasi</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-ink tabular-nums">
                {feedback.evaluatedReceipts}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">Total tanpa edit</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-money tabular-nums">
                {feedback.unchangedTotalRatePct}%
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="text-xs text-muted">Rata-rata koreksi</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-ink tabular-nums">
                {feedback.avgEditsPerReceipt} field
              </p>
            </div>
          </div>

          <dl className="divide-y divide-hairline border-t border-hairline text-sm">
            <div className="flex items-center justify-between py-2">
              <dt className="text-muted">Akurasi Nama Toko</dt>
              <dd className="font-mono font-medium text-ink tabular-nums">
                {feedback.fieldAccuracy.merchantPct}%
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-muted">Akurasi Tanggal</dt>
              <dd className="font-mono font-medium text-ink tabular-nums">
                {feedback.fieldAccuracy.datePct}%
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-muted">Akurasi Total Rupiah</dt>
              <dd className="font-mono font-medium text-ink tabular-nums">
                {feedback.fieldAccuracy.totalPct}%
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-muted">Akurasi Kategori</dt>
              <dd className="font-mono font-medium text-ink tabular-nums">
                {feedback.fieldAccuracy.categoryPct}%
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
            <p className="text-xs text-muted">
              {feedback.correctedReceipts > 0
                ? `${feedback.correctedReceipts} pasangan koreksi siap diekspor sebagai bahan perbaikan contoh few-shot.`
                : "Seluruh struk tersimpan tanpa perubahan pada 4 field utama."}
            </p>
            {feedback.correctedReceipts > 0 ? (
              <a
                href="/api/feedback/export"
                className="inline-flex h-11 items-center justify-center rounded-[6px] border border-control bg-surface px-4 text-xs font-medium text-ink transition-colors duration-150 hover:bg-subtle"
              >
                Unduh Pasangan Koreksi (JSON)
              </a>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
