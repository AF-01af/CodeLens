import { createHmac, timingSafeEqual } from "node:crypto";

function secret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be configured in production");
  return "codelens-local-demo-session-secret";
}

export function createSessionToken(userId: string): string {
  const payload = userId + "." + (Date.now() + 8 * 60 * 60 * 1000);
  const signature = createHmac("sha256", secret()).update(payload).digest("hex");
  return `${payload}.${signature}`;
}

export function readSessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const separator = token.lastIndexOf(".");
  if (separator < 1) return null;
  const payload = token.slice(0, separator);
  const split = payload.lastIndexOf(".");
  if (split < 1 || !/^\d+$/.test(payload.slice(split+1)) || Number(payload.slice(split+1)) <= Date.now()) return null;
  const userId = payload.slice(0,split);
  const supplied = Buffer.from(token.slice(separator + 1), "hex");
  const expected = Buffer.from(createHmac("sha256", secret()).update(payload).digest("hex"), "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected) ? userId : null;
}
