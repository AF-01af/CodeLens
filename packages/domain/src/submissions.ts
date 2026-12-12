import { prisma } from "@project/db";
import { DomainError, notFound } from "./errors";
import { findVisibleAssignment } from "./assignments";
import type { CreateSubmissionInput, SaveDraftInput } from "./schemas";
import { MAX_REVIEWERS_PER_SUBMISSION } from "./review-policy";
import { requireRole, requireViewer, type Viewer } from "./users";

type SubmissionRow = {
  id: string;
  assignmentId: string;
  userId: string;
  codeFileContent: string;
  language: string | null;
  submittedAt: Date;
};

const toSubmission = (s: SubmissionRow) => ({
  id: s.id,
  assignmentId: s.assignmentId,
  studentId: s.userId,
  code: s.codeFileContent,
  language: s.language,
  submittedAt: s.submittedAt.toISOString(),
});

// A submission is visible to its author, the assignment's professor,
// and any student paired to review it. Everyone else gets 404.
export async function findVisibleSubmission(viewer: Viewer, id: string) {
  const submission = await prisma.submission.findFirst({
    where: {
      id,
      ...(viewer.role === "STUDENT" ? { assignment: { course: { enrollments: { some: { studentId: viewer.id } } } } } : {}),
      OR: [
        { userId: viewer.id },
        { assignment: { professorId: viewer.id } },
        { pairings: { some: { reviewerId: viewer.id } } },
      ],
    },
    include: { assignment: { select: { professorId: true } } },
  });
  if (!submission) throw notFound("Submission");
  return submission;
}

export async function createSubmission(
  userId: string,
  assignmentId: string,
  input: CreateSubmissionInput,
) {
  return writeStudentWork(userId, assignmentId, input, true);
}

export async function getSubmissionDraft(userId: string, assignmentId: string) {
  const viewer = await requireViewer(userId);
  requireRole(viewer, "STUDENT");
  await findVisibleAssignment(viewer, assignmentId);
  const draft = await prisma.submissionDraft.findUnique({ where: { assignmentId_userId: { assignmentId, userId } } });
  return draft && { code: draft.code, language: draft.language, revision: draft.revision, updatedAt: draft.updatedAt.toISOString() };
}

export async function saveSubmissionDraft(userId: string, assignmentId: string, input: SaveDraftInput) {
  return writeStudentWork(userId, assignmentId, input, false);
}

async function writeStudentWork(userId: string, assignmentId: string, input: CreateSubmissionInput, finalize: true): Promise<ReturnType<typeof toSubmission>>;
async function writeStudentWork(userId: string, assignmentId: string, input: CreateSubmissionInput, finalize: false): Promise<{revision: number; updatedAt: string}>;
async function writeStudentWork(userId: string, assignmentId: string, input: CreateSubmissionInput, finalize: boolean) {
  const viewer = await requireViewer(userId);
  requireRole(viewer, "STUDENT");
  await findVisibleAssignment(viewer, assignmentId);
  const key = { assignmentId_userId: { assignmentId, userId } };
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const assignment = await tx.assignment.findUniqueOrThrow({ where: { id: assignmentId } });
    if (assignment.dueDate.getTime() <= Date.now()) throw new DomainError(409, "ASSIGNMENT_CLOSED", "Submissions are closed");
    if (await tx.submission.findUnique({ where: key })) throw new DomainError(409, "DUPLICATE_SUBMISSION", "You already submitted this assignment");
    const draft = await tx.submissionDraft.findUnique({ where: key });
    if ((input.revision ?? 0) !== (draft?.revision ?? 0)) throw new DomainError(409, "STALE_DRAFT", "Another session saved newer work. Copy your edits before reloading.");
    if (finalize) {
      const submission = await tx.submission.create({ data: { assignmentId, userId, codeFileContent: input.code, language: input.language } });
      await tx.submissionDraft.deleteMany({ where: { assignmentId, userId } });
      return toSubmission(submission);
    }
    const data = { code: input.code, language: input.language!, revision: (draft?.revision ?? 0) + 1 };
    const saved = await tx.submissionDraft.upsert({ where: key, create: { ...data, assignmentId, userId }, update: data });
    return { revision: saved.revision, updatedAt: saved.updatedAt.toISOString() };
  });
}

