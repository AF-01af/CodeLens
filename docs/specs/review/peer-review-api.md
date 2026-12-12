---
type: feature
---
# Professors post assignments, students submit code and review each other through the API

## Why
The core classroom loop has to exist before anything smarter can sit on top of it: a professor posts an assignment, a student submits code, a classmate reviews it, and the author reads the feedback without learning who wrote it.

## Where it lives
- `packages/domain/src/` — Zod schemas (`schemas.ts`), queries (`assignments.ts`, `submissions.ts`, `reviews.ts`, `users.ts`), error mapping (`errors.ts`)
- `packages/domain/tests/peer-review.test.ts` — integration tests on PGlite
- `apps/web/app/api/` — route handlers: `me`, `assignments`, `assignments/[id]`, `assignments/[id]/submissions`, `submissions/[id]`, `submissions/[id]/reviews`, `reviews/[id]`
- `apps/web/lib/route.ts` — turns thrown errors into the standard error response
- `packages/db/prisma/` — `User`, `Assignment`, `Submission`, `ReviewPairing`, `Review` models; migration `0002_one_submission_one_pairing.sql`
- `apps/migrate/src/seed.ts` — demo users

## Behavior
Every handler follows the server entry ritual in [web.md](../web.md): identity from `currentUserId()`, Zod validation, a query scoped by that user, then error mapping. The client never sends a user id in the body.

| Method | Path | Who | Success |
|---|---|---|---|
| GET | `/api/me` | anyone with a user row | 200 current user |
| GET | `/api/assignments` | student: assignments in enrolled courses; professor: their own | 200 list, by due date |
| POST | `/api/assignments` | professor | 201 assignment owned by the caller |
| GET | `/api/assignments/{id}` | student: assignments in enrolled courses; professor: their own | 200 |
| POST | `/api/assignments/{id}/submissions` | student | 201 submission |
| GET | `/api/assignments/{id}/submissions` | professor who owns it: all; student: only their own | 200 list |
| GET | `/api/assignments/{id}/review-candidates` | student who submitted to the assignment | 200 eligible anonymous submission ids |
| GET | `/api/submissions/{id}` | author, assignment's professor, or a student who reviewed it | 200 |
| POST | `/api/submissions/{id}/reviews` | assignment participant who is not the author | 201 review |
| POST | `/api/submissions/{id}/reviews/start` | assignment participant who is not the author | 201 resumable draft pairing |
| GET | `/api/submissions/{id}/reviews` | author and professor: all reviews; a reviewer: only their own | 200 list |
| GET | `/api/reviews/{id}` | reviewer, submission author, assignment's professor | 200 |
| PATCH | `/api/reviews/{id}` | student reviewer who owns a draft | 200 updated review |

Request bodies:

- Assignment: `{ "courseId": string, "title": string, "description": string, "dueDate": ISO date, "reviewDueDate"?: ISO date }`. The professor must own the course. If omitted, the review deadline is 72 hours after the submission deadline.
- Submission: `{ "code": string }`
- Review: `{ "content": string, "status": "DRAFT" | "SUBMITTED" }` (status defaults to `SUBMITTED`)
- Review patch: at least one of `{ "content": string, "status": "DRAFT" | "SUBMITTED" }`

Rules:

