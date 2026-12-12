import { expect, it } from "vitest";
process.env.PGLITE_DATA_DIR = "memory://";
delete process.env.DATABASE_URL;

it("restricts removal to the course owner and preserves work across re-enrollment", async () => {
  const { seedDemoData } = await import("../../apps/migrate/src/demo-data");
  const d = await import("@project/domain");
  const { prisma } = await import("@project/db");
  await seedDemoData();
  const a = "student-a", course = "demo-course";
  const [work] = await d.listSubmissions(a,"demo-review-practice");
  const [review] = await d.listMyReviews(a,"demo-review-practice");
  const other = await prisma.user.create({ data: { name:"Other professor", email:"other@example.test", role:"PROFESSOR" } });
  await expect(d.removeCourseStudent(other.id,course,a)).rejects.toMatchObject({status:404});
  await expect(d.removeCourseStudent("student-b",course,a)).rejects.toMatchObject({status:403});
  await d.removeCourseStudent("demo-user",course,a);
  expect(await d.listCourses(a)).toHaveLength(1);
  expect((await d.listCourseStudents("demo-user",course)).map(s => s.id)).not.toContain(a);
  await expect(d.getSubmission(a,work.id)).rejects.toMatchObject({status:404});
  await expect(d.getReview(a,review.id)).rejects.toMatchObject({status:404});
  await expect(d.updateReview(a,review.id,{content:"Changed"})).rejects.toMatchObject({status:404});
  expect(await prisma.reviewPairing.count({ where: { reviewerId: a, assignment: { courseId: course }, review: { status: "DRAFT" } } })).toBe(0);
  expect(await prisma.releasedReview.findUnique({ where: { id: review.id } })).not.toBeNull();
  await d.joinCourse(a,{code:"DEMO2026"});
  expect((await d.getSubmission(a,work.id)).code).toBe(work.code);
},30000);

it("does not assign a second review when the first target was removed", async () => {
  const d = await import("@project/domain");
  const { prisma } = await import("@project/db");
  const s = "demo-stack", prof = "demo-user";
  const draft = await d.getSubmissionDraft("student-a", s);
  await d.createSubmission("student-a", s, { code: "pass", revision: draft!.revision });
  await d.assignPeerReviews(prof, s);
  await d.removeCourseStudent(prof, "demo-structures", "student-b");
  await d.assignPeerReviews(prof, s);
  for (const reviewerId of ["student-a", "student-c"])
    expect(await prisma.reviewPairing.count({ where: { assignmentId: s, reviewerId } })).toBe(1);
}, 30000);
