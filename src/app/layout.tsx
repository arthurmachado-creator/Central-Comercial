import type { Metadata, Viewport } from "next";
import { Anton, Manrope } from "next/font/google";
import "./globals.css";

const corpo = Manrope({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const titulo = Anton({ subsets: ["latin"], weight: "400", variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Central Comercial · Grupo Silva", template: "%s · Grupo Silva" },
  description: "Central de comando da operação comercial do Grupo Silva",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b0b0b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${corpo.variable} ${titulo.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
