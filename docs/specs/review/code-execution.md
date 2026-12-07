---
type: feature
---
# Students run their own draft code in a configured sandbox

## Why
A student can inspect their program's output while working on an assignment before submitting it for peer review.

## Where it lives
- `apps/web/components/DashboardActions.tsx` and `SubmissionEditor.tsx` — run control, input, status, output and language selection.
- `apps/web/app/api/assignments/[id]/run/route.ts` — signed-session authorization, validation, limits, sandbox request and error mapping.
- `packages/domain/src/schemas.ts` — input validation.

## Behavior
A student signed in with an active session may run their own draft on an assignment they can access before the submission deadline. The source is supplied by the student in the submission editor, never taken from a peer's submission. The selected language is C, C++, Java or Python. The student may provide standard input. The interface explains that source and input go to the configured sandbox and that running is separate from submitting or grading.

A server-configured, dedicated Judge0 CE service handles compilation and execution; the CodeLens server and reviewer browser do not execute the source. The request limits source to 30,000 characters, stdin to 4,000 characters, output fields to 16,000 characters each, two seconds of CPU time, five seconds wall time, 128 MB memory and requests that the sandbox disable networking. It is the sandbox operator's responsibility to enforce isolation and hard resource limits. The web process limits each user to five requests per minute; this limit is not shared across replicas. Requests time out after 20 seconds. Nothing is saved or graded by the run action. The editor keeps its content on errors. If the runner isn't configured, the interface reports that it is unavailable. Execution results, compiler output, stdout and stderr are displayed as plain text.

## Examples
| Input/state | Behavior |
|---|---|
| Signed-in student runs Python source before deadline | Request is sent to sandbox and result displayed |
| No sandbox URL | 503 with setup message; no execution |
| Signed-out, foreign assignment, or closed assignment | Rejected before calling sandbox |
| Source too long | Validation error, draft preserved |
| Sandbox times out | Error displayed, draft preserved |

## Verify
`pnpm test:integration` checks authorization, deadline, validation and sandbox request behavior using a mock service. Configure a dedicated Judge0 CE instance as described in README and exercise each supported language, compilation error, stdin, timeout, output limit and disabled networking against that instance before use. No live sandbox is configured in the repository.

## Constraints & decisions
A sandbox service is required: CodeLens must not run arbitrary student programs in its server process. `JUDGE0_URL` is an HTTPS server setting, and optional `JUDGE0_API_KEY` is a server-only `X-Auth-Token`. Judge0 language IDs 50, 54, 62 and 71 must be supported by the service. `wait=true` must be enabled. Resource flags are requests, not proof that a remote deployment enforces isolation.

## Out of scope
Running another student's submission from the review page, tests against assignment rubrics, persistent execution history, background jobs and auto-grading.
