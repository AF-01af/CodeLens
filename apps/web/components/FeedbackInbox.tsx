"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { listReviews } from "@project/domain";
import { LineNotes } from "./LineNotes";

export function FeedbackInbox({ groups, hasCourses }: { hasCourses: boolean; groups: { title: string; course: string; code: string; reviews: Awaited<ReturnType<typeof listReviews>> }[] }) {
  const router = useRouter();
  const [error,setError] = useState("");
  async function read(id: string) {
    try {
      const res = await fetch(`/api/reviews/${id}/read`, { method: "POST" });
      if (!res.ok) throw Error();
      setError(""); router.refresh();
    } catch { setError("Could not mark feedback as read. Reopen it to retry."); }
  }
  const unread = groups.reduce((sum,g) => sum + g.reviews.filter(r => !r.readAt).length,0);
  return <section className="panel" id="feedback"><div className="inbox-heading"><h2>Received reviews</h2><span className="status-pill">{unread} unread</span></div>
    {!groups.length && <div className="inbox-empty"><h3>No feedback yet</h3><p>Once a classmate submits a review, you’ll find their comments here.</p>{hasCourses ? <a href="#assignments">View assignments →</a> : <a href="#courses">Join a course →</a>}</div>}
    {groups.map(g => <section key={g.reviews[0].id}><small className="course-label">{g.course}</small><h3>{g.title}</h3>
      {g.reviews.map((r,i) => <details key={r.id} onToggle={e => { if (e.currentTarget.open && !r.readAt) void read(r.id); }}>
        <summary><strong>Review {i+1}</strong> <span className="status-pill">{r.readAt ? "Read" : "Unread"}</span><span className="inbox-preview">{r.content.slice(0,65)}{r.content.length > 65 ? "…" : ""}</span></summary>
        <p className="whitespace-pre-wrap">{r.content}</p><LineNotes notes={r.comments} code={g.code}/>
      </details>)}</section>)}
    {error && <p role="alert">{error}</p>}
  </section>;
}
