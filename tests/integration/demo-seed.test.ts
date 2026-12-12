import { expect, it } from "vitest";
process.env.PGLITE_DATA_DIR = "memory://";
delete process.env.DATABASE_URL;

it("shows distinct student and professor workflows and preserves progress on reseed", async () => {
  const { seedDemoData } = await import("../../apps/migrate/src/demo-data");
  const d = await import("@project/domain");
  const { prisma } = await import("@project/db");
  const { verifyPassword } = await import("../../packages/auth/src/password");
  await seedDemoData();
  for (const username of ["prof","student-a","student-b"]) {
    const u = await prisma.user.findUniqueOrThrow({ where: { username } });
    expect(verifyPassword("123", u.passwordHash!)).toBe(true);
    expect(await d.listCourses(u.id)).toHaveLength(2);
    expect(await d.listAssignments(u.id)).toHaveLength(5);
  }
  const a = "student-a", b = "student-b", prof = "demo-user";
  const avg = "demo-review-practice", stack = "demo-stack", cart = "demo-graded-practice";
  const [review] = await d.listMyReviews(a,avg);
  expect(review.status).toBe("DRAFT");
  expect(await d.getReviewHintCode(a, review.submissionId)).toMatchObject({ code: expect.stringContaining("average") });
  expect(await d.listReviews(b,review.submissionId)).toEqual([]);
  await d.updateReview(a,review.id,{ content: "What happens when the list is empty?", status: "SUBMITTED" });
  expect(await d.listReviews(b,review.submissionId)).toMatchObject([{ reviewerId: null }]);
  const revision = { code: "function average(ns) { return ns.length ? ns.reduce((s,n) => s+n,0)/ns.length : 0; }", note: "Handled the empty list.", previousVersion: 1 };
  expect(await d.reviseSubmission(b, review.submissionId, revision)).toEqual({ version: 2 });
  await expect(d.reviseSubmission(b,review.submissionId,revision)).rejects.toMatchObject({ code: "STALE_DRAFT" });
  await expect(d.listRevisions(a, review.submissionId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  const [graded] = await d.listSubmissions(a,cart);
  expect(await d.getPublishedGrade(a,graded.id)).toMatchObject({ total: 10 });
  expect(await d.listRevisions(prof,graded.id)).toMatchObject([{ version: 2 }]);
  const [waiting] = await d.listSubmissions(b,cart);
  expect(await d.getPublishedGrade(b,waiting.id)).toBeNull();
  expect(await d.listSubmissions(a,stack)).toHaveLength(0);
  expect(await d.listSubmissions("student-c",stack)).toHaveLength(1);
  const draft = await d.getSubmissionDraft(a,stack);
  expect(draft?.language).toBe("Python");
  const brackets = await d.createSubmission(a,stack,{ code:"def balanced(text): return True", revision: draft!.revision });
  expect(await d.assignPeerReviews(prof,stack)).toEqual({ created: 3, remaining: 0 });
  expect(await d.assignPeerReviews(prof,stack)).toEqual({ created: 0, remaining: 0 });
  await expect(d.assignPeerReviews(b,stack)).rejects.toMatchObject({ code: "FORBIDDEN_ROLE" });
  const [assigned] = await d.listMyReviews(b,stack);
  expect(assigned.submissionId).toBe(brackets.id);
  await d.releaseReview(prof, assigned.id, 0, "student-c");
  expect(await d.listMyReviews(b,stack)).toEqual([]);
  expect((await d.listMyReviews("student-c",stack)).some(r => r.submissionId === brackets.id)).toBe(true);
  const notices = await d.getNotifications(b);
  expect(notices.unread).toBeGreaterThan(0);
  await expect(d.readNotifications(a,notices.rows[0].id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await d.readNotifications(b);
  await expect(d.createSubmission(b,"demo-overdue-practice",{ code:"pass" })).rejects.toMatchObject({ code: "ASSIGNMENT_CLOSED" });
  const before = await prisma.review.count();
  await seedDemoData();
  for (const assignment of (await d.listAssignments(a)).filter(row => row.courseId === "demo-course")) {
    expect(assignment.description.match(/Example inputs and expected outputs/g)).toHaveLength(1);
    expect(assignment.description.match(/Input: .+\nExpected output: .+/g)).toHaveLength(2);
  }
  expect(await prisma.review.count()).toBe(before);
  expect(await prisma.submissionRevision.count()).toBe(2);
  expect(await d.getSubmissionDraft(a,stack)).toBeNull();
  expect(await d.listMyReviews(a,avg)).toMatchObject([{ status:"SUBMITTED" }]);
  expect((await d.getNotifications(b)).unread).toBe(0);
  const coverage = await d.listFeedbackCoverage(prof, avg);
  expect(coverage.map(r => r.reviews.length)).toEqual([1,1]);
  expect((await prisma.gradePublication.count())).toBe(1);
  expect(await d.listAssignments("student-c")).toHaveLength(1);
}, 30_000);

it("refuses to reset a separately registered account with a demo username", async () => {
  const { seedDemoData } = await import("../../apps/migrate/src/demo-data");
  const { prisma } = await import("@project/db");
  await prisma.user.update({ where: { id:"student-a" }, data:{ username:null } });
  const existing = await prisma.user.create({ data:{ username:"student-a", name:"Real student", role:"STUDENT", email:"real@example.test", passwordHash:"unchanged" } });
  await expect(seedDemoData()).rejects.toThrow("conflicts");
  expect((await prisma.user.findUniqueOrThrow({ where:{ id:existing.id } })).passwordHash).toBe("unchanged");
});
