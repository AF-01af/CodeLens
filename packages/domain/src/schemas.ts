import { z } from "zod";

export const UserRole = z.enum(["STUDENT", "PROFESSOR"]);
export type UserRole = z.infer<typeof UserRole>;

export const ReviewStatus = z.enum(["DRAFT", "SUBMITTED"]);
export type ReviewStatus = z.infer<typeof ReviewStatus>;

export const Rubric = z.array(z.object({
  label: z.string().trim().min(1).max(120), description: z.string().max(1000), max: z.number().int().positive().max(1000),
})).max(20);
// Assignments created without a rubric are graded as one score out of 10.
export function gradingRubric(value: unknown) {
  const rubric = Rubric.parse(value);
  return rubric.length ? rubric : [{ label: "Overall", description: "", max: 10 }];
}
export const GradeInput = z.object({
  scores: z.array(z.number().int().nonnegative().nullable()).max(20),
  feedback: z.string().max(10000), publish: z.boolean(),
});
export type RubricData = z.infer<typeof Rubric>;
export type GradeData = z.infer<typeof GradeInput>;
export const CreateAssignment = z
  .object({
    courseId: z.string().min(1),
    rubric: Rubric.optional(),
    requiredReviews: z.number().int().min(1).max(3).optional(),
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().min(1),
    dueDate: z.coerce.date(),
    reviewDueDate: z.coerce.date().optional(),
  })
  .refine(
    (a) => a.reviewDueDate === undefined || a.reviewDueDate.getTime() > a.dueDate.getTime(),
    { message: "reviewDueDate must be after dueDate", path: ["reviewDueDate"] },
  );
export type CreateAssignmentInput = z.infer<typeof CreateAssignment>;

export const CreateCourse = z.object({
  name: z.string().trim().min(1).max(200),
});
export type CreateCourseInput = z.infer<typeof CreateCourse>;

export const JoinCourse = z.object({
  code: z
    .string()
    .min(1)
    .max(32)
    .transform((s) => s.replace(/[\s-]/g, "").toUpperCase()),
});
export type JoinCourseInput = z.infer<typeof JoinCourse>;

export const Language = z.enum(["C", "C++", "Java", "Python", "JavaScript", "TypeScript"]);
export const SaveDraft = z.object({
  language: Language, code: z.string().max(200_000), revision: z.number().int().nonnegative(),
});
export type SaveDraftInput = z.infer<typeof SaveDraft>;
export const LineComment = z.object({
  startLine: z.number().int().positive(), endLine: z.number().int().positive(), body: z.string().trim().min(1).max(2000),
});
export type LineNote = z.infer<typeof LineComment>;
export const CreateSubmission = z.object({
  code: z.string().min(1).max(200_000),
  language: Language.optional(), revision: z.number().int().nonnegative().optional(),
});
export type CreateSubmissionInput = z.infer<typeof CreateSubmission>;

export const ReviseSubmission = z.object({
  code: z.string().min(1).max(200_000), note: z.string().trim().min(1).max(1000),
  previousVersion: z.number().int().positive(),
});
export type RevisionInput = z.infer<typeof ReviseSubmission>;

export const RunCode = z.object({
  language: z.enum(["C", "C++", "Java", "Python", "JavaScript", "TypeScript"]),
  code: z.string().min(1).max(30_000),
  stdin: z.string().max(4_000).default(""),
});

export const CreateReview = z.object({
  content: z.string().trim().min(1).max(20_000),
  status: ReviewStatus.default("SUBMITTED"),
});
export type CreateReviewInput = z.infer<typeof CreateReview>;

export const RequestReviewHint = z.object({
  question: z.string().trim().max(500).default(""),
  mode: z.enum(["hint", "question"]).default("hint"),
}).refine((input) => input.mode !== "question" || input.question.length > 0, {
  message: "Enter a question about the code.", path: ["question"],
});

export const PatchReview = z
  .object({
    content: z.string().trim().max(20_000).optional(),
    status: ReviewStatus.optional(),
    revision: z.number().int().nonnegative().optional(),
    comments: z.array(LineComment).max(50).optional(),
  })
  .refine((review) => review.content !== undefined || review.status !== undefined, {
    message: "At least one review field must be provided",
  });
export type PatchReviewInput = z.infer<typeof PatchReview>;
