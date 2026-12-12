import { prisma } from "@project/db";
import { DomainError, notFound } from "./errors";
import type { CreateReviewInput, PatchReviewInput } from "./schemas";
import { findVisibleAssignment } from "./assignments";
import { findVisibleSubmission } from "./submissions";
import { MAX_REVIEWERS_PER_SUBMISSION } from "./review-policy";
import { requireRole, requireViewer, type Viewer } from "./users";

type ReviewWithPairing = {
  id: string;
  readAt: Date | null;
  revision: number;
  comments: { startLine: number; endLine: number; body: string }[];
  content: string;
  status: string;
  submittedAt: Date;
  createdAt: Date;
  pairing: { submissionId: string; reviewerId: string; submission: { userId: string } };
};

// Peer review is anonymous: the author of the submission never sees who reviewed it.
const toReview = (viewer: Viewer, r: ReviewWithPairing) => ({
  id: r.id,
  submissionId: r.pairing.submissionId,
  reviewerId: r.pairing.submission.userId === viewer.id ? null : r.pairing.reviewerId,
  readAt: r.readAt?.toISOString() ?? null,
  revision: r.revision, comments: r.comments,
  content: r.content,
  status: r.status,
  submittedAt: r.status === "SUBMITTED" ? r.submittedAt.toISOString() : null,
  createdAt: r.createdAt.toISOString(),
});

const withPairing = {
  comments: { select: { startLine: true, endLine: true, body: true }, orderBy: { startLine: "asc" } },
  pairing: {
    select: { submissionId: true, reviewerId: true, submission: { select: { userId: true } } },
  },
} as const;

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function alreadySubmitted(): DomainError {
  return new DomainError(409, "REVIEW_ALREADY_SUBMITTED", "You already submitted this review");
}

function reviewerLimitReached(): DomainError {
  return new DomainError(409, "REVIEW_LIMIT_REACHED", "This submission already has the maximum number of reviewers");
}

async function getReviewableSubmission(viewer: Viewer, submissionId: string) {
  const submission = await prisma.submission.findUnique({ where: { id: submissionId } });
  if (!submission) throw notFound("Submission");

  // Check course membership before revealing eligibility.
  const assignment = await findVisibleAssignment(viewer, submission.assignmentId);
  if (submission.userId === viewer.id) {
    throw new DomainError(403, "SELF_REVIEW_NOT_ALLOWED", "You cannot review your own submission");
  }
  const reviewerSubmission = await prisma.submission.findUnique({
    where: { assignmentId_userId: { assignmentId: submission.assignmentId, userId: viewer.id } },
    select: { id: true },
  });
  if (!reviewerSubmission) throw notFound("Submission");
  if (assignment.reviewDueDate.getTime() <= Date.now()) {
    throw new DomainError(409, "ASSIGNMENT_CLOSED", "The review deadline for this assignment has passed");
  }

  return { ...submission, reviewDueDate: assignment.reviewDueDate };
}

// No automatic pairing yet: students choose from eligible candidates. Locking
// the submission row serializes claims so the reviewer cap and idempotent
// start behavior hold even when requests arrive at the same time.
export async function createReview(userId: string, submissionId: string, input: CreateReviewInput) {
  const viewer = await requireViewer(userId);
  requireRole(viewer, "STUDENT");
  const submission = await getReviewableSubmission(viewer, submissionId);

  try {
    const review = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Submission" WHERE "id" = ${submissionId} FOR UPDATE`;

      if (submission.reviewDueDate.getTime() <= Date.now()) throw new DomainError(409, "ASSIGNMENT_CLOSED", "The review deadline has passed");
      const existing = await tx.reviewPairing.findUnique({
        where: { submissionId_reviewerId: { submissionId, reviewerId: viewer.id } },
      });
      if (existing) {
        throw new DomainError(409, "DUPLICATE_REVIEW", "You already reviewed this submission");
      }

      const reviewerCount = await tx.reviewPairing.count({ where: { submissionId } });
      if (reviewerCount >= MAX_REVIEWERS_PER_SUBMISSION) throw reviewerLimitReached();

      const pairing = await tx.reviewPairing.create({
        data: { assignmentId: submission.assignmentId, submissionId, reviewerId: viewer.id },
      });
      if (input.status === "SUBMITTED") await tx.notification.create({ data: { userId: submission.userId, assignmentId: submission.assignmentId, message: "New peer feedback" } });
      return tx.review.create({
        data: { pairingId: pairing.id, content: input.content, status: input.status },
        include: withPairing,
      });
    });
    return toReview(viewer, review);
  } catch (error) {
    // A second concurrent createReview may observe the unique index before its
    // preflight query. Keep the public duplicate-review response stable.
    if (isUniqueConstraintError(error)) {
      throw new DomainError(409, "DUPLICATE_REVIEW", "You already reviewed this submission");
    }
    throw error;
  }
}

