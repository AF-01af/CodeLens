# @project/migrate — the migration CLI and seed script

One-shot tools for managing the database schema and seed data. CI uses these
against a Postgres service container; local dev rarely needs them because the
db-server auto-applies migrations on boot.

## What it does

| Script | Command | Purpose |
|---|---|---|
| `src/index.ts` | `pnpm db:migrate` | Apply pending migrations over the wire |
| `src/seed.ts` | `pnpm db:seed` | Seed demo accounts, assignments and submissions |

## Dependencies

- `@project/db` — `applyMigrations` for running SQL migration files
- `pg` — the PostgreSQL client driver

## Consumers

Developers and CI. No code imports from `@project/migrate`.

## Local dev

```bash
pnpm db:migrate      # apply pending migrations
pnpm db:seed         # seed demo data (safe to re-run — upserts)
```

Requires the database server running (start it with `pnpm dev` or `pnpm db:dev`).

## The seed data

The local demo logins are `prof`, `student-a`, and `student-b`, all with password
`123` stored as salted hashes. Both students are enrolled in Demo Course.

The seed includes three assignments: Array statistics (two imperfect submissions
ready for peer review and AI hints), Word frequency (empty, for submission practice),
and Input validation (overdue, for checking deadline handling).

Run `pnpm db:seed` with the database available. Stable IDs and a transaction prevent
duplicates or a partial setup. Rerunning refreshes the three demo credentials and
sample assignment deadlines (seven days to submit and fourteen days to review);
it preserves existing course join codes, submission edits, reviews and grades.
The overdue example stays overdue. Other accounts and assignments are untouched.
Already-submitted reviews remain locked; rerunning is not a review reset.
A hosted database needs `DEMO_PASSWORD` (12 to 128 characters), which replaces `123` for every demo account.
Production mode rejects demo seeding. `src/demo-data.ts` owns the demo fixtures.
If a demo username was registered separately, the seed reuses that account and
sets its demo password, preserving its ID and email. Enrollment and sample
submissions use the resolved account ID. Legacy records and their work remain.
