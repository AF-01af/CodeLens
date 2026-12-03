import { currentUserId } from "@project/auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  listAssignments,
  listCourses,
  listReviewCandidates,
  listMyReviews,
  listReviews,
  listSubmissions,
  requireViewer,
} from "@project/domain";
import { CreateAssignmentForm } from "@/components/DashboardActions";
import { AssignmentBrowser } from "@/components/AssignmentBrowser";
import { LogoutButton } from "@/components/AuthForm";
import { CourseManager } from "@/components/CourseManager";

export const dynamic = "force-dynamic";

export default async function Home() {
  const cookieStore = await cookies();
  if (!cookieStore.has("codelens-user-id")) redirect("/login");
  const userId = await currentUserId();
  const viewer = await requireViewer(userId);
  const assignments = await listAssignments(userId);
  const courses = await listCourses(userId);
  const professor = viewer.role === "PROFESSOR";

  const content = await Promise.all(assignments.map(async (assignment) => {
    if (professor) {
      const submissions = await listSubmissions(userId, assignment.id);
      const withReviews = await Promise.all(submissions.map(async (submission) => ({
        ...submission,
        reviews: await listReviews(userId, submission.id),
      })));
      return { assignment, submissions: withReviews, ownSubmission: null, receivedReviews: [], candidates: [], myReviews: [] };
    }

    const [ownSubmissions, candidates, myReviews] = await Promise.all([
      listSubmissions(userId, assignment.id),
      listReviewCandidates(userId, assignment.id),
      listMyReviews(userId, assignment.id),
    ]);
    const ownSubmission = ownSubmissions[0] ?? null;
    const receivedReviews = ownSubmission ? await listReviews(userId, ownSubmission.id) : [];
    return { assignment, submissions: [], ownSubmission, receivedReviews, candidates, myReviews };
  }));

  return (
    <main className="workspace">
      <header className="workspace-nav">
        <a href="/" className="brand"><span aria-hidden="true">&lt;/&gt;</span> CodeLens</a>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <span className="text-sm text-slate-600">{viewer.name} · {professor ? "Professor" : "Student"}</span>
          <LogoutButton />
        </div>
      </header>

      <div className="workspace-content">
        <div className="workspace-heading">
          <h1>Course workspace</h1>
          <p>{professor ? "Manage courses, assignments, and peer feedback." : "Find assignments, submit code, and review your classmates’ work."}</p>
        </div>
        <div className="workspace-tools">
          <CourseManager courses={courses} professor={professor} />
          {professor && courses.length > 0 && <CreateAssignmentForm courses={courses} />}
        </div>
        <AssignmentBrowser assignments={content} professor={professor} initialNow={Date.now()} />
      </div>
    </main>
  );
}
