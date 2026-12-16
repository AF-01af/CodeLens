import { prisma } from "@project/db";
import { hashPassword, verifyPassword } from "@project/auth";

const day = 86_400_000;
const professorId = "demo-user";
const studentNames = ["student-a", "student-b", "student-c"];
const fundamentals = "demo-course", structures = "demo-structures";
const average = "demo-review-practice", palindrome = "demo-submission-practice";
const cart = "demo-graded-practice", fizz = "demo-overdue-practice", stack = "demo-stack";
const rubric = [
  { label: "Correctness", description: "Produces the expected result, including for edge cases.", max: 6 },
  { label: "Readability", description: "Uses clear names and simple control flow.", max: 4 },
];

// A hosted database is reachable by anyone with the site link, so its demo
// accounts need a real password. Local demos keep the short one.
function demoPassword(): string {
  if (process.env.NODE_ENV === "production") throw new Error("Demo accounts must not be seeded in production mode.");
  const password = process.env.DEMO_PASSWORD ?? "";
  const host = process.env.DATABASE_URL && new URL(process.env.DATABASE_URL).hostname;
  const local = !host || ["localhost", "127.0.0.1", "[::1]"].includes(host);
  if (local && !password) return "123";
  if (password.length < 12 || password.length > 128) {
    throw new Error("Set DEMO_PASSWORD (12 to 128 characters) to seed demo accounts on a hosted database.");
  }
  return password;
}