// Claim a submission by creating an empty draft pairing before revealing code.
// A retry returns the existing draft, while a completed review remains locked.
export async function startReview(userId: string, submissionId: string) {
  const viewer = await requireViewer(userId);
  requireRole(viewer, "STUDENT");
  const submission = await getReviewableSubmission(viewer, submissionId);

  try {
    const review = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Submission" WHERE "id" = ${submissionId} FOR UPDATE`;

      if (submission.reviewDueDate.getTime() <= Date.now()) throw new DomainError(409, "ASSIGNMENT_CLOSED", "The review deadline has passed");
      const existing = await tx.reviewPairing.findUnique({
        where: { submissionId_reviewerId: { submissionId, reviewerId: viewer.id } },
        include: { review: { include: withPairing } },
      });
      if (existing?.review) {
        if (existing.review.status === "SUBMITTED") throw alreadySubmitted();
        return existing.review;
      }

      // A legacy/incomplete pairing already reserves one reviewer slot.
      if (!existing) {
        const reviewerCount = await tx.reviewPairing.count({ where: { submissionId } });
        if (reviewerCount >= MAX_REVIEWERS_PER_SUBMISSION) throw reviewerLimitReached();
      }

      const pairing = existing ?? await tx.reviewPairing.create({
        data: { assignmentId: submission.assignmentId, submissionId, reviewerId: viewer.id },
      });
      return tx.review.create({
        data: { pairingId: pairing.id, content: "", status: "DRAFT" },
        include: withPairing,
      });
    });
    return toReview(viewer, review);
  } catch (error) {
    // If the same reviewer raced us before the row lock was acquired (for
    // example against an older writer), treat an existing draft as a retry.
    if (isUniqueConstraintError(error)) {
      const existing = await prisma.reviewPairing.findUnique({
        where: { submissionId_reviewerId: { submissionId, reviewerId: viewer.id } },
        include: { review: { include: withPairing } },
      });
      if (existing?.review) {
        if (existing.review.status === "SUBMITTED") throw alreadySubmitted();
        return toReview(viewer, existing.review);
      }
    }
    throw error;
  }
}

// Return code only to the student who has an active draft review for it.
export async function getReviewHintCode(userId: string, submissionId: string) {
  const viewer = await requireViewer(userId);
  requireRole(viewer, "STUDENT");
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: { assignment: { select: { title: true, reviewDueDate: true } } },
  });
  if (!submission || submission.userId === viewer.id) throw notFound("Submission");
  const pairing = await prisma.reviewPairing.findUnique({
    where: { submissionId_reviewerId: { submissionId, reviewerId: viewer.id } },
    include: { review: { select: { status: true } } },
  });
  if (!pairing?.review || pairing.review.status !== "DRAFT") throw notFound("Review");
  await findVisibleAssignment(viewer, submission.assignmentId);
  if (submission.assignment.reviewDueDate.getTime() <= Date.now()) {
    throw new DomainError(409, "ASSIGNMENT_CLOSED", "The review deadline for this assignment has passed");
  }
  return { code: submission.codeFileContent, assignmentTitle: submission.assignment.title };
}

