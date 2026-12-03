import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import AppShell from "@/components/AppShell";
import { SpendDataProvider } from "@/components/SpendData";
import "./globals.css";

// Apple devices use their system font; everything else gets Inter
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eef2f0" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0f0e" },
  ],
};

export const metadata: Metadata = {
  title: "Personal Finance Dashboard",
  description: "See where your salary went. Reads any Indian bank statement in your browser and tags every transaction; nothing is uploaded.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-IN"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SpendDataProvider>
          <AppShell>{children}</AppShell>
        </SpendDataProvider>
      </body>
    </html>
  );
}
