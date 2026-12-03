// Local demo setup. Run pnpm db:seed while pnpm dev is running.
import { prisma } from "@project/db";
import { seedDemoData } from "./demo-data";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo accounts must not be seeded in production.");
  }
  await seedDemoData();
  console.log("seed: ready — prof, student-a, student-b (password: 123); Demo Course with three assignments and two review-practice submissions. Existing reviews are preserved.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
