import { ScanFab } from "@/components/layout/ScanFab";
import { TopBar } from "@/components/layout/TopBar";
import { requirePageUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function ProtectedAppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await requirePageUser();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <TopBar />
      <main className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:py-8 md:pb-12">
        {children}
      </main>
      <ScanFab />
    </div>
  );
}
