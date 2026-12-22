#!/usr/bin/env bash
# Starts the whole platform from nothing, with its own data and random secrets, checks it and removes it.
# It does not touch the containers or the data of the development environment.
set -euo pipefail
cd "$(dirname "$0")/.."

secret() { openssl rand -hex 24; }
env_file=$(mktemp)
cat > "$env_file" <<EOF
POSTGRES_DB=monitor
POSTGRES_USER=monitor
POSTGRES_PASSWORD=$(secret)
POSTGRES_PORT=${CHECK_POSTGRES_PORT:-55434}
APP_PORT=${CHECK_APP_PORT:-58080}
JWT_SECRET=$(secret)
GRAFANA_PASSWORD=$(secret)
DEMO_ENABLED=true
DEMO_PASSWORD=monitor-demo
VITE_DEMO_PASSWORD=monitor-demo
ALLOW_PRIVATE_TARGETS=true
ENV_FILE=$env_file
EOF
set -a; . "$env_file"; set +a

# Variables of this shell win over the project's .env file, if there is one.
compose() { docker compose -p devops-monitor-check --env-file "$env_file" --profile app "$@"; }
finish() {
  status=$?
  if [ $status -ne 0 ]; then compose ps -a; compose logs --tail 15; fi
  if [ -z "${KEEP:-}" ]; then compose down -v --remove-orphans > /dev/null 2>&1; fi
  rm -f "$env_file"
  exit $status
}
trap finish EXIT

base="http://127.0.0.1:$APP_PORT"
# Retries, because Prometheus collects the metrics every 15 seconds.
wait_for() {
  local name=$1; shift
  for _ in $(seq 40); do
    if "$@" > /dev/null 2>&1; then echo "ok    $name"; return; fi
    sleep 1
  done
  echo "FAIL  $name"; return 1
}
compose up -d --build --wait

# has TEXT COMMAND...: whether the output of the command contains the text.
has() { local text=$1 output; shift; output=$("$@") && [[ $output == *"$text"* ]]; }
grafana() { curl -fsS -u "admin:$GRAFANA_PASSWORD" "$base/grafana/api/$1"; }
query() { compose exec -T prometheus wget -qO- "http://localhost:9090/api/v1/query?query=$1"; }

wait_for "the API answers through Nginx" has '"UP"' curl -fsS "$base/api/health"
wait_for "Nginx serves the web client" has '<div id="root"' curl -fsS "$base/"
wait_for "the demo account can sign in" has accessToken curl -fsS "$base/api/auth/login" \
  -H 'Content-Type: application/json' -d '{"email":"demo@example.com","password":"monitor-demo"}'
# The web client answers any other path, so the content is what counts.
private() { ! has monitor_checks_total curl -sS "$base/metrics"; }
wait_for "the metrics are not public" private
wait_for "Prometheus collects both processes" has '"2"' query 'sum(up%7Bjob%3D%22monitor%22%7D)'
wait_for "the worker runs checks" has '"result":"ok"' query 'monitor_checks_total'
wait_for "the Prometheus rules are loaded" has ChecksDelayed compose exec -T prometheus wget -qO- http://localhost:9090/api/v1/rules
wait_for "Grafana has the dashboard" has 'Check delay' grafana dashboards/uid/devops-monitor
wait_for "Grafana reads Prometheus" has '"1"' grafana 'datasources/proxy/uid/prometheus/api/v1/query?query=monitor_open_incidents'
