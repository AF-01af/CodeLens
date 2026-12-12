import { expect, it } from "vitest";
process.env.PGLITE_DATA_DIR = "memory://";
delete process.env.DATABASE_URL;

it("keeps partial grades private and preserves the published snapshot across edits", async () => {
  const domain = await import("@project/domain");
  const { seedDemoData } = await import("../../apps/migrate/src/demo-data");
  await seedDemoData();
  const prof = "demo-user";
  const assignment = await domain.createAssignment(prof, {
    courseId: "demo-course", title: "Graded exercise", description: "Submit code.",
    dueDate: new Date(Date.now() + 86400000),
    rubric: [4,3,3].map((max,i) => ({ label: "Criterion " + i, description: "", max })),
  });
  const submission = await domain.createSubmission("student-a", assignment.id, { code: "pass" });
  const draft = { scores: [3,0,2], feedback: "Good coverage.", publish: false };
  await domain.saveGrade(prof, submission.id, { ...draft, scores: [3,null,2] });
  await expect(domain.saveGrade(prof, submission.id, { ...draft, scores: [3,null,2], publish: true })).rejects.toMatchObject({ code: "INVALID_SCORES" });
  await expect(domain.saveGrade(prof, submission.id, { ...draft, scores: [5,0,2] })).rejects.toMatchObject({ code: "INVALID_SCORES" });
  expect(await domain.getPublishedGrade("student-a", submission.id)).toBeNull();
  await domain.saveGrade(prof, submission.id, { ...draft, publish: true });
  await domain.saveGrade(prof, submission.id, { ...draft, scores: [4,0,2] });
  expect(await domain.getPublishedGrade("student-a", submission.id)).toMatchObject({ total: 5, scores: [3,0,2] });
  expect(await domain.getPublishedGrade("student-b", submission.id)).toBeNull();
  await domain.saveGrade(prof, submission.id, { ...draft, scores: [4,0,2], publish: true });
  expect(await domain.getPublishedGrade("student-a", submission.id)).toMatchObject({ total: 6 });
}, 30000);

it("grades an assignment without a rubric out of 10", async () => {
  const domain = await import("@project/domain");
  const assignment = await domain.createAssignment("demo-user", {
    courseId: "demo-course", title: "No rubric", description: "Submit code.",
    dueDate: new Date(Date.now() + 86400000),
  });
  expect(assignment.rubric).toMatchObject([{ label: "Overall", max: 10 }]);
  const submission = await domain.createSubmission("student-a", assignment.id, { code: "pass" });
  await domain.saveGrade("demo-user", submission.id, { scores: [8], feedback: "", publish: true });
  expect(await domain.getPublishedGrade("student-a", submission.id)).toMatchObject({ total: 8 });
}, 30000);
