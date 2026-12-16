"use client";
import type { getNotifications } from "@project/domain";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
export function Notifications({ unread, rows }: Awaited<ReturnType<typeof getNotifications>>) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = () => { if (menu.current) menu.current.open = false; };
    const outside = (event: PointerEvent) => { if (!menu.current?.contains(event.target as Node)) close(); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !menu.current?.open) return;
      close();
      menu.current.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("hashchange", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("hashchange", close);
    };
  }, []);
  async function read(id?: string) {
    try {
      const r = await fetch("/api/notifications/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(id ? { id } : { all: true }) });
      if (!r.ok) throw Error();
      setMessage(""); router.refresh();
    } catch { setMessage("Could not mark notifications as read."); }
  }
  return <details className="notices" ref={menu}><summary aria-label={unread > 0 ? "Notifications, " + unread + " unread" : "Notifications"} title="Notifications">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M6 10a6 6 0 0 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7z M10 20.5h4"/></svg>
      {unread > 0 && <b aria-hidden="true">{unread > 99 ? "99+" : unread}</b>}</summary><div>
    <h2>Notifications</h2>{unread > 0 && <button onClick={() => read()}>Mark all as read</button>}
    {!rows.length && <p>You’re all caught up. New assignments, reviews and grades will show up here.</p>}<ul>{rows.map(n => <li key={n.id}><a href={"/?assignment=" + encodeURIComponent(n.assignmentId) + "#assignments"}><strong>{n.title}</strong>{n.message}</a>
    {!n.read && <button aria-label={"Mark " + n.title + " notification as read"} onClick={() => read(n.id)}>Mark read</button>}</li>)}</ul><p role="status">{message}</p></div></details>;
}
