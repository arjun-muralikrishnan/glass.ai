import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "glass.ai",
  description: "Declarative generative boards for tracking and inspiration.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <Suspense
          fallback={
            <div className="flex min-h-full flex-1 items-center justify-center text-sm text-white/60">
              Loading glass.ai…
            </div>
          }
        >
          {children}
        </Suspense>
      </body>
    </html>
  );
}
