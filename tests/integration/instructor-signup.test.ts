import { afterEach, expect, it } from "vitest";
process.env.PGLITE_DATA_DIR = "memory://";
delete process.env.DATABASE_URL;

const CODE = "a-long-test-invite-code";
afterEach(() => { delete process.env.INSTRUCTOR_INVITE_CODE; });

async function register(username: string, extra: object) {
  const { POST } = await import("../../apps/web/app/api/auth/register/route");
  const { prisma } = await import("@project/db");
  const response = await POST(new Request("http://localhost", { method: "POST",
    body: JSON.stringify({ username, password: "12345678", name: "Test Person", email: username + "@example.test", ...extra }) }));
  return { status: response.status, body: await response.json(), user: await prisma.user.findUnique({ where: { username } }) };
}

it("creates an instructor only with the server's invite code", async () => {
  process.env.INSTRUCTOR_INVITE_CODE = CODE;
  const wrong = await register("wrong-code", { accountType: "instructor", inviteCode: "not-the-invite-code" });
  expect([wrong.status, wrong.body.error.code, wrong.user]).toEqual([403, "INVALID_INVITE", null]);
  const missing = await register("no-code", { accountType: "instructor" });
  expect([missing.status, missing.user]).toEqual([403, null]);
  const right = await register("right-code", { accountType: "instructor", inviteCode: " " + CODE + " " });
  expect([right.status, right.user?.role]).toEqual([200, "PROFESSOR"]);
}, 30000);

it("keeps instructor sign-up closed when the code is unset or too short", async () => {
  for (const [index, code] of [undefined, "", "short"].entries()) {
    if (code === undefined) delete process.env.INSTRUCTOR_INVITE_CODE; else process.env.INSTRUCTOR_INVITE_CODE = code;
    const result = await register("closed-" + index, { accountType: "instructor", inviteCode: code ?? "" });
    expect([result.status, result.body.error.code, result.user]).toEqual([403, "INSTRUCTOR_SIGNUP_DISABLED", null]);
  }
}, 30000);

it("never takes the role from the request", async () => {
  process.env.INSTRUCTOR_INVITE_CODE = CODE;
  const sneaky = await register("sneaky", { role: "PROFESSOR", inviteCode: CODE });
  expect([sneaky.status, sneaky.user?.role]).toEqual([200, "STUDENT"]);
  const unknown = await register("unknown-type", { accountType: "PROFESSOR" });
  expect([unknown.status, unknown.user]).toEqual([400, null]);
}, 30000);
