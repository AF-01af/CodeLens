import { prisma } from "@project/db";
import { DomainError, notFound } from "./errors";
import { requireRole, requireViewer } from "./users";
import { MAX_REVIEWERS_PER_SUBMISSION } from "./review-policy";

export async function assignPeerReviews(userId: string, assignmentId: string) {
  requireRole(await requireViewer(userId), "PROFESSOR");
  return prisma.$transaction(async tx => {
    const assignment = await tx.assignment.findFirst({ where: { id: assignmentId, professorId: userId } });
    if (!assignment) throw notFound("Assignment");
    // Manual claims take this same submission lock. Consistent order also serializes bulk retries.
    await tx.$queryRaw`SELECT id FROM "Submission" WHERE "assignmentId" = ${assignmentId} ORDER BY id FOR UPDATE`;
    if (assignment.reviewDueDate.getTime() <= Date.now()) throw new DomainError(409, "ASSIGNMENT_CLOSED", "The peer review deadline has passed.");
    const rows = await tx.submission.findMany({
      where: { assignmentId, user: { enrollments: { some: { courseId: assignment.courseId } } } },
      select: { id: true, userId: true, pairings: { select: { reviewerId: true } } }, orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    });
    let created = 0;
    let remaining = 0;
    // Rotate the starting candidate for each reviewer to balance an empty classroom in one pass.
    for (const [index, reviewer] of rows.entries()) {
      const ordered = [...rows.slice(index + 1), ...rows.slice(0, index)];
      let count = await tx.reviewPairing.count({ where: { assignmentId, reviewerId: reviewer.userId } });
      while (count < assignment.requiredReviews) {
        const target = ordered.filter(row => row.userId !== reviewer.userId && row.pairings.length < MAX_REVIEWERS_PER_SUBMISSION &&
          !row.pairings.some(p => p.reviewerId === reviewer.userId)).sort((a,b) => a.pairings.length - b.pairings.length)[0];
        if (!target) break;
        await tx.reviewPairing.create({ data: { assignmentId, submissionId: target.id, reviewerId: reviewer.userId,
          review: { create: { status: "DRAFT", content: "" } } } });
        await tx.notification.create({ data: { userId: reviewer.userId, assignmentId, message: "Peer review assigned" } });
        target.pairings.push({ reviewerId: reviewer.userId });
        count++;
        created++;
      }
      remaining += Math.max(0, assignment.requiredReviews - count);
    }
    return { created, remaining };
  });
}
