import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthenticationError, currentUserId } from "../../packages/auth/src/current-user";
import { errorResponse } from "../../apps/web/lib/route";

// Next is an auth-package dependency; the root test package does not install it.
vi.mock("../../packages/auth/node_modules/next/headers.js", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers(),
}));

afterEach(() => vi.unstubAllEnvs());

describe("signed-out API errors", () => {
  it("maps absent identity to 401 without exposing server details", async () => {
    vi.stubEnv("DEV_USER_ID", "");
    const error = await currentUserId().catch((error: unknown) => error);
    expect(error).toBeInstanceOf(AuthenticationError);
    const response = errorResponse(error);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: { code: "UNAUTHENTICATED", message: "Log in to continue." } });
  });
});
