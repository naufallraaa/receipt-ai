import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeScaledDimensions } from "@/lib/upload/compress";
import {
  detectImageFormat,
  MAX_UPLOAD_BYTES,
  validateUploadedImage,
} from "@/lib/upload/validation";

const mockRequireApiUser = vi.fn();
const mockUpload = vi.fn();
const mockCreateSignedUrl = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  requireApiUser: () => mockRequireApiUser(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    storage: {
      from: () => ({
        upload: mockUpload,
        createSignedUrl: mockCreateSignedUrl,
      }),
    },
  })),
}));

import { POST } from "@/app/api/receipts/scan/route";
import { buildReceiptStoragePath } from "@/lib/storage/receipts";

function makeJpegBytes(): Uint8Array {
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
}

function makePngBytes(): Uint8Array {
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
}

function makeWebpBytes(): Uint8Array {
  return new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);
}

function makeFtypBytes(brand: string): Uint8Array {
  return new Uint8Array([
    0x00,
    0x00,
    0x00,
    0x18,
    0x66,
    0x74,
    0x79,
    0x70,
    brand.charCodeAt(0),
    brand.charCodeAt(1),
    brand.charCodeAt(2),
    brand.charCodeAt(3),
  ]);
}

describe("image magic-byte validation", () => {
  it("recognizes valid JPEG, PNG, WEBP, and HEIC/HEIF headers", () => {
    expect(detectImageFormat(makeJpegBytes())).toEqual({
      mimeType: "image/jpeg",
      ext: "jpg",
    });
    expect(detectImageFormat(makePngBytes())).toEqual({
      mimeType: "image/png",
      ext: "png",
    });
    expect(detectImageFormat(makeWebpBytes())).toEqual({
      mimeType: "image/webp",
      ext: "webp",
    });
    expect(detectImageFormat(makeFtypBytes("heic"))).toEqual({
      mimeType: "image/heic",
      ext: "heic",
    });
    expect(detectImageFormat(makeFtypBytes("mif1"))).toEqual({
      mimeType: "image/heif",
      ext: "heic",
    });
  });

  it("rejects disguised text payloads and AVIF files", () => {
    const fakeJpg = new TextEncoder().encode("<script>alert(1)</script>");
    const res = validateUploadedImage(fakeJpg.length, fakeJpg);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(400);
      expect(res.code).toBe("VALIDATION_ERROR");
    }

    expect(detectImageFormat(makeFtypBytes("avif"))).toBeNull();
  });

  it("rejects empty files and payloads above 8 MB", () => {
    const emptyRes = validateUploadedImage(0, new Uint8Array());
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.status).toBe(400);
    }

    const oversizedRes = validateUploadedImage(
      MAX_UPLOAD_BYTES + 1,
      makeJpegBytes()
    );
    expect(oversizedRes.ok).toBe(false);
    if (!oversizedRes.ok) {
      expect(oversizedRes.status).toBe(413);
      expect(oversizedRes.code).toBe("PAYLOAD_TOO_LARGE");
    }
  });
});

describe("client scaling & storage path helpers", () => {
  it("scales longest side to 1500px without upscaling smaller images", () => {
    expect(computeScaledDimensions(3000, 1500)).toEqual({
      width: 1500,
      height: 750,
    });
    expect(computeScaledDimensions(1000, 3000)).toEqual({
      width: 500,
      height: 1500,
    });
    expect(computeScaledDimensions(800, 1200)).toEqual({
      width: 800,
      height: 1200,
    });
  });

  it("generates randomized user-scoped storage path without original filename", () => {
    const p1 = buildReceiptStoragePath("user-abc", "jpg");
    const p2 = buildReceiptStoragePath("user-abc", "jpg");
    expect(p1).toMatch(/^user-abc\/[0-9a-f-]+\.jpg$/);
    expect(p2).not.toBe(p1);
  });
});

describe("POST /api/receipts/scan (Fase 1.2 upload)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireApiUser.mockResolvedValue({
      user: { id: "user-123", email: "rani@example.com" },
      errorResponse: null,
    });
    mockUpload.mockResolvedValue({ error: null });
    mockCreateSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://example.supabase.co/signed/receipt.jpg" },
      error: null,
    });
  });

  it("rejects unauthenticated requests with 401", async () => {
    mockRequireApiUser.mockResolvedValue({
      user: null,
      errorResponse: new Response(
        JSON.stringify({ error: { code: "UNAUTHORIZED", message: "No auth" } }),
        { status: 401 }
      ),
    });

    const formData = new FormData();
    const request = new Request("http://localhost:3000/api/receipts/scan", {
      method: "POST",
      body: formData,
    });

    const response = await POST(request);
    expect(response.status).toBe(401);
  });

  it("rejects spoofed image content even with image/jpeg mime type", async () => {
    const formData = new FormData();
    const fakeFile = new File(["plain text"], "struk-palsu.jpg", {
      type: "image/jpeg",
    });
    formData.append("file", fakeFile);

    const request = new Request("http://localhost:3000/api/receipts/scan", {
      method: "POST",
      body: formData,
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it("uploads valid image to private bucket with randomized name and returns signedUrl", async () => {
    const jpeg = makeJpegBytes();
    const formData = new FormData();
    const realFile = new File(
      [
        jpeg.buffer.slice(
          jpeg.byteOffset,
          jpeg.byteOffset + jpeg.byteLength
        ) as ArrayBuffer,
      ],
      "IMG_RAHASIA_1234.JPG",
      {
        type: "image/jpeg",
      }
    );
    formData.append("file", realFile);

    const request = new Request("http://localhost:3000/api/receipts/scan", {
      method: "POST",
      body: formData,
    });

    const response = await POST(request);
    expect(response.status).toBe(201);

    const body = (await response.json()) as {
      status: string;
      imagePath: string;
      signedUrl: string;
      mimeType: string;
      imageHash: string;
    };

    expect(body.status).toBe("uploaded");
    expect(body.imagePath).toMatch(/^user-123\/[0-9a-f-]+\.jpg$/);
    expect(body.imagePath).not.toContain("IMG_RAHASIA");
    expect(body.signedUrl).toBe(
      "https://example.supabase.co/signed/receipt.jpg"
    );
    expect(body.mimeType).toBe("image/jpeg");
    expect(body.imageHash).toHaveLength(64);
    expect(mockUpload).toHaveBeenCalledTimes(1);
    expect(mockCreateSignedUrl).toHaveBeenCalledWith(body.imagePath, 900);
  });
});
