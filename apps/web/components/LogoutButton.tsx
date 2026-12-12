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
    <button onClick={logout} disabled={busy} className="rounded border border-neutral-300 px-3 py-2 text-sm">{busy ? "Logging out…" : "Log out"}</button>
    {failed && <small role="alert">Couldn’t log out. Please retry.</small>}
  </>;
}
