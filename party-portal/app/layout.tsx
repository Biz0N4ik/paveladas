import type { Metadata, Viewport } from "next";
import "@fontsource/alegreya/cyrillic-700.css";
import "@fontsource/alegreya/latin-700.css";
import "@fontsource/alegreya/cyrillic-800.css";
import "@fontsource/alegreya/latin-800.css";
import "@fontsource/alegreya-sans/cyrillic-400.css";
import "@fontsource/alegreya-sans/latin-400.css";
import "@fontsource/alegreya-sans/cyrillic-700.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "./globals.css";
import { mode } from "@/lib/db";

export const metadata: Metadata = { title: "Кабинет партии", robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#22170f" };
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>
        {mode() === "demo" && <p className="demo-bar">Пробный режим: на главной странице видны все ссылки</p>}
        {children}
      </body>
    </html>
  );
}
