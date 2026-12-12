import type { Metadata, Viewport } from "next";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/600.css";
import "@fontsource/fredoka/600.css";
import "./globals.css";
import { AppDisplayProvider } from "@/ui/AppDisplay";

const description =
  "Jelajahi rumah, garasi, dan halaman Omen di atas bukit saat matahari terbenam. Berlari membawa Spike, balap melawan Omen, atau memancing ikan mistis di Pantai Bara.";

// Domain publik untuk URL absolut (gambar share). Di Vercel otomatis memakai
// domain produksi; host lain: set SITE_URL, mis. https://workshop-omen.example.
const siteUrl = process.env.SITE_URL;

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  title: { default: "Workshop Omen", template: "%s · Workshop Omen" },
  description,
  applicationName: "Workshop Omen",
  icons: { icon: "/icon.svg", apple: "/pwa/apple-180.png" },
  appleWebApp: { capable: true, title: "Workshop Omen", statusBarStyle: "black-translucent" },
  openGraph: {
    type: "website",
    siteName: "Workshop Omen",
    title: "Workshop Omen",
    description,
    locale: "id_ID",
  },
  twitter: {
    card: "summary_large_image",
    title: "Workshop Omen",
    description,
  },
};

export const viewport: Viewport = {
  themeColor: "#140c22",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body><AppDisplayProvider>{children}</AppDisplayProvider></body>
    </html>
  );
}
