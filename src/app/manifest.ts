import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

/** Lets people add Zubdify to their phone's home screen and open it like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND.name,
    short_name: BRAND.name,
    description: "Understand any document in minutes: briefs, actions, deadlines and answers with page references. English and Arabic.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#f6f3ea",
    theme_color: "#15171c",
    lang: "en",
    dir: "auto",
    categories: ["productivity", "business"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
