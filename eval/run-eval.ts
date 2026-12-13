import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  aggregateEvalReport,
  GroundTruthReceiptSchema,
  renderEvalMarkdownTable,
  scoreReceiptPrediction,
  type EvalProfileReport,
  type GroundTruthReceipt,
  type PredictedReceipt,
  type SampleEvalResult,
} from "./metrics.ts";

interface EvalProfile {
  name: string;
  model: string;
  enableFewShot: boolean;
  enableEscalation: boolean;
  enableOcrFallback: boolean;
  /** Paid-tier reference estimate per receipt (~1.5k input + 400 output tokens). Free tier is $0. */
  estimatedCostPerReceiptUsd: number;
}

const EVAL_PROFILES: Record<string, EvalProfile> = {
  "flash-lite-zero-shot": {
    name: "flash-lite-zero-shot",
    model: "gemini-2.5-flash-lite",
    enableFewShot: false,
    enableEscalation: false,
    enableOcrFallback: false,
    estimatedCostPerReceiptUsd: 0.00031,
  },
  "flash-lite-few-shot": {
    name: "flash-lite-few-shot",
    model: "gemini-2.5-flash-lite",
    enableFewShot: true,
    enableEscalation: false,
    enableOcrFallback: false,
    estimatedCostPerReceiptUsd: 0.00038,
  },
  "flash-lite-escalated": {
    name: "flash-lite-escalated",
    model: "gemini-2.5-flash-lite",
    enableFewShot: true,
    enableEscalation: true,
    enableOcrFallback: false,
    estimatedCostPerReceiptUsd: 0.00055,
  },
  "flash-few-shot": {
    name: "flash-few-shot",
    model: "gemini-2.5-flash",
    enableFewShot: true,
    enableEscalation: false,
    enableOcrFallback: false,
    estimatedCostPerReceiptUsd: 0.00145,
  },
};

function parseCliArgs(argv: string[]) {
  const args = argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const allProfiles = args.includes("--all-profiles");
  const writeResults = args.includes("--write-results");

  const profileIndex = args.indexOf("--profile");
  const requestedProfile =
    profileIndex >= 0 ? args[profileIndex + 1] : "flash-lite-few-shot";

  const datasetIndex = args.indexOf("--dataset");
  const datasetDir =
    datasetIndex >= 0 && args[datasetIndex + 1]
      ? path.resolve(args[datasetIndex + 1]!)
      : path.resolve(process.cwd(), "eval/dataset");

  return {
    dryRun,
    allProfiles,
    writeResults,
    requestedProfile: requestedProfile ?? "flash-lite-few-shot",
    datasetDir,
  };
}

function loadDataset(datasetDir: string): Array<{
  truth: GroundTruthReceipt;
  imagePath: string;
}> {
  if (!existsSync(datasetDir)) {
    throw new Error(`Direktori dataset tidak ditemukan: ${datasetDir}`);
  }

  const jsonFiles = readdirSync(datasetDir)
    .filter((file) => file.endsWith(".json") && file !== "schema.json")
    .sort();

  const entries: Array<{ truth: GroundTruthReceipt; imagePath: string }> = [];
  for (const file of jsonFiles) {
    const fullPath = path.join(datasetDir, file);
    const raw = JSON.parse(readFileSync(fullPath, "utf8")) as unknown;
    const truth = GroundTruthReceiptSchema.parse(raw);
    const imagePath = path.resolve(datasetDir, truth.image_file);

    if (!existsSync(imagePath)) {
      throw new Error(
        `Gambar untuk ground truth "${file}" tidak ditemukan di: ${imagePath}`
      );
    }

    entries.push({ truth, imagePath });
  }

  return entries;
}

function guessMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".heic") return "image/heic";
  if (ext === ".heif") return "image/heif";
  if (ext === ".svg") return "image/svg+xml";
  return "image/jpeg";
}

