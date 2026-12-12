import { beforeAll, describe, expect, it } from "vitest";

// Real Postgres engine in-process (PGlite) with the real migrations applied.
process.env.PGLITE_DATA_DIR = "memory://";
delete process.env.DATABASE_URL;

type Domain = typeof import("../src/index");
let d: Domain;
let courseId: string;

const PROF = "prof";
const OTHER_PROF = "other-prof";
const A = "student-a";
const B = "student-b";
const C = "student-c";
const D = "student-d";
const E = "student-e";
const F = "student-f";

const future = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

async function expectError(promise: Promise<unknown>, status: number, code: string) {
  const err = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(err, `expected ${status} ${code}`).toBeDefined();
  expect(d.toApiError(err)).toMatchObject({ status, body: { error: { code } } });
}

async function newAssignment(dueDate = future()) {
  return d.createAssignment(PROF, {
    courseId,
    title: "Linked list",
    description: "Implement it.",
    dueDate,
  });
}

beforeAll(async () => {
  const { prisma } = await import("@project/db");
  d = await import("../src/index");
  await prisma.user.createMany({
    data: [
      { id: PROF, name: "Prof", email: "prof@test.dev", role: "PROFESSOR" },
      { id: OTHER_PROF, name: "Other", email: "other@test.dev", role: "PROFESSOR" },
      { id: A, name: "A", email: "a@test.dev", role: "STUDENT" },
      { id: B, name: "B", email: "b@test.dev", role: "STUDENT" },
      { id: C, name: "C", email: "c@test.dev", role: "STUDENT" },
      { id: D, name: "D", email: "d@test.dev", role: "STUDENT" },
      { id: E, name: "E", email: "e@test.dev", role: "STUDENT" },
    ],
  });
    
  const course = await d.createCourse(PROF, { name: "CISC 3115" });
  courseId = course.id;
  for (const id of [A, B, C, D, E]) {
    await d.joinCourse(id, d.JoinCourse.parse({ code: course.joinCode! }));
  }

}, 30_000);

describe("assignments", () => {
  it("a professor creates an assignment they own", async () => {
    const a = await newAssignment();
    expect(a.professorId).toBe(PROF);
    expect(await d.getAssignment(PROF, a.id)).toMatchObject({ id: a.id, title: "Linked list" });
  });

  it("a student cannot create an assignment", async () => {
    await expectError(
            d.createAssignment(A, { courseId, title: "x", description: "y", dueDate: future() }),
      403,
      "FORBIDDEN_ROLE",
    );
  });

  it("another professor's assignment is 404, not 403", async () => {
    const a = await newAssignment();
    await expectError(d.getAssignment(OTHER_PROF, a.id), 404, "NOT_FOUND");
  });

  it("an unknown identity is 401", async () => {
    await expectError(d.listAssignments("nobody"), 401, "UNAUTHENTICATED");
  });

  it("an invalid body is a 400 validation error", () => {
    const result = d.CreateAssignment.safeParse({ title: "", description: "d", dueDate: "soon" });
    expect(result.success).toBe(false);
    expect(d.toApiError(result.error)).toMatchObject({
      status: 400,
      body: { error: { code: "VALIDATION_ERROR" } },
    });
  });
});

describe("submissions", () => {
  it("a student submits once; a second submission is 409", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "class LinkedList {}" });
    expect(s).toMatchObject({ assignmentId: a.id, studentId: A, code: "class LinkedList {}" });
    await expectError(d.createSubmission(A, a.id, { code: "again" }), 409, "DUPLICATE_SUBMISSION");
  });

  it("submitting after the due date is 409", async () => {
    const a = await newAssignment(new Date(Date.now() - 60_000));
    await expectError(d.createSubmission(A, a.id, { code: "late" }), 409, "ASSIGNMENT_CLOSED");
  });

  it("a professor cannot submit", async () => {
    const a = await newAssignment();
    await expectError(d.createSubmission(PROF, a.id, { code: "x" }), 403, "FORBIDDEN_ROLE");
  });

  it("students only list their own submissions; the professor lists all", async () => {
    const a = await newAssignment();
    await d.createSubmission(A, a.id, { code: "a" });
    await d.createSubmission(B, a.id, { code: "b" });
    expect((await d.listSubmissions(A, a.id)).map((s) => s.studentId)).toEqual([A]);
    expect(await d.listSubmissions(PROF, a.id)).toHaveLength(2);
  });

  it("students see anonymous review candidates without source or author identity", async () => {
    const a = await newAssignment();
    const mine = await d.createSubmission(A, a.id, { code: "private A" });
    const peer = await d.createSubmission(B, a.id, { code: "private B" });

    expect(await d.listReviewCandidates(A, a.id)).toEqual([
      { id: peer.id, submittedAt: peer.submittedAt },
    ]);
    await expectError(d.listReviewCandidates(PROF, a.id), 403, "FORBIDDEN_ROLE");
    expect(mine.id).not.toBe(peer.id);
  });

  it("candidate lists stay inside the requested assignment", async () => {
    const first = await newAssignment();
    const second = await newAssignment();
    await d.createSubmission(A, first.id, { code: "first own" });
    await d.createSubmission(A, second.id, { code: "second own" });
    const firstPeer = await d.createSubmission(B, first.id, { code: "first" });
    const secondPeer = await d.createSubmission(B, second.id, { code: "second" });

    expect(await d.listReviewCandidates(A, first.id)).toEqual([
      { id: firstPeer.id, submittedAt: firstPeer.submittedAt },
    ]);
    expect(firstPeer.id).not.toBe(secondPeer.id);
  });

  it("a missing submission is 404", async () => {
    await expectError(d.getSubmission(PROF, "does-not-exist"), 404, "NOT_FOUND");
  });
});

