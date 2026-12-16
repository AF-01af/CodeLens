"use client";

import { useEffect, useState } from "react";

const options = [
  ["light", "Light theme", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v2 M12 20v2 M2 12h2 M20 12h2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4"],
  ["dark", "Dark theme", "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"],
  ["system", "Match my device", "M3 4h18v12H3z M8 20h8 M12 16v4"],
] as const;
type Theme = (typeof options)[number][0];

export function ThemeSwitcher() {
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem("codelens-theme"); } catch { /* Storage can be blocked. */ }
    setTheme(saved === "light" || saved === "dark" ? saved : "system");
  }, []);

  function choose(value: Theme) {
    setTheme(value);
    try { localStorage.setItem("codelens-theme", value); } catch { /* Keep this tab's selection. */ }
    const dark = value === "dark" || (value === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }

  return <div role="group" aria-label="Color theme" className="theme-switch">{options.map(([value, label, path]) =>
    <button key={value} type="button" aria-label={label} title={label} aria-pressed={theme === value} onClick={() => choose(value)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg>
    </button>)}</div>;
}
