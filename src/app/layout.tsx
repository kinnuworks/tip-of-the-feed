import type { Metadata } from "next";
import { Inter, Archivo } from "next/font/google";
import "./globals.css";
import "@/styles/design/theme.css";

const bDisplay = Archivo({ variable: "--font-b-display", subsets: ["latin"], axes: ["wdth"], style: ["italic", "normal"] });
const bBody = Inter({ variable: "--font-b-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Tip of the Feed",
  description: "Find the video you lost in your feeds. Describe it, say it, or drop a screenshot.",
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