describe("reviews", () => {
  it("exposes hint code only to the student with an active draft", async () => {
    const assignment = await newAssignment();
    const submission = await d.createSubmission(A, assignment.id, { code: "example" });
    await d.createSubmission(B, assignment.id, { code: "reviewer's submission" });
    const draft = await d.startReview(B, submission.id);

    await expectError(d.getReviewHintCode(A, submission.id), 404, "NOT_FOUND");
    expect(await d.getReviewHintCode(B, submission.id)).toEqual({
      code: "example",
      assignmentTitle: assignment.title,
    });

    await d.updateReview(B, draft.id, { content: "Check empty inputs.", status: "SUBMITTED" });
    await expectError(d.getReviewHintCode(B, submission.id), 404, "NOT_FOUND");
  });

  it("simultaneous review starts for the same student return one draft", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "class LinkedList {}" });
    await d.createSubmission(B, a.id, { code: "reviewer B" });

    const [first, second] = await Promise.all([
      d.startReview(B, s.id),
      d.startReview(B, s.id),
    ]);

    expect(first).toMatchObject({ submissionId: s.id, reviewerId: B, status: "DRAFT" });
    expect(second).toMatchObject({ id: first.id, submissionId: s.id, status: "DRAFT" });
    expect(await d.listMyReviews(B, a.id)).toHaveLength(1);
  });

  it("limits reviewers per submission and hides full submissions from candidates", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "class LinkedList {}" });
    await Promise.all([B, C, D, E].map((id) => d.createSubmission(id, a.id, { code: id })));

    const attempts = await Promise.all(
      [B, C, D, E].map(async (reviewerId) => ({
        reviewerId,
        result: await d.startReview(reviewerId, s.id).then(
          (review) => ({ review }),
          (error: unknown) => ({ error }),
        ),
      })),
    );
    const accepted = attempts.filter((attempt) => "review" in attempt.result);
    const rejected = attempts.filter((attempt) => "error" in attempt.result);
    expect(accepted).toHaveLength(3);
    expect(rejected).toHaveLength(1);
    await expectError(Promise.reject(rejected[0].result.error), 409, "REVIEW_LIMIT_REACHED");
    const { prisma } = await import("@project/db");
    expect(await prisma.reviewPairing.count({ where: { submissionId: s.id } })).toBe(3);

    expect(await d.listReviewCandidates(rejected[0].reviewerId, a.id)).not.toContainEqual(
      expect.objectContaining({ id: s.id }),
    );
    await expectError(
      d.createReview(rejected[0].reviewerId, s.id, { content: "One more review", status: "SUBMITTED" }),
      409,
      "REVIEW_LIMIT_REACHED",
    );
  });

  it("blocks starting or creating reviews after the assignment deadline", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "class LinkedList {}" });
    await d.createSubmission(B, a.id, { code: "reviewer B" });
    const draft = await d.createReview(B, s.id, { content: "A draft before the deadline", status: "DRAFT" });
    const { prisma } = await import("@project/db");
    await prisma.assignment.update({ where: { id: a.id }, data: { dueDate: new Date(Date.now() - 60_000) , reviewDueDate: new Date(Date.now() - 60_000) } });

    expect(await d.listReviewCandidates(B, a.id)).toEqual([]);
    await expectError(d.startReview(B, s.id), 409, "ASSIGNMENT_CLOSED");
    await expectError(
      d.createReview(B, s.id, { content: "Late review", status: "SUBMITTED" }),
      409,
      "ASSIGNMENT_CLOSED",
    );
    await expectError(
      d.updateReview(B, draft.id, { content: "Late draft update", status: "SUBMITTED" }),
      409,
      "ASSIGNMENT_CLOSED",
    );
  });

  it("only assignment participants can list or start peer reviews", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "class LinkedList {}" });

    expect(await d.listReviewCandidates(B, a.id)).toEqual([]);
    await expectError(d.startReview(B, s.id), 404, "NOT_FOUND");
    await expectError(
      d.createReview(B, s.id, { content: "Not enrolled", status: "SUBMITTED" }),
      404,
      "NOT_FOUND",
    );
  });

  it("starting a peer review unlocks code and creates a resumable draft", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "class LinkedList {}" });
    await d.createSubmission(B, a.id, { code: "reviewer B" });

    await expectError(d.getSubmission(B, s.id), 404, "NOT_FOUND");
    const draft = await d.startReview(B, s.id);
    expect(draft).toMatchObject({ submissionId: s.id, reviewerId: B, content: "", status: "DRAFT" });
    expect(await d.getSubmission(B, s.id)).toMatchObject({ id: s.id, code: "class LinkedList {}" });
    expect(await d.startReview(B, s.id)).toMatchObject({ id: draft.id, status: "DRAFT" });
    expect(await d.listMyReviews(B, a.id)).toMatchObject([
      { id: draft.id, submissionId: s.id, status: "DRAFT" },
    ]);

    const submitted = await d.updateReview(B, draft.id, {
      content: "Check how next is handled when the list is empty.",
      status: "SUBMITTED",
    });
    expect(submitted.status).toBe("SUBMITTED");
    await expectError(d.startReview(B, s.id), 409, "REVIEW_ALREADY_SUBMITTED");
  });

  it("full flow: B reviews A's submission, anonymously to A", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "class LinkedList {}" });
    await d.createSubmission(B, a.id, { code: "reviewer B" });

    await expectError(d.getSubmission(B, s.id), 404, "NOT_FOUND");

    const r = await d.createReview(B, s.id, { content: "Null head not handled.", status: "SUBMITTED" });
    expect(r).toMatchObject({ submissionId: s.id, reviewerId: B, status: "SUBMITTED" });
    expect(r.submittedAt).not.toBeNull();

    expect(await d.getSubmission(B, s.id)).toMatchObject({ id: s.id });

    const forAuthor = await d.listReviews(A, s.id);
    expect(forAuthor).toHaveLength(1);
    expect(forAuthor[0].reviewerId).toBeNull();

    const forProfessor = await d.listReviews(PROF, s.id);
    expect(forProfessor[0].reviewerId).toBe(B);

    expect(await d.getReview(A, r.id)).toMatchObject({ id: r.id, reviewerId: null });
    await expectError(d.getReview(OTHER_PROF, r.id), 404, "NOT_FOUND");
  });

  it("a student cannot review their own submission", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "x" });
    await expectError(
      d.createReview(A, s.id, { content: "Looks great!", status: "SUBMITTED" }),
      403,
      "SELF_REVIEW_NOT_ALLOWED",
    );
  });

  it("reviewing the same submission twice is 409", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "x" });
    await d.createSubmission(B, a.id, { code: "reviewer B" });
    await d.createReview(B, s.id, { content: "First", status: "DRAFT" });
    await expectError(
      d.createReview(B, s.id, { content: "Second", status: "SUBMITTED" }),
      409,
      "DUPLICATE_REVIEW",
    );
  });

  it("updates a review draft's content without submitting it", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "x" });
    await d.createSubmission(B, a.id, { code: "reviewer B" });
    const draft = await d.createReview(B, s.id, { content: "First draft", status: "DRAFT" });

    const updated = await d.updateReview(B, draft.id, { content: "Updated draft" });

    expect(updated).toMatchObject({
      id: draft.id,
      content: "Updated draft",
      status: "DRAFT",
      submittedAt: null,
    });
  });

  it("submits an existing draft and updates its submission time", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "x" });
    await d.createSubmission(B, a.id, { code: "reviewer B" });
    const draft = await d.createReview(B, s.id, { content: "First draft", status: "DRAFT" });

    const submitted = await d.updateReview(B, draft.id, {
      content: "Final review",
      status: "SUBMITTED",
    });

    expect(submitted).toMatchObject({
      id: draft.id,
      content: "Final review",
      status: "SUBMITTED",
    });
    expect(submitted.submittedAt).not.toBeNull();
    expect(Date.parse(submitted.submittedAt!)).toBeGreaterThanOrEqual(Date.parse(draft.createdAt));
  });

  it("returns 404 for missing reviews and reviews owned by another student", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "x" });
    await d.createSubmission(B, a.id, { code: "reviewer B" });
    const draft = await d.createReview(B, s.id, { content: "First draft", status: "DRAFT" });

    await expectError(d.updateReview(B, "does-not-exist", { content: "Updated" }), 404, "NOT_FOUND");
    await expectError(d.updateReview(A, draft.id, { content: "Updated" }), 404, "NOT_FOUND");
    await expectError(d.updateReview(PROF, draft.id, { content: "Updated" }), 403, "FORBIDDEN_ROLE");
  });

  it("rejects empty PATCH bodies and prevents changing a submitted review", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "x" });
    await d.createSubmission(B, a.id, { code: "reviewer B" });
    const submitted = await d.createReview(B, s.id, { content: "Final", status: "SUBMITTED" });

    expect(d.PatchReview.safeParse({}).success).toBe(false);
    await expectError(
      d.updateReview(B, submitted.id, { content: "Changed" }),
      409,
      "REVIEW_ALREADY_SUBMITTED",
    );
  });

  it("a professor cannot write a peer review", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "x" });
    await expectError(
      d.createReview(PROF, s.id, { content: "x", status: "SUBMITTED" }),
      403,
      "FORBIDDEN_ROLE",
    );
  });

  it("a draft is visible only to its reviewer", async () => {
  const a = await newAssignment();
  const s = await d.createSubmission(A, a.id, { code: "x" });
  await d.createSubmission(B, a.id, { code: "reviewer B" });
  const draft = await d.createReview(B, s.id, { content: "Work in progress", status: "DRAFT" });

  expect(await d.listReviews(B, s.id)).toHaveLength(1);
  expect(await d.listReviews(A, s.id)).toHaveLength(0);
  expect(await d.listReviews(PROF, s.id)).toHaveLength(0);

  expect(await d.getReview(B, draft.id)).toMatchObject({ id: draft.id, status: "DRAFT" });
  await expectError(d.getReview(A, draft.id), 404, "NOT_FOUND");
  await expectError(d.getReview(PROF, draft.id), 404, "NOT_FOUND");
  
});

