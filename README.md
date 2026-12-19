# wc-web

A small Astro/React frontend for `wc-harness`. One **Run** button clones the
suspended `wc-harness` CronJob into a one-off Job and streams its output over
SSE.

## How it works

- The server runs in the `wc` namespace with its own ServiceAccount.
- `POST /api/sessions` reads the CronJob's `jobTemplate`, injects
  `-session <runId>`, creates a uniquely named Job, and returns its id.
- `GET /api/sessions/:id/events` replays events from Postgres and polls for new
  rows every 500 ms. It does not touch the Kubernetes log API.
- Runs are serialized best-effort: one active run at a time. The FUSE daemon
  holds one mount per project root and does not refcount it.
- `wc-harness` owns persistence: it inserts the `sessions` row and every
  `events` row. `wc-web` is read-only.
- The session page shows **Starting** while the harness pod has not inserted its
  row yet.
- Assistant messages render as Markdown (raw HTML is dropped).
- Assistant messages with fenced code blocks use the Shiki highlighter.

## Local development

Requires Node 22.23+, a reachable cluster, and a migrated Postgres database
(`make db && make db-migrate` from the meta-repo).

Set a shared access token (at least 32 characters), a Better Auth secret (at
least 32 characters), and the origin the browser uses:

```sh
export WC_AUTH_TOKEN="$(openssl rand -base64 48)"
export BETTER_AUTH_SECRET="$(openssl rand -base64 48)"
export BETTER_AUTH_URL=http://localhost:4321
npm install
DATABASE_HOST=127.0.0.1 DATABASE_PORT=5432 DATABASE_NAME=wc \
  DATABASE_APP_USERNAME=wc_app DATABASE_APP_PASSWORD=change-me \
  KUBECONFIG=~/.kube/configs/wc npm run dev
```

Open http://localhost:4321 and sign in at `/login` with `$WC_AUTH_TOKEN`.

## Hot reload in k3s

`make web-dev` runs `astro dev` in the cluster with `src/` mounted from the host
through the `wc-web-src` PVC. Edit a file under `src/` and the browser updates
without an image rebuild or pod restart.

If the `k3s` container predates this change, recreate it once so it picks up
the host bind mount. The `k3s-data` volume is kept, so images, PVCs, and the
database survive:

```sh
docker rm -f k3s && make k3s-up
```

Then:

```sh
make web-dev        # deploy the dev server
make web-dev-pf
make web-dev-logs   # follow logs in another shell
make web-dev-down   # restore the built image; delete the source PV/PVC
```

Only `src/` is hot-reloaded. Changes to `package.json`, `astro.config.mjs`, or
the `Dockerfile` need `make web-dev-image` (or a full rebuild). If file changes
are not detected, set `CHOKIDAR_USEPOLLING=true` in the Deployment to bypass
bind-mount inotify limitations.

## Container

```sh
docker build -t wc-web:dev .
docker run --rm --network host \
  -e HOST=127.0.0.1 -e PORT=4321 \
  -e WC_AUTH_TOKEN -e BETTER_AUTH_SECRET \
  -e BETTER_AUTH_URL=http://127.0.0.1:4321 \
  -e DATABASE_HOST=127.0.0.1 -e DATABASE_PORT=5432 \
  -e DATABASE_NAME=wc -e DATABASE_APP_USERNAME=wc_app \
  -e DATABASE_APP_PASSWORD=change-me wc-web:dev
```

`/api/health` is process-only liveness. `/api/ready` runs `SELECT 1` and is the
readiness probe.

## Deployment

Deployment is driven from the `wc` meta-repo.
`make web-pf` port-forwards the Service.

The composer's model picker is a button that opens a scrollable popover populated from `GET /api/models`, which uses `WC_LLM_PROVIDERS` to query each configured provider's `/models` endpoint.
Each model row has a hover control for selecting its reasoning efforts; models with no efforts show a none state, and an empty provider list shows a no-models state.
`GET /api/models` returns each model with `reasoningEfforts` parsed from an optional upstream `reasoning_efforts` list, falling back to the per-model config at `WC_REASONING_EFFORTS_CONFIG` (for standard OpenAI `/models`, which does not advertise efforts).
Submitting a message validates any supplied `reasoning_effort` against the selected model's live effort list and persists it with the session.

## Security

All pages and `/api/*` routes require authentication.
`/login`, `/api/auth/*`, `/api/health`, and `/api/ready` are public.

- Browsers exchange the shared static token at `/api/auth/static-token/sign-in`
  for a stateless Better Auth session cookie. No database tables are involved.
- Scripts send the same token as `Authorization: Bearer <token>`.
- `WC_AUTH_TOKEN` is the shared login token.
- `BETTER_AUTH_SECRET` signs and encrypts session cookies. Rotating `BETTER_AUTH_SECRET` invalidates all sessions.
- `BETTER_AUTH_URL` must match the origin users reach the UI on (`make web-pf`
  uses `http://127.0.0.1:4321` locally).
