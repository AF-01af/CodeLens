"use client";

import { useEffect, useRef, useState } from "react";

type Answer = { text: string; question: string; excerptOnly: boolean };

export function AiHintPanel({ submissionId }: { submissionId: string }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), [submissionId]);

  async function ask(mode: "hint" | "question") {
    if (active.current || (mode === "question" && !question.trim())) return;
    const controller = new AbortController();
    active.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 35_000);
    setBusy(true);
    setError("");
    setAnswer(null);
    const asked = mode === "question" ? question.trim() : "Find a possible issue";
    try {
      const response = await fetch(`/api/submissions/${submissionId}/hints`, {
        method: "POST", signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, question: mode === "question" ? question.trim() : "" }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error?.message ?? "Could not get an answer. Try again.");
        return;
      }
      if (response.headers.get("content-type")?.includes("text/plain") && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let text = "";
        try {
          while (true) {
            const chunk = await reader.read();
            if (chunk.done) break;
            text += decoder.decode(chunk.value, { stream: true });
            setAnswer({ text, question: asked, excerptOnly: response.headers.get("x-code-excerpt") === "true" });
          }
          if (!text.trim()) throw new Error("Empty answer");
        } finally { await reader.cancel().catch(() => {}); }
      } else {
        const result = await response.json();
        if (typeof result.hint !== "string" || !result.hint.trim()) throw new Error("Empty answer");
        setAnswer({ text: result.hint, question: asked, excerptOnly: result.excerptOnly === true });
      }
    } catch {
      setAnswer(null);
      setError("The answer was interrupted or the server could not be reached. Try again. Your review text is unaffected.");
    } finally {
      window.clearTimeout(timer);
      active.current = null;
      setBusy(false);
    }
  }

  return (
    <aside aria-labelledby="assistant-title" className="space-y-4 rounded-xl border border-violet-200 bg-violet-50 p-4">
      <div>
        <h3 id="assistant-title" className="font-semibold text-violet-950">Code review assistant</h3>
        <p className="mt-1 text-sm text-violet-900">Ask about syntax or code behavior, or get a nudge toward a possible issue. You write the review and decide which observations are useful.</p>
        <p className="mt-2 text-xs text-violet-800">Requesting help sends the first 24,000 characters of this code and your question to the configured AI service. Avoid personal details in your question. Answers can be incorrect; verify them against the code.</p>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); void ask("question"); }} className="space-y-3">
        <label className="grid gap-1 text-sm font-medium text-violet-950">Question about the code
          <textarea value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={500} rows={3} placeholder="What does this loop condition mean?" className="w-full rounded border border-violet-300 bg-white px-3 py-2" />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy || !question.trim()} className="rounded bg-violet-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">Explain code</button>
          <button type="button" disabled={busy} onClick={() => void ask("hint")} className="rounded border border-violet-400 bg-white px-4 py-2 text-sm font-medium text-violet-950 disabled:opacity-50">Find an issue — give me a hint</button>
        </div>
      </form>
      <p role="status" className="text-sm text-violet-900">{busy ? "The assistant is reading the code…" : ""}</p>
      {busy && !answer && <div aria-hidden="true" className="animate-pulse space-y-2 rounded bg-white p-3"><div className="h-3 w-3/4 rounded bg-violet-100" /><div className="h-3 w-full rounded bg-violet-100" /></div>}
      {error && <div role="alert" className="rounded border border-red-200 bg-white p-3 text-sm text-red-700">{error}</div>}
      {answer && <div aria-busy={busy} className="rounded border border-violet-200 bg-white p-3 text-sm text-neutral-800">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-violet-800">AI-generated {busy ? "answer (in progress)" : "answer"}</p>
        <p className="mb-2 font-medium">{answer.question}</p>
        <p className="whitespace-pre-wrap">{answer.text}</p>
        {answer.excerptOnly && <p className="mt-3 text-xs text-violet-800">Only the beginning of this submission was analyzed.</p>}
      </div>}
    </aside>
  );
}
