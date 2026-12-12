import "./globals.css";
import RegisterSW from "../components/RegisterSW";
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };
export const metadata = {
  title: "Karl Knows — SF disaster sidekick",
  description: "Prepared before. Helped after.",
  appleWebApp: { capable: true, title: "Karl Knows", statusBarStyle: "black-translucent" },
  icons: { apple: "/apple-touch-icon.png" },
};
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&display=swap" />
        <meta name="theme-color" content="#0F2233" />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      </head>
      <body>{children}<RegisterSW /></body>
    </html>
  );
}
