import type { Metadata } from "next";
import { Inter, Archivo } from "next/font/google";
import "./globals.css";
import "@/styles/design/theme.css";

const bDisplay = Archivo({ variable: "--font-b-display", subsets: ["latin"], axes: ["wdth"], style: ["italic", "normal"] });
const bBody = Inter({ variable: "--font-b-body", subsets: ["latin"] });

const description = "Find the video you lost in your feeds. Describe it, say it, or drop a screenshot.";
// The card is a screenshot of the real result screen for "dog opening the fridge to steal food".
const card = { url: "/og.png", width: 1200, height: 630, alt: "Tip of the Feed finding the moment at 0:11 in an Instagram video by @murph.n.mione" };

export const metadata: Metadata = {
  metadataBase: new URL("https://tip-of-the-feed.vercel.app"),
  title: "Tip of the Feed",
  description,
  openGraph: { title: "Tip of the Feed", description, url: "/", siteName: "Tip of the Feed", type: "website", images: [card] },
  twitter: { card: "summary_large_image", title: "Tip of the Feed", description, images: [card] },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${bDisplay.variable} ${bBody.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
