import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "LifeOS",
    short_name: "LifeOS",
    description: "Sistema operacional da sua vida pessoal.",
    lang: "pt-BR",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#09090b",
    theme_color: "#09090b",
    categories: ["productivity", "finance", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nova despesa", short_name: "Despesa", url: "/?add=expense", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Nova tarefa", short_name: "Tarefa", url: "/?add=task", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Meu Dia", short_name: "Meu Dia", url: "/meu-dia", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
