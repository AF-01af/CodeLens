import { expect, it } from "vitest";
process.env.PGLITE_DATA_DIR = "memory://";
delete process.env.DATABASE_URL;

async function register(username: string, extra: object) {
  const { POST } = await import("../../apps/web/app/api/auth/register/route");
  const { prisma } = await import("@project/db");
  const response = await POST(new Request("http://localhost", { method: "POST",
    body: JSON.stringify({ username, password: "12345678", name: "Test Person", email: username + "@example.test", ...extra }) }));
  return { status: response.status, user: await prisma.user.findUnique({ where: { username } }) };
}

it("creates the account type chosen at sign-up", async () => {
  const instructor = await register("new-instructor", { accountType: "instructor" });
  expect([instructor.status, instructor.user?.role]).toEqual([200, "PROFESSOR"]);
  const student = await register("new-student", { accountType: "student" });
  expect([student.status, student.user?.role]).toEqual([200, "STUDENT"]);
  const unspecified = await register("no-type", { role: "PROFESSOR" });
  expect([unspecified.status, unspecified.user?.role]).toEqual([200, "STUDENT"]);
  const unknown = await register("unknown-type", { accountType: "PROFESSOR" });
  expect([unknown.status, unknown.user]).toEqual([400, null]);
}, 30000);

// Anyone can sign up as an instructor, so ownership is what protects a class.
it("gives a new instructor no access to someone else's course", async () => {
  const { prisma } = await import("@project/db");
  const domain = await import("@project/domain");
  const owner = (await register("owner", { accountType: "instructor" })).user!;
  const stranger = (await register("stranger", { accountType: "instructor" })).user!;
  const student = (await register("enrolled", { accountType: "student" })).user!;
  const course = await domain.createCourse(owner.id, { name: "Private course" });
  await domain.joinCourse(student.id, { code: course.joinCode! });
  const assignment = await prisma.assignment.create({ data: { courseId: course.id, professorId: owner.id, title: "Private", description: "x",
    rubric: [{ label: "Works", description: "It runs", max: 5 }], dueDate: new Date(Date.now() + 1e7), reviewDueDate: new Date(Date.now() + 2e7) } });
  const submission = await prisma.submission.create({ data: { assignmentId: assignment.id, userId: student.id, codeFileContent: "secret", language: "Python" } });

  expect(await domain.listCourses(stranger.id)).toEqual([]);
  expect(await domain.listAssignments(stranger.id)).toEqual([]);
  for (const attempt of [
    () => domain.listCourseStudents(stranger.id, course.id),
    () => domain.getAssignment(stranger.id, assignment.id),
    () => domain.listSubmissions(stranger.id, assignment.id),
    () => domain.getSubmission(stranger.id, submission.id),
    () => domain.saveGrade(stranger.id, submission.id, { scores: [5], feedback: "", publish: true }),
  ]) await expect(attempt()).rejects.toMatchObject({ status: 404 });
  expect((await domain.getSubmission(owner.id, submission.id)).code).toBe("secret");
}, 30000);
