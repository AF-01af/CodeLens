# Demo seeding failed when a demo username was already registered

**Observed:** 2026-12-03 · **Spec:** `docs/specs/review/peer-review-api.md`

## Report

Both demo student logins returned 401 and the demo assignments were missing.
Running the seed against the existing local database failed on User.username.

## Expected vs actual

The demo spec promised working student logins and rerunnable fixtures. The seed
only handled accounts created under its fixed IDs, so separately registered
accounts with the same usernames prevented the transaction from completing.

## Root cause

The seed upserted by ID and assigned a unique username without first looking up
its owner. Registration generates a different ID. A registered student-a and the
legacy seed record could therefore coexist until the seed tried to claim the
username, triggering a unique constraint and rolling back the full setup.

## The fix

Resolve demo accounts by username first, then legacy ID. Reuse existing account
IDs for enrollments and sample submissions and refresh the requested demo
password. Preserve account emails, legacy records, submissions and reviews.
Reject role or course-owner mismatches transactionally.

## Why our defenses missed it

Tests covered empty databases and repeated seeds, but not registration before
seeding. Both earlier paths used the same IDs and could not expose the collision.

## What changed beyond the fix

A regression test creates a registered username alongside a legacy record and
checks login hashes, assignment visibility, review eligibility, and preservation
of earlier work. Live login and assignment reads were verified for both students.
