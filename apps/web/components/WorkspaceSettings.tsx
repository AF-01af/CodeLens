"use client";
import { useEffect, useState } from "react";

export function WorkspaceSettings() {
  const [theme, setTheme] = useState("system");
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const sync = () => setTheme(localStorage.getItem("codelens-theme") ?? "system");
    sync();
    window.addEventListener("codelens-theme", sync);
    setCompact(localStorage.getItem("codelens-compact") === "true");
    return () => window.removeEventListener("codelens-theme", sync);
  }, []);
  return <details className="settings"><summary>Display</summary><div>
    <label>Appearance<select value={theme} onChange={e => {
      const value = e.target.value;
      localStorage.setItem("codelens-theme", value); window.dispatchEvent(new Event("codelens-theme")); setTheme(value);
    }}><option value="system">System default</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
    <label className="compact-setting"><input type="checkbox" checked={compact} onChange={e => {
      const value = e.target.checked; setCompact(value); localStorage.setItem("codelens-compact", String(value)); document.documentElement.dataset.compact = String(value);
    }}/> Compact sidebar</label></div></details>;
}
