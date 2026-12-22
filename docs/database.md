# Database

The schema is defined in [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma) and applied by the migrations in [`backend/prisma/migrations`](../backend/prisma/migrations). Applied migrations are never edited; every change is a new one.

```mermaid
erDiagram
  services ||--o{ checks : "last 7 days"
  services ||--o{ service_days : "totals per day"
  services ||--o{ incidents : has
  services ||--o{ deployments : receives
  incidents ||--o{ notifications : causes
  channels |o--o{ notifications : delivers
  pipelines ||--o{ pipeline_stages : has

  users {
    int id PK
    text email UK
    text password_hash
    enum role "ADMIN, VIEWER"
    boolean active
  }
  services {
    int id PK
    text name UK
    text url "http, https or tcp"
    text repository "owner/name, optional"
    int interval_seconds
    int failure_threshold
    boolean enabled
    enum status "UNKNOWN, UP, DOWN"
    timestamptz next_check_at "what the worker claims"
  }
  checks {
    int id PK
    int service_id FK
    timestamptz at
    boolean ok
    int response_ms
    enum error "optional"
  }
  service_days {
    int service_id PK, FK
    date day PK
    int checks
    int failures
    bigint total_response_ms
  }
  incidents {
    int id PK
    int service_id FK
    timestamptz started_at
    timestamptz resolved_at "empty while open"
    enum error
    text note
  }
  deployments {
    int id PK
    int service_id FK
    text external_id "GitHub's, optional"
    text version
    enum status
  }
  pipelines {
    int id PK
    text external_id UK
    int attempt
    text repository
    enum status
  }
  pipeline_stages {
    int pipeline_id PK, FK
    text external_id PK
    text name
    enum status
  }
  channels {
    int id PK
    text name
    enum type "SLACK, DISCORD, WEBHOOK"
    text url "secret"
    boolean enabled
  }
  notifications {
    int id PK
    int channel_id FK "optional"
    int incident_id FK "empty for tests"
    enum event "DOWN, RECOVERED, TEST"
    enum status "PENDING, SENT, FAILED"
    int attempts
    timestamptz next_attempt_at
  }
```

- `service_days` is updated together with each check, and remains when the check is deleted.
- An incident starts at the first of the consecutive failures, not when the threshold was reached.
- Pipelines belong to a repository and not to a service, because several services can share one.
- `demo_data` marks a database filled by demo mode, the only kind that demo mode may empty.