describe("courses and enrollment", () => {
  it("a professor creates a course with a join code; students never see codes", async () => {
    const c = await d.createCourse(PROF, { name: "CISC 4900" });
    expect(c.joinCode).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/);
    const studentView = await d.listCourses(A);
    expect(studentView.length).toBeGreaterThan(0);
    expect(studentView.every((x) => x.joinCode === null)).toBe(true);
  });

  it("a student cannot create a course and a professor cannot join one", async () => {
    await expectError(d.createCourse(A, { name: "x" }), 403, "FORBIDDEN_ROLE");
    await expectError(d.joinCourse(PROF, d.JoinCourse.parse({ code: "ABCDEFGH" })), 403, "FORBIDDEN_ROLE");
  });

  it("joining is idempotent and ignores case and spaces", async () => {
    const { prisma } = await import("@project/db");
    await prisma.user.create({ data: { id: F, name: "F", email: "f@test.dev", role: "STUDENT" } });
    const c = await d.createCourse(PROF, { name: "Joinable" });
    const input = d.JoinCourse.parse({ code: ` ${c.joinCode!.toLowerCase()} ` });
    await d.joinCourse(F, input);
    await d.joinCourse(F, input);
    expect(await prisma.courseEnrollment.count({ where: { courseId: c.id, studentId: F } })).toBe(1);
  });

  it("a wrong code is 404 INVALID_JOIN_CODE", async () => {
    await expectError(
      d.joinCourse(A, d.JoinCourse.parse({ code: "ZZZZZZZZ" })),
      404,
      "INVALID_JOIN_CODE",
    );
  });

  it("rotating the code invalidates the old one", async () => {
    const c = await d.createCourse(PROF, { name: "Rotate" });
    const rotated = await d.rotateJoinCode(PROF, c.id);
    expect(rotated.joinCode).not.toBe(c.joinCode);
    await expectError(
      d.joinCourse(A, d.JoinCourse.parse({ code: c.joinCode! })),
      404,
      "INVALID_JOIN_CODE",
    );
    await expectError(d.rotateJoinCode(OTHER_PROF, c.id), 404, "NOT_FOUND");
  });

  it("only the owning professor lists a course's students", async () => {
    const students = await d.listCourseStudents(PROF, courseId);
    expect(students.map((s) => s.id)).toEqual(expect.arrayContaining([A, B]));
    await expectError(d.listCourseStudents(OTHER_PROF, courseId), 404, "NOT_FOUND");
    await expectError(d.listCourseStudents(A, courseId), 403, "FORBIDDEN_ROLE");
  });
});

