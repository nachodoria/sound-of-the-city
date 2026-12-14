import type { Metadata, Viewport } from "next";
import { Press_Start_2P, VT323 } from "next/font/google";
import "./globals.css";

const pixelDisplay = Press_Start_2P({
  variable: "--font-pixel-display",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

const pixelText = VT323({
  variable: "--font-pixel-text",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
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
  themeColor: "#05060f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${pixelDisplay.variable} ${pixelText.variable} h-full`}>
      <body className="min-h-full flex flex-col font-terminal">{children}</body>
    </html>
  );
}
