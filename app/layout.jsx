import "./globals.css";
import "./community.css";
import "./styles/prepare.css";
import "./styles/act.css";
import "./styles/entry.css";
import "./styles/shell.css";
import RegisterSW from "../components/RegisterSW";
import { Atkinson_Hyperlegible, Bricolage_Grotesque, Overpass } from "next/font/google";
// Self-hosted at build time, so type still loads offline.
const body = Atkinson_Hyperlegible({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-body", display: "swap" });
const display = Bricolage_Grotesque({ subsets: ["latin", "vietnamese"], variable: "--font-display", display: "swap" });
// The redesign's headline face (components/redesign), self-hosted like the others.
const overpass = Overpass({ subsets: ["latin"], weight: "900", variable: "--font-overpass", display: "swap" });
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };
export const metadata = {
  title: "Karl Knows — SF disaster sidekick",
  description: "Prepared before. Helped after.",
  appleWebApp: { capable: true, title: "Karl Knows", statusBarStyle: "default" },
};
export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable} ${overpass.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("kk-theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.dataset.theme=t}catch(e){}` }} />
        <meta name="theme-color" content="#F6F1EA" />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />
      </head>
      <body>{children}<RegisterSW /></body>
    </html>
  );
}
