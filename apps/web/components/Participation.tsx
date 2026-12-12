"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { listFeedbackCoverage } from "@project/domain";

export function Participation({ assignmentId, submissions, missing, required, closed }: {
  assignmentId: string; submissions: Awaited<ReturnType<typeof listFeedbackCoverage>>;
  missing: string[]; required: number; closed: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const rows = [
    ...submissions.map(s => ({ name: s.displayName, submitted: true, assigned: s.outgoingFinal + s.outgoingDrafts,
      completed: s.outgoingFinal, feedback: s.reviews.length, last: s.lastActivity, grade: s.published ? "Published" : s.grade ? "Private draft" : "Awaiting grade" })),
    ...missing.map(name => ({ name, submitted: false, assigned: 0, completed: 0, feedback: 0, last: "", grade: "—" })),
  ].sort((a,b) => a.name.localeCompare(b.name));
  const visible = rows.filter(r => r.name.toLowerCase().includes(search.toLowerCase()) &&
    (filter === "all" || (filter === "missing" && !r.submitted) || (filter === "feedback" && r.submitted && r.feedback === 0) ||
    (filter === "reviews" && r.submitted && r.completed < required)));
  async function allocate() {
    setBusy(true);
    try {
      const response = await fetch("/api/assignments/" + encodeURIComponent(assignmentId) + "/allocate", { method: "POST" });
      const result = await response.json();
      setMessage(response.ok ? result.created + " new reviews assigned." + (result.remaining ? " " + result.remaining + " still need an eligible peer." : "") : result.error.message);
      if (response.ok) router.refresh();
    } catch { setMessage("Could not confirm assignment. You can safely try again."); }
    finally { setBusy(false); }
  }
  async function release(id: string, revision: number) {
    if (!window.confirm("Release this draft? It will be archived and the review slot freed.")) return;
    setBusy(true);
    try {
      const res = await fetch("/api/reviews/" + id, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revision }) });
      setMessage(res.ok ? "Review slot released." : (await res.json()).error.message);
      if (res.ok) router.refresh();
    } catch { setMessage("Could not confirm the release. Refresh to check."); }
    finally { setBusy(false); }
  }
  function exportCSV() {
    const escape = (value: string | number) => {
      const text = String(value);
      return '"' + (/^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
    };
    const lines = [["Student", "Submission", "Reviews assigned", "Reviews completed", "Feedback received", "Grade", "Last activity"],
      ...visible.map(r => [r.name, r.submitted ? "Submitted" : "Missing", r.assigned, r.completed, r.feedback, r.grade, r.last])];
    const href = URL.createObjectURL(new Blob([lines.map(line => line.map(escape).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = href; link.download = "participation-" + assignmentId + ".csv"; link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  return <section className="participation"><div className="section-heading"><div><h4>Class participation</h4>
    <p>{submissions.length} of {rows.length} submitted · {rows.filter(r => r.submitted && !r.feedback).length} awaiting peer feedback</p></div>
    <button className="control" disabled={busy || closed || submissions.length < 2} onClick={allocate}>{busy ? "Assigning…" : "Assign peer reviews"}</button></div>
    {!closed && submissions.some(s => s.pendingReviews.length) && <details><summary>Manage unfinished reviews</summary>
      {submissions.flatMap(s => s.pendingReviews.map(review => {
        const eligible = submissions.filter(r => r.studentId !== s.studentId && !s.reviewerIds.includes(r.studentId));
        return <form key={review.id} className="table-tools" onSubmit={async e => {
          e.preventDefault();
          const reviewerId = new FormData(e.currentTarget).get("reviewer");
          setBusy(true);
          try {
            const res = await fetch("/api/reviews/" + review.id, { method: "PUT", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ revision: review.revision, reviewerId }) });
            setMessage(res.ok ? "Peer review reassigned." : (await res.json()).error.message);
            if (res.ok) router.refresh();
          } catch { setMessage("Could not confirm reassignment. Refresh to check."); }
          finally { setBusy(false); }
        }}>
          <label>{submissions.find(r => r.studentId === review.reviewerId)?.displayName ?? "Removed student"} reviewing {s.displayName} · New reviewer
            <select name="reviewer" required defaultValue="" disabled={!eligible.length}><option value="">{eligible.length ? "Choose a student" : "No eligible replacement"}</option>
              {eligible.map(r => <option value={r.studentId} key={r.id}>{r.displayName}</option>)}</select></label>
          <button className="control" disabled={busy || !eligible.length}>Reassign review</button>
          <button type="button" className="control" disabled={busy} onClick={() => release(review.id, review.revision)}>Release</button>
        </form>;
      }))}</details>}
    <div className="table-tools"><input aria-label="Find a student" placeholder="Find a student" value={search} onChange={e => setSearch(e.target.value)}/>
      <select aria-label="Filter participation" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All students</option><option value="missing">Missing submission</option><option value="feedback">Awaiting feedback</option><option value="reviews">Reviews outstanding</option></select>
      <button className="control" onClick={exportCSV}>Export CSV</button></div>
    <div className="table-scroll"><table><caption className="sr-only">Assignment participation by student</caption>
      <thead><tr>{["Student","Submission","Reviews done / assigned","Feedback received","Grade","Last activity"].map(t => <th scope="col" key={t}>{t}</th>)}</tr></thead>
      <tbody>{visible.map((r,i) => <tr key={i}><th scope="row">{r.name}</th><td>{r.submitted ? "Submitted" : "Outstanding"}</td><td>{r.completed} / {r.assigned}</td>
        <td>{r.submitted ? r.feedback || "Awaiting feedback" : "—"}</td><td>{r.grade}</td><td>{r.last ? new Date(r.last).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—"}</td></tr>)}</tbody></table></div>
    {!visible.length && <p>No students match this view.</p>}<p role="status">{message}</p></section>;
}
