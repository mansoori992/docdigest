import Link from "next/link";
import { Logo, LocaleSwitch } from "@/components/site";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 flex flex-col">
      <header className="mx-auto w-full max-w-6xl px-5 h-16 flex items-center justify-between">
        <Link href="/"><Logo /></Link>
        <LocaleSwitch />
      </header>
      <main className="flex-1 flex items-start justify-center px-5 pt-10 pb-20">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
