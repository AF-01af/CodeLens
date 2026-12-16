"use client";

import { useEffect, useState } from "react";
import type {
  listFeedbackCoverage,
  listAssignments,
  listMyReviews,
  listReviewCandidates,
  listReviews,
  listSubmissions,
} from "@project/domain";
import { Participation } from "./Participation";
import { RevisionHistory } from "./RevisionHistory";
import { ProfessorSubmission } from "./ProfessorSubmission";
import { LineNotes } from "./LineNotes";
import { CodeViewer } from "@/components/CodeViewer";
import {
  StartReviewButton,
  SubmissionForm,
} from "@/components/DashboardActions";

type Review = Awaited<ReturnType<typeof listReviews>>[number];
type Submission = Awaited<ReturnType<typeof listSubmissions>>[number];

type AssignmentData = {
  missingStudents: string[];
  published: Awaited<ReturnType<typeof import("@project/domain").getPublishedGrade>>;
  draft: Awaited<ReturnType<typeof import("@project/domain").getSubmissionDraft>>;
  assignment: Awaited<ReturnType<typeof listAssignments>>[number];
  submissions: Awaited<ReturnType<typeof listFeedbackCoverage>>;
  ownSubmission: Submission | null;
  receivedReviews: Review[];
  candidates: Awaited<ReturnType<typeof listReviewCandidates>>;
  myReviews: Awaited<ReturnType<typeof listMyReviews>>;
};

