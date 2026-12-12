"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import type { Language } from "./SubmissionEditor";

const SubmissionEditor = dynamic(() => import("./SubmissionEditor").then(module => module.SubmissionEditor), {
  ssr: false,
  loading: () => <p className="editor-loading" role="status">Opening source editor…</p>,
});

function errorMessage(payload: any, fallback: string) {
  return payload?.error?.message ?? fallback;
}

export function CreateAssignmentForm({ courses }: { courses: { id: string; name: string }[] }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const [criteria, setCriteria] = useState(0);
  const [preview, setPreview] = useState<string[]>([]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setMessage("");
    const form = new FormData(formElement);
    const localDeadline = String(form.get("dueDate"));
    const dueDate = new Date(localDeadline);
    const normalized = new Date(dueDate.getTime() - dueDate.getTimezoneOffset() * 60_000);
    if (!Number.isFinite(dueDate.getTime()) || normalized.toISOString().slice(0, 16) !== localDeadline) {
      setMessage("Choose a valid submission time in your device’s time zone.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: form.get("courseId"),
          requiredReviews: Number(form.get("requiredReviews")),
          title: form.get("title"),
          description: form.get("description"),
          dueDate: dueDate.toISOString(),
          reviewDueDate: form.get("reviewDueDate") ? new Date(String(form.get("reviewDueDate"))).toISOString() : undefined,
          rubric: criteria ? form.getAll("criterion").map((label,i) => ({ label: String(label), max: Number(form.getAll("points")[i]), description: String(form.getAll("criterionDescription")[i]) })) : [{ label: "Overall", max: Number(form.get("totalPoints")), description: "" }],
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(errorMessage(payload, "Could not create the assignment."));
        return;
      }
      formElement.reset(); setCriteria(0); setPreview([]);
      setMessage("Assignment created.");
      router.refresh();
    } catch {
      setMessage("Could not reach the server. Your assignment details are still here; try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel grid gap-3">
      <h2 className="text-lg font-semibold">New assignment</h2>
      <label className="grid gap-1 text-sm">Course
        <select required name="courseId" className="rounded border border-neutral-300 bg-white px-3 py-2">
          {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
        </select>
      </label>
      {Array.from({length: criteria}, (_,i) => <fieldset key={i} className="grid gap-1"><legend>Criterion {i+1}</legend>
        <label>Label <input name="criterion" required maxLength={120}/></label>
        <label>Description <input name="criterionDescription" maxLength={1000}/></label>
        <label>Maximum points <input name="points" type="number" min={1} max={1000} required/></label></fieldset>)}
      {criteria === 0 && <label>Total points <input name="totalPoints" type="number" min={1} max={1000} defaultValue={10} required/></label>}
      <div><button type="button" disabled={criteria >= 20} onClick={() => setCriteria(criteria+1)}>Add rubric criterion</button>
      {criteria > 0 && <button type="button" onClick={() => setCriteria(criteria-1)}>Remove last criterion</button>}</div>
      {criteria > 0 && <div><button type="button" onClick={e => {
        const values = new FormData(e.currentTarget.form!);
        setPreview(values.getAll("criterion").map((label,i) => label + " · " + (values.getAll("points")[i] || "0") + " points · " + values.getAll("criterionDescription")[i]));
      }}>Preview rubric</button>
      {preview.length > 0 && <ul aria-label="Rubric preview">{preview.map((item,i) => <li key={i}>{item}</li>)}</ul>}</div>}
      <label className="grid gap-1 text-sm">Required reviews per student<select name="requiredReviews" defaultValue="1">{[1,2,3].map(n => <option key={n}>{n}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Peer reviews due (optional)<input type="datetime-local" name="reviewDueDate"/></label>
      <label className="grid gap-1 text-sm">Title<input required name="title" maxLength={200} className="rounded border border-neutral-300 px-3 py-2" /></label>
      <label className="grid gap-1 text-sm">Instructions<textarea required name="description" rows={3} className="rounded border border-neutral-300 px-3 py-2" /></label>
      <label className="grid gap-1 text-sm">Submission deadline (device time)<input required name="dueDate" type="datetime-local" className="rounded border border-neutral-300 px-3 py-2" /></label>
      <p className="text-sm text-slate-600">Peer reviews close 72 hours after the submission deadline by default.</p>
      <button disabled={busy} className="w-fit rounded bg-indigo-700 px-4 py-2 text-white disabled:opacity-50" type="submit">{busy ? "Creating…" : "Create assignment"}</button>
      {message && <p aria-live="polite" className="text-sm text-neutral-700">{message}</p>}
    </form>
  );
}

export function SubmissionForm({
  runnerAvailable, initialDraft, assignmentId,
  dueDate,
  overdue: initiallyOverdue,
}: {
  runnerAvailable: boolean;
  initialDraft: Awaited<ReturnType<typeof import("@project/domain").getSubmissionDraft>>;
  assignmentId: string;
  dueDate: string;
  overdue: boolean;
}) {
  const router = useRouter();
  const [code, setCode] = useState(initialDraft?.code ?? "");
  const [language, setLanguage] = useState<Language>((initialDraft?.language as Language) ?? "C++");
  const [stdin, setStdin] = useState("");
  const [runBusy, setRunBusy] = useState(false);
  const [runResult, setRunResult] = useState<{ status: string; stdout: string; stderr: string; compileOutput: string } | null>(null);
  const [stale,setStale] = useState(false);
  const [runError, setRunError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [deadlinePassed, setDeadlinePassed] = useState(initiallyOverdue);

  const [revision, setRevision] = useState(initialDraft?.revision ?? 0);
  const [saved, setSaved] = useState(initialDraft);
  const dirty = code !== (saved?.code ?? "") || language !== (saved?.language ?? "C++");
  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = ""; }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  async function saveDraft() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/assignments/${assignmentId}/draft`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, language, revision }),
      });
      const result = await response.json();
      if (!response.ok) { setStale(result?.error?.code === "STALE_DRAFT"); setMessage(errorMessage(result, "Could not save draft.")); return; }
      setSaved({ code, language, ...result }); setRevision(result.revision);
      router.refresh();
    } catch { setMessage("Could not confirm the save. Your edits are still here."); }
    finally { setBusy(false); }
  }

  useEffect(() => { setRunResult(null); setRunError(""); }, [code, language, stdin]);

  async function runCode() {
    if (!code.trim() || code.length > 30_000) { setRunError("Enter up to 30,000 characters of code to run."); return; }
    setRunBusy(true); setRunError(""); setRunResult(null);
    try {
      const response = await fetch(`/api/assignments/${assignmentId}/run`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, code, stdin }),
      });
      const payload = await response.json();
      if (!response.ok) { setRunError(errorMessage(payload, "Could not run your code.")); return; }
      setRunResult(payload);
    } catch { setRunError("Could not reach the code runner. Your code is still here."); }
    finally { setRunBusy(false); }
  }

  useEffect(() => {
    if (initiallyOverdue) {
      setDeadlinePassed(true);
      return;
    }
    let timer: number;
    const checkDeadline = () => {
      const remaining = new Date(dueDate).getTime() - Date.now();
      if (remaining <= 0) {
        setDeadlinePassed(true);
        return;
      }
      timer = window.setTimeout(checkDeadline, Math.min(remaining, 2_000_000_000));
    };
    checkDeadline();
    return () => window.clearTimeout(timer);
  }, [dueDate, initiallyOverdue]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deadlinePassed) {
      setMessage("This assignment is overdue. Submissions are closed.");
      return;
    }
    if (!code.length || code.length > 200_000) {
      setMessage("Enter between 1 and 200,000 characters of source code.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/assignments/${assignmentId}/submissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, language, revision }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setStale(payload?.error?.code === "STALE_DRAFT");
        if (payload?.error?.code === "DUPLICATE_SUBMISSION") { router.refresh(); return; }
        if (payload?.error?.code === "ASSIGNMENT_CLOSED") {
          setDeadlinePassed(true);
          setMessage("This assignment is overdue. Submissions are closed.");
          return;
        }
        setMessage(errorMessage(payload, "Could not submit your code."));
        return;
      }
      setCode("");
      setMessage("Code submitted.");
      router.refresh();
    } catch {
      try {
        const state = await fetch(`/api/assignments/${assignmentId}/submissions`, { cache: "no-store" });
        if (state.ok && (await state.json()).length) { router.refresh(); return; }
      } catch { /* Keep the local copy until a receipt can be confirmed. */ }
      setMessage("Could not confirm submission. Your code is still here. Check your connection and retry.");
    } finally {
      setBusy(false);
    }
  }

  if (deadlinePassed) {
    return <div className="mt-4">
      <p role="status" className="text-sm font-medium text-red-700">This assignment is overdue. Submissions are closed.</p>
      {code && <details><summary>View your draft</summary><pre className="overflow-auto whitespace-pre-wrap">{code}</pre></details>}
    </div>;
  }

  return (
    <form data-unsaved={dirty} onSubmit={submit} className="mt-4 grid gap-3 rounded-lg bg-neutral-50 p-4">
      <SubmissionEditor code={code} onChange={setCode} readOnly={busy || runBusy} language={language} onLanguageChange={setLanguage} />
      <div className="flex items-center gap-3">
        <button type="button" disabled={busy} onClick={saveDraft} className="rounded border px-3 py-2">Save draft</button>
        <span role="status">{saved && saved.code === code && saved.language === language ? "Saved " + new Date(saved.updatedAt).toLocaleString() : "Unsaved draft"}</span>
      </div>
      {runnerAvailable && <details className="runner-panel">
        <summary>Run your code</summary>
        <p className="mt-2 text-sm">Run this draft in the configured code sandbox. Your code and input are sent to that service. Running does not submit or grade your work.</p>
        <label className="mt-3 grid gap-1 text-sm">Program input (optional)<textarea disabled={runBusy} value={stdin} onChange={(event) => setStdin(event.target.value)} maxLength={4000} rows={2} className="rounded border border-neutral-300 bg-white p-2 font-mono" /></label>
        <button type="button" disabled={runBusy} onClick={() => void runCode()} className="mt-3 rounded border border-indigo-700 px-4 py-2 text-indigo-800 disabled:opacity-50">{runBusy ? "Running…" : "Run code"}</button>
        {runError && <p role="alert" className="mt-2 text-sm text-red-700">{runError}</p>}
        {runResult && <div role="status" className="mt-3 text-sm"><strong>{runResult.status}</strong><pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap rounded bg-neutral-950 p-3 text-neutral-100">{[["Compiler output",runResult.compileOutput],["Standard output",runResult.stdout],["Standard error",runResult.stderr]].filter(([,value]) => value).map(([label,value]) => label + "\n" + value).join("\n") || "Program finished without output."}</pre></div>}
      </details>}
      <p className="text-sm">Submitting locks this version for peer review.</p>
      <button disabled={busy} className="w-fit rounded bg-indigo-700 px-4 py-2 text-white disabled:opacity-50" type="submit">{busy ? "Submitting…" : "Submit code"}</button>
      {stale && <button type="button" onClick={() => window.location.reload()}>Load the server copy</button>}
      {message && <p aria-live="polite" className="text-sm text-neutral-700">{message}</p>}
    </form>
  );
}

export function StartReviewButton({ submissionId }: { submissionId: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/submissions/${submissionId}/reviews/start`, { method: "POST" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(errorMessage(payload, "Could not open this review."));
        setBusy(false);
        return;
      }
      window.location.assign(`/submissions/${submissionId}/review`);
    } catch {
      setMessage("Could not reach the server. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={start} disabled={busy} className="rounded bg-indigo-700 px-4 py-2 text-sm text-white disabled:opacity-50">
        {busy ? "Opening…" : "Review this submission"}
      </button>
      {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
    </div>
  );
}
