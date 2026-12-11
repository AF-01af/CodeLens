import { beforeAll, describe, expect, it } from "vitest";

process.env.PGLITE_DATA_DIR = "memory://";
delete process.env.DATABASE_URL;

let db: typeof import("@project/db");
let domain: typeof import("@project/domain");
let seed: typeof import("../../apps/migrate/src/demo-data");
let auth: typeof import("../../packages/auth/src/password");
beforeAll(async () => {
  db = await import("@project/db");
  domain = await import("@project/domain");
  seed = await import("../../apps/migrate/src/demo-data");
  auth = await import("../../packages/auth/src/password");
}, 30_000);

describe("demo seed", () => {
  it("creates usable student logins, review candidates, submission practice and an overdue assignment without resetting existing work", async () => {
    await seed.seedDemoData();
    for (const username of ["prof", "student-a", "student-b"]) {
      const user = await db.prisma.user.findUniqueOrThrow({ where: { username } });
      expect(user.passwordHash).not.toBe("123");
      expect(auth.verifyPassword("123", user.passwordHash!)).toBe(true);
      expect(auth.verifyPassword("wrong", user.passwordHash!)).toBe(false);
    }
    const assignments = await domain.listAssignments("student-a");
    expect(assignments).toHaveLength(4);
    const overdue = assignments.find((a) => a.id === "demo-overdue-practice")!;
    expect(new Date(overdue.dueDate).getTime()).toBeLessThan(Date.now());
    await expect(domain.createSubmission("student-a", overdue.id, { code: "example" })).rejects.toMatchObject({ code: "ASSIGNMENT_CLOSED" });
    const assignmentId = "demo-review-practice";
    const forA = await domain.listReviewCandidates("student-a", assignmentId);
    const forB = await domain.listReviewCandidates("student-b", assignmentId);
    expect(forA).toHaveLength(1);
    expect(forB).toHaveLength(1);
    expect(forA[0].id).not.toBe(forB[0].id);
    const review = await domain.startReview("student-a", forA[0].id);
    await domain.updateReview("student-a", review.id, { content: "What happens for an empty list?", status: "DRAFT" });
    expect(await domain.getReviewHintCode("student-a", forA[0].id)).toMatchObject({ code: expect.stringContaining("function average") });
    await domain.createSubmission("student-a", "demo-submission-practice", { code: "my own work" });
    await seed.seedDemoData();
    expect(await db.prisma.user.count()).toBe(3);
    expect(await db.prisma.courseEnrollment.count()).toBe(2);
    expect(await db.prisma.assignment.count()).toBe(4);
    expect(await db.prisma.submission.count()).toBe(4);
    expect(await db.prisma.review.count()).toBe(1);
    expect(await domain.getReview("student-a", review.id)).toMatchObject({ content: "What happens for an empty list?", status: "DRAFT" });
    expect((await domain.listSubmissions("student-a", "demo-submission-practice"))[0].code).toBe("my own work");
  });

  it("reuses a separately registered demo username without deleting legacy accounts or their work", async () => {
    await db.prisma.user.update({ where: { id: "student-a" }, data: { username: null, passwordHash: null } });
    const registered = await db.prisma.user.create({ data: {
      username: "student-a", name: "Existing tester", email: "existing-tester@example.test", role: "STUDENT",
      passwordHash: auth.hashPassword("previous-password"),
    } });
    await seed.seedDemoData();
    const login = await db.prisma.user.findUniqueOrThrow({ where: { username: "student-a" } });
    expect(login.id).toBe(registered.id);
    expect(login.email).toBe("existing-tester@example.test");
    expect(auth.verifyPassword("123", login.passwordHash!)).toBe(true);
    expect(await domain.listAssignments(login.id)).toHaveLength(4);
    expect(await domain.listReviewCandidates(login.id, "demo-review-practice")).not.toHaveLength(0);
    expect((await domain.listSubmissions("student-a", "demo-submission-practice"))[0].code).toBe("my own work");
    expect(await db.prisma.review.count()).toBe(1);
    await seed.seedDemoData();
    expect(await db.prisma.user.count()).toBe(4);
    expect(await db.prisma.submission.count()).toBe(6);
  });
});