async function evaluateProfile(
  profile: EvalProfile,
  entries: Array<{ truth: GroundTruthReceipt; imagePath: string }>,
  aiServiceUrl: string,
  internalServiceKey: string
): Promise<EvalProfileReport> {
  const results: SampleEvalResult[] = [];

  for (const entry of entries) {
    const bytes = readFileSync(entry.imagePath);
    const formData = new FormData();
    formData.append(
      "file",
      new Blob([bytes], { type: guessMimeType(entry.imagePath) }),
      path.basename(entry.imagePath)
    );
    formData.append("override_model", profile.model);
    formData.append("enable_few_shot", String(profile.enableFewShot));
    formData.append("enable_escalation", String(profile.enableEscalation));
    formData.append("enable_ocr_fallback", String(profile.enableOcrFallback));

    const start = performance.now();
    try {
      const response = await fetch(`${aiServiceUrl}/internal/v1/extract`, {
        method: "POST",
        headers: {
          "X-Internal-API-Key": internalServiceKey,
        },
        body: formData,
      });

      const latencyMs = Math.round(performance.now() - start);
      if (!response.ok) {
        results.push({
          id: entry.truth.id,
          ok: false,
          error: `HTTP ${response.status}`,
          latencyMs,
          escalated: false,
          fallbackUsed: null,
          merchantMatch: false,
          dateMatch: false,
          totalMatch: false,
          categoryMatch: false,
          itemPrecision: 0,
          itemRecall: 0,
          itemF1: 0,
          itemPriceMatchRate: 0,
          validationPassed: false,
        });
        continue;
      }

      const payload = (await response.json()) as {
        extraction: PredictedReceipt;
        meta: {
          latency_ms?: number;
          escalated?: boolean;
          fallback_used?: string | null;
        };
        validation_warnings?: Array<{ code: string }>;
      };

      results.push(
        scoreReceiptPrediction({
          truth: entry.truth,
          prediction: payload.extraction,
          validationWarnings: payload.validation_warnings ?? [],
          latencyMs: payload.meta?.latency_ms ?? latencyMs,
          escalated: Boolean(payload.meta?.escalated),
          fallbackUsed: payload.meta?.fallback_used ?? null,
        })
      );
    } catch (err) {
      results.push({
        id: entry.truth.id,
        ok: false,
        error: err instanceof Error ? err.message : "Request failed",
        latencyMs: Math.round(performance.now() - start),
        escalated: false,
        fallbackUsed: null,
        merchantMatch: false,
        dateMatch: false,
        totalMatch: false,
        categoryMatch: false,
        itemPrecision: 0,
        itemRecall: 0,
        itemF1: 0,
        itemPriceMatchRate: 0,
        validationPassed: false,
      });
    }
  }

  return aggregateEvalReport({
    profile: profile.name,
    model: profile.model,
    results,
    estimatedCostPerReceiptUsd: profile.estimatedCostPerReceiptUsd,
  });
}

async function main() {
  const cli = parseCliArgs(process.argv);
  const entries = loadDataset(cli.datasetDir);

  if (entries.length === 0) {
    console.error("Tidak ada file ground truth .json di", cli.datasetDir);
    process.exit(1);
  }

  if (cli.dryRun) {
    console.log(
      `[dry-run] Validasi dataset lulus: ${entries.length} entri ground truth valid di ${cli.datasetDir}`
    );
    for (const entry of entries) {
      console.log(
        `  - ${entry.truth.id}: ${entry.truth.merchant ?? "(null)"} | total=${entry.truth.total ?? "null"} | items=${entry.truth.items.length}`
      );
    }
    return;
  }

  const aiServiceUrl = (
    process.env.AI_SERVICE_URL ?? "http://localhost:8000"
  ).replace(/\/$/, "");
  const internalServiceKey = process.env.INTERNAL_SERVICE_KEY?.trim();

  if (!internalServiceKey) {
    console.error(
      "INTERNAL_SERVICE_KEY belum diisi. Set variabel lingkungan AI_SERVICE_URL dan INTERNAL_SERVICE_KEY, atau gunakan --dry-run."
    );
    process.exit(1);
  }

  const rasterEntries = entries.filter(
    (entry) => path.extname(entry.imagePath).toLowerCase() !== ".svg"
  );
  if (rasterEntries.length === 0) {
    console.error(
      "Mode live membutuhkan gambar raster (JPEG/PNG/WEBP/HEIC) di eval/dataset/. File contoh starter masih berformat SVG."
    );
    process.exit(1);
  }

  const selectedProfiles: EvalProfile[] = cli.allProfiles
    ? Object.values(EVAL_PROFILES)
    : (() => {
        const match = EVAL_PROFILES[cli.requestedProfile];
        if (!match) {
          throw new Error(
            `Profil tidak dikenal: "${cli.requestedProfile}". Pilihan: ${Object.keys(EVAL_PROFILES).join(", ")}`
          );
        }
        return [match];
      })();

  const reports: EvalProfileReport[] = [];
  for (const profile of selectedProfiles) {
    console.log(
      `Menjalankan evaluasi profil "${profile.name}" (${rasterEntries.length} struk)...`
    );
    const report = await evaluateProfile(
      profile,
      rasterEntries,
      aiServiceUrl,
      internalServiceKey
    );
    reports.push(report);
  }

  const markdownTable = renderEvalMarkdownTable(reports);
  console.log("\nHasil Evaluasi:\n");
  console.log(markdownTable);

  if (cli.writeResults) {
    const resultsPath = path.resolve(process.cwd(), "eval/results.md");
    const stamp = new Date().toISOString().slice(0, 10);
    const nextSection = `\n\n## Hasil Pengukuran (${stamp})\n\n${markdownTable}\n`;
    const current = existsSync(resultsPath)
      ? readFileSync(resultsPath, "utf8")
      : "# Hasil Evaluasi Akurasi ReceiptAI\n";
    writeFileSync(resultsPath, `${current.trimEnd()}${nextSection}`, "utf8");
    console.log(`\nTabel hasil ditambahkan ke ${resultsPath}`);
  }
}

void main();
