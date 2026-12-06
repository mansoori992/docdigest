import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/env";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/pricing", "/business", "/privacy", "/terms"].map((p) => ({ url: `${appUrl()}${p}`, changeFrequency: "weekly" }));
}
