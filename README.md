# HookCapsule

HookCapsule turns a production webhook incident into a redacted, ordered replay and a regression-test fixture. It is intentionally narrower than a request bin: sensitive values are replaced before persistence, aliases remain stable inside an inbox, and selected events become a portable Capsule.

![Live incident tape](docs/screenshots/inbox-desktop-light.png)

## What works

- Anonymous 24-hour inboxes with independent ingest and management tokens.
- JSON webhook capture (256 KB maximum), rate limiting and pre-persistence recursive redaction.
- Stable per-inbox aliases for credentials, cookies, email, phone, IP, JWT and custom keys.
- Cursor-ready live event feed over Socket.IO, JSON search, method filter and event inspector.
- Ordered Capsule snapshots with drag-and-drop, keyboard reordering, delays and disabled events.
- BullMQ replay with live progress, failed-event retry and production SSRF controls.
- ZIP export containing a versioned fixture, Capsule snapshot, executable Vitest package and incident report.
- Stateful demo webhook whose payment state machine exposes out-of-order replay failures.
- Automatic expired-inbox cleanup through a scheduled BullMQ job.

![Capsule and replay on mobile](docs/screenshots/capsule-mobile-dark.png)

## Run locally

Requirements: Docker Desktop with Compose. Start the entire stack with:

```bash
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). PostgreSQL listens on `5432`, Redis on `6379`, the API/WebSocket server on `4000`, the demo webhook on `5050`, and Next.js on `3000`.

For a non-Docker development loop:

```bash
pnpm install
pnpm db:generate
pnpm dev
```

The local database and Redis still need to be available, and environment variables should follow `.env.example`. Run the worker separately with `pnpm --filter @hookcapsule/api dev:worker`.

## Capture a webhook

Create an inbox in the UI and copy its ingest URL, then send JSON:

```bash
curl -X POST "http://localhost:4000/hooks/INGEST_TOKEN" \
  -H "content-type: application/json" \
  -H "authorization: Bearer production-secret" \
  -d '{"type":"invoice.failed","email":"person@example.com","accessToken":"secret"}'
```

The UI receives the safe event without a refresh. The management token is returned once in a URL fragment, moved to `sessionStorage`, and sent only in the `Authorization` header.

## Architecture

```text
apps/web           Next.js App Router workbench, SCSS Modules, Socket.IO client
apps/api           NestJS HTTP/WebSocket API and BullMQ worker entrypoint
apps/demo          Stateful payment webhook used to demonstrate ordering failures
apps/api/prisma    PostgreSQL schema, migration and safe synthetic seed
packages/contracts Shared Zod contracts and TypeScript types
docs               Architecture decisions, threat model and screenshots
e2e                Playwright desktop-light and mobile-dark critical flow
```

The detailed decisions, threat model and Mermaid event-flow diagram are in [docs/architecture.md](docs/architecture.md).

The online redaction path is a linear recursive traversal. A server secret and inbox ID derive an inbox-specific HMAC key; the original value produces a stable alias suffix without a persisted correspondence table. Prisma only receives transformed body, query and headers. Replay response previews pass through the same boundary before `ReplayAttempt` persistence, including embedded email, JWT, IPv4 and named-secret detection in plain text.

Replay accepts HTTP(S) targets without URL credentials. In production it resolves every DNS answer before every request and redirect, rejects private/reserved/loopback/link-local addresses, pins a validated address into the connection, allows at most three redirects, times out after ten seconds and stores no more than 64 KB of response preview.

## Commands

```bash
pnpm lint                  # TypeScript checks for every workspace
pnpm test                  # Unit tests
pnpm test:integration      # Full API/DB/Redis/worker flow; Compose must be running
pnpm test:e2e              # Desktop-light and mobile-dark browser flows
pnpm build                 # NestJS, contracts and Next.js production builds
docker compose exec api pnpm db:seed  # Fully synthetic demonstration data
```

The integration test performs ingest → redaction → Capsule → queued replay → direct PostgreSQL secret audit → ZIP inspection. The Playwright test exercises the same path through the browser and writes current screenshots to `docs/screenshots`. The exported folder has its own `package.json`; set `TARGET_URL` and run `npm test`. `REPLAY_TIMING=original` enables captured delays.

## Demonstrate the ordering bug

Capture `payment.failed` followed by `payment.retry`, build a Capsule and replay it to `http://demo:5050/webhook`: both attempts succeed. Then move `payment.retry` above `payment.failed` and replay again; the demo state machine returns `409 RETRY_BEFORE_FAILURE`. This is the concrete failure that HookCapsule preserves and turns into an executable regression package.

## API outline

- `POST /inboxes`, `GET|DELETE /inboxes/:id`
- `POST /hooks/:ingestToken`
- `GET /inboxes/:id/events`, `GET /inboxes/:id/events/:eventId`
- `POST /inboxes/:id/capsules`, `GET|PATCH /capsules/:id`
- `POST /capsules/:id/replays`, `GET /replays/:id`, `POST /replays/:id/retry-failed`
- `GET /capsules/:id/export`

Management routes require `Authorization: Bearer <managementToken>`. Errors use `{ "code": string, "message": string, "details"?: unknown }`.

## Security boundaries and limitations

- MVP accepts JSON `POST` webhooks only. Multipart, binary bodies and arbitrary ingest methods are not implemented.
- Retention is fixed at 24 hours. There are no accounts, organizations or recovery flow for a lost management token.
- The ingest URL is only available in the creation tab because its token is not recoverable from the stored digest.
- Search filters the fetched 100-event page rather than using a dedicated PostgreSQL search index.
- Local/private replay is enabled in development so Compose can target the isolated demo service; production blocks it.
- Generated tests target Vitest and use native `fetch`; Jest output is not included in the MVP.
- Horizontal scaling of WebSockets would require sticky connections or a Socket.IO Redis adapter. Redis pub/sub already transports worker progress to the active API instance.

## Portfolio summary

Safe claims for a résumé: designed and implemented a TypeScript monorepo for webhook incident capture; built deterministic pre-persistence PII/secret redaction; modeled ordered replay snapshots with Prisma/PostgreSQL; executed replay and retention work through BullMQ/Redis; implemented DNS-aware SSRF defenses; generated portable Vitest fixtures; and verified the critical flow with unit, integration and responsive Playwright tests. No user, revenue, uptime or scale claims are implied.
