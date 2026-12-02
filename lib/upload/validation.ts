export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGE_EDGE_PX = 1500;
export const JPEG_COMPRESSION_QUALITY = 0.8;

export type AllowedImageMimeType =
  "image/jpeg" | "image/png" | "image/webp" | "image/heic" | "image/heif";

export type AllowedImageExt = "jpg" | "png" | "webp" | "heic";

export interface DetectedImageFormat {
  mimeType: AllowedImageMimeType;
  ext: AllowedImageExt;
}

export type ImageValidationResult =
  | {
      ok: true;
      format: DetectedImageFormat;
      sizeBytes: number;
    }
  | {
      ok: false;
      status: 400 | 413;
      code: "VALIDATION_ERROR" | "PAYLOAD_TOO_LARGE";
      message: string;
    };

const HEIC_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis"]);
const HEIF_BRANDS = new Set(["mif1", "msf1"]);

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    const byte = bytes[start + i];
    if (byte === undefined) {
      return "";
    }
    out += String.fromCharCode(byte);
  }
  return out;
}

function detectHeicOrHeif(bytes: Uint8Array): DetectedImageFormat | null {
  if (bytes.length < 12) {
    return null;
  }

  if (readAscii(bytes, 4, 4) !== "ftyp") {
    return null;
  }

  const majorBrand = readAscii(bytes, 8, 4);
  if (majorBrand === "avif" || majorBrand === "avis") {
    return null;
  }
  if (HEIC_BRANDS.has(majorBrand)) {
    return { mimeType: "image/heic", ext: "heic" };
  }
  if (HEIF_BRANDS.has(majorBrand)) {
    // Check compatible brands (starting at byte 16) to distinguish HEIC from AVIF
    const boxLength = Math.min(bytes.length, 64);
    let hasHeicBrand = false;
    for (let offset = 16; offset + 4 <= boxLength; offset += 4) {
      const brand = readAscii(bytes, offset, 4);
      if (brand === "avif" || brand === "avis") {
        return null;
      }
      if (HEIC_BRANDS.has(brand)) {
        hasHeicBrand = true;
      }
    }
    return {
      mimeType: hasHeicBrand ? "image/heic" : "image/heif",
      ext: "heic",
    };
  }

  return null;
}

/** Detects true image container format using magic bytes rather than filename/MIME header. */
export function detectImageFormat(
  bytes: Uint8Array
): DetectedImageFormat | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return { mimeType: "image/jpeg", ext: "jpg" };
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mimeType: "image/png", ext: "png" };
  }

  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WEBP"
  ) {
    return { mimeType: "image/webp", ext: "webp" };
  }

  return detectHeicOrHeif(bytes);
}

/** Validates uploaded file size and binary signature on the server. */
export function validateUploadedImage(
  reportedSize: number,
  bytes: Uint8Array
): ImageValidationResult {
  if (bytes.length === 0 || reportedSize === 0) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Berkas gambar kosong atau rusak.",
    };
  }

  if (bytes.length > MAX_UPLOAD_BYTES || reportedSize > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
      message: "Ukuran foto melebihi batas maksimal 8 MB.",
    };
  }

  const format = detectImageFormat(bytes);
  if (!format) {
    return {
      ok: false,
      status: 400,
      code: "VALIDATION_ERROR",
      message:
        "Format gambar tidak didukung. Gunakan JPEG, PNG, WEBP, atau HEIC.",
    };
  }

  return {
    ok: true,
    format,
    sizeBytes: bytes.length,
  };
}

export function isHeicLikeFile(file: { name: string; type: string }): boolean {
  const lowerType = file.type.toLowerCase();
  const lowerName = file.name.toLowerCase();
  return (
    lowerType === "image/heic" ||
    lowerType === "image/heif" ||
    lowerName.endsWith(".heic") ||
    lowerName.endsWith(".heif")
  );
}
