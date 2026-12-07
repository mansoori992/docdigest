"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const noop = () => () => {};

type PromptEvent = Event & { prompt: () => Promise<void> };

/** "Add to home screen": a one-tap install on Android/desktop Chrome, instructions on iPhone. */
export function InstallApp({ t }: { t: { title: string; sub: string; btn: string; ios: string; done: string } }) {
  const [evt, setEvt] = useState<PromptEvent | null>(null);
  const ios = useSyncExternalStore(noop, () => /iphone|ipad|ipod/i.test(navigator.userAgent), () => false);
  const installed = useSyncExternalStore(noop, () => window.matchMedia("(display-mode: standalone)").matches, () => false);
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setEvt(e as PromptEvent);
    };
    window.addEventListener("beforeinstallprompt", on);
    return () => window.removeEventListener("beforeinstallprompt", on);
  }, []);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="label">{t.title}</h2>
        <p className="text-sm text-ink-2 mt-1">{installed ? t.done : ios ? t.ios : t.sub}</p>
      </div>
      {evt && !installed && (
        <button className="btn btn-sm btn-ink" onClick={() => evt.prompt().then(() => setEvt(null))}>
          {t.btn}
        </button>
      )}
    </div>
  );
}