describe("course scoping", () => {
  it("students only see assignments from courses they joined", async () => {
    const other = await d.createCourse(OTHER_PROF, { name: "Elsewhere" });
    const hidden = await d.createAssignment(OTHER_PROF, {
      courseId: other.id,
      title: "Hidden",
      description: "x",
      dueDate: future(),
    });
    await expectError(d.getAssignment(A, hidden.id), 404, "NOT_FOUND");
    expect((await d.listAssignments(A)).map((x) => x.id)).not.toContain(hidden.id);

    await d.joinCourse(A, d.JoinCourse.parse({ code: other.joinCode! }));
    expect(await d.getAssignment(A, hidden.id)).toMatchObject({ id: hidden.id, courseId: other.id });
  });

  it("a professor cannot create an assignment in someone else's course", async () => {
    const other = await d.createCourse(OTHER_PROF, { name: "Not yours" });
    await expectError(
      d.createAssignment(PROF, {
        courseId: other.id,
        title: "x",
        description: "y",
        dueDate: future(),
      }),
      404,
      "NOT_FOUND",
    );
  });
});

describe("review deadline", () => {
  it("reviews stay open after submissions close", async () => {
    const a = await newAssignment();
    const s = await d.createSubmission(A, a.id, { code: "x" });
    await d.createSubmission(B, a.id, { code: "y" });
    const { prisma } = await import("@project/db");
    await prisma.assignment.update({
      where: { id: a.id },
      data: { dueDate: new Date(Date.now() - 60_000) },
    });

    await expectError(d.createSubmission(C, a.id, { code: "late" }), 409, "ASSIGNMENT_CLOSED");
    expect(await d.startReview(B, s.id)).toMatchObject({ status: "DRAFT" });
  });

  it("reviewDueDate must be after dueDate", () => {
    const result = d.CreateAssignment.safeParse({
      courseId: "c",
      title: "t",
      description: "d",
      dueDate: "2030-01-02",
      reviewDueDate: "2030-01-01",
    });
    expect(result.success).toBe(false);
  });

  it("candidates are listed least-reviewed first", async () => {
    const a = await newAssignment();
    await d.createSubmission(A, a.id, { code: "a" });
    const b = await d.createSubmission(B, a.id, { code: "b" });
    const c = await d.createSubmission(C, a.id, { code: "c" });
    const dd = await d.createSubmission(D, a.id, { code: "d" });
    await d.startReview(C, b.id);

    const ids = (await d.listReviewCandidates(A, a.id)).map((x) => x.id);
    expect(ids).toHaveLength(3);
    expect(ids[ids.length - 1]).toBe(b.id);
    expect(ids).toEqual(expect.arrayContaining([c.id, dd.id]));
  });
});
});

