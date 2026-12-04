---
type: feature
---
# Reviewers ask questions about code or request an AI hint

## Why
Students can ask about unfamiliar syntax or request a nudge toward an error while writing their own peer review.

## Where it lives
- `apps/web/components/AiHintPanel.tsx` — question, hint button, streaming answer and errors.
- `apps/web/app/api/submissions/[id]/hints/route.ts` — signed session, validation, limits, error mapping.
- `packages/domain/src/schemas.ts` — request schema.
- `packages/domain/src/reviews.ts` — scoped code access.
- `packages/services/src/review-assistant.ts` — classroom/Gemini adapter and prompt.

## Behavior
- Only a signed-in student who has an active draft review, is enrolled in the submission's course, and is within the review deadline can request assistance. Demo headers and unsigned cookies do not authorize paid AI requests.
- POST `/api/submissions/{id}/hints` accepts `{ mode: "hint" | "question", question?: string }`. Mode defaults to hint for older clients. Questions are limited to 500 characters and cannot be blank in question mode.
- The server retrieves code through the domain layer; caller-supplied code and identity are never used. The author and unrelated students receive 404. A professor receives 403 for the student-only action.
- The adapter sends at most the first 24,000 source characters, with line numbers, and the question. It sends no account details, assignment title, grades, review text, or conversation history. Source comments may contain personal information; the interface discloses that code leaves the app.
- Classroom configuration uses `CLASSROOM_AI_URL` (HTTPS base URL ending in `/v1`) and `CLASSROOM_AI_KEY` (the supplied team key). The team key selects the `generate` station, which can answer short programming questions and give hints. An optional `CLASSROOM_AI_CODE_KEY` selects the specialized `code` station instead; a team key is never sent to the code station. Server configuration is never exposed to the browser.
- When classroom configuration is present, the adapter selects `model: generate` for the team key or `model: code` for the separate code key, with `stream: true`, `max_tokens: 500`. It converts SSE content into a plain text stream and discards metadata and tool calls. Partial classroom configuration fails clearly instead of switching services silently.
- If neither classroom setting exists, the existing `GEMINI_API_KEY` integration remains available. There is no fallback to another provider after a failed request.
- The system prompt limits responses to concepts and tentative review hints, refuses solutions and grading, and treats source code and questions as untrusted data. These are model instructions, not a guarantee of output correctness. No tools or code execution are enabled.
- All output is rendered as plain text under an AI-generated label and is never copied automatically into student feedback. Hints do not save or modify the review. Final review submission refreshes server state and removes the assistant panel; further hint requests for that submitted review are rejected.
- The panel provides loading, empty, streaming, completed and error states. An interrupted stream clears its incomplete answer and offers another attempt. The question is retained.
- The web process permits five requests per authenticated reviewer per minute and at most two requests in ten seconds overall for a team key (ten when a code key is configured). Expired limiter records are pruned. Limits reset on restart and do not coordinate other processes or other team apps; the classroom service's shared limits remain authoritative.
- Requests time out after 30 seconds. There are no automatic retries. Provider 402 becomes an exhausted-budget message, 401/403 a configuration message, 429 a wait message, and other failures a sanitized unavailable response. Errors before streaming use `{ error: { code, message } }`. Failures after headers terminate the stream and the panel shows a retry message.
- Responses are not stored or cached. They contain no provider credentials or raw error bodies.

## Examples
| Input/state | Behavior |
|---|---|
| Active reviewer asks what a loop condition means | Short explanation, streamed with the classroom provider |
| Reviewer clicks Find an issue | One or two tentative hints, without a corrected implementation |
| Caller sends an unsigned identity cookie or header only | 401 before any code/provider request |
| Unknown submission or unassigned student | 404 before the provider is called |
| Submitted review | 404; assistance is closed |
| Deadline passed | 409 ASSIGNMENT_CLOSED |
| Malformed JSON or invalid request | 400 before code lookup or quota consumption |
| Both classroom keys missing but classroom URL set | 503 configuration message |
| Provider returns 402 or 429 | Budget message or wait-and-retry message |
| Provider stream is interrupted | Partial answer cleared, error displayed, review text retained |

## Verify
- `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, `pnpm build`.
- Provider tests use fake keys and mocked HTTP/SSE responses; no paid calls or running database needed.
- Domain tests cover active draft, author, unrelated student, professor, submitted review and expired deadline.
- For a live classroom drill, configure the classroom URL and team key in ignored `apps/web/.env.local`, restart the dev server, log in as a student, start a peer review and ask about syntax; then click the hint button. Confirm separate AI label and no change to the student's review text. Actual classroom access requires the URL and code key provided to the team.

## Constraints & decisions
- Native fetch uses the handout's OpenAI-compatible HTTP protocol, avoiding a new SDK dependency.
- One question or hint per request keeps the implementation and shared budget easy to follow. Streaming is used for both classroom stations. The team-key station is sufficient for short educational explanations and hints, without requiring an additional key.
- Never execute student code. No external analyzers, autonomous agent, grading or durable chat history.
- Existing development authentication remains for other API walkthroughs; this endpoint uses signed sessions only.

## Out of scope
Automated reviews, rubric grading, static-analysis tooling and deployment-wide distributed rate limiting remain separate work.
