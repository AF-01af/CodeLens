// Local demo setup. Run pnpm db:seed while pnpm dev is running.
import { prisma } from "@project/db";
import { seedDemoData } from "./demo-data";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo accounts must not be seeded in production.");
  }
  await seedDemoData();
  console.log("Demo ready. Open CodeLens and follow the student and instructor walkthrough in README.md.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
