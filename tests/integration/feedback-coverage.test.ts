import { expect, it } from "vitest";

process.env.PGLITE_DATA_DIR = "memory://";
delete process.env.DATABASE_URL;

it("keeps drafts private and tracks both students through a complete exchange", async () => {
  const { seedDemoData } = await import("../../apps/migrate/src/demo-data");
  const domain = await import("@project/domain");
  await seedDemoData();
  const assignment = "demo-submission-practice";
  const students = ["student-a", "student-b"];
  const coverage = () => domain.listFeedbackCoverage("demo-user", assignment);
  const missing = async () => (await coverage()).filter(row => !row.reviews.length).map(row => row.studentName);
  for (const student of students) {
    const code = "# " + student + "\ndef count(words):\n    return len(words)";
    const input = { language: "Python" as const, code, revision: 0 };
    expect(await domain.getSubmissionDraft(student, assignment)).toBeNull();
    const saved = await domain.saveSubmissionDraft(student, assignment, input);
    expect(await domain.getSubmissionDraft(student, assignment)).toMatchObject({ code, language: "Python", revision: 1 });
    await expect(domain.saveSubmissionDraft(student, assignment, input)).rejects.toMatchObject({ code: "STALE_DRAFT" });
    expect(await domain.listSubmissions(student, assignment)).toEqual([]);
    await domain.createSubmission(student, assignment, { ...input, revision: saved.revision });
    expect(await domain.getSubmissionDraft(student, assignment)).toBeNull();
  }
  expect(await missing()).toEqual(expect.arrayContaining(students));
  for (const [index, reviewer] of students.entries()) {
    const author = students[1 - index];
    const [candidate] = await domain.listReviewCandidates(reviewer, assignment);
    const abandoned = await domain.startReview(reviewer, candidate.id);
    await expect(domain.releaseReview(reviewer, abandoned.id, abandoned.revision, author)).rejects.toMatchObject({ code: "FORBIDDEN_ROLE" });
    await expect(domain.releaseReview("demo-user", abandoned.id, abandoned.revision, author)).rejects.toMatchObject({ code: "INELIGIBLE_REVIEWER" });
    await domain.releaseReview("demo-user", abandoned.id, abandoned.revision);
    expect(await domain.listReviewCandidates(reviewer, assignment)).toMatchObject([{ id: candidate.id }]);
    const draft = await domain.startReview(reviewer, candidate.id);
    const content = "How does count handle a missing words argument?";
    const comments = [{ startLine: 2, endLine: 3, body: "What if words is None?" }];
    await expect(domain.updateReview(reviewer, draft.id, { content, comments: [{ ...comments[0], endLine: 4 }] })).rejects.toMatchObject({ code: "INVALID_LINES" });
    await domain.updateReview(reviewer, draft.id, { content, comments, revision: 0, status: "DRAFT" });
    await expect(domain.updateReview(reviewer, draft.id, { content, comments: [], revision: 0 })).rejects.toMatchObject({ code: "STALE_DRAFT" });
    const [resume] = await domain.listMyReviews(reviewer, assignment);
    expect(await domain.getReview(reviewer, resume.id)).toMatchObject({ content, comments, status: "DRAFT" });
    expect(await domain.listReviews(author, candidate.id)).toEqual([]);
    expect((await coverage()).find(row => row.studentName === author)).toMatchObject({ inProgress: 1, reviews: [] });
    await domain.updateReview(reviewer, resume.id, { content, status: "SUBMITTED" });
    expect(await domain.listReviews(author, candidate.id)).toMatchObject([{ content, comments, reviewerId: null }]);
    await expect(domain.markFeedbackRead(reviewer, draft.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await domain.markFeedbackRead(author, draft.id);
    const [opened] = await domain.listReviews(author, candidate.id);
    expect(opened.readAt).toEqual(expect.any(String));
    await domain.markFeedbackRead(author, draft.id);
    expect((await domain.listReviews(author, candidate.id))[0].readAt).toBe(opened.readAt);
    expect(await missing()).toEqual(index === 0 ? [reviewer] : []);
  }
}, 30000);
