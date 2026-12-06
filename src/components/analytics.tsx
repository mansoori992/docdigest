"use client";

import { Analytics } from "@vercel/analytics/next";

// Cookieless page-view counts. Query strings (reset tokens, checkout ids) and
// document ids are removed before anything is sent.
export function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(e) => {
        const u = new URL(e.url);
        u.search = "";
        u.pathname = u.pathname.replace(/\/app\/d\/[^/]+/, "/app/d/[id]");
        return { ...e, url: u.toString() };
      }}
    />
  );
}
