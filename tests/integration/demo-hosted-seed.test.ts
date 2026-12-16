import { afterAll, expect, it } from "vitest";
process.env.PGLITE_DATA_DIR = "memory://";
// The embedded test database is used; this only makes the seed see a hosted address.
process.env.DATABASE_URL = "postgresql://user:pass@demo.example.test/app";
afterAll(() => { delete process.env.DATABASE_URL; delete process.env.DEMO_PASSWORD; });

async function login(username: string, password: string) {
  const { POST } = await import("../../apps/web/app/api/auth/login/route");
  return (await POST(new Request("http://localhost", { method: "POST", body: JSON.stringify({ username, password }) }))).status;
}

it("seeds a hosted database only with a strong demo password", async () => {
  const { seedDemoData } = await import("../../apps/migrate/src/demo-data");
  const { prisma } = await import("@project/db");
  for (const weak of [undefined, "", "123", "eleven-char"]) {
    if (weak === undefined) delete process.env.DEMO_PASSWORD; else process.env.DEMO_PASSWORD = weak;
    await expect(seedDemoData()).rejects.toThrow("DEMO_PASSWORD");
  }
  expect(await prisma.user.count()).toBe(0);

  process.env.DEMO_PASSWORD = "first-demo-password";
  await seedDemoData();
  for (const username of ["prof", "student-a", "student-b", "student-c"]) {
    expect(await login(username, "first-demo-password")).toBe(200);
    expect(await login(username, "123")).toBe(401);
  }

  process.env.DEMO_PASSWORD = "second-demo-password";
  await seedDemoData();
  expect(await login("prof", "second-demo-password")).toBe(200);
  expect(await login("prof", "first-demo-password")).toBe(401);
}, 60000);
