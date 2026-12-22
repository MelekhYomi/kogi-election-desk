import type { Metadata } from "next";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Kogi Election Desk", robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply the saved menu choice before the page paints, so it does not flash open. */}
        <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("side")==="off")document.documentElement.classList.add("side-off")}catch(e){}` }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
