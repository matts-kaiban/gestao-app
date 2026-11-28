import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter, Roboto } from "next/font/google";
import { RegisterServiceWorker } from "@/components/register-sw";
import { materialSymbolsHref } from "@/lib/design/icons";
import "./globals.css";

const roboto = Roboto({
  variable: "--font-roboto",
  weight: ["400", "500", "700"],
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

// Títulos do visual novo (Figma: "font-family/heading" = Inter), via `font-title`.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Gestão App",
  description: "Gestão pessoal de projetos e tarefas.",
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${roboto.variable} ${inter.variable} h-full`}>
      <head>
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin=""
        />
        {/* Material Symbols Outlined: carrega os ícones definidos em ICON_NAMES */}
        <link rel="stylesheet" href={materialSymbolsHref()} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
