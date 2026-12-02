import {
  isHeicLikeFile,
  JPEG_COMPRESSION_QUALITY,
  MAX_IMAGE_EDGE_PX,
  MAX_UPLOAD_BYTES,
} from "@/lib/upload/validation";

export interface PreparedReceiptUpload {
  file: File;
  originalSize: number;
  processedSize: number;
  wasCompressed: boolean;
  previewSupported: boolean;
}

const ACCEPTED_CLIENT_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

const ACCEPTED_CLIENT_EXTENSIONS = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".heic",
  ".heif",
];

/** Scales dimensions proportionally so the longest side never exceeds maxEdge. */
export function computeScaledDimensions(
  width: number,
  height: number,
  maxEdge = MAX_IMAGE_EDGE_PX
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    throw new Error("Dimensi gambar tidak valid.");
  }

  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width, height };
  }

  const ratio = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export function isAcceptedClientImageFile(file: {
  name: string;
  type: string;
}): boolean {
  const lowerType = file.type.toLowerCase();
  if (ACCEPTED_CLIENT_MIME_TYPES.has(lowerType)) {
    return true;
  }

  const lowerName = file.name.toLowerCase();
  return ACCEPTED_CLIENT_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
}

async function decodeWithImageElement(file: File): Promise<{
  source: HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Gagal mendekode gambar."));
      element.src = objectUrl;
    });

    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

async function decodeImageForCanvas(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement for browsers without ImageBitmapOrientation support
    }
  }

  return decodeWithImageElement(file);
}

function buildCompressedFilename(originalName: string): string {
  const dotIndex = originalName.lastIndexOf(".");
  const baseName =
    dotIndex > 0 ? originalName.slice(0, dotIndex) : originalName;
  return `${baseName || "struk"}.jpg`;
}

/**
 * Compresses receipt images client-side to <= 1500px longest side at ~80% JPEG quality.
 * If a HEIC/HEIF photo cannot be decoded by the browser, returns the original file (<= 8 MB)
 * so FastAPI can convert it server-side.
 */
export async function prepareReceiptUpload(
  file: File
): Promise<PreparedReceiptUpload> {
  if (file.size === 0) {
    throw new Error("Berkas gambar kosong.");
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Ukuran foto melebihi batas maksimal 8 MB.");
  }

  if (!isAcceptedClientImageFile(file)) {
    throw new Error(
      "Format gambar tidak didukung. Pilih JPEG, PNG, WEBP, atau HEIC."
    );
  }

  let decoded: Awaited<ReturnType<typeof decodeImageForCanvas>>;
  try {
    decoded = await decodeImageForCanvas(file);
  } catch {
    if (isHeicLikeFile(file)) {
      return {
        file,
        originalSize: file.size,
        processedSize: file.size,
        wasCompressed: false,
        previewSupported: false,
      };
    }

    throw new Error(
      "Foto tidak dapat dibaca. Pastikan berkas berupa gambar yang valid."
    );
  }

  try {
    const target = computeScaledDimensions(
      decoded.width,
      decoded.height,
      MAX_IMAGE_EDGE_PX
    );

    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser tidak mendukung pemrosesan kanvas gambar.");
    }

    // Fill white background so transparent PNG/WEBP receipts flatten cleanly to JPEG
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, target.width, target.height);
    ctx.drawImage(decoded.source, 0, 0, target.width, target.height);

    const jpegBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Gagal mengompres foto struk."));
            return;
          }
          resolve(blob);
        },
        "image/jpeg",
        JPEG_COMPRESSION_QUALITY
      );
    });

    const shouldUseOriginal =
      file.type === "image/jpeg" &&
      decoded.width <= MAX_IMAGE_EDGE_PX &&
      decoded.height <= MAX_IMAGE_EDGE_PX &&
      jpegBlob.size >= file.size;

    if (shouldUseOriginal) {
      return {
        file,
        originalSize: file.size,
        processedSize: file.size,
        wasCompressed: false,
        previewSupported: true,
      };
    }

    const compressedFile = new File(
      [jpegBlob],
      buildCompressedFilename(file.name),
      {
        type: "image/jpeg",
        lastModified: Date.now(),
      }
    );

    return {
      file: compressedFile,
      originalSize: file.size,
      processedSize: compressedFile.size,
      wasCompressed: true,
      previewSupported: true,
    };
  } finally {
    decoded.cleanup();
  }
}
