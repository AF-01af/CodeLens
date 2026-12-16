---
type: infrastructure
---
# Deploy — merges to main ship themselves

Shipping is a merge, not a ritual performed by someone who remembers the steps.

## Production prerequisites

- Set `DATABASE_URL` for the production PostgreSQL database and apply the existing migrations with `pnpm db:migrate` before serving requests.
- Set a strong random `AUTH_SECRET` shared by all web replicas. Serve the app over HTTPS for the secure session cookie. Keep developer identity disabled. Seeding demo accounts on a hosted database requires `DEMO_PASSWORD` (12 to 128 characters); without it the seed refuses to run there. Run it from a development machine, share the password privately, and rerun it to refresh the demo deadlines or change the password. The sign-in page displays demo credentials only in development.
- Set `INSTRUCTOR_INVITE_CODE` (16+ characters, e.g. `openssl rand -hex 16`) so instructors can sign up. Share it only with instructors.
- Configure `GEMINI_API_KEY` only when offering optional AI hints.
- The repository’s CI checks the production build. The GHCR image workflow, Azure revision provisioning, and traffic promotion described below still need deployment setup.

## Target behavior

- CI builds the web app's image (the **only** place images are built) and
  pushes to GHCR. Contributor laptops never need docker.
- On main: deploy workflow creates a new Azure Container Apps revision at 0%
  traffic → smoke-tests `GET /api/health` (must say `db: "ok"`) → promotes to
  100%. A failing smoke test means traffic never shifts.
- Secrets live in Container Apps settings; `.env.example` documents every
  variable; probes point at /api/health.
- `PG_POOL_MAX=1` against the shared class Postgres — connection etiquette.

## Error states

| Failure | What happens |
|---|---|
| broken env in a new revision | smoke fails; old revision keeps traffic |
| image build fails | CI red; nothing deploys |

## Constraints & decisions

- GHCR, not ACR — free for public repos.
- Container Apps consumption, min replicas 0 (scale-to-zero is the default
  posture); anything needing always-on gets its own discussion.
- The worker deploys separately (as a Functions timer when precomputation
  arrives — an epic ticket, not part of the base deploy).

## Verify

- The broken-revision drill, run on purpose periodically.
- A one-line PR reaches the live URL in < 10 minutes, untouched by hands.
