<div align="center">

# HookCapsule

**Сохраняет реальный webhook-сбой, удаляет секреты и превращает его в повторяемый тест.**

Capture the failure. Redact the secrets. Replay it safely.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16-111111?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?style=flat-square&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?style=flat-square&logo=redis&logoColor=white)](https://redis.io/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://docs.docker.com/compose/)

[Быстрый запуск](#быстрый-запуск) · [Как это работает](#как-это-работает) · [Возможности](#возможности) · [Архитектура](#архитектура) · [Безопасность](#безопасность)

</div>

![HookCapsule — стартовый экран](docs/screenshots/start-desktop-light.png)

## Зачем нужен HookCapsule

Webhook-ошибки часто зависят не от одного запроса, а от **порядка нескольких событий**.

Например:

1. платёж завершился ошибкой — `payment.failed`;
2. платёжный сервис отправил повторную попытку — `payment.retry`;
3. обработчик получил события не в том порядке и сломался;
4. разработчику нужно воспроизвести тот же сценарий, не сохраняя реальные email, токены и cookies.

HookCapsule принимает события на временный endpoint, обезличивает их **до первой записи в PostgreSQL**, показывает последовательность в live-ленте и позволяет повторить её на тестовом сервере. После исправления тот же сценарий можно скачать как готовый Vitest regression test.

> **Главный результат:** реальный инцидент становится безопасным и воспроизводимым тестом.

## Как это работает

```mermaid
flowchart LR
    A["Webhook"] --> B["Redaction in memory"]
    B --> C["Live incident tape"]
    C --> D["Ordered Capsule"]
    D --> E["Queued replay"]
    E --> F["ZIP regression test"]
```

| Этап | Что происходит |
| --- | --- |
| **Capture** | временный endpoint принимает JSON webhooks и добавляет их в live-ленту |
| **Redact** | email, телефоны, IP, JWT, cookies, credentials и custom keys заменяются до сохранения |
| **Capsule** | выбранные события фиксируются как независимый ordered snapshot |
| **Replay** | BullMQ worker отправляет события последовательно и показывает результат каждого attempt |
| **Export** | ZIP содержит fixture, Capsule snapshot, Vitest и описание инцидента |

## Быстрый запуск

### Требования

- Docker Desktop;
- Docker Compose v2;
- свободные порты `3000`, `4000`, `5050`, `5432` и `6379`.

### 1. Клонируйте и запустите

```bash
git clone https://github.com/scapegoatdekma/HookCapsule.git
cd HookCapsule
docker compose up --build
```

Первый запуск может занять несколько минут: Docker соберёт frontend, API, worker и demo webhook.

<details>
<summary><strong>Если при первом запуске появился Prisma P1001</strong></summary>

PostgreSQL иногда успевает пройти healthcheck раньше, чем принимает первое подключение из новой Docker-сети. Дождитесь запуска базы и повторно поднимите сервисы приложения:

```bash
docker compose up -d api worker web
docker compose ps
```

Продолжайте, когда `postgres`, `redis`, `demo` и `api` имеют статус `healthy`.

</details>

### 2. Откройте приложение

| Сервис | Адрес |
| --- | --- |
| Web UI | [http://localhost:3000](http://localhost:3000) |
| API + WebSocket | [http://localhost:4000](http://localhost:4000) |
| Stateful demo webhook | [http://localhost:5050](http://localhost:5050) |
| PostgreSQL | `localhost:5432` |
| Redis | `localhost:6379` |

### 3. Проверьте основной сценарий

1. Создайте временный inbox.
2. Нажмите **«Примеры команд»**.
3. Скопируйте и выполните сначала `payment.failed`, затем `payment.retry`.
4. Выберите оба события в live-ленте.
5. Нажмите **«Собрать сценарий»**.
6. Оставьте demo target `http://demo:5050/webhook`.
7. Нажмите **«Запустить проверку»**.
8. Поменяйте события местами и запустите replay снова.

При правильном порядке demo endpoint примет оба события. Если `payment.retry` окажется раньше `payment.failed`, state machine вернёт:

```json
{
  "code": "RETRY_BEFORE_FAILURE",
  "message": "payment.retry must follow payment.failed"
}
```

Это и есть воспроизводимый regression-сценарий: порядок можно вернуть обратно, проверить исправление и скачать тест кнопкой **«Скачать тест ZIP»**.

<details>
<summary><strong>Отправить тестовое событие вручную из PowerShell</strong></summary>

Замените `INGEST_URL` адресом из созданного inbox:

```powershell
$body = @{
  type      = "payment.failed"
  paymentId = "demo-payment-001"
  email     = "ivan@example.com"
  amount    = 1500
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri "INGEST_URL" `
  -ContentType "application/json" `
  -Headers @{ Authorization = "Bearer secret-token" } `
  -Body $body
```

</details>

## Интерфейс

Приложение поддерживает русский и английский языки, ручное переключение темы и системные светлую/тёмную палитры.

### Live incident tape

Новые webhook-события появляются через WebSocket без перезагрузки. Можно искать по JSON, фильтровать по method, выбирать события и отдельно просматривать payload, headers и query.

![Live incident tape](docs/screenshots/inbox-desktop-light.png)

### Capsule и replay

Capsule хранит безопасный snapshot события, его позицию, состояние `enabled` и задержку относительно предыдущего события. Replay выполняется worker-процессом строго последовательно.

![Capsule editor and replay](docs/screenshots/capsule-desktop-light.png)

<details>
<summary><strong>Мобильная тёмная тема</strong></summary>

<p align="center">
  <img src="docs/screenshots/inbox-mobile-dark.png" alt="HookCapsule mobile inbox" width="360">
  &nbsp;&nbsp;
  <img src="docs/screenshots/capsule-mobile-dark.png" alt="HookCapsule mobile replay" width="360">
</p>

</details>

## Возможности

### Ingest и redaction

- анонимные inbox со сроком жизни 24 часа;
- независимые ingest и management tokens из 32 криптографических байт;
- в БД сохраняются только keyed digests токенов;
- JSON `POST` до 256 KB;
- rate limiting и единый формат ошибок;
- рекурсивная обработка body, query и headers;
- встроенная маскировка email, phone, IPv4/IPv6, JWT, cookies, credentials и tokens;
- дополнительные sensitive keys при создании inbox;
- детерминированные HMAC-псевдонимы внутри одного inbox без таблицы соответствий.

### Live feed и Capsule

- Socket.IO live updates;
- поиск по JSON и method filter;
- отдельный просмотр payload, headers и query;
- выбор событий из incident tape;
- drag-and-drop и кнопки клавиатурного reordering;
- редактирование задержек и отключение отдельных событий;
- optimistic updates с откатом при ошибке.

### Replay

- каждый запуск — BullMQ job;
- последовательная отправка без задержек или в исходном ритме;
- status, duration и ограниченный response preview для каждого attempt;
- live progress через WebSocket;
- повторный запуск только неуспешных событий;
- timeout 10 секунд, не более трёх redirects и preview до 64 KB.

### Export

ZIP собирается потоково и содержит:

```text
hookcapsule.zip
├── capsule.json
├── fixture.json
├── hookcapsule.test.ts
├── INCIDENT.md
├── package.json
└── README.md
```

Fixture версионируется через `schemaVersion: 1`. Сгенерированный Vitest использует `TARGET_URL`, отправляет enabled events по порядку и оставляет явные секции для пользовательских assertions.

## Чем отличается от обычного request bin

| Обычный request bin | HookCapsule |
| --- | --- |
| сохраняет отдельные входящие запросы | сохраняет причинно связанную последовательность |
| часто хранит payload как есть | обезличивает данные до persistence boundary |
| помогает посмотреть запрос | помогает повторить инцидент |
| не знает о порядке событий | хранит ordering, delays и enabled state |
| экспортирует JSON или ничего | экспортирует исполняемый regression test |

## Архитектура

```text
HookCapsule
├── apps
│   ├── web       Next.js 16 App Router, React 19, SCSS
│   ├── api       NestJS API, Socket.IO gateway, Prisma
│   └── demo      Stateful webhook для проверки ordering failures
├── packages
│   └── contracts Общие Zod-схемы и TypeScript-типы
├── e2e            Playwright critical flow
├── docs           Architecture, threat model, screenshots
└── docker-compose.yml
```

```mermaid
flowchart TB
    WEB["Next.js Web"] <-->|"REST + Socket.IO"| API["NestJS API"]
    API --> PG[("PostgreSQL")]
    API --> REDIS[("Redis")]
    REDIS --> WORKER["BullMQ Worker"]
    WORKER --> GUARD["SSRF Guard"]
    GUARD --> TARGET["Demo / Test Target"]
```

Подробные решения, threat model и полный путь события описаны в [`docs/architecture.md`](docs/architecture.md).

## Безопасность

HookCapsule спроектирован так, чтобы исходный секрет не попадал в storage boundary:

- redaction выполняется в памяти до вызова Prisma;
- одинаковые нормализованные значения получают стабильный alias только внутри одного inbox;
- HMAC-ключ выводится из server secret и inbox ID;
- оригинальные значения и reversible mapping не сохраняются;
- request body, query, authorization/cookie headers и tokens не пишутся в application logs;
- management token передаётся во fragment URL, затем хранится только в `sessionStorage`;
- response preview повторно проходит redaction перед записью.

Replay защищён от SSRF:

- допускаются только HTTP(S) URL без credentials;
- в production блокируются loopback, private, link-local, multicast и reserved ranges;
- проверяются все A/AAAA DNS-ответы перед каждым request и redirect;
- проверенный адрес закрепляется при соединении;
- redirects валидируются вручную и ограничены тремя.

> Localhost разрешён только в development/test, чтобы локальный Compose мог обращаться к demo service.

## Локальная разработка

Docker остаётся самым простым способом запуска инфраструктуры:

```bash
docker compose up -d postgres redis demo
pnpm install
pnpm db:generate
pnpm db:migrate
pnpm dev
```

Worker запускается отдельно:

```bash
pnpm --filter @hookcapsule/api dev:worker
```

Переменные окружения перечислены в [`.env.example`](.env.example). Для production обязательно замените `TOKEN_PEPPER` и `REDACTION_SECRET` независимыми случайными значениями длиной не менее 32 символов.

## Проверки

```bash
pnpm lint                  # TypeScript checks во всех workspaces
pnpm test                  # unit tests
pnpm test:integration      # API + PostgreSQL + Redis + worker
pnpm test:e2e              # desktop/light и mobile/dark browser flow
pnpm build                 # production builds
```

Integration flow проверяет:

```text
ingest
  → redacted PostgreSQL row
  → WebSocket event
  → Capsule
  → queued replay
  → retry failed
  → direct SQL secret audit
  → ZIP inspection
```

Playwright проходит тот же пользовательский путь через браузер и сохраняет актуальные screenshots в [`docs/screenshots`](docs/screenshots).

## API

| Method | Endpoint | Назначение |
| --- | --- | --- |
| `POST` | `/inboxes` | создать временный inbox |
| `GET / DELETE` | `/inboxes/:id` | получить или удалить inbox |
| `POST` | `/hooks/:ingestToken` | принять JSON webhook |
| `GET` | `/inboxes/:id/events` | получить incident tape |
| `GET` | `/inboxes/:id/events/:eventId` | получить событие |
| `POST` | `/inboxes/:id/capsules` | создать Capsule |
| `GET / PATCH` | `/capsules/:id` | получить или изменить Capsule |
| `POST` | `/capsules/:id/replays` | поставить replay в очередь |
| `GET` | `/replays/:id` | получить состояние replay |
| `POST` | `/replays/:id/retry-failed` | повторить failed events |
| `GET` | `/capsules/:id/export` | скачать ZIP |

Management endpoints требуют:

```http
Authorization: Bearer <managementToken>
```

Ошибки имеют общий контракт:

```json
{
  "code": "ERROR_CODE",
  "message": "Human-readable message",
  "details": {}
}
```

## Ограничения MVP

- ingest принимает только JSON `POST`;
- retention фиксирован на 24 часах;
- аккаунтов, организаций и восстановления management token нет;
- поиск работает по загруженной странице из 100 событий;
- экспортируется только Vitest TypeScript;
- горизонтальное масштабирование WebSocket потребует sticky connections или Socket.IO Redis adapter.

---

<div align="center">

Разработано [scapegoatdekma](https://github.com/scapegoatdekma).

</div>
