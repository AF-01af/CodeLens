import { AuthenticationError, currentUserId } from "@project/auth";
import { redirect } from "next/navigation";
import { DomainError, getAssignment, getSubmission, listReviews } from "@project/domain";
import { ReviewWorkspace } from "@/components/ReviewWorkspace";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { AiHintPanel } from "@/components/AiHintPanel";

export const metadata = { title: "Peer review", robots: { index: false, follow: false } };

export const dynamic = "force-dynamic";

export default async function ReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const userId = await currentUserId().catch((error) => {
    if (error instanceof AuthenticationError) redirect("/login?next=" + encodeURIComponent("/submissions/" + id + "/review"));
    throw error;
  });

  let initialReview: {
    id: string;
    revision: number; comments: import("@project/domain").LineNote[];
    content: string;
    status: "DRAFT" | "SUBMITTED";
  } | null = null;
  let code: string | null = null;
  let assignment: Awaited<ReturnType<typeof getAssignment>> | null = null;
  let loadError: string | null = null;

  try {
    const submission = await getSubmission(userId, id);
    code = submission.code;
    assignment = await getAssignment(userId, submission.assignmentId);
    const reviews = await listReviews(userId, id);
    // match on reviewerId so an author never sees someone else's review text
    const mine = reviews.find((r) => r.reviewerId === userId);
    if (mine) {
      initialReview = {
        id: mine.id, revision: mine.revision, comments: mine.comments,
        content: mine.content,
        status: mine.status as "DRAFT" | "SUBMITTED",
      };
    }
  } catch (err) {
    loadError =
      err instanceof DomainError && err.status === 404
        ? "This review is unavailable. It may have been removed or is not assigned to your account."
        : "Couldn't load the submission. Refresh to try again.";
  }

  return (
    <main className="workspace-content review-desk space-y-6">
      <header className="review-masthead">
        <div className="masthead-row"><a href={assignment ? "/?assignment=" + encodeURIComponent(assignment.id) + "#assignments" : "/#assignments"} className="text-sm text-indigo-700 underline">
          ← Assignments
        </a><ThemeSwitcher/></div>
        <h1 className="desk-title">{assignment?.title ?? "Review submission"}</h1>
        {assignment && (
          <p className="mt-1 text-sm text-neutral-600">Anonymous peer review · Due <time dateTime={assignment.reviewDueDate}>{new Date(assignment.reviewDueDate).toUTCString()}</time></p>
        )}
      </header>
      {loadError ? (
        <p role="alert" className="text-red-600">
          {loadError}
        </p>
      ) : (
        <ReviewWorkspace code={code ?? ""} review={initialReview}
          guidance={assignment?.rubric.map((c,i) => <p key={i}>{c.label} ({c.max} points): {c.description}</p>)}
          hints={initialReview?.status === "DRAFT" && <AiHintPanel submissionId={id} />}/>
      )}
    </main>
  );
}
