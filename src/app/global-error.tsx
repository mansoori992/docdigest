"use client";

import { useEffect } from "react";
import { reportClientError } from "@/components/error-reporter";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (!error.digest) reportClientError(error.message, error.stack);
  }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "6rem 1.5rem" }}>
        <h1>Something went wrong · حدث خطأ ما</h1>
        <p>We&apos;ve been notified. Please try again.</p>
        <button onClick={reset}>Try again</button>
      </body>
    </html>
  );
}
