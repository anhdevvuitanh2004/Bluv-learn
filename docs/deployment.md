# Deployment Plan

## Direction and alternatives

**Selected for planning:** VPS + Docker Compose + Caddy. It keeps the app, PostgreSQL, Redis, and reverse proxy under one operational model and makes the deployment and rollback path visible. It also makes the team responsible for host patching, firewalling, monitoring, backups, capacity, and recovery. VPS, domain, registry, backup storage, and related prices are **[NEEDS VERIFICATION]** against current provider pricing before purchase.

| Option | Advantages | Trade-offs |
| --- | --- | --- |
| VPS + Docker Compose + Caddy (selected) | One deployable stack; portable container image; direct control over network and data placement. | Host and database operations, high availability, patching, backup retention, and recovery are our responsibility. |
| Vercel + Neon + Upstash | Managed app hosting, PostgreSQL, and Redis reduce server administration; components can scale independently. | More provider-specific configuration and network boundaries; usage limits, feature fit, data location, and operational behavior need validation. Each service's current price is **[NEEDS VERIFICATION]** against its official pricing page. |

No provider, plan, hostname, IP address, URL, region, budget, or service limit is selected here. Recheck all prices and service terms before a purchase or production decision.

## Environment layout (planned)

Use separately provisioned staging and production hosts where feasible. Give each environment its own Compose project, app configuration, PostgreSQL database and volume, Redis instance, Caddy configuration, and credentials. Do not copy production user data to staging; use synthetic data. If a shared host is proposed, the project manager must explicitly accept the reduced isolation and document the resource and access separation before setup.

```mermaid
flowchart TB
  Internet --> STAGE_CADDY[Staging VPS: Caddy / HTTPS]
  STAGE_CADDY --> STAGE_APP[Staging app container]
  STAGE_APP --> STAGE_DB[(Staging PostgreSQL + volume)]
  STAGE_APP --> STAGE_REDIS[(Staging Redis)]

  Internet --> PROD_CADDY[Production VPS: Caddy / HTTPS]
  PROD_CADDY --> PROD_APP[Production app container]
  PROD_APP --> PROD_DB[(Production PostgreSQL + volume)]
  PROD_APP --> PROD_REDIS[(Production Redis)]
  PROD_DB --> BACKUP[Encrypted off-host backup storage]
```

Only Caddy's required public web ports should be exposed; database and Redis ports stay on private Compose networks and are not published to the Internet. Protect staging access (for example, a manager-approved access restriction) and keep staging credentials and data separate from production. DNS names and ingress rules are owner-supplied prerequisites, not values to guess.

## Build and deploy flow (planned)

```mermaid
flowchart LR
  PR[Pull request] --> CHECKS[CI: checks and image build]
  CHECKS --> MERGE[Merge to main]
  MERGE --> IMAGE[Build once, tag with commit SHA, publish to approved registry]
  IMAGE --> STAGE[Deploy that image to staging]
  STAGE --> SMOKE[Run staging smoke checks]
  SMOKE --> APPROVAL[Owner approves production release]
  APPROVAL --> PROD[Promote the same image digest to production]
```

CI should run the repository's configured lint, typecheck, tests, architecture/content checks, build, dependency and secret scans, then build and publish an immutable image. Exact workflow, registry, runner, deploy mechanism, and credentials remain to be configured and reviewed. A merge to `main` is intended to deploy to staging after those prerequisites exist. Production promotion is a separate explicit action with owner approval; do not rebuild a different image for production. Record the source commit and image digest for each deployment.

### Deployment procedure

1. Confirm CI is green for the exact commit and the image digest is available in the approved registry.
2. Deploy that digest to staging using the approved CI identity. Apply only reviewed migrations, then run the smoke checks below and inspect logs and health signals.
3. For production, obtain the owner's release approval, confirm a recent backup and a tested recovery path, and verify the migration and rollback plan. Promote the same digest and record the approval, commit, digest, migration, and result.
4. If a check fails, stop promotion. For staging, the project manager decides whether to roll back or hold. For production, the owner is the release and rollback decision owner; production rollback still requires owner authorization unless the owner has documented an emergency delegation in advance.

