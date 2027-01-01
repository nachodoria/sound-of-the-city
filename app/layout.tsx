import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Pixelify_Sans } from "next/font/google";
import "./globals.css";

// Pixel type only where the planet's pixel art is echoed (mood name, wordmark); a highly legible sans for the rest.
const pixelify = Pixelify_Sans({
  variable: "--font-pixelify",
  subsets: ["latin"],
  display: "swap",
});

const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin", "latin-ext"],
  display: "swap",
  // Next.js 16.5.1 has no precomputed fallback metrics for this font family.
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "Sound of the City",
  description: "Listening to our surroundings.",
  openGraph: {
    title: "Sound of the City",
    description: "Listening to our surroundings.",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Sound of the City",
    description: "Listening to our surroundings.",
  },
};

export const viewport: Viewport = {
  themeColor: "#0b1330",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${pixelify.variable} ${atkinson.variable} h-full`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
