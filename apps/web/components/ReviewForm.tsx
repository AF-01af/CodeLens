"use client";

// STATE: one `status` variable, so impossible combos can't exist. Each kind is
// one box on the state diagram. Failure kinds carry their own message.
//
// Failures are split by what the user can do:
//   invalid   (400)          fix the text first
//   retryable (network/5xx)  same text, click again
//   blocked   (403/404)      nothing to do here, form removed
//   conflict  (409)          form removed
//
// The review already exists when this form loads (the dashboard calls
// startReview first), so every save is a PATCH and is safe to retry.
// A SUBMITTED review is locked (read-only).
// "empty" vs "ready" is computed from `content`, not stored.
// The catch block covers "network died". The server decides what is valid,
// the client only blocks blank text as a courtesy.

import { LineNotes } from "./LineNotes";
import type { LineNote } from "@project/domain";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export type SavedReview = {
  revision: number; comments: LineNote[];
  id: string;
  content: string;
  status: "DRAFT" | "SUBMITTED";
};

type Status =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "submitting" }
  | { kind: "invalid"; message: string }
  | { kind: "retryable"; message: string }
  | { kind: "blocked"; message: string }
  | { kind: "conflict"; message: string }
  | { kind: "locked" }
  | { kind: "done" };

function failureFor(httpStatus: number, message: string): Status {
  if (httpStatus === 400) return { kind: "invalid", message };
  if (httpStatus >= 500) return { kind: "retryable", message };
  if (httpStatus === 409) return { kind: "conflict", message };
  return { kind: "blocked", message }; // 401, 403, 404, 405, anything else
}

