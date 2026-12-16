# CodeLens

A peer code review platform for computer science courses: students submit code and review each other's work, with optional AI hints for reviewers, while instructors keep control of assignments and grades.

**Live:** https://codelens-five-lyart.vercel.app (deployed on Vercel with a Neon Postgres database). To run it locally, use `pnpm demo` (see [Present the demo](#present-the-demo)).

## What it does

Instructors create courses, publish assignments, allocate peer reviews, check participation, export CSVs, and grade against a rubric. Students join with a code, save drafts, submit code, review classmates anonymously, and revise after feedback. Original code stays attached to its line comments. Optional AI hints are requested explicitly by the reviewer.

## Tech stack

Built on the [CTP C12 starter](https://github.com/CUNYTechPrep/ctp-starter).

| Layer | What we use |
|---|---|
| Web app + API | Next.js (App Router), React, TypeScript, Tailwind. The API is Next.js route handlers under `apps/web/app/api/` |
| Validation + queries | Zod schemas and Prisma queries in `packages/domain` |
| Database | PostgreSQL through Prisma. Local dev runs an embedded Postgres; tests use in-memory PGlite |
| Background worker | `apps/worker`, a separate Node process that polls an Azure Storage queue (Azurite locally). AI reviews and static analysis are planned, not built |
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
│   ├── auth/         # password hashing and signed sessions
│   ├── services/     # Azure blob/queue clients (Azurite locally)
│   └── log/          # shared pino logger
├── tests/integration # repo-level PGlite smoke test
├── docs/             # specs, ADRs, runbooks, postmortems
└── .github/          # CI workflow, issue and PR templates
```

## Present the demo

From the repository root, run `pnpm demo` and open [the local presentation workspace](http://localhost:3100). It starts a separate temporary PostgreSQL database, applies migrations, and seeds a fresh classroom on every launch. Press Ctrl+C to end the rehearsal. Your usual development database is preserved. On a new checkout, run `pnpm install` and `pnpm prisma:generate` first.

## Run it locally

No Docker and no cloud account needed. Always use `pnpm`, not `npm`.

```bash
pnpm install
pnpm prisma:generate     # typed DB client
pnpm dev                 # web + worker + local Postgres + Azurite
```

In a second terminal, with `pnpm dev` still running:

```bash
pnpm db:seed             # local demo accounts and classroom examples
```

Check it worked: open `http://localhost:3000/api/health`. It should return `{"status":"ok","db":"ok"}`.

Open [CodeLens](http://localhost:3000), choose **Sign in**, and use the following local demo accounts. The password is `123`. On a fresh demo:

| Account | What to show |
| --- | --- |
| student-a | In **Find the average**, resume the draft review on Student B’s source. Submit it. In **Balanced brackets**, continue the saved Python draft and submit it. **Shopping cart total** shows the original, version 2, and a published 10/10. |
| student-b | Open **Feedback** to see Student A’s submitted review, then open **Find the average** and choose **Revise after feedback**. The cart grade is still private. **FizzBuzz** shows a missed deadline. |
| prof | Open **Balanced brackets** to compare submissions with the roster, assign peer reviews, filter for students awaiting feedback, and export participation. Open **Shopping cart total** to compare a published grade with a private draft. |
| student-c | This student has submitted **Balanced brackets** in **Data Structures Lab · Demo**. After A submits, sign in as prof and click **Assign peer reviews**. Under **Manage unfinished reviews**, change B reviewing A to C reviewing A. |

**Palindrome checker** is open for a fresh submission. The demo seed refreshes deadlines on its five lessons and preserves existing work. Use a separate local database for a pristine walkthrough. A conflicting account stops the seed before it changes any records.

Keep the terminal running `pnpm dev` open while you seed and present. The database starts alongside the web app.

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

1. Sign in as `student-a`, open **Palindrome checker**, choose a language and save a draft. Sign into the same account in a fresh browser session and submit the restored source. Repeat as `student-b`.
2. Open a peer submission, choose a line number or **Add line comment**, and enter a summary. Wait for the saved confirmation, reopen the review, and submit. The author can read the numbered excerpt in **Feedback inbox**.
3. Sign in as `prof` and open the assignment to inspect feedback coverage. For grading, create an assignment with a rubric. Saving grades is private. Publishing makes the scored criteria visible to the author.
