import { SiteHeader } from "@/components/site";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <>
      <SiteHeader back="/app" />
      <main className="flex-1">{children}</main>
    </>
  );
}
