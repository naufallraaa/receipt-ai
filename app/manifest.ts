import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ReceiptAI - Pencatat Pengeluaran dari Struk Belanja",
    short_name: "ReceiptAI",
    description:
      "Potret struk belanja, periksa hasil ekstraksi, dan rekap pengeluaran Rupiah Anda dengan rapi.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FAF9F6",
    theme_color: "#1B5E3F",
    lang: "id",
    categories: ["finance", "productivity", "utilities"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Scan Struk",
        short_name: "Scan",
        description: "Langsung buka kamera untuk memindai struk baru",
        url: "/scan",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Riwayat Struk",
        short_name: "Riwayat",
        description: "Lihat daftar pengeluaran terkonfirmasi",
        url: "/receipts",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