- The current identity must match a user row; otherwise 401 `UNAUTHENTICATED`.
- Wrong role for the action (student creating an assignment, professor submitting or reviewing) is 403 `FORBIDDEN_ROLE`.
- A student reviewing their own submission is 403 `SELF_REVIEW_NOT_ALLOWED`.
- Review candidates disclose only submission id and submission time. A student must have their own submission for that assignment to list or start peer reviews. The assignment must be visible under the assignment visibility policy. At or after its review deadline, the candidate list is empty and start/create/update calls return 409 `ASSIGNMENT_CLOSED` for draft reviews.
- A submission accepts at most three reviewers. Full submissions are omitted from candidates; `startReview` and `createReview` return 409 `REVIEW_LIMIT_REACHED` if capacity is exhausted.
- Starting a review creates an empty draft and pairing; only then can that reviewer read the code. Concurrent starts for the same student/submission serialize on the submission row and return the same draft. A submitted review remains locked and returns 409 `REVIEW_ALREADY_SUBMITTED`.
- A second submission by the same student for the same assignment is 409 `DUPLICATE_SUBMISSION`. A database unique index backs this check.
- A second direct review of the same submission by the same student is 409 `DUPLICATE_REVIEW`. A database unique index backs this check; concurrent starts are idempotent and return the created draft instead of exposing a unique-index conflict.
- Each submission has at most three reviewer pairings. Pair claims lock the submission row before checking capacity, so concurrent claims cannot overbook it.
- A reviewer updates their own draft with `PATCH /api/reviews/{id}`. The patch may change content, leave the status as `DRAFT`, or transition it to `SUBMITTED`; submitted reviews cannot be changed or returned to draft. Other users cannot patch the review.
- Submitting at or after `dueDate` is 409 `ASSIGNMENT_CLOSED`.
- Unknown ids, and resources the caller is not allowed to see, are 404 `NOT_FOUND`, never 403.
- Invalid bodies are 400 `VALIDATION_ERROR`; malformed JSON is 400 `INVALID_JSON`.
- Writing a review creates the `ReviewPairing` and the `Review` in one transaction.
- When the author reads a review, `reviewerId` is `null`. The professor and the reviewer see the real id.
- `submittedAt` on a review is `null` while the status is `DRAFT`.
- `submittedAt` records the time a draft transitions to `SUBMITTED`.
- Errors use one shape: `{ "error": { "code": "...", "message": "..." } }`. Unexpected errors are logged and return 500 `INTERNAL_ERROR` with no details.

## UI States
```mermaid
  stateDiagram-v2
  empty: empty
  empty: text blank, both buttons disabled
  ready: ready
  ready: text typed, Save draft and Submit enabled
  saving: saving
  saving: Save draft says Saving..., both disabled
  saved: saved
  saved: green Draft saved, text kept, Save draft disabled
  submitting: submitting
  submitting: Submit says Submitting..., both disabled
  invalid: invalid
  invalid: red message, text kept, buttons off until edited
  retryable: retryable
  retryable: red message, text kept, buttons enabled
  blocked: blocked
  blocked: red message only, form gone
  conflict: conflict
  conflict: red message only, form gone
  locked: locked
  locked: read-only text, You already submitted this
  done: done
  done: Review submitted, form gone
  loadFailed: loadFailed
  loadFailed: page shows message, no form

  [*] --> empty: no review yet
  [*] --> ready: draft loaded
  [*] --> locked: already submitted
  [*] --> loadFailed: lookup failed

  empty --> ready: type
  ready --> empty: clear text
  ready --> saving: save draft
  ready --> submitting: submit

  saving --> saved: 200 or 201
  saved --> ready: type
  saved --> submitting: submit

  saving --> invalid: 400
  saving --> retryable: network died or 5xx
  saving --> blocked: 403 or 404
  saving --> conflict: 409

  submitting --> done: 200 or 201
  submitting --> invalid: 400
  submitting --> retryable: network died or 5xx
  submitting --> blocked: 403 or 404
  submitting --> conflict: 409

  invalid --> ready: type
  retryable --> saving: save draft
  retryable --> submitting: submit
  retryable --> retryable: type (message stays)
```

## Browser workflow

The review textarea is disabled while a save or submission is in flight. After
a successful final submission (including recovery from an already-submitted
retry), the page refreshes its server data so the AI panel closes immediately.
The submitted review remains locked and the author sees anonymous feedback.


- The professor selects an owned course when creating an assignment. The form interprets the submission deadline in the browser’s local time zone and sends an ISO timestamp. A local time that falls in a daylight-saving gap is rejected with a field message.
- The dashboard shows submission and peer review deadlines separately. Dates render in UTC on the server and use the viewer’s device time zone after hydration. Deadline checks use the original timestamps.
- At the review deadline, the dashboard closes the candidate list even if it was loaded earlier. The API enforces the same deadline independently.

The dashboard lets a signed-in professor create assignments and inspect submissions and submitted reviews. Students can submit code, start a review from the anonymous candidate list, and read anonymous feedback on their own submission. Starting a review creates the pairing and an empty draft before the source is displayed; the reviewer can then save or submit through the existing review form.

## Local demo data

