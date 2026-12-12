import { expect, it } from "vitest";
process.env.PGLITE_DATA_DIR = "memory://";
delete process.env.DATABASE_URL;

it("registers and authenticates short and long passwords and requires a value", async () => {
  const register = (await import("../../apps/web/app/api/auth/register/route")).POST;
  const login = (await import("../../apps/web/app/api/auth/login/route")).POST;
  for (const [index,password] of ["", "1", "a".repeat(150)].entries()) {
    const username = "password-test-" + index;
    const request = (value: string) => new Request("http://localhost", { method: "POST",
      body: JSON.stringify({ username, password: value, name: "Test Student", email: username + "@example.test" }) });
    expect((await register(request(password))).status).toBe(password ? 200 : 400);
    expect((await login(request(password))).status).toBe(password ? 200 : 400);
    if (password) expect((await login(request("incorrect"))).status).toBe(401);
  }
}, 30000);
