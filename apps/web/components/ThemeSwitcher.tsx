"use client";

import { useEffect, useState } from "react";

export function ThemeSwitcher() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setDark(root.dataset.theme === "dark");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  function choose(value: "light" | "dark") {
    document.documentElement.dataset.theme = value;
    try { localStorage.setItem("codelens-theme", value); } catch { /* Keep this tab's selection. */ }
    window.dispatchEvent(new Event("codelens-theme"));
  }

  return <div className="theme-toolbar"><div role="group" aria-label="Color theme" className="theme-switch">
    <button type="button" aria-pressed={!dark} onClick={() => choose("light")}><span aria-hidden="true">☀</span> Light</button>
    <button type="button" aria-pressed={dark} onClick={() => choose("dark")}><span aria-hidden="true">☾</span> Dark</button>
  </div></div>;
}
