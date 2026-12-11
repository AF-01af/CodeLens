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
  const rubric = [
    { label: "Correctness", description: "Gives the right result, including for edge cases", max: 6 },
    { label: "Readability", description: "Clear names and simple structure", max: 4 },
  ];
  const assignments = [
    {
      id: "demo-review-practice", title: "Find the average",
      description: "Write a function that returns the average of a list of numbers. Think about what should happen when the list is empty.",
      dueDate, reviewDueDate, rubric,
    },
    {
      id: "demo-submission-practice", title: "Palindrome checker",
      description: "Write a function that checks whether a string reads the same forwards and backwards. Ignore spaces and capitalization.",
      dueDate, reviewDueDate, rubric,
    },
    {
      id: "demo-graded-practice", title: "Shopping cart total",
      description: "Write a function that returns the total cost of a cart, where each item has a price and a quantity.",
      dueDate, reviewDueDate, rubric,
    },
    {
      id: "demo-overdue-practice", title: "FizzBuzz",
      description: "Return the numbers 1 to n, replacing multiples of 3 with Fizz, multiples of 5 with Buzz, and multiples of both with FizzBuzz.",
      dueDate: new Date(now - DAY), reviewDueDate: new Date(now - 60 * 60 * 1000), rubric,
    },
  ];

  await prisma.$transaction(async (tx) => {
    const accountIds = new Map<string, string>();
    for (const user of users) {
      // A tester may already have registered the demo username. Reuse that
      // account and keep its identity/email and existing work intact.
      const existing = await tx.user.findUnique({ where: { username: user.username } })
        ?? await tx.user.findUnique({ where: { id: user.id } });
      if (existing && existing.role !== user.role) {
        throw new Error(`Demo username ${user.username} belongs to a different role; no demo data was changed.`);
      }
      const account = existing
        ? await tx.user.update({ where: { id: existing.id }, data: { username: user.username, passwordHash: user.passwordHash } })
        : await tx.user.create({ data: user });
      accountIds.set(user.id, account.id);
    }
    const professorId = accountIds.get("demo-user")!;
    const course = await tx.course.upsert({
      where: { id: "demo-course" }, update: {},
      create: { id: "demo-course", name: "Demo Course", joinCode: "DEMO2026", professorId },
    });
    if (course.professorId !== professorId) throw new Error("Demo Course belongs to another professor; no demo data was changed.");
    for (const username of ["student-a", "student-b"]) {
      const studentId = accountIds.get(username)!;
      await tx.courseEnrollment.upsert({
        where: { courseId_studentId: { courseId: "demo-course", studentId } }, update: {},
        create: { courseId: "demo-course", studentId },
      });
    }
    for (const assignment of assignments) {
      await tx.assignment.upsert({
        where: { id: assignment.id },
        update: { title: assignment.title, description: assignment.description, dueDate: assignment.dueDate, reviewDueDate: assignment.reviewDueDate },
        create: { ...assignment, courseId: "demo-course", professorId },
      });
    }
    // Deliberately imperfect examples to practice reasoning about edge cases.
    const examples = [
      { userId: "student-a", codeFileContent: "function average(numbers) {\n  let total = 0;\n  for (let i = 0; i <= numbers.length; i++) {\n    total += numbers[i];\n  }\n  return total / numbers.length;\n}\n" },
      { userId: "student-b", codeFileContent: "function average(numbers) {\n  let total = 0;\n  for (const number of numbers) {\n    total += number;\n  }\n  return total / numbers.length;\n}\n" },
    ];
    for (const submission of examples) {
      const assignmentId = "demo-review-practice";
      const userId = accountIds.get(submission.userId)!;
      await tx.submission.upsert({
        where: { assignmentId_userId: { assignmentId, userId } }, update: {},
        create: { ...submission, userId, assignmentId },
      });
    }
    const gradedKey = { assignmentId: "demo-graded-practice", userId: accountIds.get("student-a")! };
    await tx.submission.upsert({
      where: { assignmentId_userId: gradedKey }, update: {},
      create: { ...gradedKey, codeFileContent: "function cartTotal(items) {\n  let t = 0;\n  for (const i of items) {\n    t += i.price * i.quantity;\n  }\n  return t;\n}\n" },
    });
  });
}
