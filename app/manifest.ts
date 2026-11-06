import type { MetadataRoute } from "next";
import { loadPwaColors } from "@/lib/design/pwa-colors";

// Cores vindas dos tokens gerados (styles/m3-tokens.css), lidas no build.
export default function manifest(): MetadataRoute.Manifest {
  const { primary, surface } = loadPwaColors();
  return {
    name: "Gestão App",
    short_name: "Gestão",
    description: "Gestão pessoal de projetos e tarefas.",
    lang: "pt-BR",
    dir: "ltr",
    start_url: "/hoje",
    scope: "/",
    display: "standalone",
    background_color: surface,
    theme_color: primary,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Capturar",
        short_name: "Capturar",
        url: "/capturar",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
