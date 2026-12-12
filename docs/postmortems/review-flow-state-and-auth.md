# Completed reviews retained an active assistant and signed-out APIs returned 500

**Spec:** `docs/specs/review/peer-review-api.md`, `docs/specs/auth.md`

## Report

During a full local browser walkthrough, final review submission left the AI
panel visible. Clicking it then showed Review was not found, because the domain
correctly disallowed assistance for submitted reviews. Separately, signed-out
assignment API calls returned 500 instead of 401.

## Expected vs actual

Submitted reviews are locked and no longer eligible for hints. The UI changed
only the review form while keeping the old server-provided draft state in the
assistant. The auth contract expected a login response, but the missing-session
exception was treated as an unexpected server failure.

## Root cause

ReviewForm set its local done state without refreshing the parent server
component. currentUserId threw a generic Error that the shared mapper could
not distinguish from a server defect. Review text also remained editable while
requests were in flight, allowing the saved message to describe an older value.

## The fix

Refresh server data on final submission and on already-submitted retry recovery.
Disable review text while saving or submitting. Use a typed AuthenticationError,
map it to the standard 401 response, and redirect signed-out review pages to login.

## Why our defenses missed it

Domain tests verified submitted-review locking but did not cover the stale UI.
The signed-out endpoint was previously covered only through domain user lookup,
which did not exercise the missing-session exception from the auth helper.

## What changed beyond the fix

A regression test covers auth-to-HTTP error mapping. Manual browser checks with
both demo accounts covered code submissions, connection failure and retry,
draft save/reload, live AI explanations and hints, final submission, removal of
the assistant, read-only reload, and anonymous feedback on the author dashboard.
HTTP checks also covered duplicates, self-review rejection, submitted-review
locking, forbidden post-submission AI access and professor visibility. A fresh
Flow check assignment holds the two sample submissions and reviews; prior demo
assignments and user work were not reset.
