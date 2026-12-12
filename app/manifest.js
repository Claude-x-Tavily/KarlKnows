export default function manifest() {
  return {
    name: "Karl Knows",
    short_name: "Karl Knows",
    description: "Your SF disaster sidekick. Prepared before. Helped after.",
    start_url: "/",
    scope: "/",
    orientation: "portrait",
    display: "standalone",
    background_color: "#E7EAE8",
    theme_color: "#E7EAE8",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
