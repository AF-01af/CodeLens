import { prisma } from "@project/db";
import { hashPassword } from "@project/auth";

const DAY = 24 * 60 * 60 * 1000;

// Stable IDs keep reruns predictable. Only demo credentials and assignment
// deadlines are refreshed; existing submissions, reviews and grades are kept.
export async function seedDemoData() {
  const now = Date.now();
  const dueDate = new Date(now + 7 * DAY);
  const reviewDueDate = new Date(now + 14 * DAY);
  const users = [
    { id: "demo-user", username: "prof", name: "Professor", email: "professor@codelens.dev", role: "PROFESSOR" },
    { id: "student-a", username: "student-a", name: "Student A", email: "student-a@codelens.dev", role: "STUDENT" },
    { id: "student-b", username: "student-b", name: "Student B", email: "student-b@codelens.dev", role: "STUDENT" },
  ].map((user) => ({ ...user, passwordHash: hashPassword("123") }));
  const assignments = [
    {
      id: "demo-review-practice", title: "Array statistics — review practice",
      description: "Review a function that calculates the average of a list of numbers. Consider empty lists, single values, and negative values. Both demo students already have submissions, so choose Review this submission to start a peer review and try the AI assistant.",
      dueDate, reviewDueDate,
    },
    {
      id: "demo-submission-practice", title: "Word frequency — submission practice",
      description: "Write a function that counts how many times each word appears in a string. Decide how to handle capitalization, repeated whitespace, punctuation, and empty input. Paste code into the submission editor, submit it, then use the other demo account to submit a second solution and review it.",
      dueDate, reviewDueDate,
    },
    {
      id: "demo-overdue-practice", title: "Input validation — overdue example",
      description: "This sample assignment is intentionally overdue. Submission controls should be disabled and the deadline shown in red. Use an open assignment to test submitting code.",
      dueDate: new Date(now - DAY), reviewDueDate: new Date(now - 60 * 60 * 1000),
    },
  ];

  await prisma.$transaction(async (tx) => {
    for (const user of users) {
      await tx.user.upsert({ where: { id: user.id }, update: user, create: user });
    }
    await tx.course.upsert({
      where: { id: "demo-course" }, update: {},
      create: { id: "demo-course", name: "Demo Course", joinCode: "DEMO2026", professorId: "demo-user" },
    });
    for (const studentId of ["student-a", "student-b"]) {
      await tx.courseEnrollment.upsert({
        where: { courseId_studentId: { courseId: "demo-course", studentId } }, update: {},
        create: { courseId: "demo-course", studentId },
      });
    }
    for (const assignment of assignments) {
      await tx.assignment.upsert({
        where: { id: assignment.id },
        update: { dueDate: assignment.dueDate, reviewDueDate: assignment.reviewDueDate },
        create: { ...assignment, courseId: "demo-course", professorId: "demo-user" },
      });
    }
    // Deliberately imperfect examples to practice reasoning about edge cases.
    const examples = [
      { userId: "student-a", codeFileContent: "function average(numbers) {\n  let total = 0;\n  for (let i = 0; i <= numbers.length; i++) {\n    total += numbers[i];\n  }\n  return total / numbers.length;\n}\n" },
      { userId: "student-b", codeFileContent: "function average(numbers) {\n  let total = 0;\n  for (const number of numbers) {\n    total += number;\n  }\n  return total / numbers.length;\n}\n" },
    ];
    for (const submission of examples) {
      const assignmentId = "demo-review-practice";
      await tx.submission.upsert({
        where: { assignmentId_userId: { assignmentId, userId: submission.userId } }, update: {},
        create: { ...submission, assignmentId },
      });
    }
  });
}
