# HookCapsule architecture

## Decisions

- An inbox is the authorization and pseudonymization boundary. Ingest and management tokens are random 256-bit values; only HMAC digests are persisted.
- Redaction is an online, linear tree walk performed before Prisma receives request data. Per-inbox HMAC aliases are deterministic without storing a reversible lookup table.
- Capsule events are snapshots, not merely references. Their safe request data remains stable if the source event is later unavailable.
- Replays and retention cleanup are BullMQ jobs. API and worker processes exchange progress through a Redis pub/sub channel consumed by the Socket.IO gateway. The demo container supplies a stateful payment endpoint where reversed events deterministically return `409`.
- Management credentials arrive in a URL fragment, then live in `sessionStorage`; fragments do not enter HTTP requests or referrer headers.

## Event path

```mermaid
flowchart LR
    sender["Webhook sender"] -->|"POST JSON ≤ 256 KB"| ingest["NestJS ingest"]
    ingest --> token["Digest lookup + expiry/rate checks"]
    token --> redact["Recursive HMAC redaction"]
    redact --> postgres[("PostgreSQL: safe data only")]
    postgres --> live["Redis pub/sub → WebSocket"]
    live --> feed["Incident tape"]
    feed --> capsule["Ordered Capsule snapshot"]
    capsule --> queue["BullMQ replay job"]
    queue --> guard["DNS + IP + redirect guard"]
    guard --> target["Stateful demo or test endpoint"]
    target --> preview["Response preview redaction"]
    preview --> postgres
    capsule --> zip["Executable fixture package + report"]
```

## Redaction contract

Input is JSON-compatible body/query/header data with at most 256 KB of body content. Output preserves object/array topology and primitive types. String classifications are exact-key rules plus bounded recognizers for email, phone, IPv4/IPv6 and JWT. Embedded text also masks email, JWT, IPv4 and named assignments such as `access_token=...`. Equal normalized values inside one inbox produce the same eight-character HMAC suffix; inbox-derived keys prevent cross-inbox correlation. Runtime is `O(nodes + string length)` and recursion depth is bounded in practice by JSON parsing and the payload limit.

## Threat model

- Raw request data must not enter application logs, database writes, queue payloads or WebSocket messages. Response previews are capped at 64 KB and redacted before persistence.
- Replay validates HTTP(S), rejects credentials, resolves all A/AAAA records on every hop and blocks any non-public answer in production. The validated address is pinned into the connection lookup to reduce DNS rebinding exposure.
- Redirects are manual and limited to three; every redirect repeats DNS and address validation. Requests time out after ten seconds and retain at most 64 KB of response data.
- Localhost replay remains intentionally available in development/test for the end-to-end workflow.

## Known boundaries

MVP accepts JSON POST requests only, has no user accounts, fixes retention at 24 hours and exports Vitest TypeScript. Search operates over the fetched 100-event page; a PostgreSQL full-text/JSON index is a later scaling step.
