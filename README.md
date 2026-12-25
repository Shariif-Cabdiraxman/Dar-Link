<h1 align="center">Dar-Link</h1>
<p align="center"><strong>Health records and blood search, connected in one workspace.</strong></p>
<p align="center">
  <a href="https://react.dev/"><img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=101516"></a>
  <a href="https://www.typescriptlang.org/"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white"></a>
  <a href="https://vite.dev/"><img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white"></a>
  <img alt="Frontend prototype" src="https://img.shields.io/badge/Status-Frontend%20prototype-D99A3D">
  <img alt="Fictional demo data" src="https://img.shields.io/badge/Data-Fictional%20demo%20records-16A98C">
</p>

<p align="center"><img src="public/images/dar-link-readme.svg" alt="Dar-Link workspace illustration with patient records, consent coverage, blood requests, and record activity" width="100%"></p>

<p align="center"><a href="#quick-start">Quick start</a> · <a href="#features">Features</a> · <a href="#demo-roles">Demo roles</a> · <a href="#architecture">Architecture</a> · <a href="#prototype-boundaries">Prototype boundaries</a></p>

---

Dar-Link is a **fictional-data prototype** of a connected health record and blood search workspace for Somaliland. It brings patient records, consent workflows, blood services, and facility administration into role-specific portals.

> [!WARNING]
> This frontend prototype has no production authentication or backend. Every patient, donor, staff member, request, and stock unit is fictional. Do not enter real clinical or personal information.

## Features

| Workspace | What you can explore |
|---|---|
| **Health records** | Searchable patient registry, patient details, consent status, facility views, registration, and duplicate review |
| **Record activity** | Interactive radial activity chart, facility filters, period controls, consent filters, previous-period comparison, and pace marker |
| **Blood Search** | Request queue, urgent and matching views, donor registry, blood stock, expiry views, and request status progression |
| **Administration** | Staff and licence views, audit log, and emergency access reviews |
| **Analytics** | Blood group distribution, facility summaries, and a public-indicators view |
| **Workspace controls** | Role-filtered navigation, separate portal homepages, day/night themes, searchable and sortable tables, pagination, and CSV export |

## Quick start

### Requirements

- Node.js 22.16 or newer
- npm

### Run locally

```bash
git clone https://github.com/Shariif-Cabdiraxman/Dar-Link.git
cd Dar-Link
npm install
npm run dev
```

Open the URL printed by Vite. The default is `http://localhost:5173/`.

On the sign-in card, select a demo role and enter the workspace. Choose **Super admin** to view all three portals. Use the account menu to sign out and switch roles.

## Demo roles

| Role | Demo workspace |
|---|---|
| **Doctor** | Patient records, registration, blood requests, and emergency access workflow |
| **Blood-bank staff** | Blood requests, donor management, and stock inventory |
| **Facility admin** | Staff accounts and licence review |
| **Privacy officer** | Audit log and emergency access reviews |
| **Super admin** | All workspaces and available actions |

The role selector demonstrates the interface and client-side permissions. It does not verify identity or enforce access on a server.

## Demo data

The mock workspace contains deterministic, fictional records so screens and filters have useful data during a demo.

| Records | Count |
|---|---:|
| Patients | 1,800 |
| Blood requests | 420 |
| Donors | 720 |
| Blood stock units | 240 |
| Staff | 48 |

Changes are held in memory and reset when the page reloads. The public health indicators view includes a stored World Bank World Development Indicators snapshot for Somalia. National estimates are not Somaliland-specific or facility-level data.

## Architecture

```mermaid
flowchart LR
    Staff[Demo staff roles] --> UI[React workspace]
    UI --> Records[Health Record portal]
    UI --> Blood[Blood Search portal]
    UI --> Admin[Administration portal]
    Records --> Contracts[Typed feature contracts]
    Blood --> Contracts
    Admin --> Contracts
    Contracts --> Mock[In-memory mock APIs]
    Mock --> Data[Fictional seeded records]
    UI --> WDI[Stored World Bank indicator snapshot]
```

## Project map

```text
src/
├── components/       Workspace screens, tables, charts, and UI controls
├── features/         Typed patient-record and blood-service contracts
├── lib/              Navigation, permissions, and shared helpers
├── services/mock/    Deterministic fictional fixtures and in-memory operations
├── services/         Stored public-indicator data
├── main.tsx          App shell, routes, role and portal selection
├── style.css         Shared responsive theme
└── reference-match.css
                    Dashboard layout and palette based on the supplied reference
public/images/        Local authentication image and README artwork
```

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and create the production build |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | Run TypeScript project checks |
| `npm run lint` | Lint the source with Oxlint |
| `npm run test` | Run the Node test suite |

## Prototype boundaries

- Authentication and role selection are demonstrations. Server-side authorization is not implemented.
- Data is in memory and is not durable, shared, or suitable for clinical records.
- Audit events are prototype state and do not provide an immutable audit trail.
- Blood compatibility is not calculated. Clinical decisions must not be based on this demo.
- Offline persistence, complete Somali localization, QR printing, full staff onboarding, and end-to-end accessibility tests are not implemented.
- No license file has been added to the repository yet.

## Image credit

The authentication photograph is from [Unsplash](https://images.unsplash.com/photo-1576091160399-112ba8d25d1d) and is listed with its license in [`public/images/CREDITS.md`](public/images/CREDITS.md). The README banner is original SVG artwork stored in this repository.
