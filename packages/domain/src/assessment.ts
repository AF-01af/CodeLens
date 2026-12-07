import { prisma } from "@project/db";
import { DomainError, notFound } from "./errors";
import { Rubric, type GradeData, type RubricData } from "./schemas";
import { requireRole, requireViewer } from "./users";

export type PublishedGrade = { rubric: RubricData; scores: number[]; feedback: string; total: number };

export async function saveGrade(userId: string, submissionId: string, input: GradeData) {
  const viewer = await requireViewer(userId);
  requireRole(viewer, "PROFESSOR");
  return prisma.$transaction(async tx => {
    const submission = await tx.submission.findFirst({
      where: { id: submissionId, assignment: { professorId: viewer.id } }, include: { assignment: true },
    });
    if (!submission) throw notFound("Submission");
    const rubric = Rubric.parse(submission.assignment.rubric);
    if (!rubric.length || rubric.length !== input.scores.length || input.scores.some((score, i) =>
      score === null ? input.publish : !Number.isInteger(score) || score < 0 || score > rubric[i].max)) {
      throw new DomainError(400, "INVALID_SCORES", "Check each criterion and complete every score before publishing.");
    }
    const total = input.scores.reduce<number>((sum, n) => sum + (n ?? 0), 0);
    const data = { scores: input.scores, feedback: input.feedback, finalScore: total };
    const grade = await tx.grade.upsert({
      where: { submissionId }, create: { ...data, submissionId, professorId: userId }, update: data,
    });
    if (input.publish) await tx.gradePublication.create({ data: {
      gradeId: grade.id, result: { rubric, scores: input.scores, feedback: input.feedback, total },
    } });
    return { total };
  });
}

export async function getPublishedGrade(userId: string, submissionId: string) {
  const row = await prisma.gradePublication.findFirst({
    where: { grade: { submissionId, submission: { userId } } }, orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
  });
  return row && { ...row.result as PublishedGrade, publishedAt: row.publishedAt.toISOString() };
}
