import { expect, it } from "vitest";
process.env.PGLITE_DATA_DIR = "memory://";
delete process.env.DATABASE_URL;

it("only registers passwords of 8 to 128 characters", async () => {
  const register = (await import("../../apps/web/app/api/auth/register/route")).POST;
  const login = (await import("../../apps/web/app/api/auth/login/route")).POST;
  for (const [index,[password,ok]] of ([["", false], ["1234567", false], ["12345678", true], ["a".repeat(128), true], ["a".repeat(129), false]] as const).entries()) {
    const username = "password-test-" + index;
    const request = (value: string) => new Request("http://localhost", { method: "POST",
      body: JSON.stringify({ username, password: value, name: "Test Student", email: username + "@example.test" }) });
    expect((await register(request(password))).status).toBe(ok ? 200 : 400);
    if (ok) {
      expect((await login(request(password))).status).toBe(200);
      expect((await login(request("incorrect"))).status).toBe(401);
    }
  }
}, 30000);
