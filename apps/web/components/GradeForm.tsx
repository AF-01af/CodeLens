"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { RubricData } from "@project/domain";

export function GradeForm({ id, rubric, draft }: { id: string; rubric: RubricData; draft: { scores: (number|null)[]; feedback: string|null } | null }) {
  const router = useRouter();
  const [scores, setScores] = useState<(number|null)[]>(rubric.map((_,i) => draft?.scores[i] ?? null));
  const [feedback, setFeedback] = useState(draft?.feedback ?? "");
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const invalid = scores.some((score, i) => score !== null && (!Number.isInteger(score) || score < 0 || score > rubric[i].max));
  const incomplete = scores.some(score => score === null);
  async function save(publish: boolean) {
    setBusy(true);
    try {
      const response = await fetch(`/api/submissions/${id}/grade`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scores, feedback, publish }) });
      const result = await response.json();
      if (response.ok) { setPreview(false); router.refresh(); }
      setMessage(response.ok ? (publish ? "Grade published." : "Private grade saved.") : result.error.message);
    } catch { setMessage("Could not confirm the grade. Your edits are still here."); }
    finally { setBusy(false); }
  }
  return <fieldset disabled={busy} className="grading-sheet mt-3 grid gap-2 border-t pt-2"><legend>Grade submitted code</legend>
    {rubric.map((c, i) => <label className="score-row" key={i}><span><strong>{c.label}</strong><small>{c.description}</small></span><span className="points-entry">
      <input aria-label={c.label} type="number" min={0} max={c.max} value={scores[i] ?? ""} onChange={e => setScores(scores.map((n,j) => j === i ? (e.target.value === "" ? null : Number(e.target.value)) : n))} /> / {c.max}</span>
    </label>)}
    <label>Instructor feedback<textarea value={feedback} onChange={e => setFeedback(e.target.value)} /></label>
    <p>Total: {scores.reduce<number>((sum,n) => sum + (n ?? 0), 0)} / {rubric.reduce((sum,c) => sum+c.max,0)}</p>
    {invalid && <p role="alert">Enter whole-number scores within each criterion’s point limit.</p>}
    <button disabled={invalid} onClick={() => save(false)}>Save private grade</button>
    <button disabled={invalid || incomplete} onClick={() => setPreview(!preview)}>{preview ? "Close preview" : "Preview student grade"}</button>
    {preview && <div className="rounded border p-3"><h4>Student grade preview</h4>
      {rubric.map((c,i) => <p key={i}>{c.label}: {scores[i] ?? "Ungraded"} / {c.max}</p>)}
      <p>{feedback}</p><button disabled={invalid || incomplete} onClick={() => save(true)}>Publish grade to student</button>
    </div>}
    <p role="status">{message}</p>
  </fieldset>;
}