export async function updateReview(userId: string, id: string, input: PatchReviewInput) {
  const viewer = await requireViewer(userId);
  requireRole(viewer, "STUDENT");

  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT r.id FROM "Review" r JOIN "ReviewPairing" p ON p.id = r."pairingId" WHERE r.id = ${id} AND p."reviewerId" = ${viewer.id} FOR UPDATE OF r`;
    const review = await tx.review.findFirst({
      where: { id, pairing: { reviewerId: viewer.id, assignment: { course: { enrollments: { some: { studentId: userId } } } } } },
      include: { pairing: { include: { assignment: true, submission: true } } },
    });
    if (!review) throw notFound("Review");
    if (review.status !== "DRAFT") throw alreadySubmitted();
    const { assignment, submission } = review.pairing;
    if (assignment.reviewDueDate.getTime() <= Date.now()) throw new DomainError(409, "ASSIGNMENT_CLOSED", "The review deadline has passed");
    const lines = submission.codeFileContent.split("\n").length;
    if (input.comments?.some(c => c.endLine > lines || c.startLine > c.endLine || c.startLine < 1)) {
      throw new DomainError(400, "INVALID_LINES", "Choose a line range within the submitted code.");
    }
    if (input.status === "SUBMITTED" && !(input.content ?? review.content).trim()) throw new DomainError(400, "EMPTY_REVIEW", "Add a review summary.");
    const result = await tx.review.updateMany({
      where: { id, status: "DRAFT", revision: input.revision ?? review.revision },
      data: { content: input.content, status: input.status, revision: { increment: 1 }, submittedAt: input.status === "SUBMITTED" ? new Date() : undefined },
    });
    if (!result.count) throw new DomainError(409, "STALE_DRAFT", "Another session changed this review. Copy your edits before reloading.");
    if (input.comments) {
      await tx.lineComment.deleteMany({ where: { reviewId: id } });
      if (input.comments.length) await tx.lineComment.createMany({ data: input.comments.map(c => ({ ...c, reviewId: id })) });
    }
    if (input.status === "SUBMITTED") await tx.notification.create({ data: { userId: submission.userId, assignmentId: assignment.id, message: "New peer feedback" } });
    return toReview(viewer, await tx.review.findUniqueOrThrow({ where: { id }, include: withPairing }));
  });
}

// A reviewer sees their own review, drafts included. The author and the
// professor only see reviews that have been submitted.
export async function listReviews(userId: string, submissionId: string) {
  const viewer = await requireViewer(userId);
  await findVisibleSubmission(viewer, submissionId);

  const rows = await prisma.review.findMany({
    where: {
      pairing: { submissionId },
      OR: [
        { pairing: { reviewerId: viewer.id } },
        { status: "SUBMITTED", pairing: { submission: { userId: viewer.id } } },
        { status: "SUBMITTED", pairing: { assignment: { professorId: viewer.id } } },
      ],
    },
    include: withPairing,
    orderBy: { createdAt: "asc" },
  });
  return rows.map((r) => toReview(viewer, r));
}

export async function listMyReviews(userId: string, assignmentId: string) {
  const viewer = await requireViewer(userId);
  requireRole(viewer, "STUDENT");

  const rows = await prisma.reviewPairing.findMany({
    where: { assignmentId, assignment: { course: { enrollments: { some: { studentId: userId } } } }, reviewerId: viewer.id, review: { isNot: null } },
    include: {
      review: { select: { id: true, status: true } },
      submission: { select: { submittedAt: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((row) => ({
    id: row.review!.id,
    submissionId: row.submissionId,
    status: row.review!.status as "DRAFT" | "SUBMITTED",
    submissionDate: row.submission.submittedAt.toISOString(),
  }));
}

export async function getReview(userId: string, id: string) {
  const viewer = await requireViewer(userId);
  const review = await prisma.review.findFirst({
    where: {
      id,
      ...(viewer.role === "STUDENT" ? { pairing: { assignment: { course: { enrollments: { some: { studentId: userId } } } } } } : {}),
      OR: [
        { pairing: { reviewerId: viewer.id } },
        { status: "SUBMITTED", pairing: { submission: { userId: viewer.id } } },
        { status: "SUBMITTED", pairing: { assignment: { professorId: viewer.id } } },
      ],
    },
    include: withPairing,
  });
  if (!review) throw notFound("Review");
  return toReview(viewer, review);
}

export async function markFeedbackRead(userId: string, id: string) {
  const where = { id, status: "SUBMITTED", pairing: { assignment: { course: { enrollments: { some: { studentId: userId } } } }, submission: { userId } } };
  const result = await prisma.review.updateMany({ where: { ...where, readAt: null }, data: { readAt: new Date() } });
  if (!result.count && !await prisma.review.count({ where })) throw notFound("Feedback");
}

export async function releaseReview(userId: string, id: string, revision: number, replacementId?: string) {
  requireRole(await requireViewer(userId), "PROFESSOR");
  return prisma.$transaction(async tx => {
    const row = await tx.review.findFirst({ where: { id, pairing: { assignment: { professorId: userId } } },
      include: { comments: withPairing.comments, pairing: { include: { assignment: true, submission: true } } } });
    if (!row) throw notFound("Review");
    const { assignment, submission, reviewerId } = row.pairing;
    await tx.$queryRaw`SELECT id FROM "Submission" WHERE id = ${submission.id} FOR UPDATE`;
    if (assignment.reviewDueDate.getTime() <= Date.now()) throw new DomainError(409, "ASSIGNMENT_CLOSED", "The review deadline has passed.");
    if (replacementId !== undefined) {
      const eligible = await tx.submission.findFirst({ where: { assignmentId: assignment.id, userId: replacementId,
        user: { role: "STUDENT", enrollments: { some: { courseId: assignment.courseId } } } } });
      const paired = await tx.reviewPairing.count({ where: { submissionId: submission.id, reviewerId: replacementId } });
      if (!eligible || replacementId === submission.userId || paired) throw new DomainError(409, "INELIGIBLE_REVIEWER", "Choose another enrolled submitter who has not reviewed this code.");
    }
    const deleted = await tx.review.deleteMany({ where: { id, status: "DRAFT", revision } });
    if (!deleted.count) throw new DomainError(409, "STALE_DRAFT", "This review changed. Reload before releasing it.");
    await tx.releasedReview.create({ data: { id, submissionId: submission.id, reviewerId, content: row.content, comments: row.comments } });
    await tx.reviewPairing.delete({ where: { id: row.pairingId } });
    if (replacementId !== undefined) {
      await tx.reviewPairing.create({ data: { assignmentId: assignment.id, submissionId: submission.id, reviewerId: replacementId,
        review: { create: { status: "DRAFT", content: "" } } } });
      await tx.notification.create({ data: { userId: replacementId, assignmentId: assignment.id, message: "Peer review assigned" } });
    }
  });
}
