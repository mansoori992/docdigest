"use client";

import { useEffect } from "react";
import { reportClientError } from "@/components/error-reporter";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Server errors are already recorded on the server; report only browser-side ones.
    if (!error.digest) reportClientError(error.message, error.stack);
  }, [error]);
  return (
    <main className="flex-1 flex flex-col items-center justify-center px-5 py-24 text-center">
      <p className="font-serif text-4xl">Something went wrong · حدث خطأ ما</p>
      <p className="mt-4 text-ink-2">We&apos;ve been notified. Please try again.</p>
      <button onClick={reset} className="btn btn-ink mt-6">Try again · حاول مجدداً</button>
    </main>
  );
}
