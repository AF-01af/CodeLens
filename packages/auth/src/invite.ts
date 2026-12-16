import { createHash, timingSafeEqual } from "node:crypto";

// Long enough that guessing is hopeless, since attempts are not rate limited.
const MIN_CODE_LENGTH = 16;

const digest = (value: string) => createHash("sha256").update(value).digest();

// Instructor sign-up stays closed until the server has a usable invite code.
export function checkInstructorInvite(supplied: string): "ok" | "invalid" | "disabled" {
  const expected = process.env.INSTRUCTOR_INVITE_CODE?.trim() ?? "";
  if (expected.length < MIN_CODE_LENGTH) return "disabled";
  return timingSafeEqual(digest(supplied.trim()), digest(expected)) ? "ok" : "invalid";
}