## Secrets and access prerequisites

- The owner must provision and supply access to the selected VPS host(s), DNS control, and an approved container registry, and decide who can administer each environment. Agents must not create, infer, or use these credentials or change DNS.
- The owner must approve CI access and provide narrowly scoped deploy credentials through the approved secret manager. Store CI secrets in GitHub Actions secrets or protected environment secrets; restrict production secrets to the production environment and require owner approval before its job can run. Never place secret values in the repository, workflow files, logs, or task reports.
- Store runtime secrets on the corresponding host in a root-owned, access-restricted file or an approved host secret manager. Keep separate secret sets per environment; grant access only to the deploy and runtime identities that need them. Rotate credentials after suspected exposure and remove stale credentials.
- Use SSH keys or another approved deployment identity with least privilege. Do not expose SSH, PostgreSQL, or Redis to the public Internet. Document recovery access without committing private keys or recovery codes.
- Set and test the host firewall, OS patching process, TLS/DNS configuration, disk monitoring, and a restricted staging ingress policy before accepting external traffic.

## Backup and restore (proposed; not performed)

**Proposed schedule for project manager review:** encrypted PostgreSQL backup once per day; retain 7 daily, 4 weekly, and 3 monthly copies in access-controlled off-host storage. Run an integrity/readability check after each backup. These frequencies and retention periods are proposals, not an approved policy. Confirm storage price **[NEEDS VERIFICATION]**, retention needs, encryption/key custody, and target recovery point and recovery time before setup.

**Prerequisites:** a backup destination separate from the VPS, owner-approved access and encryption/key management, automated job identity, alerting for missed/failed backups, documented database version and restore steps, and an isolated recovery environment. Do not store the only backup on the host it protects.

**Planned procedure:** produce a consistent PostgreSQL backup, encrypt it before off-host transfer, record timestamp and checksum without logging secrets, and alert on job failure or age beyond the agreed schedule. Periodically restore a selected backup into an isolated, access-restricted environment; verify database integrity and run application smoke checks against it. Do not restore production data to public staging. Any production-data restore exercise needs owner approval and suitable access controls. Record the backup identifier, restore time, checks performed, outcome, and follow-up. No backup, restore, or recovery time has yet been demonstrated.

## Smoke checks, observability, and rollback

**Planned staging smoke checks:** confirm the deployed commit and image digest; confirm the app responds over the configured HTTPS endpoint; check `/api/health` for app, PostgreSQL, and Redis health when that endpoint is implemented; load the home page in `en` and `vi`; inspect startup and request logs for errors or leaked sensitive values. Use the owner-supplied endpoint; none is specified yet. Run the applicable production checks after an owner-approved release. These checks have not been run against a deployment.

**Observability plan:** collect host CPU, memory, disk capacity, container health/restarts, Caddy access/error signals, application structured logs with sensitive fields redacted, database availability, and backup job age/failure. Configure Sentry only when an owner-approved DSN is available. Choose an alert destination, thresholds, log retention, and on-call owner before launch; no monitoring service or alert route is configured by this document.

**Rollback plan:** retain the last known-good immutable image digest and deployment metadata. On an approved rollback, redeploy that digest, verify health and smoke checks, and record the incident and result. Image rollback is safe only when the active schema remains compatible with that image. Do not assume a database migration can be reversed; prefer reviewed backward-compatible migrations and use a separately approved database recovery plan for data/schema incidents. Never roll back by deleting a volume or dropping data.

## External prerequisites and evidence

Before staging can be deployed: the project manager approves the CI/deploy procedure; the owner supplies host access, DNS, registry choice/access, CI identity/secrets, and a staging access policy; the team configures the host, firewall, Compose files, Caddy, environment secrets, and CI workflow; a backup destination and restore environment are available. Before production: the owner separately approves production access, DNS/routing, secret handling, backup/recovery policy, monitoring/alerts, and each release.

**Evidence status:** this document describes planned procedures only. Staging deployment, smoke checks, backup, restore, and rollback have not been performed. Record future evidence with actual command output, commit/image digest, timestamps, and outcomes; do not treat the diagrams or procedures as proof of operation.
