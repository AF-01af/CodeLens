"use client";
import { useState } from "react";
import type { getSubmission, listReviews, listFeedbackCoverage, RubricData } from "@project/domain";
import { RevisionHistory } from "./RevisionHistory";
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
  // Close this student and open the one before or after in the queue.
  function move(from: HTMLElement, step: "previousElementSibling" | "nextElementSibling") {
    const current = from.closest("details")!;
    const target = current[step];
    if (!(target instanceof HTMLDetailsElement)) return;
    current.open = false;
    target.open = true;
    target.scrollIntoView({ block: "start" });
  }
  return <details className="submission-row" onToggle={e => { if (e.currentTarget.open && !detail) void load(); }}>
    <summary><strong>{row.displayName}</strong>
      <span className={row.published || !rubric.length ? "status-pill" : "status-pill waiting"}>{!rubric.length ? "Submitted" : row.published ? "Graded" : row.grade ? "Draft grade" : "Needs grade"}</span>
    </summary>
    {error ? <p role="alert">{error} <button onClick={load}>Retry</button></p> : !detail ? <p>Loading submission…</p> :
      <div className="mt-3 space-y-3">
        <div className="flex justify-between gap-3">
          <button type="button" onClick={e => move(e.currentTarget, "previousElementSibling")}>← Previous student</button>
          <button type="button" onClick={e => move(e.currentTarget, "nextElementSibling")}>Next student →</button>
        </div>
        {/* Two columns when there is room, stacked on narrow screens. */}
        <div className="grid items-start gap-4 grid-cols-[repeat(auto-fit,minmax(min(18rem,100%),1fr))]">
        <div className="min-w-0 space-y-2"><CodeViewer code={detail.submission.code} label="Original submission"/>
        <RevisionHistory key={row.id} id={row.id} original={detail.submission.code} canRevise={false}/>
        {detail.reviews.map(r => <blockquote key={r.id}><p>{r.content}</p><LineNotes notes={r.comments} code={detail.submission.code}/></blockquote>)}
        </div>
        <div className="min-w-0">{rubric.length
          ? <GradeForm id={row.id} rubric={rubric} draft={row.grade}/>
          : <p>No rubric, so this assignment is not graded.</p>}</div>
        </div>
      </div>}
  </details>;
}
