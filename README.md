# CodeLens

A peer code review platform for computer science courses: students submit code, review each other's work, and get feedback from both peers and AI, while professors keep control of assignments and grades.

**Live:** not deployed yet (target: Azure Container Apps, see [deploy spec](docs/specs/deploy.md))

## What it does

Today:

- Professors create assignments; students submit code once per assignment, before the due date ([spec](docs/specs/review/peer-review-api.md))
- Students review a classmate's submission; the author sees the review without the reviewer's name ([spec](docs/specs/review/peer-review-api.md))
- Reviewers can ask the optional AI assistant about syntax or request a hint while writing a draft ([spec](docs/specs/review/ai-hints.md)). Classroom setup works with the supplied team key through the generate station; an optional separate code key selects the code station. Credentials stay on the server.

Planned (not built yet): inline comments on code, rubrics, automatic anonymous reviewer pairing, AI shadow reviews run by the background worker, human vs AI comparison, reviewer profiles, professor grading.

## How it works

1. A professor creates an assignment and review rubric.
2. Students submit their code.
3. CodeLens assigns each submission to one or more student reviewers.
4. Students review the code without seeing AI feedback.
5. AI independently reviews the same submission in the background.
6. CodeLens groups similar findings from humans and AI.
7. The professor confirms which findings are valid.
8. Reviewer profiles are updated based on what each reviewer found, missed, or incorrectly flagged.
9. Future review assignments can use these profiles instead of relying only on random pairing.

Steps 1, 2 and 4 work through the API today. The rest are on the roadmap.

## Tech stack

Built on the [CTP C12 starter](https://github.com/CUNYTechPrep/ctp-starter).

| Layer | What we use |
|---|---|
| Web app + API | Next.js (App Router), React, TypeScript, Tailwind. The API is Next.js route handlers under `apps/web/app/api/` |
| Validation + queries | Zod schemas and Prisma queries in `packages/domain` |
| Database | PostgreSQL through Prisma. Local dev runs an embedded Postgres; tests use in-memory PGlite |
| Background worker | `apps/worker`, a separate Node process that polls an Azure Storage queue (Azurite locally). This is where AI reviews and static analysis will run |
| Tests | Vitest |
| CI | GitHub Actions on every PR: install, Prisma generate, typecheck, test, build |
| Deploy target | Azure: Container Apps for the web app, Azure Database for PostgreSQL, Azure Storage for blobs and queues |
| Package manager | pnpm workspaces + Turborepo |

The reviewer and AI features read submitted code without executing it. Students can optionally run their own draft using a separately configured sandbox; results do not submit or grade their work.

## Repository structure

```text
CodeLens/
├── apps/
│   ├── web/          # Next.js app: pages + API route handlers
│   ├── worker/       # background job processor (queue consumer)
│   ├── db-server/    # local-dev embedded Postgres; applies migrations on boot
│   └── migrate/      # migration runner for CI/Azure + seed script
├── packages/
│   ├── db/           # Prisma schema, SQL migrations, Prisma client
│   ├── domain/       # Zod schemas + queries used by the web app (and their tests)
│   ├── auth/         # current-user helper (dev stub until real auth)
│   ├── services/     # Azure blob/queue clients (Azurite locally)
│   └── log/          # shared pino logger
├── tests/integration # repo-level PGlite smoke test
├── docs/             # specs, ADRs, runbooks, postmortems
└── .github/          # CI workflow, issue and PR templates
```

## Run it locally

No Docker and no cloud account needed. Always use `pnpm`, not `npm`.

```bash
pnpm install
pnpm prisma:generate     # typed DB client
pnpm dev                 # web + worker + local Postgres + Azurite
```

In a second terminal, with `pnpm dev` still running:

```bash
pnpm db:seed             # demo logins, course, three assignments, sample submissions
```

Check it worked: open `http://localhost:3000/api/health`. It should return `{"status":"ok","db":"ok"}`.

The app is at `http://localhost:3000`. Sign in with `prof`, `student-a`, or `student-b` (password `123` for all three), or register as a student. Both demo students are enrolled in Demo Course. Open **Array statistics — review practice** to review the other student’s sample code and try the AI assistant. **Word frequency — submission practice** starts empty for testing the editor; **Input validation — overdue example** demonstrates closed submissions. Rerunning the seed refreshes demo credentials and assignment deadlines while preserving submissions, reviews, and grades. The course API supports creating courses, joining with a code, and rotating a course code. The selected session is stored in an HTTP-only cookie. The [API spec](docs/specs/review/peer-review-api.md#verify) has a full curl walkthrough.

If the database gets into a bad state: stop `pnpm dev`, run `pnpm db:reset`, start `pnpm dev` again, then re-seed.

## Tests and checks

```bash
pnpm test                # unit + integration tests (PGlite, no services needed)
pnpm test:integration    # repo-level smoke test
pnpm typecheck
pnpm build
```

Run all of these before pushing. CI runs the same set on every pull request, and a PR needs a green check plus one approval to merge.

## Environment variables

Local dev needs none. `.env.example` lists every variable, including the ones Azure will need later (`DATABASE_URL`, `AZURE_STORAGE_CONNECTION_STRING`, `PG_POOL_MAX`). Never commit a `.env` file.

## Docs

Behavior lives in [`docs/specs/`](docs/specs/), decisions in [`docs/adr/`](docs/adr/), procedures in [`docs/runbooks/`](docs/runbooks/), bug history in [`docs/postmortems/`](docs/postmortems/). Start at [`docs/README.md`](docs/README.md).

## Team

- Aman Fatima ([@AF-01af](https://github.com/AF-01af))
- Wajahat Mahmood ([@wajm1](https://github.com/wajm1))

Roles and working agreement: [TeamCharter.md](TeamCharter.md).

## Contributing

Workflow, ground rules, and the documentation system: [`CONTRIBUTING.md`](CONTRIBUTING.md). Agent conventions: [`AGENTS.md`](AGENTS.md).

CodeLens is a CISC 4900 semester project, built in CUNY Tech Prep C12.

## Optional code execution

CodeLens needs a dedicated [Judge0 CE](https://github.com/judge0/judge0) sandbox to run a student's draft; it never executes student code in the web server. Set `JUDGE0_URL` to the sandbox's HTTPS base URL and optionally `JUDGE0_API_KEY` in `apps/web/.env.local`, then restart `pnpm dev`. The deployment must support `wait=true` and language IDs 50 (C), 54 (C++), 62 (Java), and 71 (Python). Configure the sandbox itself to enforce network isolation, CPU, memory, output and time limits. Source code and standard input are sent to that service, so use a sandbox approved for course data. The run button reports that execution is unavailable until a service is configured. No sandbox is bundled with this repository.

### Try a cross-device review

Start the app and seed the demo course as described above. Both devices must reach the same CodeLens deployment and database. Separate localhost installations have separate data.

1. Sign in as `student-a`, open **Word frequency — submission practice**, choose a language and save a draft. Sign into the same account in a fresh browser session and submit the restored source. Repeat as `student-b`.
2. Open a peer submission, choose a line number or **Add line comment**, and enter a summary. Wait for the saved confirmation, reopen the review, and submit. The author can read the numbered excerpt in **Feedback inbox**.
3. Sign in as `prof` and open the assignment to inspect feedback coverage. For grading, create an assignment with a rubric. Saving grades is private. Publishing makes the scored criteria visible to the author.