`pnpm db:seed` provisions the demo professor (`prof`) and students (`student-a`,
`student-b`), all with password `123` stored as salted hashes. Both students are
enrolled in Demo Course. Three stable assignments demonstrate reviewing sample
submissions, submitting new code, and closed overdue submissions. Each student
has one sample submission in the review-practice assignment and can start a review
of the other's code and use the AI assistant while the review remains a draft.
The seed creates no reviews, so starting and submitting one exercises the normal
workflow. Rerunning updates demo passwords and sample deadlines without deleting
or resetting any submission, review, or grade. The seed runs transactionally and
rejects production mode. `tests/integration/demo-seed.test.ts` verifies demo logins,
review eligibility, AI code access, overdue rejection, and rerun preservation.

If a demo username was registered separately, the seed reuses that account and
sets its demo password, preserving its ID and email. Enrollment and sample
submissions use the resolved account ID. Legacy records and their work remain.

## Examples

| State / input | Behavior |
|---|---|
| `demo-user` (professor) POSTs an assignment due next week | 201, `professorId: "demo-user"` |
| `student-a` POSTs an assignment | 403 `FORBIDDEN_ROLE` |
| `student-a` submits, then submits again | 201, then 409 `DUPLICATE_SUBMISSION` |
| `student-a` submits to an assignment whose due date has passed | 409 `ASSIGNMENT_CLOSED` |
| `student-b` GETs `student-a`'s submission before reviewing it | 404 |
| `student-b` reviews `student-a`'s submission | 201; `student-b` can now GET the submission |
| `student-b` has no submission in the assignment | candidate list is empty; direct start/create returns 404 `NOT_FOUND` |
| Three students already review the same submission | candidate omitted; another start/create returns 409 `REVIEW_LIMIT_REACHED` |
| Review is started at or after the peer review deadline | candidate list is empty; start/create returns 409 `ASSIGNMENT_CLOSED` |
| A draft is updated at or after the peer review deadline | 409 `ASSIGNMENT_CLOSED`; the draft is unchanged |
| Two start requests for the same reviewer/submission arrive together | both return the same draft; one pairing and one review exist |
| `student-b` PATCHes their draft review | 200 with updated content; setting `status` to `SUBMITTED` records its submission time |
| `student-a` lists reviews on their submission | `reviewerId: null` on each |
| `student-a` reviews their own submission | 403 `SELF_REVIEW_NOT_ALLOWED` |
| A second professor GETs the first professor's assignment | 404 |
| `x-user-id: nobody` | 401 `UNAUTHENTICATED` |
| POST assignment with `"title": ""` | 400 `VALIDATION_ERROR` |

## Verify
Automated (no running services needed):

```bash
pnpm --filter @project/domain test    # or: pnpm test
```

Manual walkthrough against the local database. Start `pnpm dev`, run `pnpm db:seed` once, then in another terminal:

```bash
BASE=http://localhost:3000/api
JSON='Content-Type: application/json'

# The seeded professor creates an assignment in the demo course
ASSIGNMENT=$(curl -s -X POST "$BASE/assignments" -H "$JSON" -H 'x-user-id: demo-user' \
  -d '{"courseId":"demo-course","title":"Linked List","description":"Implement a singly linked list.","dueDate":"2099-10-15T23:59:00Z"}')
echo "$ASSIGNMENT"
ASSIGNMENT_ID=$(echo "$ASSIGNMENT" | python3 -c 'import sys,json; print(json.load(sys.stdin)["id"])')

# Student A submits
SUBMISSION=$(curl -s -X POST "$BASE/assignments/$ASSIGNMENT_ID/submissions" -H "$JSON" \
  -H 'x-user-id: student-a' -d '{"code":"public class LinkedList { }"}')
echo "$SUBMISSION"
SUBMISSION_ID=$(echo "$SUBMISSION" | python3 -c 'import sys,json; print(json.load(sys.stdin)["id"])')

# Student B reviews it
curl -s -X POST "$BASE/assignments/$ASSIGNMENT_ID/submissions" -H "$JSON" \
  -H 'x-user-id: student-b' -d '{"code":"public class ReviewerExample { }"}'; echo
curl -s -X POST "$BASE/submissions/$SUBMISSION_ID/reviews" -H "$JSON" \
  -H 'x-user-id: student-b' \
  -d '{"content":"The null case is not handled before accessing next.","status":"SUBMITTED"}'; echo

# Student A tries to review their own submission: expect 403 SELF_REVIEW_NOT_ALLOWED
curl -s -X POST "$BASE/submissions/$SUBMISSION_ID/reviews" -H "$JSON" \
  -H 'x-user-id: student-a' -d '{"content":"Looks great!"}'; echo

# Student A reads the reviews: reviewerId is null
curl -s "$BASE/submissions/$SUBMISSION_ID/reviews" -H 'x-user-id: student-a'; echo

# The professor reads the same reviews: reviewerId is student-b
curl -s "$BASE/submissions/$SUBMISSION_ID/reviews" -H 'x-user-id: demo-user'; echo

# Student A tries to create an assignment: expect 403 FORBIDDEN_ROLE
curl -s -X POST "$BASE/assignments" -H "$JSON" -H 'x-user-id: student-a' \
  -d '{"courseId":"demo-course","title":"x","description":"y","dueDate":"2099-01-01T00:00:00Z"}'; echo
```

