"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { listCourses } from "@project/domain";

type Course = Awaited<ReturnType<typeof listCourses>>[number];

export function CourseManager({ courses, professor, rosters }: { courses: Course[]; professor: boolean; rosters: Record<string, { id: string; name: string }[]> }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function post(path: string, data: object) {
    setBusy(true);
    setMessage("");
    setFailed(true);
    try {
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const result = await response.json().catch(() => null);
      if (!response.ok) { setMessage(result?.error?.message ?? "Could not update your courses. Try again."); return false; }
      setFailed(false);
      setMessage(path.endsWith("/join") ? (result.alreadyJoined ? "You already belong to this course." : "Joined " + result.name + ".") : "Course updated.");
      router.refresh();
      return true;
    } catch {
      setMessage("Could not reach the server. Try again.");
      return false;
    } finally { setBusy(false); }
  }

  async function removeStudent(course: Course, student: { id: string; name: string }) {
    if (!window.confirm("Remove " + student.name + " from " + course.name + "? They will lose access to this course. Their saved work will be kept.")) return;
    setBusy(true);
    setMessage("");
    setFailed(true);
    try {
      const response = await fetch("/api/courses/" + encodeURIComponent(course.id) + "/students/" + encodeURIComponent(student.id), { method: "DELETE" });
      if (!response.ok) { setMessage("Could not remove this student. Refresh the roster and try again."); return; }
      setFailed(false);
      setMessage(student.name + " was removed from " + course.name + ".");
      router.refresh();
    } catch { setMessage("Could not reach the server. Refresh to check the roster."); }
    finally { setBusy(false); }
  }

  async function copyCode(code: string) {
    setFailed(false);
    try {
      await navigator.clipboard.writeText(code);
      setMessage("Join code copied.");
    } catch { setMessage("Select and copy the join code shown beside the course."); }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    if (await post("/api/courses", { name: form.get("name") })) formElement.reset();
  }

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    if (await post("/api/courses/join", { code: form.get("code") })) formElement.reset();
  }

  return (
    <section className="panel course-manager space-y-4">
      <div><h2 className="text-lg font-semibold">{professor ? "Manage courses" : "Join a course"}</h2><p className="text-sm text-neutral-600">{professor ? "Create a course and share its join code with students." : "Join your class with the code from your instructor."}</p></div>
      {professor ? (
        <form onSubmit={create} className="flex flex-wrap gap-2"><input required name="name" aria-label="Course name" maxLength={200} placeholder="Course name" className="min-w-0 flex-1 rounded border border-neutral-300 px-3 py-2" /><button disabled={busy} className="rounded bg-indigo-700 px-4 py-2 text-white disabled:opacity-50">Create course</button></form>
      ) : (
        <form onSubmit={join} className="flex flex-wrap gap-2"><input required name="code" aria-label="Join code" maxLength={32} placeholder="Join code" className="min-w-0 flex-1 rounded border border-neutral-300 px-3 py-2 uppercase" /><button disabled={busy} className="rounded bg-indigo-700 px-4 py-2 text-white disabled:opacity-50">Join course</button></form>
      )}
      {message && <p role={failed ? "alert" : "status"} className={failed ? "form-error" : "text-sm text-neutral-700"}>{message}</p>}
      {courses.length === 0 ? <p className="text-sm text-neutral-600">{professor ? "No courses yet. Create one to get a join code." : "You have not joined a course yet."}</p> : (
        <ul className="divide-y divide-neutral-200">{courses.map((course) => <li key={course.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-medium"><a className="underline" href={"/?course=" + encodeURIComponent(course.id) + "#assignments"}>{course.name}</a></p>{professor && <p className="text-xs text-neutral-600">Join code: <span className="font-mono font-semibold">{course.joinCode}</span> · {course.studentCount} students</p>}{professor && <details><summary>Class roster</summary>{rosters[course.id]?.length ? <ul>{rosters[course.id].map(s => <li key={s.id} className="flex items-center justify-between gap-3 py-1">{s.name}<button type="button" className="control" disabled={busy} aria-label={"Remove " + s.name + " from " + course.name} onClick={() => removeStudent(course,s)}>Remove</button></li>)}</ul> : <p>No enrolled students.</p>}</details>}</div>{professor && <div className="course-controls"><button type="button" onClick={() => void copyCode(course.joinCode!)}>Copy join code</button><button type="button" disabled={busy} onClick={() => window.confirm("Replace this join code? Students will need the new code to join.") && void post(`/api/courses/${course.id}/students/join-code/rotate`, {})} className="rounded border border-neutral-300 px-3 py-2 text-sm disabled:opacity-50">Replace code</button></div>}</li>)}</ul>
      )}
    </section>
  );
}