export async function seedDemoData() {
  const password = demoPassword();
  const now = Date.now();
  const when = (offset: number) => new Date(now + day * offset);
  const users = [
    { id: professorId, username: "prof", name: "Demo Instructor", email: "professor@codelens.dev", role: "PROFESSOR" },
    ...studentNames.map((id,i) => ({ id, username: id, name: "Student " + ["A","B","C"][i], email: id + "@codelens.dev", role: "STUDENT" })),
  ];
  const passwordHash = hashPassword(password);
  await prisma.$transaction(async tx => {
    const studentIds: string[] = [];
    for (const user of users) {
      const collision = await tx.user.findFirst({ where: { OR: [{ username: user.username }, { id: user.id }, { email: user.email }],
        NOT: { id: user.id, email: user.email, role: user.role } } });
      if (collision && user.role === "STUDENT" && collision.role === "STUDENT" && collision.username === user.username && collision.passwordHash &&
          verifyPassword(password, collision.passwordHash) &&
          await tx.courseEnrollment.findFirst({ where: { studentId: collision.id, courseId: fundamentals, course: { professorId } } })) {
        // The previous local seed enrolled some demo logins under their original registration ID.
        // Preserve the linked account's password, profile and ownership of its work.
        studentIds.push(collision.id);
        continue;
      }
      if (collision) throw new Error("A demo account conflicts with an existing account. Use a separate local demo database.");
      await tx.user.upsert({ where: { id: user.id }, create: { ...user, passwordHash }, update: { username: user.username, passwordHash } });
      if (user.role === "STUDENT") studentIds.push(user.id);
    }
    const [a,b,c] = studentIds;
    for (const course of [
      { id: fundamentals, name: "Programming Fundamentals · Demo", joinCode: "DEMO2026", students: [a,b] },
      { id: structures, name: "Data Structures Lab · Demo", joinCode: "DEMOLABS", students: [a,b,c] },
    ]) {
      const { students, ...fields } = course;
      const saved = await tx.course.upsert({ where: { id: course.id }, update: {}, create: { ...fields, professorId } });
      if (saved.professorId !== professorId) throw new Error("Demo course ownership conflict.");
      if (saved.name === "Demo Course") await tx.course.update({ where: { id: course.id }, data: { name: course.name } });
      await tx.courseEnrollment.createMany({ data: students.map(studentId => ({ courseId: course.id, studentId })), skipDuplicates: true });
    }

    const examplesByAssignment: Record<string, string> = {
      [average]: 'Input: [2, 3, 6, 7]\nExpected output: 4.5\n\nInput: [8]\nExpected output: 8',
      [palindrome]: 'Input: "Never odd or even"\nExpected output: true\n\nInput: "Code review"\nExpected output: false',
      [cart]: 'Input: [{"price": 3.50, "quantity": 2}, {"price": 2, "quantity": 1}]\nExpected output: 9\n\nInput: []\nExpected output: 0',
      [fizz]: 'Input: 5\nExpected output: [1, 2, "Fizz", 4, "Buzz"]\n\nInput: 15\nExpected output: [1, 2, "Fizz", 4, "Buzz", "Fizz", 7, 8, "Fizz", "Buzz", 11, "Fizz", 13, 14, "FizzBuzz"]',
    };
    for (const [id, courseId, title, description, due, reviewDue] of [
      [average, fundamentals, "Find the average", "Return the average of a list of numbers. Decide how an empty list should behave.", -1, 4],
      [palindrome, fundamentals, "Palindrome checker", "Check whether a string reads the same forwards and backwards, ignoring spaces and capitalization.", 3, 6],
      [cart, fundamentals, "Shopping cart total", "Compute the total for items with a price and a quantity.", -5, -2],
      [fizz, fundamentals, "FizzBuzz", "Return numbers from 1 to n, replacing multiples of 3, 5, or both with Fizz, Buzz, or FizzBuzz.", -3, -1],
      [stack, structures, "Balanced brackets", "Use a stack to check whether opening and closing parentheses match. Consider an unexpected closing bracket.", 2, 5],
    ] as const) {
      const dates = { dueDate: when(due), reviewDueDate: when(reviewDue) };
      const saved = await tx.assignment.upsert({ where: { id }, update: {},
        create: { id, courseId, professorId, title, description, rubric, ...dates, createdAt: when(-10) } });
      if (saved.professorId !== professorId || saved.courseId !== courseId) throw new Error("Demo assignment ownership conflict.");
      const legacy = ["Array statistics — review practice", "Word frequency — submission practice", "Input validation — overdue example"].includes(saved.title);
      const instructions = legacy ? description : saved.description;
      const examples = examplesByAssignment[id];
      const heading = "\n\nExample inputs and expected outputs\n";
      const withExamples = examples && !instructions.includes(heading) ? instructions + heading + examples : instructions;
      await tx.assignment.update({ where: { id }, data: { ...dates, ...(legacy ? { title, rubric } : {}), description: withExamples } });
    }

    async function sample(assignmentId: string, userId: string, code: string, language: string, age: number) {
      const key = { assignmentId, userId };
      const row = await tx.submission.upsert({ where: { assignmentId_userId: key }, update: {},
        create: { ...key, codeFileContent: code, language, submittedAt: when(age) } });
      // Only attach example feedback and grades to the source it actually describes.
      if (row.codeFileContent !== code) return null;
      if (!row.language) await tx.submission.update({ where: { id: row.id }, data: { language } });
      return row.id;
    }
    const avgA = await sample(average, a, "function average(numbers) {\n  let total = 0;\n  for (let i = 0; i <= numbers.length; i++) {\n    total += numbers[i];\n  }\n  return total / numbers.length;\n}\n", "JavaScript", -3);
    const avgB = await sample(average, b, "function average(numbers) {\n  let total = 0;\n  for (const number of numbers) {\n    total += number;\n  }\n  return total / numbers.length;\n}\n", "JavaScript", -3);
    const cartA = await sample(cart, a, "function cartTotal(items) {\n  let t = 0;\n  for (const i of items) {\n    t += i.price * i.quantity;\n  }\n  return t;\n}\n", "JavaScript", -7);
    const cartB = await sample(cart, b, "def cart_total(items):\n    return sum(item['price'] for item in items)\n", "Python", -7);
    await sample(fizz, a, "def fizzbuzz(n):\n    return ['FizzBuzz' if i % 15 == 0 else 'Fizz' if i % 3 == 0 else 'Buzz' if i % 5 == 0 else i for i in range(1, n + 1)]", "Python", -4);
    await sample(stack, b, "def balanced(text):\n    depth = 0\n    for char in text:\n        depth += 1 if char == '(' else -1\n    return depth == 0", "Python", -1);
    await sample(stack, c, "def balanced(text):\n    depth = 0\n    for char in text:\n        if char == '(':\n            depth += 1\n        elif char == ')':\n            depth -= 1\n            if depth < 0:\n                return False\n    return depth == 0", "Python", -2);
    const draftKey = { assignmentId: stack, userId: a };
    if (!await tx.submission.findUnique({ where: { assignmentId_userId: draftKey } })) {
      await tx.submissionDraft.upsert({ where: { assignmentId_userId: draftKey }, update: {},
        create: { ...draftKey, language: "Python", code: "def balanced(text):\n    stack = []\n    for char in text:\n        if char == '(':\n            stack.append(char)\n" } });
    }

    async function feedback(assignmentId: string, submissionId: string | null, reviewerId: string, status: string, line: number, body: string, content: string, age: number) {
      if (!submissionId) return;
      const id = "demo-feedback-" + assignmentId + "-" + reviewerId;
      if (await tx.releasedReview.findUnique({ where: { id } })) return;
      const key = { submissionId, reviewerId };
      if (await tx.reviewPairing.findUnique({ where: { submissionId_reviewerId: key } })) return;
      await tx.reviewPairing.create({ data: { ...key, assignmentId, createdAt: when(age),
        review: { create: { id, status, content, createdAt: when(age), submittedAt: when(age), updatedAt: when(age),
          comments: { create: { startLine: line, endLine: line, body } } } } } });
    }
    await feedback(average, avgB, a, "DRAFT", 6, "What happens to this division for an empty list?", "The loop is easy to follow. I want to check one edge case.", -.5);
    await feedback(average, avgA, b, "SUBMITTED", 3, "Trace the final iteration with a two-element list. Which index does it read?", "The loop visits an extra position. Try tracing the index before dividing the total.", -.5);
    await feedback(cart, cartA, b, "SUBMITTED", 4, "The calculation includes quantity. Could the variable names describe each item?", "The arithmetic handles quantities. Naming the accumulator would make it easier to follow.", -5);
    await feedback(cart, cartB, a, "SUBMITTED", 2, "Try two units of a single item. Where does quantity affect the total?", "The empty-cart case works. Check the result when an item has a quantity greater than one.", -5);
    if (cartA && !await tx.grade.findUnique({ where: { submissionId: cartA } })) {
      const code = "function cartTotal(items) {\n  let total = 0;\n  for (const item of items) {\n    total += item.price * item.quantity;\n  }\n  return total;\n}\n";
      const revised = await tx.submissionRevision.findFirst({ where: { submissionId: cartA } });
      if (!revised) {
        await tx.submissionRevision.create({ data: { submissionId: cartA, version: 2, code, note: "Renamed the accumulator and item after peer feedback.", createdAt: when(-4) } });
        const result = { rubric, scores: [6,4], total: 10, feedback: "Your revision makes the quantity calculation easy to follow." };
        await tx.grade.create({ data: { submissionId: cartA, professorId, finalScore: 10, scores: result.scores, feedback: result.feedback,
          publications: { create: { result, publishedAt: when(-2) } } } });
      }
    }
    const examples = [
      ...(avgA ? [{ id: "demo-notice-average", userId: a, assignmentId: average, message: "New peer feedback", age: -.5, review: "demo-feedback-" + average + "-" + b }] : []),
      ...(cartB ? [{ id: "demo-notice-cart", userId: b, assignmentId: cart, message: "New peer feedback", age: -5, review: "demo-feedback-" + cart + "-" + a }] : []),
    ];
    for (const { age, review, ...data } of examples) {
      if (await tx.review.findUnique({ where: { id: review } })) await tx.notification.upsert({ where: { id: data.id }, update: {}, create: { ...data, createdAt: when(age) } });
    }
    if (cartB) await tx.grade.upsert({ where: { submissionId: cartB }, update: {}, create: {
      submissionId: cartB, professorId, scores: [3,null], finalScore: 3, feedback: "Check how the function handles multiple quantities." } });
  }, { maxWait: 20_000, timeout: 120_000 });
}