Re-running the walkthrough creates a new assignment each time, so the duplicate checks don't get in the way.

## Constraints & decisions
- The signed session supplies identity for the classroom UI. See [authentication](../auth.md).
- **Course visibility.** Students see assignments in their enrolled courses. Professors create and inspect assignments in the courses they own.
- **Reviewers pick eligible submissions themselves.** There is no automatic pairing algorithm yet. A reviewer must have submitted to the assignment, the deadline must be open, and the target must have fewer than three reviewers; the candidate endpoint applies the same rules.
- **Roles and review status are stored as text**, matching the reviewed `0001_init` migration. Zod enforces the allowed values at the edge.
- **Code is stored as text** in `Submission.codeFileContent`. Submitted peer source is immutable. Optional draft execution is described in [code execution](code-execution.md).
- Queries live in `packages/domain` and are imported only by the web app ([ADR-0009](../../adr/0009-domain-web-only.md)).

## Out of scope
- Automatic anonymous reviewer pairing — no spec yet
- AI shadow reviews and static analysis (will run in `apps/worker`) — no spec yet

### Professor feedback coverage

The assignment dashboard counts submissions with at least one finalized review. Filtering to students awaiting feedback shows the submitted authors with zero finalized reviews. Each row includes the number of reviews in progress. Draft text is private. Students who have yet to submit are outside the coverage denominator.

### Anchored reviews and feedback

A line comment belongs to a review of one immutable submitted source. Ranges are one-based and inclusive. The owner can change or remove draft comments. Saving compares the edited revision and writes comments, summary and status in one transaction. Completed reviews are read-only. The author inbox shows finalized feedback and can mark it read repeatedly. Releasing a draft archives its confirmed contents privately and frees its slot.

### Assessment

A professor can define an ordered points rubric when creating an assignment. The rubric is fixed for its lifetime. Partial grades stay private. Publishing requires every criterion, validates bounds and snapshots scores, rubric, feedback and the server-computed total. Later edits stay private until published again. Legacy assignments can collect reviews without a rubric.

### Verification

Run the feedback-coverage and assessment integration tests. In a separate browser session, restore the student's draft, submit it, open the peer's draft and publish a line comment. Open the anonymous feedback as its author and check the numbered source excerpt. Verify the professor sees both submitted students in coverage.

The professor queue loads source and finalized feedback when a submission is expanded. Its first page displays 25 submitted students. Enrolled students missing submissions appear separately. Candidate order prioritizes fewest finalized reviews, then fewest reserved slots, oldest submission and stable ID.

## Demo classroom and revisions

The optional local seed creates two clearly labeled courses. Professor-owned assignment participation includes missing students, outgoing review completion, incoming feedback and grade publication. CSV export follows the visible search and filters. Assigning reviews fills outstanding reviewer quotas among enrolled submitters and skips existing pairings and self-review. A repeated allocation reports how many additional assignments were possible.

After receiving submitted feedback, the author can save a new numbered version and a change note until the review deadline or grade publication. Reviewers always see the original version. Only the author and owning professor can read revision history. Notifications link to the associated assignment and are readable only by the recipient.

Run `pnpm test:integration` for the demo walkthrough, revision conflicts, anonymous feedback and grade visibility.

Only the owning professor can release or reassign a draft review. Reassignment archives the previous draft and gives an eligible replacement a fresh draft before the review deadline.

The course owner can confirm removal of a student from the roster. Removing enrollment revokes student access to course work and preserves records and enrollment in other courses. Removal also archives the student's unfinished reviews in that course and frees their slots. A valid join code allows re-enrollment.