// The professor sees every submission for their assignment; a student sees only their own.
export async function listSubmissions(userId: string, assignmentId: string) {
  const viewer = await requireViewer(userId);
  await findVisibleAssignment(viewer, assignmentId);
  const rows = await prisma.submission.findMany({
    where: { assignmentId, ...(viewer.role === "STUDENT" ? { userId: viewer.id } : {}) },
    orderBy: { submittedAt: "asc" },
  });
  return rows.map(toSubmission);
}

// Coverage counts finalized feedback per submission. Draft text stays private.
export async function listFeedbackCoverage(userId: string, assignmentId: string) {
  const viewer = await requireViewer(userId);
  requireRole(viewer, "PROFESSOR");
  const assignment = await findVisibleAssignment(viewer, assignmentId);
  const rows = await prisma.submission.findMany({
    where: { assignmentId, assignment: { professorId: viewer.id }, user: { enrollments: { some: { courseId: assignment.courseId } } } },
    select: {
      id: true, userId: true, submittedAt: true,
      grade: { select: { scores: true, feedback: true, _count: { select: { publications: true } } } },
      user: { select: { name: true, username: true, reviewsGiven: { where: { assignmentId }, select: { review: { select: { status: true, updatedAt: true } } } } } },
      _count: { select: { pairings: { where: { review: { status: "DRAFT" } } } } },
      pairings: {
        select: { reviewerId: true, review: { select: { id: true, status: true, revision: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { submittedAt: "asc" },
  });
  return rows.map(row => ({
    id: row.id, studentId: row.userId, submittedAt: row.submittedAt.toISOString(), published: Boolean(row.grade?._count.publications),
    grade: row.grade && { scores: row.grade.scores as (number|null)[], feedback: row.grade.feedback },
    outgoingDrafts: row.user.reviewsGiven.filter(p => p.review?.status === "DRAFT").length,
    outgoingFinal: row.user.reviewsGiven.filter(p => p.review?.status === "SUBMITTED").length,
    lastActivity: new Date(Math.max(row.submittedAt.getTime(), ...row.user.reviewsGiven.map(p => p.review?.updatedAt.getTime() ?? 0))).toISOString(),
    studentName: row.user.username ?? row.user.name, displayName: row.user.name,
    inProgress: row._count.pairings,
    reviewerIds: row.pairings.map(p => p.reviewerId),
    pendingReviews: row.pairings.flatMap(p => p.review?.status === "DRAFT" ? [{ id: p.review.id, revision: p.review.revision, reviewerId: p.reviewerId }] : []),
    reviews: row.pairings.flatMap(pair => pair.review?.status === "SUBMITTED" ? [{ id: pair.review.id }] : []),
  }));
}

// Students can discover anonymous submissions they have not reviewed yet.
// The author identity and source stay hidden until a review pairing is created.
export async function listReviewCandidates(userId: string, assignmentId: string) {
  const viewer = await requireViewer(userId);
  requireRole(viewer, "STUDENT");
  const assignment = await findVisibleAssignment(viewer, assignmentId);
  const ownSubmission = await prisma.submission.findUnique({
    where: { assignmentId_userId: { assignmentId, userId: viewer.id } },
    select: { id: true },
  });
  if (!ownSubmission) return [];
  if (assignment.reviewDueDate.getTime() <= Date.now()) return [];

  const rows = await prisma.submission.findMany({
    where: {
      assignmentId,
      userId: { not: viewer.id }, user: { enrollments: { some: { courseId: assignment.courseId } } },
      pairings: { none: { reviewerId: viewer.id } },
    },
    select: { id: true, submittedAt: true, pairings: { where: { review: { status: "SUBMITTED" } }, select: { id: true } }, _count: { select: { pairings: true } } },
    orderBy: { submittedAt: "asc" },
  });
  
    // Least-reviewed first so coverage evens out; oldest first breaks ties.
  return rows
    .filter((row) => row._count.pairings < MAX_REVIEWERS_PER_SUBMISSION)
    .sort(
      (a, b) =>
        a.pairings.length - b.pairings.length || a._count.pairings - b._count.pairings || a.submittedAt.getTime() - b.submittedAt.getTime() || a.id.localeCompare(b.id),
    )
    .map((row) => ({ id: row.id, submittedAt: row.submittedAt.toISOString() }));
}

export async function getSubmission(userId: string, id: string) {
  const viewer = await requireViewer(userId);
  const row = await findVisibleSubmission(viewer, id);
  return { ...toSubmission(row), studentId: row.userId === userId || viewer.role === "PROFESSOR" ? row.userId : null };
}