export function AssignmentBrowser({
  assignments,
  professor,
  hasCourses,
  initialNow, runnerAvailable,
}: {
  assignments: AssignmentData[];
  professor: boolean;
  hasCourses: boolean;
  initialNow: number; runnerAvailable: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(
    null,
  );
  const [now, setNow] = useState(initialNow);
  const [timeZone, setTimeZone] = useState("UTC");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [courseId, setCourseId] = useState("");

  useEffect(() => {
    function restore() {
      const params = new URLSearchParams(window.location.search);
      setSelectedId(params.get("assignment"));
      setCourseId(params.get("course") ?? "");
      setSearch(params.get("q") ?? ""); setFilter(params.get("filter") ?? "all");
    }
    restore(); window.addEventListener("popstate", restore);
    setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => { window.clearInterval(timer); window.removeEventListener("popstate", restore); };
  }, [assignments]);

  function setParam(key: string, value: string, push = false) {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(key,value); else url.searchParams.delete(key);
    if (push) window.history.pushState(null,"",url); else window.history.replaceState(null,"",url);
  }
  const [limit, setLimit] = useState(25);
  const inCourse = courseId ? assignments.filter(({ assignment }) => assignment.courseId === courseId) : assignments;
  const selected = inCourse.find(({ assignment }) => assignment.id === selectedId);
  const showList = !selected;
  const overdue = (dueDate: string) => new Date(dueDate).getTime() <= now;
  const filtered = inCourse.filter(({ assignment, ownSubmission }) => {
    const matches = `${assignment.title} ${assignment.description}`.toLowerCase().includes(search.trim().toLowerCase());
    if (filter === "open") return matches && !overdue(assignment.dueDate);
    if (filter === "submitted") return matches && !!ownSubmission;
    if (filter === "closed") return matches && overdue(assignment.dueDate);
    return matches;
  });
  const dateFormat = new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone,
  });
  const deadlineFormat = new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "numeric", timeZoneName: "short", timeZone,
  });

  return (
    <section className="assignment-layout single">
      {showList && <aside className="assignment-list h-fit md:sticky md:top-4">
                <div id="assignment-choices" className="picker-open">
        <h2 className="text-lg font-semibold">
          {professor ? "Your assignments" : "Course assignments"}
        </h2>

        {courseId && <button type="button" className="mt-2 text-sm underline" onClick={() => { setCourseId(""); setParam("course",""); }}>Showing one course. Show all</button>}
        {assignments.length > 0 && <div className="assignment-filters">
          <label htmlFor="assignment-search">Find an assignment</label>
          <input id="assignment-search" value={search} onChange={(event) => { setSearch(event.target.value); setParam("q",event.target.value); }} placeholder="Search assignments" />
          <label htmlFor="assignment-filter">Show</label>
          <select id="assignment-filter" value={filter} onChange={(event) => { setFilter(event.target.value); setParam("filter",event.target.value); }}>
            <option value="all">All assignments</option><option value="open">Open for submissions</option>
            {!professor && <option value="submitted">Submitted</option>}<option value="closed">Submissions closed</option>
          </select>
        </div>}
        {assignments.length === 0 ? (
          <p className="mt-4 rounded bg-neutral-50 p-3 text-sm text-neutral-600">
            {!hasCourses
              ? professor ? "Assignments belong to a course, so create one first. " : "Join a course to see its assignments. "
              : professor ? "You haven’t posted an assignment yet. " : "There are no assignments yet. Check back after your instructor posts one."}
            {(professor || !hasCourses) && <a className="underline" href="#courses">{hasCourses ? "Create an assignment" : professor ? "Create a course" : "Join a course"} →</a>}
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {filtered.map(({ assignment, draft, ownSubmission, receivedReviews, candidates, myReviews, submissions }) => {
              const isSelected = selectedId === assignment.id;
              const submissionClosed = overdue(assignment.dueDate);
              const reviewClosed = overdue(assignment.reviewDueDate);
              return (
                <li key={assignment.id}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => { if (selectedId !== assignment.id && document.querySelector('form[data-unsaved="true"]') && !window.confirm("Leave this assignment and discard unsaved edits?")) return; setParam("assignment",assignment.id,true); setSelectedId(assignment.id); setLimit(25); }}
                    className={`w-full rounded-md border px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 ${
                      isSelected
                        ? "border-indigo-500 bg-indigo-50"
                        : "border-neutral-200 hover:bg-neutral-50"
                    }`}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-medium text-neutral-900">{assignment.title}</span>
                      <span aria-hidden="true" className="text-neutral-500">›</span>
                    </span>
                    <span className={`mt-1 block text-xs ${isSelected ? "text-indigo-800" : "text-slate-600"}`}>
                      {reviewClosed ? "Reviews closed" : submissionClosed ? "Review period" : `Submissions due ${dateFormat.format(new Date(assignment.dueDate))}`}
                    </span>
                    <small>{professor ? (assignment.rubric.length ? submissions.filter(row => !row.published).length : 0) + " to grade" :
                      !reviewClosed && myReviews.some(r => r.status === "DRAFT") ? "Resume review" : !ownSubmission && !submissionClosed ? (draft ? "Continue saved submission" : "Start submission") : candidates.length && myReviews.filter(r => r.status === "SUBMITTED").length < assignment.requiredReviews ? "Choose a peer submission" : ownSubmission ? "View submitted work" : "Submissions closed"}
                      {receivedReviews.some(r => !r.readAt) && " · New feedback"}</small>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {assignments.length > 0 && filtered.length === 0 && <p className="mt-4 text-sm text-neutral-600">No assignments match these filters. <button onClick={() => { setFilter("all"); setSearch(""); setParam("q",""); setParam("filter",""); }}>Clear filters</button></p>}
        </div>
      </aside>}

      {selected && <div aria-live="polite" className="min-w-0">
        <button type="button" className="mb-3 text-sm underline" onClick={() => { if (document.querySelector('form[data-unsaved="true"]') && !window.confirm("Leave this assignment and discard unsaved edits?")) return; setParam("assignment","",true); setSelectedId(null); }}>← Assignments</button>
        {selected ? (
          <article className="panel space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-2xl font-semibold tracking-tight">{selected.assignment.title}</h3>
                <p className="mt-1 whitespace-pre-wrap text-sm text-neutral-700">
                  {selected.assignment.description}
                </p>
              </div>
              {professor ? <p className="text-sm text-neutral-600">Due {deadlineFormat.format(new Date(selected.assignment.dueDate))} · Reviews due {deadlineFormat.format(new Date(selected.assignment.reviewDueDate))} · {selected.submissions.length} of {selected.submissions.length + selected.missingStudents.length} submitted</p> : <dl className="deadline-grid">
                {([
                  ["Submissions due", selected.assignment.dueDate],
                  ["Peer reviews due", selected.assignment.reviewDueDate],
                ] as const).map(([label, date]) => (
                  <div key={label}>
                    <dt>{label}{overdue(date) && <span>Past due</span>}</dt>
                    <dd><time dateTime={date}>{deadlineFormat.format(new Date(date))}</time></dd>
                  </div>
                ))}
              </dl>}
            </div>

            {professor ? (
              <div className="border-t border-neutral-200 pt-4">
                <Participation key={selected.assignment.id} assignmentId={selected.assignment.id} submissions={selected.submissions} missing={selected.missingStudents} required={selected.assignment.requiredReviews} closed={overdue(selected.assignment.reviewDueDate)}/>
                <h4 className="font-medium mt-5">Inspect and grade submissions</h4>
                {selected.submissions.length + selected.missingStudents.length === 0 && <p className="mt-2 text-sm text-neutral-600">No students enrolled yet.</p>}
                <div className="mt-3 space-y-3">
                  {selected.submissions.slice(0,limit).map((submission) => (
                    <ProfessorSubmission key={submission.id} row={submission} rubric={selected.assignment.rubric}/>
                  ))}
                  {selected.submissions.length > limit && <button onClick={() => setLimit(limit+25)}>Show more submissions</button>}
                  {selected.missingStudents.map((name,i) => <p key={i} className="submission-row flex justify-between gap-2"><strong>{name}</strong><span className="text-sm text-neutral-600">{overdue(selected.assignment.dueDate) ? "Missing" : "Not submitted yet"}</span></p>)}
                </div>
              </div>
            ) : (
              <div className="space-y-5 border-t border-neutral-200 pt-4">
                <section>
                  {selected.published && <section className="panel"><h4>Published instructor grade · {selected.published.total} points</h4>
                    <p>{deadlineFormat.format(new Date(selected.published.publishedAt))}</p>
                    {selected.published.rubric.map((c,i) => <p key={i}>{c.label}: {selected.published!.scores[i]} / {c.max}</p>)}
                    <p>{selected.published.feedback}</p></section>}
                  <h4 className="font-medium">Your submission</h4>
                  {selected.ownSubmission ? (
                    <div className="mt-2 space-y-2">
                      <p className="text-sm text-green-700">
                        Submitted {deadlineFormat.format(new Date(selected.ownSubmission.submittedAt))} {selected.ownSubmission.language} · {selected.receivedReviews.length > 0 ? "peer feedback received" : "waiting for peer feedback"}
                      </p>
                      <details className="text-sm">
                        <summary className="cursor-pointer">View your submitted code</summary>
                        <div className="mt-2">
                          <CodeViewer code={selected.ownSubmission.code} label="Your submitted code" />
                        </div>
                      </details>
                      <RevisionHistory key={selected.ownSubmission.id} id={selected.ownSubmission.id} original={selected.ownSubmission.code} canRevise={!!selected.receivedReviews.length && !selected.published && !overdue(selected.assignment.reviewDueDate)}/>
                      {selected.receivedReviews.length > 0 && (
                        <div className="mt-3 space-y-2">
                          <h5 className="text-sm font-medium">Anonymous peer feedback</h5>
                          {selected.receivedReviews.map((review) => (
                            <blockquote key={review.id} className="rounded bg-indigo-50 p-3 text-sm text-neutral-800">
                              {review.content}
                              <LineNotes notes={review.comments} code={selected.ownSubmission!.code} />
                            </blockquote>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <SubmissionForm
                      key={selected.assignment.id}
                      runnerAvailable={runnerAvailable}
                      initialDraft={selected.draft}
                      assignmentId={selected.assignment.id}
                      dueDate={selected.assignment.dueDate}
                      overdue={overdue(selected.assignment.dueDate)}
                    />
                  )}
                </section>

                <section>
                  <h4 className="font-medium">Your peer reviews</h4><p>{selected.myReviews.filter(r => r.status === "SUBMITTED").length} of {selected.assignment.requiredReviews} required reviews completed</p>
                  {selected.myReviews.length === 0 ? (
                    <p className="mt-2 text-sm text-neutral-600">You have not started a review for this assignment.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-neutral-200">
                      {selected.myReviews.map((review) => (
                        <li key={review.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                          <span className="text-sm text-neutral-700">
                            Anonymous submission · {review.status === "DRAFT" ? "Draft" : "Submitted"}
                          </span>
                          <a className="rounded border border-neutral-300 px-3 py-2 text-sm underline" href={`/submissions/${review.submissionId}/review`}>
                            {review.status === "DRAFT" ? "Resume review" : "View review"}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section>
                  <h4 className="font-medium">Review a classmate</h4>
                  {overdue(selected.assignment.reviewDueDate) ? (
                    <p className="mt-2 text-sm text-neutral-600">The peer review deadline has passed.</p>
                  ) : selected.candidates.length === 0 ? (
                    <p className="mt-2 text-sm text-neutral-600">{selected.ownSubmission ? "No more peer submissions are available to start. Check back for new submissions." : "Submit your own code to see eligible peer submissions."}</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-neutral-200">
                      {selected.candidates.map((candidate) => (
                        <li key={candidate.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                          <span className="text-sm text-neutral-700">
                            Anonymous submission · received {dateFormat.format(new Date(candidate.submittedAt))}
                          </span>
                          <StartReviewButton submissionId={candidate.id} />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            )}
          </article>
        ) : (
          <div className="rounded-lg border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-600">
            Assignments will appear here when they are available.
          </div>
        )}
      </div>}
    </section>
  );
}
