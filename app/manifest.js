export default function manifest() {
  return {
    name: "Karl Knows — SF disaster sidekick",
    short_name: "Karl Knows",
    description: "Prepared before. Helped after.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0F2233",
    theme_color: "#0F2233",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
