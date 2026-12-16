"use client";

import { useEffect, useState } from "react";

export function SidebarToggle() {
  const [compact, setCompact] = useState(false);
  useEffect(() => setCompact(document.documentElement.dataset.compact === "true"), []);

  function toggle() {
    const value = !compact;
    setCompact(value);
    document.documentElement.dataset.compact = String(value);
    try { localStorage.setItem("codelens-compact", String(value)); } catch { /* Keep this tab's selection. */ }
  }

  const label = compact ? "Expand sidebar" : "Collapse sidebar";
  return <button type="button" className="sidebar-toggle" aria-label={label} title={label} onClick={toggle}>
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={compact ? "M6 6l6 6-6 6 M13 6l6 6-6 6" : "M18 6l-6 6 6 6 M11 6l-6 6 6 6"}/></svg>
  </button>;
}
