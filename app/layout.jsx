import "./globals.css";
export const metadata = {
  title: "Karl Knows — SF disaster sidekick",
  description: "Prepared before. Helped after.",
};
export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