export function ReviewForm({ initialReview, code, anchor }: { initialReview: SavedReview; code: string; anchor: {line:number}|null }) {
  const router = useRouter();
  const [content, setContent] = useState(initialReview.content);
  const [comments, setComments] = useState(initialReview.comments);
  const [revision, setRevision] = useState(initialReview.revision);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState("");
  const lines = code.split("\n").length;
  const editCount = useRef(0);
  function editNotes(next: LineNote[]) { editCount.current++; setDirty(true); setComments(next); setStatus(s => s.kind === "saving" ? s : { kind: "idle" }); }
  const reviewId = initialReview.id; // always exists, never changes
  const [status, setStatus] = useState<Status>(
    initialReview.status === "SUBMITTED" ? { kind: "locked" } : { kind: "idle" },
  );

  useEffect(() => {
    if (anchor && comments.length < 50 && ["idle","saved","retryable","invalid"].includes(status.kind)) {
      editNotes([...comments,{ startLine: anchor.line, endLine: anchor.line, body: "" }]);
    }
    // Only a fresh gutter click starts another comment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor]);

  const busy = status.kind === "saving" || status.kind === "submitting";
  const canAct =
    content.trim().length > 0 && !busy && status.kind !== "invalid";
  const canSave = dirty && !busy && status.kind !== "invalid"; // nothing new to save
  const showError = status.kind === "invalid" || status.kind === "retryable";

  function onChange(value: string) {
    editCount.current++;
    setDirty(true); setContent(value);
    if (status.kind === "invalid" || status.kind === "saved") {
      setStatus({ kind: "idle" });
    }
  }

  async function send(target: "DRAFT" | "SUBMITTED") {
    setStatus({ kind: target === "DRAFT" ? "saving" : "submitting" });
    const sentAt = editCount.current;

    try {
      const res = await fetch(`/api/reviews/${reviewId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, revision, comments, status: target }),
      });

      if (res.ok) {
        setRevision((await res.json()).revision);
        const changed = editCount.current !== sentAt;
        if (!changed) { setDirty(false); setSavedAt(new Date().toLocaleTimeString()); }
        setStatus(target === "SUBMITTED" ? { kind: "done" } : { kind: changed ? "idle" : "saved" });
        if (target === "SUBMITTED") router.refresh();
        return;
      }

      const err = await res.json().catch(() => null);

      // Lost response on submit: the first PATCH worked, the retry is a 409.
      // The review is already submitted, so treat it as done.
      if (
        target === "SUBMITTED" &&
        res.status === 409 &&
        err?.error?.code === "REVIEW_ALREADY_SUBMITTED"
      ) {
        const canonical = await fetch(`/api/reviews/${reviewId}`);
        if (!canonical.ok) throw Error("Reload failed");
        const stored = await canonical.json();
        if (stored.content !== content.trim() || !stored.comments.every((note: LineNote,i: number) => { const local = [...comments].sort((a,b) => a.startLine-b.startLine)[i]; return local && local.startLine === note.startLine && local.endLine === note.endLine && local.body.trim() === note.body; }) || stored.comments.length !== comments.length) {
          setStatus({ kind: "conflict", message: "A different version was submitted. Copy your edits before reloading." });
          return;
        }
        setDirty(false); setStatus({ kind: "done" });
        router.refresh();
        return;
      }

      setStatus(
        failureFor(res.status, err?.error?.message ?? "Something went wrong."),
      );
    } catch {
      setStatus({
        kind: "retryable",
        message: "Couldn't reach the server. Check your connection and try again.",
      });
    }
  }

  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; });
  useEffect(() => {
    if (!dirty || status.kind !== "idle" || comments.some(c => !c.body.trim() || c.startLine < 1 || c.endLine < c.startLine || c.endLine > lines)) return;
    const timer = window.setTimeout(() => void sendRef.current("DRAFT"), 1000);
    return () => window.clearTimeout(timer);
  }, [dirty, content, comments, status.kind, lines]);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) { e.preventDefault(); e.returnValue = ""; }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function release() {
    if (!window.confirm("Release this review slot? Your last saved draft will be archived and any unsaved edits will be lost.")) return;
    setStatus({ kind: "saving" });
    try {
      const res = await fetch(`/api/reviews/${reviewId}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revision }) });
      if (!res.ok) { setStatus(failureFor(res.status, (await res.json()).error.message)); return; }
      setDirty(false); router.replace("/"); router.refresh();
    } catch { setStatus({ kind: "retryable", message: "Could not confirm release. Reload to check." }); }
  }

  if (status.kind === "done") {
    return <div role="status">Review submitted.<p>{content}</p><LineNotes notes={comments} code={code} /></div>;
  }

  if (status.kind === "blocked" || status.kind === "conflict") {
    return (
      <p role="alert" className="text-red-600">
        {status.message}<span className="block whitespace-pre-wrap">{content}</span><span className="block">{comments.map(c => "Lines " + c.startLine + "–" + c.endLine + ": " + c.body).join(" · ")}</span><button onClick={() => window.location.reload()}>Load the server copy</button>
      </p>
    );
  }

  if (status.kind === "locked") {
    return (
      <div className="space-y-2">
        <p className="text-sm text-neutral-600">
          You already submitted this review. It can&apos;t be edited.
        </p>
        <p className="whitespace-pre-wrap rounded border border-neutral-300 p-2">
          {content}
        </p>
        <LineNotes notes={comments} code={code} />
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canAct) send("SUBMITTED");
      }}
      className="space-y-3"
    >
      <fieldset disabled={busy} className="space-y-2">
        <legend>Line comments</legend>
        {comments.map((note, index) => {
          function patch(fields: Partial<LineNote>) { editNotes(comments.map((item, i) => i === index ? { ...item, ...fields } : item)); }
          return <div key={index} className="comment-card grid gap-2 rounded border p-2">
            <label>Start line <input type="number" min={1} max={lines} required value={note.startLine || ""} onChange={e => patch({ startLine: Number(e.target.value) })} /></label>
            <label>End line <input type="number" min={note.startLine} max={lines} required value={note.endLine || ""} onChange={e => patch({ endLine: Number(e.target.value) })} /></label>
            <label>Comment <textarea required maxLength={2000} value={note.body} onChange={e => patch({ body: e.target.value })} /></label>
            <button type="button" onClick={() => editNotes(comments.filter((_, i) => i !== index))}>Remove comment</button>
          </div>;
        })}
        <button type="button" disabled={comments.length >= 50} onClick={() => editNotes([...comments, { startLine: 1, endLine: 1, body: "" }])}>Add line comment</button>
      </fieldset>
      <details><summary>Example feedback</summary><p>Lines 8–10 divide by the number of inputs. What happens when that number is zero?</p></details>
      <p className="text-sm">Keep your name out of anonymous feedback. What did you notice, why does it matter, and what could the author try?</p>
      <label htmlFor="review" className="block text-sm font-medium">
        Your review
      </label>
      <textarea
        id="review"
        value={content}
        onChange={(e) => onChange(e.target.value)}
        maxLength={20000}
        rows={8}
        disabled={status.kind === "submitting"}
        aria-invalid={status.kind === "invalid"}
        aria-describedby={showError ? "review-error" : undefined}
        className="w-full rounded border border-neutral-300 p-2"
      />
      {(status.kind === "invalid" || status.kind === "retryable") && (
        <p id="review-error" role="alert" className="text-sm text-red-600">
          {status.message}
        </p>
      )}
      <p role="status" className="text-sm text-green-700">
        {status.kind === "saved" ? "Saved at " + savedAt : dirty ? "Unsaved edits" : ""}
      </p>
      <p>{comments.length} line {comments.length === 1 ? "comment" : "comments"} · Submitting makes this feedback visible to the author.</p>

      <div className="flex gap-2">
        <button
          type="button"
          disabled={!canSave}
          onClick={() => send("DRAFT")}
          className="rounded border border-blue-600 px-4 py-2 text-blue-600 disabled:opacity-50"
        >
          {status.kind === "saving" ? "Saving..." : "Save draft"}
        </button>
        <button
          type="submit"
          disabled={!canAct}
          className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
        >
          {status.kind === "submitting" ? "Submitting..." : "Submit review"}
        </button>
      </div>
      <details className="review-options"><summary>Review options</summary><button type="button" disabled={busy} onClick={release}>Release review slot</button></details>
    </form>
  );
}
