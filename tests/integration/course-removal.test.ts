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
  await d.joinCourse(a,{code:"DEMO2026"});
  expect((await d.getSubmission(a,work.id)).code).toBe(work.code);
},30000);
