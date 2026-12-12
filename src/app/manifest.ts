import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Workshop Omen",
    short_name: "Omen",
    description: "Jelajahi Workshop Omen, Arcade Senja, dan Pantai Bara.",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#140c22",
    theme_color: "#140c22",
    categories: ["games", "entertainment"],
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
