<div align="center">
  <img src="docs/assets/daryeellink-banner.svg" alt="DaryeelLink — connected health records for Somaliland care teams" width="100%" />
  <br />
  <p><strong>Shared records. Safer handoffs. Clearer care.</strong></p>
  <p>A role-aware health record workspace for authorized facilities and care teams.</p>

  <p>
    <a href="https://react.dev/"><img alt="React" src="https://img.shields.io/badge/React-UI-149ECA?style=for-the-badge&logo=react&logoColor=white" /></a>
    <a href="https://www.typescriptlang.org/"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-typed-3178C6?style=for-the-badge&logo=typescript&logoColor=white" /></a>
    <a href="https://vite.dev/"><img alt="Vite" src="https://img.shields.io/badge/Vite-web-646CFF?style=for-the-badge&logo=vite&logoColor=white" /></a>
    <a href="https://nestjs.com/"><img alt="NestJS" src="https://img.shields.io/badge/NestJS-API-E0234E?style=for-the-badge&logo=nestjs&logoColor=white" /></a>
    <a href="https://www.prisma.io/"><img alt="Prisma" src="https://img.shields.io/badge/Prisma-data-2D3748?style=for-the-badge&logo=prisma&logoColor=white" /></a>
    <a href="https://www.postgresql.org/"><img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-database-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" /></a>
  </p>

  <p>
    <a href="#capabilities">Capabilities</a> ·
    <a href="#get-started">Get started</a> ·
    <a href="#demo-data">Demo data</a> ·
    <a href="#more-projects">More projects</a>
  </p>
</div>

> **Development project:** seed data is fictional. Keep real patient information out of local demos.

## DaryeelLink

DaryeelLink brings facility teams into one workspace for patient registration, clinical records, and cross-facility lookup. The application pairs a compact web interface with a role-checked API, PostgreSQL storage, and an audit trail for important record activity.

## Capabilities

| Workspace | What teams can do |
| --- | --- |
| **Facility operations** | Manage hospitals, staff accounts, roles, permissions, and facility activity. |
| **Patient records** | Register and search patients, review allergies and conditions, and keep a printable record. |
| **Clinical visits** | Record visit notes, vital signs, diagnoses, medicines, lab results, treatments, and follow-up details. |
| **Appointments** | Schedule and review patient appointments within a facility. |
| **Patient lookup** | Find patients across facilities; search-account record views are read-only and audited. |
| **Platform administration** | Review participating hospitals, search accounts, subscription status, and activity. |

The interface supports **System Admin**, **Facility Admin**, **Registrar**, **Doctor**, **Nurse**, and **Lab** workflows. Access is checked by role and facility in the API.

## Architecture

```mermaid
flowchart LR
  Staff[Care teams and administrators] --> Web[React + Vite web app]
  Web -->|HTTP API| API[NestJS API]
  API --> Prisma[Prisma ORM]
  Prisma --> DB[(PostgreSQL)]
  API --> Audit[Audited activity]
```

### Project layout

```text
apps/
  api/       NestJS API, Prisma schema, migrations, and seed scripts
  web/       React and TypeScript frontend
docs/        OpenAPI contract
scripts/     Local development helpers
compose.yaml PostgreSQL development service
```

## Get started

### Requirements

- Node.js 20.6+ and npm
- Docker Desktop running Linux containers

### Run locally

From PowerShell:

```powershell
git clone https://github.com/Shariif-Cabdiraxman/Dar-Link.git
cd Dar-Link
npm ci
Copy-Item .env.example .env
```

Before seeding, edit `.env` and set a unique `JWT_SECRET` with at least 32 characters and a strong `SEED_ADMIN_PASSWORD` with at least 12 characters. The System Admin sign-in uses `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` from that file.

Start the database, apply migrations, create the demo records, and launch the API and web app:

```powershell
docker compose up -d db
npm run db:generate
npm run db:deploy
npm run db:seed
npm run dev
```

Open the web app at <http://localhost:5173>. The API health endpoint is <http://localhost:3000/health>.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string used by Prisma. |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Credentials and database name for Docker Compose. |
| `API_PORT` | Local API port; defaults to `3000`. |
| `WEB_ORIGIN`, `VITE_API_URL` | Browser origin and API URL used by the web app. |
| `JWT_SECRET` | Secret used to sign sessions. Replace the example value locally. |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Local System Admin credentials created by the base seed. |

Keep `.env` out of Git. The repository ignores it; `.env.example` is the safe template.

## Demo data

`npm run db:seed` builds the detailed local demo scenario, including facilities, staff, patients, visits, and audit activity. **It clears and rebuilds the configured database first**, so use it only with a local development database whose contents you can replace.

For larger interface and table testing, run the scale seed after the base seed:

```powershell
npm run db:seed:scale
```

It adds synthetic records until there are **34 hospitals with 1,300 patient profiles each** (44,200 profiles total). Re-running the scale seed fills any missing profiles without deleting existing records. The additional scale profiles are intended for UI testing and do not create clinical histories.

## Useful commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the API and web app for local development. |
| `npm run db:generate` | Generate the Prisma client. |
| `npm run db:deploy` | Apply committed Prisma migrations. |
| `npm run db:seed` | Rebuild the detailed local demo data. |
| `npm run db:seed:scale` | Add the large 34-hospital patient dataset. |
| `npm run lint` | Lint configured workspaces. |
| `npm run typecheck` | Run TypeScript checks for configured workspaces. |
| `npm test` | Run workspace test suites. |
| `npm run build` | Build the API and web workspaces. |

## More projects

Other public projects from [Shariif-Cabdiraxman](https://github.com/Shariif-Cabdiraxman):

| Project | Overview |
| --- | --- |
| [My-BS](https://github.com/Shariif-Cabdiraxman/My-BS) | School billing workspace for invoices, fees, payments, receipts, and role-based dashboards. |
| [XeebUI](https://github.com/Shariif-Cabdiraxman/XeebUI) | Monochrome university homepage built with Next.js, TypeScript, and Tailwind CSS. |
| [UMS](https://github.com/Shariif-Cabdiraxman/UMS) | Student records system for small universities, with role-protected modules. |
| [Billing-management-system-for-UOH](https://github.com/Shariif-Cabdiraxman/Billing-management-system-for-UOH) | Public fork of the [University of Hargeisa billing management demo](https://github.com/guuly05/Billing-management-system-for-UOH). |

<div align="center">
  <sub>Designed around clear workflows, careful access, and useful records for connected care.</sub>
</div>
