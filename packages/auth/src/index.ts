// Re-exports the auth/identity layer. Currently a dev stub (currentUserId from
// headers); replaced with real auth in Week 8.
export { currentUserId } from "./current-user";
export { sessionUserId } from "./current-user";
export { AuthenticationError } from "./current-user";
export { hashPassword, verifyPassword } from "./password";
export { createSessionToken, readSessionToken } from "./session";
