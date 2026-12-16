"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function logout() {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw Error();
      router.replace("/login");
      router.refresh();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  return <>
    <button onClick={logout} disabled={busy} title="Log out" className="logout-button rounded border border-neutral-300 px-3 py-2 text-sm">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4h5v16h-5 M10 8l-4 4 4 4 M6 12h9"/></svg>
      <span>{busy ? "Logging out…" : "Log out"}</span></button>
    {failed && <small role="alert">Couldn’t log out. Please retry.</small>}
  </>;
}
