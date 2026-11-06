import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import { RegisterServiceWorker } from "@/components/register-sw";
import { materialSymbolsHref } from "@/lib/design/icons";
import "./globals.css";

const roboto = Roboto({
  variable: "--font-roboto",
  weight: ["400", "500", "700"],
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Gestão App",
  description: "Gestão pessoal de projetos e tarefas.",
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${roboto.variable} h-full`}>
      <head>
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin=""
        />
        {/* Material Symbols: só os ícones de ICON_NAMES (icon_names). display=block evita piscar o nome do ícone. */}
        <link rel="stylesheet" href={materialSymbolsHref()} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
