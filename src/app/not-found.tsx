import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center px-5 py-24 text-center">
      <p className="font-serif text-6xl"><span className="mark">404</span></p>
      <p className="mt-4 text-ink-2">This page isn&apos;t in the document.</p>
      <Link href="/" className="btn btn-ink mt-6">Home</Link>
    </main>
  );
}
