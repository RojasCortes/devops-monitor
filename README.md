# DevOps Monitor

Watches websites, APIs and servers, opens an incident when one stops answering, tells the team and shows what was deployed just before.

![Dashboard with available services, open incidents, response times and recent deployments](docs/images/dashboard.png)

## Features

- **Services:** HTTP and TCP checks with their own interval, timeout, expected status and number of failures before an incident. Pause them, or check them on demand.
- **Availability:** uptime over 24 hours, 7, 30 and 90 days, one bar per day, and response times of the last 24 hours with the deployments marked on them.
- **Incidents:** opened and resolved automatically, with the cause, the duration, the deployment of the hour before and a note for what was learned.
- **Alerts:** Slack, Discord or any webhook, when a service goes down and when it recovers. Failed deliveries are retried, and the history shows what was sent.
- **Pipelines and deployments:** received from GitHub Actions through a signed webhook, stage by stage. Deployments can also be recorded by hand.
- **Roles:** administrators change things, viewers only look.
- **Metrics of the monitor itself** in Prometheus and Grafana, with rules that notice when the checks stop running.
- English and Spanish, light and dark themes, and layouts for phones.

| Service | Pipelines | Phone |
|---|---|---|
| ![Uptime and response time of a service](docs/images/service.png) | ![Pipelines with their stages](docs/images/pipelines.png) | ![Dashboard on a phone, in Spanish](docs/images/phone.png) |

| Services, light theme | Grafana |
|---|---|
| ![Services in the light theme](docs/images/light.png) | ![Grafana dashboard of the platform](docs/images/grafana.png) |

## Stack

| Layer | Technologies |
|---|---|
| Web | React 19, TypeScript, Vite, Once UI, React Router, Axios |
| API and checks | Node.js, NestJS 12, TypeScript, Prisma 7, JWT, class-validator, OpenAPI (Swagger) |
| Database | PostgreSQL 16 |
| Observability | Prometheus, Grafana, structured JSON logs, health checks |
| Testing | Jest, Supertest, Vitest, Testing Library |
| Delivery | Docker, Docker Compose, Nginx, GitHub Actions |

## Architecture

```mermaid
flowchart LR
  Browser --> Nginx
  GitHub[GitHub webhooks] --> Nginx
  Nginx --> API[API and web client]
  Nginx --> Grafana
  API --> DB[(PostgreSQL)]
  Worker[Worker: checks and alerts] --> DB
  Worker -->|HTTP and TCP checks| Targets[Monitored services]
  Worker -->|alerts| Channels[Slack, Discord, webhooks]
  Prometheus -->|metrics| API
  Prometheus -->|metrics| Worker
  Grafana --> Prometheus
```

The API and the worker are the same image with a different setting, `CHECKS_ENABLED`. On a small server a single process does both jobs, which is how the demo is meant to run.

```
backend/    NestJS API and worker, one folder per business module
frontend/   React client, one folder per feature
infra/      Nginx, Prometheus and Grafana configuration
scripts/    Check of the whole platform, also used by CI
```

More detail: [database](docs/database.md), [infrastructure and metrics](docs/infrastructure.md), [deployment](docs/deployment.md).

## Try it with Docker

Copy `.env.example` to `.env`, fill in `POSTGRES_PASSWORD`, `JWT_SECRET` and `GRAFANA_PASSWORD`, set `DEMO_ENABLED=true` and `ALLOW_PRIVATE_TARGETS=true`, and uncomment the `VITE_DEMO_PASSWORD` line. Then run:

```
docker compose --profile app up -d --build
```

| Page | URL |
|---|---|
| Application | http://localhost:8080 |
| Grafana (user `admin`) | http://localhost:8080/grafana/ |

If the port is taken, set `APP_PORT` in `.env`.

The services of the demo are simulated by the application itself. One is always down and another fails for a few minutes every half hour, so incidents open and close by themselves. On every start, demo mode deletes all the data and creates the sample data again. It refuses to run on a database whose data it did not create.

## Run locally

Requires Node.js 22.12+ and Docker.

1. Copy `.env.example` to `.env` and fill in `POSTGRES_PASSWORD`, `JWT_SECRET` and `ADMIN_PASSWORD`.
2. Start the database:

   ```
   docker compose up -d --wait
   ```

3. Start the API, which also runs the checks, from `backend/`:

   ```
   npm ci
   npm run migrate
   npm run dev
   ```

4. Start the web client from `frontend/`:

   ```
   npm ci
   npm run dev
   ```

