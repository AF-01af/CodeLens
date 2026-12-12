// Root layout for the Next.js app. Wraps every page with the HTML shell and
// global styles. No layout logic — just structure and metadata.
import type { Metadata } from "next";
import "./globals.css";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";

export const metadata: Metadata = {
  title: { default: "CodeLens | Classroom peer code review", template: "%s | CodeLens" },
  description: "Peer code review for computer science courses.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try {const media=matchMedia("(prefers-color-scheme: dark)");const apply=()=>{const theme=localStorage.getItem("codelens-theme");document.documentElement.dataset.theme=theme==="dark"||theme==="light"?theme:media.matches?"dark":"light"};apply();media.addEventListener("change",apply);window.addEventListener("codelens-theme",apply);document.documentElement.dataset.compact=localStorage.getItem("codelens-compact")||"false"} catch {}` }}/></head>
      <body className="min-h-screen font-sans text-slate-900 antialiased">
        <ThemeSwitcher/>
        {children}
      </body>
    </html>
  );
}