describe("AI assistant access", () => {
  it("only exposes code to an enrolled reviewer with an open draft", async () => {
    const assignment = await newAssignment();
    const submission = await d.createSubmission(A, assignment.id, { code: "const secretCode = 1;" });
    await d.createSubmission(B, assignment.id, { code: "const other = 2;" });
    await expectError(d.getReviewHintCode(B, submission.id), 404, "NOT_FOUND");
    const draft = await d.startReview(B, submission.id);
    expect(await d.getReviewHintCode(B, submission.id)).toMatchObject({ code: "const secretCode = 1;" });
    await expectError(d.getReviewHintCode(A, submission.id), 404, "NOT_FOUND");
    await expectError(d.getReviewHintCode(C, submission.id), 404, "NOT_FOUND");
    await expectError(d.getReviewHintCode(PROF, submission.id), 403, "FORBIDDEN_ROLE");
    await d.updateReview(B, draft.id, { content: "Consider empty input", status: "SUBMITTED" });
    await expectError(d.getReviewHintCode(B, submission.id), 404, "NOT_FOUND");
  });

  it("blocks AI assistance after the review deadline", async () => {
    const assignment = await newAssignment();
    const submission = await d.createSubmission(A, assignment.id, { code: "example" });
    await d.createSubmission(B, assignment.id, { code: "reviewer code" });
    await d.startReview(B, submission.id);
    const { prisma } = await import("@project/db");
    await prisma.assignment.update({ where: { id: assignment.id }, data: { reviewDueDate: new Date(Date.now() - 1000) } });
    await expectError(d.getReviewHintCode(B, submission.id), 409, "ASSIGNMENT_CLOSED");
  });
});
