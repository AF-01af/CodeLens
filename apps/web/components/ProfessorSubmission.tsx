"use client";
import { useState } from "react";
import type { getSubmission, listReviews, listFeedbackCoverage, RubricData } from "@project/domain";
import { CodeViewer } from "./CodeViewer";
import { LineNotes } from "./LineNotes";
import { GradeForm } from "./GradeForm";

export function ProfessorSubmission({ row, rubric }: { row: Awaited<ReturnType<typeof listFeedbackCoverage>>[number]; rubric: RubricData }) {
  const [detail,setDetail] = useState<{ submission: Awaited<ReturnType<typeof getSubmission>>; reviews: Awaited<ReturnType<typeof listReviews>> }>();
  const [error,setError] = useState("");
  async function load() {
    setError("");
    try {
      const base = "/api/submissions/" + row.id;
      const [source,feedback] = await Promise.all([fetch(base), fetch(base + "/reviews")]);
      if (!source.ok || !feedback.ok) throw Error();
      setDetail({ submission: await source.json(), reviews: await feedback.json() });
    } catch { setError("Could not load this submission."); }
  }
  return <details className="submission-row" onToggle={e => { if (e.currentTarget.open && !detail) void load(); }}>
    <summary><strong>{row.studentName}</strong>
      <span className={row.reviews.length ? "status-pill" : "status-pill waiting"}>{row.reviews.length ? row.reviews.length + " finalized" : "Awaiting feedback"}</span>
      {row.inProgress > 0 && <small>{row.inProgress} in progress</small>}
    </summary>
    {error ? <p role="alert">{error} <button onClick={load}>Retry</button></p> : !detail ? <p>Loading submission…</p> :
      <div className="mt-3 space-y-2"><CodeViewer code={detail.submission.code} label="Student submitted code"/>
        {detail.reviews.map(r => <blockquote key={r.id}><p>{r.content}</p><LineNotes notes={r.comments} code={detail.submission.code}/></blockquote>)}
        <p>Reviewer activity: {row.outgoingDrafts} drafts · {row.outgoingFinal} finalized. Last activity {new Date(row.lastActivity).toLocaleString()}.</p>
        {!detail.reviews.length && <p>No submitted reviews yet.</p>}
        {!!rubric.length && <GradeForm id={row.id} rubric={rubric} draft={row.grade}/>}
      </div>}
  </details>;
}
