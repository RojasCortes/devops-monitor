# Deploying the demo

The root `Dockerfile` builds one image that serves the web client and the API and, unless `CHECKS_ENABLED=false`, runs the checks. It runs on any host that accepts a container and needs a PostgreSQL database. Every start applies the pending migrations before opening the port. These steps use free plans of [Neon](https://neon.com) for the database and [Render](https://render.com) for the image. Check their current limits before relying on them.

1. In Neon, create a project. In its connection dialog, turn **Connection pooling** off and copy the connection string. If it ends in `&channel_binding=require`, remove that part.
2. In Render, choose **New > Blueprint** and select this repository. Render reads `render.yaml` and asks for one value:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | `postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require` |

3. When the deploy finishes, open the service URL and use one of the demo accounts.

From then on, Render deploys each push to `main` once the checks of GitHub Actions pass.

**A free server sleeps when nobody uses it, and the checks stop with it.** That is enough to show the application, not to monitor anything. The demo has no Prometheus or Grafana either: those are part of the Compose platform.

## Demo mode

`DEMO_ENABLED=true` prepares the application for public visitors:

- Every start deletes all the data and creates sample services, 90 days of history, incidents, pipelines and deployments, so whatever visitors change is temporary.
- The sample services are simulated by the application itself.
- Visitors can add services, up to 15, but not internal addresses.
- Alerts are not sent, and channels and accounts cannot be changed.
- It refuses to start on a database that holds data it did not create.

The demo password is public by design. Never enable this mode for a real team.

## Running it for a real team

Use a server that does not sleep, and the [Compose platform](infrastructure.md) or two containers of the image. Leave `DEMO_ENABLED` and `VITE_DEMO_PASSWORD` unset. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12 characters or more) to create the first administrator, and set `JWT_SECRET` to the output of `openssl rand -hex 32`. Back up the database.

Set `PROXY_HOPS` to the number of proxies in front of the application, so sign-in limits see the visitor's address instead of the proxy's.

Turn `ALLOW_PRIVATE_TARGETS` on only to monitor an internal network: with it, administrators can make the server connect to anything it can reach.

## Receiving pipelines and deployments from GitHub

1. Set `GITHUB_WEBHOOK_SECRET` to a random value. On Render the Blueprint creates one; copy it from the service's environment.
2. In the repository, open **Settings > Webhooks > Add webhook**:

   | Field | Value |
   |---|---|
   | Payload URL | `https://YOUR-ADDRESS/api/webhooks/github` |
   | Content type | `application/json` |
   | Secret | The value of `GITHUB_WEBHOOK_SECRET` |
   | Events | Workflow runs, Workflow jobs, Deployment statuses |

3. In DevOps Monitor, write the repository (`owner/name`) in each service that is deployed from it. Its environment must have the same name as in GitHub, such as `Production`.

Pipelines appear with their next run. Deployments appear if the workflow uses GitHub environments; otherwise, record them by hand.
