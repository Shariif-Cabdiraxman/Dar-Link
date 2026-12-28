<div align="center">

# Dar-Link

**A connected workspace for health records, blood services and facility administration.**

<img src="docs/assets/workspace-banner.svg" alt="Dar-Link connected care operations" width="100%" />

<p>
  <a href="https://github.com/Shariif-Cabdiraxman/Dar-Link/actions/workflows/verify.yml"><img src="https://github.com/Shariif-Cabdiraxman/Dar-Link/actions/workflows/verify.yml/badge.svg" alt="Verification status" /></a>
  <img src="https://img.shields.io/badge/Node.js-24%2B-43853D?logo=nodedotjs&logoColor=white" alt="Node.js 24+" />
  <img src="https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white" alt="SQLite" />
</p>

[Overview](#overview) · [Quick start](#quick-start) · [Workflows](#workflows) · [Architecture](#architecture) · [Verification](#verification) · [Deployment](#deployment) · [Security](#security)

</div>

---

## Overview

Dar-Link brings patient records, blood requests, inventory and staff administration into a role-based workspace. The React client connects to a Node.js API backed by SQLite.

| Workspace | Capabilities |
| --- | --- |
| **Health records** | Patient registry, registration, consent, clinical summaries, duplicate review and identifier-only QR labels |
| **Blood services** | Request queues, status history, donor records and stock tracking |
| **Administration** | Staff onboarding, manual doctor verification, audit events and emergency-access reviews |
| **Analytics** | Record activity, facility filters and stored public health indicators |

> [!WARNING]
> **Clinical and privacy review required.** This implementation has not been approved for real patient data. Clinical suitability and transfusion decisions require qualified professional assessment.

## Quick start

### Requirements

- Node.js 24 or newer
- npm
- A modern browser

### Run locally

```sh
git clone https://github.com/Shariif-Cabdiraxman/Dar-Link.git
cd Dar-Link
npm ci
npm run dev
```

Open the Vite URL printed in the terminal. The development command starts the API on port `3001` and Vite on port `5173` by default.

To change the Vite port, run `npm run dev -- --port 5187`. Set `DAR_API_PORT` to change the API port.

<details>
<summary><strong>Local demo accounts</strong></summary>

<br />

Development seeds fictional records into `.data/dev.sqlite`. Role shortcuts on the sign-in screen fill in the demo credentials.

| Role | Email |
| --- | --- |
| Doctor | `doctor@dar-link.test` |
| Blood-bank staff | `blood@dar-link.test` |
| Facility admin | `admin@dar-link.test` |
| Privacy officer | `privacy@dar-link.test` |
| Super admin | `super@dar-link.test` |

**Demo password** `DarLinkDemo!2026`

Changes persist across restarts. To reset the demo, stop the application and remove the development database and its SQLite sidecar files. Keep the demo database separate from real environments.

</details>

## Workflows

| Role | Access |
| --- | --- |
| Doctor | Search and register patients, manage consent, edit summaries, print QR labels and submit blood requests |
| Blood-bank staff | Review requests, update request statuses, record stock and review donor records |
| Facility admin | Create and manage doctor and blood-bank accounts, including manual doctor verification |
| Privacy officer | Inspect audit events and review emergency-access events |
| Super admin | Access all portals and manage staff roles |

Emergency access requires a reason and creates a reviewable audit event. Administrators cannot change their own account status.

### Request lifecycle

```mermaid
flowchart LR
  S[Submitted] --> A[Approved]
  A --> M[Matching]
  M --> F[Fulfilled]
  S --> R[Rejected]
  S --> C[Cancelled]
  A --> C
  M --> C
  classDef active fill:#e0f3ef,stroke:#087b79,color:#134e4a
  classDef terminal fill:#edf2f7,stroke:#64748b,color:#26364a
  class S,A,M,F active
  class R,C terminal
```

The API validates each transition and records status history. Authorized staff may reject a submitted request or cancel an open request.

## Architecture

```mermaid
flowchart LR
  UI["React workspace"] --> API["Node.js API"]
  API --> AUTH["Sessions and role checks"]
  API --> DB[("SQLite")]
  AUTH --> DB
```

| Path | Responsibility |
| --- | --- |
| [`src/`](src/) | React workspace, navigation, forms and API client |
| [`server/app.mjs`](server/app.mjs) | HTTP API, validation, authorization and workflow rules |
| [`server/db.mjs`](server/db.mjs) | SQLite schema, password hashing and optional demo seed |
| [`server-seed.json`](server-seed.json) | Fictional development fixtures |
| [`tests/`](tests/) | API, persistence, permission and fixture tests |
| [`e2e/`](e2e/) | Playwright browser tests |

The original mock service remains available for fixture tests. The application uses the HTTP API. Public indicator charts use the stored [World Bank Somalia snapshot](src/services/world-bank.json). National observations do not describe individual facilities.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Browser tests use ports `5188` and `3008` and the isolated `.data/e2e.sqlite` database. Set `PLAYWRIGHT_CHANNEL=msedge` to use an installed Microsoft Edge.

See the [verification workflow](.github/workflows/verify.yml) for the CI checks.

## Deployment

Build the client with `npm run build`. In production mode, the Node server serves the built client. Terminate TLS at a trusted reverse proxy.

| Environment variable | Purpose |
| --- | --- |
| `NODE_ENV=production` | Enables secure cookies and serves the built client |
| `APP_ORIGIN` | Public HTTPS origin without a trailing slash |
| `DATABASE_PATH` | Persistent SQLite file path |
| `HOST` | Listen address, defaults to `127.0.0.1` |
| `PORT` | API and web port, defaults to `3001` |

Production refuses demo-seeded databases and disables demo sign-in shortcuts. Provision the first administrator in a new database.

```sh
node scripts/create-user.mjs admin@example.org "Super admin" "Administrator"
npm start
```

Set `NEW_USER_PASSWORD` securely for provisioning, using at least 12 characters, then remove it. Use the same `DATABASE_PATH` for provisioning and startup. Establish secure delivery and rotation procedures for staff passwords.

## Security

The API uses scrypt password hashes, hashed session tokens, HttpOnly SameSite cookies, origin checks, input validation and server-side role checks. Production cookies require HTTPS. SQLite triggers make audit events append-only through the application, with reviews stored separately. Login throttling is local to the server process.

> [!IMPORTANT]
> SQLite files are not encrypted by this application. Before handling real health information, establish encryption and backup controls, verified identity and credential management, facility-level access rules, monitoring, retention policies and incident response. Database administrators can alter the database and its audit triggers.

Offline synchronization and complete Somali localization remain unfinished. See the [implementation notes](docs/PROGRESS.md) for remaining work.

---

<div align="center">
  <sub>Dar-Link · Health records · Blood services · Administration</sub>
</div>
