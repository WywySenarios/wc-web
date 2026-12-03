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

## Local development

Requires Node 22.23+, a reachable cluster, and a migrated Postgres database
(`make db && make db-migrate` from the meta-repo).

```sh
npm install
DATABASE_HOST=127.0.0.1 DATABASE_PORT=5432 DATABASE_NAME=wc \
  DATABASE_APP_USERNAME=wc_app DATABASE_APP_PASSWORD=change-me \
  KUBECONFIG=~/.kube/configs/wc npm run dev
```

Open http://localhost:4321.

## Container

```sh
docker build -t wc-web:dev .
docker run --rm --network host \
  -e HOST=127.0.0.1 -e PORT=4321 \
  -e DATABASE_HOST=127.0.0.1 -e DATABASE_PORT=5432 \
  -e DATABASE_NAME=wc -e DATABASE_APP_USERNAME=wc_app \
  -e DATABASE_APP_PASSWORD=change-me wc-web:dev
```

`/api/health` is process-only liveness. `/api/ready` runs `SELECT 1` and is the
readiness probe.

## Deployment

Deployment is driven from the `wc` meta-repo (`make k3s-run`), which builds both
images, imports them into k3s, creates the `wc-llm` and `wc-db` Secrets, applies
`k8s/`, runs the `db-migrate` initContainer, and port-forwards the Service.

## Security

There is no authentication. The Service is ClusterIP-only and reached through
`kubectl port-forward`; do not expose it with a NodePort or Ingress. The
ServiceAccount can create Jobs in `wc` but cannot read Secrets.
