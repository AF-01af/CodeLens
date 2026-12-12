import { prisma } from "@project/db";
import { DomainError, notFound } from "./errors";
import { requireViewer, requireRole } from "./users";
import type { RevisionInput } from "./schemas";

export async function listRevisions(userId: string, submissionId: string) {
  const submission = await prisma.submission.findFirst({ where: { id: submissionId, OR: [
    { userId, assignment: { course: { enrollments: { some: { studentId: userId } } } } }, { assignment: { professorId: userId } },
  ] }, select: { revisions: { orderBy: { version: "desc" }, select: { version: true, code: true, note: true, createdAt: true } } } });
  if (!submission) throw notFound("Submission");
  return submission.revisions.map(r => ({ ...r, createdAt: r.createdAt.toISOString() }));
}

export async function reviseSubmission(userId: string, submissionId: string, input: RevisionInput) {
  requireRole(await requireViewer(userId), "STUDENT");
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Submission" WHERE id = ${submissionId} AND "userId" = ${userId} FOR UPDATE`;
    const row = await tx.submission.findFirst({ where: { id: submissionId, userId, assignment: { course: { enrollments: { some: { studentId: userId } } } } },
      include: { assignment: true, revisions: { orderBy: { version: "desc" }, take: 1 },
        pairings: { where: { review: { status: "SUBMITTED" } }, take: 1 },
        grade: { select: { _count: { select: { publications: true } } } } } });
    if (!row) throw notFound("Submission");
    if (!row.pairings.length || row.grade?._count.publications || row.assignment.reviewDueDate.getTime() <= Date.now())
      throw new DomainError(409, "REVISION_CLOSED", "Revisions open after peer feedback and close at the review deadline or when a grade is published.");
    const latest = row.revisions[0];
    if (input.previousVersion !== (latest?.version ?? 1)) throw new DomainError(409, "STALE_DRAFT", "A newer revision exists. Copy your edits before reloading.");
    if (input.code === (latest?.code ?? row.codeFileContent)) throw new DomainError(400, "UNCHANGED", "Change the code before saving a revision.");
    return tx.submissionRevision.create({ data: { submissionId, version: input.previousVersion + 1, code: input.code, note: input.note }, select: { version: true } });
  });
}
