---
type: infrastructure
---
# Identity — the auth subsystem

Who the current user is, and how every server entry learns it.

## Today: the dev identity stub

The local demo signs users in with username/password and resolves the HTTP-only
signed cookie through `packages/auth/`. Local API walkthroughs can also use
`x-user-id` or `DEV_USER_ID`; these bypasses are disabled in production. There is
no default professor identity. AI requests require a signed session in every mode.

When identity is absent, `currentUserId()` throws `AuthenticationError`. The web
error mapper returns 401 `UNAUTHENTICATED` in the standard error shape instead
of 500. Signed-out review pages redirect to `/login`. This local login remains a
demo implementation; the Auth.js target below is separate future work.

## Target: session-derived identity, only

- Auth.js v5 + Prisma adapter, database sessions, GitHub OAuth (one provider).
- Public surface: landing, /login, /api/health, /api/auth/*. Everything else
  gated; signed-out API calls get 401, pages redirect to /login.
- Identity comes from the session **only**. The client never supplies a user
  id — no header, no param, no dev-only bypass: dev signs in like prod.
- First sign-in creates the user (name/avatar from GitHub).

The swap from stub to sessions is epic work — a `sign-in` ticket in the
app's feature epic executes it against this contract.

## Constraints & decisions

- One provider (GitHub); more is out of scope.
- After the swap, the string `x-user-id` appears nowhere in the codebase.
- Roles/admin, account deletion + export: future work with a privacy doc.

## Key decisions

- [ADR-0003](../adr/0003-dev-identity-stub.md) — why the stub exists and how it's guarded.

Signed sessions carry an eight-hour expiration checked by the server. Sessions created before the expiration field was introduced require a fresh login. The demo identity switch is opt-in in development and unavailable in production.

Sign-up offers a student or an instructor account. An instructor account needs the invite code in `INSTRUCTOR_INVITE_CODE`, and the server checks it before creating the user, so changing the form or calling the API directly grants nothing. A wrong or missing code is 403 `INVALID_INVITE`. When the variable is unset or shorter than 16 characters, instructor sign-up is closed with 403 `INSTRUCTOR_SIGNUP_DISABLED`. Changing the code stops new instructor sign-ups with the old one and leaves existing accounts alone. The interface says "instructor"; the stored role is still `PROFESSOR`.

Registration requires a password of 8–128 characters. Sign-in verifies the exact password against its stored hash.
