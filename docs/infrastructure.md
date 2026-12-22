# Infrastructure

`docker compose --profile app up -d --build` starts the whole platform. Without the profile, only the database starts, for development.

| Container | Purpose | Reachable from |
|---|---|---|
| `nginx` | The only entry: the application at `/` and Grafana at `/grafana/` | `127.0.0.1:8080` |
| `api` | Answers requests and serves the web client | Nginx, Prometheus |
| `worker` | Runs the checks and sends the alerts. Same image as `api` | Prometheus |
| `db` | PostgreSQL | `127.0.0.1:5434`, for development |
| `prometheus` | Collects the metrics every 15 seconds and keeps 15 days | Grafana |
| `grafana` | Dashboard | Nginx |

Every published port is bound to `127.0.0.1`. To open the platform to a network, put HTTPS in front of it first. Prometheus and Grafana live in a network without a way out to the internet.

The worker starts first and applies the migrations; the API waits until it is healthy.

## Metrics

Each process serves `/metrics` on port 9464, which Nginx does not publish.

| Metric | Meaning |
|---|---|
| `monitor_service_up` | 1 or 0 for each service that is not paused |
| `monitor_open_incidents` | Incidents not resolved |
| `monitor_check_delay_seconds` | How late the most overdue check is |
| `monitor_checks_total` | Checks by service and result |
| `monitor_check_duration_seconds` | Response time of the successful checks |
| `monitor_alert_deliveries_total` | Attempts to send an alert, by result |
| `monitor_http_request_duration_seconds` | API requests by method, route and status |

The memory, processor and event loop metrics of Node.js are there too.

## Rules

The application warns about the services. The rules in [`infra/prometheus/rules.yml`](../infra/prometheus/rules.yml) watch the application itself: a process that does not answer, checks that run late, alerts that cannot be delivered and API errors. They show in Prometheus. To receive them, add an Alertmanager.

## Dashboard

Grafana loads its data source and [the dashboard](../infra/grafana/dashboards/devops-monitor.json) from files, so nothing has to be set up by hand. To change the dashboard, edit a copy in Grafana, export it and replace the file.

## Logs

In production every line is a JSON object on standard output: `docker compose --profile app logs -f worker`.
