"use client";
import type { getNotifications } from "@project/domain";
import { useRouter } from "next/navigation";
import { useState } from "react";
export function Notifications({ unread, rows }: Awaited<ReturnType<typeof getNotifications>>) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  async function read(id?: string) {
    try {
      const r = await fetch("/api/notifications/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(id ? { id } : { all: true }) });
      if (!r.ok) throw Error();
      setMessage(""); router.refresh();
    } catch { setMessage("Could not mark notifications as read."); }
  }
  return <details className="notices"><summary>Notifications{unread > 0 && <b>{unread}</b>}</summary><div>
    <h2>Notifications</h2>{unread > 0 && <button onClick={() => read()}>Mark all as read</button>}
    {!rows.length && <p>No notifications yet.</p>}<ul>{rows.map(n => <li key={n.id}><a href={"/?assignment=" + encodeURIComponent(n.assignmentId) + "#assignments"}><strong>{n.title}</strong>{n.message}</a>
    {!n.read && <button aria-label={"Mark " + n.title + " notification as read"} onClick={() => read(n.id)}>Mark read</button>}</li>)}</ul><p role="status">{message}</p></div></details>;
}