Sign in with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` from your `.env`. The administrator is created only when there are no users; changing the values later has no effect on it.

| Service | URL |
|---|---|
| Web client | http://localhost:5175 |
| API documentation | http://localhost:3001/api/docs |
| Health check | http://localhost:3001/api/health |
| Metrics | http://localhost:9464/metrics |

If port 5434 is taken, change `POSTGRES_PORT` in `.env`.

## API

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/api/auth/login` | Public | Sign in and get a token |
| GET | `/api/auth/me` | Signed in | Current user |
| GET | `/api/dashboard` | Signed in | Summary of all the services |
| GET | `/api/services` | Signed in | Services with their last 30 days |
| POST | `/api/services` | Administrator | Add a service |
| GET | `/api/services/{id}` | Signed in | Service with its uptime |
| PATCH | `/api/services/{id}` | Administrator | Change, pause or resume |
| DELETE | `/api/services/{id}` | Administrator | Delete it with its history |
| GET | `/api/services/{id}/response-times` | Signed in | Last 24 hours, every 15 minutes |
| POST | `/api/services/{id}/check` | Administrator | Check it now |
| GET | `/api/incidents` | Signed in | Incidents (`state`, `serviceId`, `page`, `size`) |
| PATCH | `/api/incidents/{id}` | Administrator | Write the note |
| GET | `/api/deployments` | Signed in | Deployments (`serviceId`, `page`, `size`) |
| POST | `/api/deployments` | Administrator | Record a deployment |
| GET | `/api/pipelines` | Signed in | Pipelines (`repository`, `status`, `page`, `size`) |
| GET | `/api/channels` | Signed in | Alert channels, with their address hidden |
| POST | `/api/channels` | Administrator | Add a channel |
| PATCH | `/api/channels/{id}` | Administrator | Change it or turn it off |
| DELETE | `/api/channels/{id}` | Administrator | Delete it |
| POST | `/api/channels/{id}/test` | Administrator | Send a test alert |
| GET | `/api/notifications` | Signed in | Alert history (`page`, `size`) |
| GET, POST | `/api/users` | Administrator | List and create accounts |
| PATCH | `/api/users/{id}` | Administrator | Change an account's role or access |
| POST | `/api/webhooks/github` | GitHub signature | Receive pipelines and deployments |
| GET | `/api/health` | Public | Health of the API and its database |

Send the token as `Authorization: Bearer <token>`. In Swagger UI, use the **Authorize** button.

## Checks

The API tests use a real PostgreSQL: a separate `monitor_test` database next to the development one, created on the first run. They start real servers that time out, refuse connections or answer errors.

```
cd backend && npm run lint && npm test && npm run build
cd frontend && npm run lint && npm test && npm run build
scripts/check-platform.sh
```

The last one starts the whole platform with its own data and random secrets, checks that the parts work together and removes it. GitHub Actions runs all of them on every push to `main` and every pull request.

## Technical decisions

- **Two processes, one code base.** Checks must not slow down the API, and the API may need more copies than the worker. Separate repositories or a message broker would add work without solving anything here.
- **PostgreSQL is also the queue.** Workers claim due checks and alerts with `FOR UPDATE SKIP LOCKED`, so several can run without repeating work.
- **Alerts are written with the incident, in the same transaction, and sent afterwards.** A crash or a Slack outage cannot lose one. Failures are retried after 1, 5, 15 and 60 minutes.
- **The database allows one open incident per service**, whatever the code does.
- **Services cannot point to internal addresses** unless `ALLOW_PRIVATE_TARGETS` is on. The address is checked when connecting, so a domain that changes its answer does not get through. Redirects are not followed.
- **Single checks last a week; daily totals last forever.** The table stays small and the uptime figures stay exact.
- **Uptime rounds down.** 100% always means that nothing failed.
- **GitHub events are signed and may arrive in any order.** An old event never overwrites a newer state.
- **Metrics have their own port**, which Nginx does not publish.
- **The deployment before an incident is a hint, not a verdict.** It shows what changed in the previous hour and leaves the conclusion to people.
- **Webhook addresses are secrets**, so the API never returns them whole.
- **Short-lived signed tokens, current permissions.** Tokens last 8 hours and only identify the user. Role and access are read from the database on every request.
- **Errors follow RFC 9457** (`application/problem+json`), in the language of the person.
- **One design system.** Once UI provides the layout, forms, charts and themes. Two animated controls come from React Bits, in its plain CSS version, so there is no second styling system. It starts in the dark theme, because a monitor stays open all day, and every page shows whether a service is down.

### Known limitations

- Checks run from a single place, so a network problem there looks like an outage everywhere.
- The Prometheus rules are visible in Prometheus and can be queried from Grafana, but nothing sends them: there is no Alertmanager.
- Pages ask for new data every 15 seconds; there is no push.
- Days are counted in UTC.
- Sign-in attempts are counted in memory, so the limit suits a single API process and resets when it restarts.
- There is no password recovery, because the application sends no email.

## Third-party code

`frontend/src/components/reactbits/` contains components from [React Bits](https://reactbits.dev), used under their own [license](frontend/src/components/reactbits/LICENSE.md).
