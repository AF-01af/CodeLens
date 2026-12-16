import type { listCourses } from "@project/domain";
import type { ComponentProps } from "react";
import type { AssignmentBrowser } from "./AssignmentBrowser";

type Rows = ComponentProps<typeof AssignmentBrowser>["assignments"];
type Courses = Awaited<ReturnType<typeof listCourses>>;

export function GradesList({ rows, courses, professor }: { rows: Rows; courses: Courses; professor: boolean }) {
  if (!rows.length) return <p className="panel">{courses.length ? "Nothing to show yet. Grades appear here once a course has assignments."
    : <>{professor ? "Create a course to start grading. " : "Join a course to see your grades. "}<a className="underline" href="#courses">{professor ? "Create a course" : "Join a course"} →</a></>}</p>;
  return <div className="space-y-4">{rows.map(({ assignment, submissions, ownSubmission, published }) => {
    const max = assignment.rubric.reduce((sum, c) => sum + c.max, 0);
    const link = "/?assignment=" + encodeURIComponent(assignment.id) + "#assignments";
    return <section className="panel space-y-2" key={assignment.id}>
      <small>{courses.find(c => c.id === assignment.courseId)?.name}</small>
      <h2 className="text-lg font-semibold"><a href={link}>{assignment.title}</a></h2>
      {!max ? <p>No rubric, so this assignment is not graded.</p>
        : professor ? (submissions.length ? <ul className="divide-y divide-neutral-200">{submissions.map(row =>
            <li className="flex justify-between gap-3 py-2" key={row.id}><span>{row.displayName}</span>
              <span>{row.published ? "Published" : row.grade ? "Private draft" : "Not graded"}</span></li>)}</ul>
            : <p>No submissions yet.</p>)
        : <p>{published ? published.total + " / " + published.rubric.reduce((sum, c) => sum + c.max, 0)
            : ownSubmission ? "Not graded yet" : "Not submitted"}</p>}
    </section>;
  })}</div>;
}
