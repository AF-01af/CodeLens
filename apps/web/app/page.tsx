import { sessionUserId } from "@project/auth";

import { redirect } from "next/navigation";
import {
  listFeedbackCoverage,
  getSubmissionDraft, getPublishedGrade,
  listAssignments,
  listCourses, listCourseStudents,
  listReviewCandidates,
  listMyReviews,
  listReviews,
  listSubmissions,
  requireViewer,
} from "@project/domain";
import { CreateAssignmentForm } from "@/components/DashboardActions";
import { AssignmentSection } from "@/components/AssignmentSection";
import { StudioShell } from "@/components/StudioShell";
import { FeedbackInbox } from "@/components/FeedbackInbox";
import { GradesList } from "@/components/GradesList";
import { CourseManager } from "@/components/CourseManager";

import { LensArtwork } from "@/components/LensArtwork";

export const metadata = { title: "Course workspace", robots: { index: false, follow: false } };

export const dynamic = "force-dynamic";

export default async function Home() {
  const userId = await sessionUserId();
  if (!userId) redirect("/login");
  const viewer = await requireViewer(userId);
  const [assignments, courses] = await Promise.all([listAssignments(userId), listCourses(userId)]);
  const professor = viewer.role === "PROFESSOR";

  const rosters = new Map(professor ? await Promise.all(courses.map(async c => [c.id, await listCourseStudents(userId,c.id)] as const)) : []);
  const content = await Promise.all(assignments.map(async (assignment) => {
    if (professor) {
      const submissions = await listFeedbackCoverage(userId, assignment.id);
      return { assignment, missingStudents: (rosters.get(assignment.courseId) ?? []).filter(s => !submissions.some(row => row.studentId === s.id)).map(s => s.name), draft: null, published: null, submissions, ownSubmission: null, receivedReviews: [], candidates: [], myReviews: [] };
    }

    const [ownSubmissions, candidates, myReviews, draft] = await Promise.all([
      listSubmissions(userId, assignment.id),
      listReviewCandidates(userId, assignment.id),
      listMyReviews(userId, assignment.id),
      getSubmissionDraft(userId, assignment.id),
    ]);
    const ownSubmission = ownSubmissions[0] ?? null;
    const receivedReviews = ownSubmission ? await listReviews(userId, ownSubmission.id) : [];
    const published = ownSubmission ? await getPublishedGrade(userId, ownSubmission.id) : null;
    return { assignment, missingStudents: [], published, draft, submissions: [], ownSubmission, receivedReviews, candidates, myReviews };
  }));

  const now = Date.now();
  const tasks = content.flatMap(row => {
    const { assignment } = row;
    if (professor) {
      const count = assignment.rubric.length ? row.submissions.filter(s => !s.published).length : 0;
      return count ? [{ assignment, action: count + " to grade", deadline: assignment.reviewDueDate }] : [];
    }
    if (!row.ownSubmission && Date.parse(assignment.dueDate) > now) return [{ assignment, action: row.draft ? "Continue submission" : "Start submission", deadline: assignment.dueDate }];
    if (Date.parse(assignment.reviewDueDate) <= now) return [];
    if (row.myReviews.some(r => r.status === "DRAFT")) return [{ assignment, action: "Resume review", deadline: assignment.reviewDueDate }];
    return row.candidates.length ? [{ assignment, action: "Choose a peer submission", deadline: assignment.reviewDueDate }] : [];
  }).sort((a,b) => Date.parse(a.deadline)-Date.parse(b.deadline));

  const totalFeedback = content.reduce((sum,row) => sum + row.receivedReviews.length, 0);
  const submitted = content.reduce((sum,row) => sum + row.submissions.length, 0);
  function taskLink(task: typeof tasks[number]) {
    const row = content.find(item => item.assignment.id === task.assignment.id);
    const review = row?.myReviews.find(item => item.status === "DRAFT");
    if (!professor && task.action === "Resume review" && review) return "/submissions/" + encodeURIComponent(review.submissionId) + "/review";
    return "/?assignment=" + encodeURIComponent(task.assignment.id) + "#assignments";
  }

  const nextTask = tasks[0];
  const stats = [
    { label: "Courses", value: courses.length, path: "courses" },
    { label: "Assignments", value: assignments.length, path: "assignments" },
    professor ? { label: "Submissions", value: submitted, path: "assignments" } : { label: "Reviews received", value: totalFeedback, path: "feedback" },
  ];
  return <StudioShell name={viewer.name} professor={professor}
    overview={<div className="overview-page">
      <header className="desk-hero">
        <div className="hero-copy">
          <h1>{professor ? "Teaching overview" : "Welcome back, " + viewer.name}</h1>
          <p>{nextTask ? nextTask.assignment.title : professor ? "Your courses and feedback coverage at a glance." : "Your coursework and peer reviews at a glance."}</p>
          {nextTask ? <a className="hero-action" href={taskLink(nextTask)}>{professor ? "Grade submissions" : nextTask.action} <span aria-hidden="true">→</span></a>
            : <a className="hero-action" href={courses.length ? "#assignments" : "#courses"}>{courses.length ? "Browse assignments" : professor ? "Create a course" : "Join a course"} →</a>}
        </div>
        <LensArtwork/>
      </header>
      <div key="stats" className="desk-stats">{stats.map(stat=><a key={stat.label} href={"#"+stat.path}><small>{stat.label}</small><strong>{stat.value}</strong><span aria-hidden="true">↗</span></a>)}</div>
      <div key="queues" className="desk-columns"><section key="tasks" className="panel desk-queue"><h2>{professor?"Needs grading":"Up next"}</h2>
        {tasks.length ? <ul>{tasks.slice(0,5).map(task=><li key={task.assignment.id}>
          <a href={taskLink(task)}>
            <div><small>{courses.find(course => course.id === task.assignment.courseId)?.name}</small><strong>{task.assignment.title}</strong><small>{task.action}</small></div><span aria-hidden="true">→</span>
          </a></li>)}</ul>:<p>{professor?"Nothing to grade.":"You have no open submission or review tasks."}</p>}
      </section><section key="courses" className="panel desk-courses"><h2 key="heading">Your courses</h2>{courses.slice(0,4).map(course=><a key={course.id} href={"/?course=" + encodeURIComponent(course.id) + "#assignments"}><span aria-hidden="true">⌑</span>{course.name}</a>)}
        {!courses.length && <a key="empty" href="#courses">{professor?"Create a course":"Join a course"} →</a>}</section></div>
    </div>}
    grades={<GradesList rows={content} courses={courses} professor={professor}/>}
    courses={<div className="workspace-tools"><CourseManager key="courses" courses={courses} professor={professor}/>
      {professor && courses.length>0 && <details key="creation" className="create-sheet"><summary>Create assignment</summary><CreateAssignmentForm courses={courses}/></details>}</div>}
    assignments={<AssignmentSection assignments={content} professor={professor} runnerAvailable={Boolean(process.env.JUDGE0_URL)} initialNow={Date.now()}/>}
    feedback={!professor && <FeedbackInbox groups={content.flatMap(row => row.receivedReviews.length && row.ownSubmission ? [{
      title: row.assignment.title, course: courses.find(c => c.id === row.assignment.courseId)?.name ?? "", code: row.ownSubmission.code, reviews: row.receivedReviews,
    }] : [])}/>}
  />;
}
