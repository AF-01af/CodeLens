"use client";
import { useState } from "react";
import type { ReactNode } from "react";
import { CodeViewer } from "./CodeViewer";
import { ReviewForm } from "./ReviewForm";
import type { SavedReview } from "./ReviewForm";

export function ReviewWorkspace({ code, review, guidance, hints }: { code: string; review: SavedReview | null; guidance: ReactNode; hints: ReactNode }) {
  const [panel,setPanel] = useState<"code"|"review">("code");
  const [anchor,setAnchor] = useState<{line:number}|null>(null);
  return <>
    <nav aria-label="Review workspace" className="flex gap-3 lg:hidden">
      <button aria-pressed={panel === "code"} onClick={() => setPanel("code")}>Code</button>
      <button aria-pressed={panel === "review"} onClick={() => setPanel("review")}>Review</button>
    </nav>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <section className={(panel === "code" ? "" : "hidden lg:block ")+"panel min-w-0 space-y-3"}>
        <h2>Submitted code</h2>
        <CodeViewer code={code} label="Read-only source" numbered onLine={review?.status === "DRAFT" ? line => { setAnchor({line}); setPanel("review"); } : undefined}/>
        {hints}
      </section>
      <section className={(panel === "review" ? "" : "hidden lg:block ")+"panel min-w-0 space-y-3"}>
        <h2>Your review</h2>{guidance}
        {review ? <ReviewForm initialReview={review} code={code} anchor={anchor}/> : <p>Start a review from the assignment dashboard.</p>}
      </section>
    </div>
  </>;
}
