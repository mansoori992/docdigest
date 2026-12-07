import type { Metadata, Viewport } from "next";
import { Fraunces, Instrument_Sans, IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { getDict } from "@/lib/i18n/server";
import { BRAND } from "@/lib/brand";
import { appUrl } from "@/lib/env";
import { SiteAnalytics } from "@/components/analytics";
import { ErrorReporter } from "@/components/error-reporter";

const display = Fraunces({ variable: "--font-display", subsets: ["latin"], weight: ["500", "600", "700"] });
const ui = Instrument_Sans({ variable: "--font-ui", subsets: ["latin"] });
const arabic = IBM_Plex_Sans_Arabic({ variable: "--font-arabic", subsets: ["arabic"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: `${BRAND.name}: understand any PDF in minutes`, template: `%s · ${BRAND.name}` },
  description:
    "Upload a PDF and get a faithful brief, decisions, actions and deadlines, and answers with page references. English and Arabic.",
  openGraph: { title: `${BRAND.name}: ${BRAND.tagline}`, siteName: BRAND.name, type: "website" },
  appleWebApp: { capable: true, title: BRAND.name, statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#f6f3ea" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { locale, dir } = await getDict();
  return (
    <html lang={locale} dir={dir} className={`${display.variable} ${ui.variable} ${arabic.variable} h-full`}>
      <body className="min-h-full flex flex-col">
        {children}
        <SiteAnalytics />
        <ErrorReporter />
      </body>
    </html>
  );
}
