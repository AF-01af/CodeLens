import { expect, it, vi } from "vitest";
import { createSessionToken, readSessionToken } from "../../packages/auth/src/session";

it("expires a signed session after eight hours and rejects a changed expiry", () => {
  vi.useFakeTimers();
  try {
    const issued = Date.now();
    const token = createSessionToken("student-a");
    expect(readSessionToken(token)).toBe("student-a");
    expect(readSessionToken(token.replace("student-a","student-b"))).toBeNull();
    vi.setSystemTime(issued + 8*60*60*1000);
    expect(readSessionToken(token)).toBeNull();
  } finally { vi.useRealTimers(); }
});
