<h1 align="center">Dar-Link</h1>
<p align="center"><strong>Health records and blood search in one workspace.</strong></p>
<p align="center">React 19 · TypeScript · Vite 8 · Tailwind CSS v4 · Zod</p>
<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#workspaces">Workspaces</a> ·
  <a href="#demo-roles">Demo roles</a> ·
  <a href="#data-and-state">Data and state</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#verification">Verification</a> ·
  <a href="#prototype-boundaries">Boundaries</a>
</p>

---

## About

Dar-Link is a browser-based prototype for exploring connected health records, blood requests and facility administration in Somaliland. It brings three portals together in a responsive staff workspace with role-specific navigation and fictional operational records.

> [!WARNING]
> **Demonstration only.** The application has no production backend, identity verification or server-side authorization. Do not enter real patient, donor or staff information. No screen determines transfusion safety or provides clinical advice.

## Workspaces

| Portal | Capabilities |
|---|---|
| **Health Record** | Patient registry, record details, registration, consent views, facility directory, recent activity and duplicate review |
| **Blood Search** | Request overview, request creation and status history, urgent and matching queues, donor registry, stock and expiry views |
| **Administration** | Staff and licence views, audit log and emergency-access review |
| **Analytics** | Interactive record activity, facility filters, blood-group distribution and stored public health indicators |

### Explore the workflows

1. Select a staff role on the sign-in screen and enter the workspace.
2. Use the sidebar or **Ctrl+K** / **Cmd+K** to find a permitted view.
3. In Health Record, search the registry, open a record, review consent and explore registration or duplicate review.
4. In Blood Search, open a request to inspect its timeline. Blood-bank staff can move requests through the available status actions.
5. In Administration, review the staff, audit or emergency views available to the selected role.

Use the workspace options to switch between day and night themes. Sign out from the profile menu to change roles.

## Quick start

### Requirements

| Component | Requirement |
|---|---|
| Node.js | 22.16 or newer |
| Package manager | npm |
| Browser | A modern browser with JavaScript enabled |

### Run locally

```bash
git clone https://github.com/Shariif-Cabdiraxman/Dar-Link.git
cd Dar-Link
npm install
npm run dev -- --host 127.0.0.1
```

Open the URL printed by Vite, usually [http://localhost:5173](http://localhost:5173). Choose a demo role and select **Enter workspace**.

The development command above binds to the local machine. The default `npm run dev` script listens on all interfaces, so avoid using it on an untrusted network.

### Configuration

The project includes [`.env.example`](.env.example) with `VITE_API_MODE=mock`. The current implementation uses the in-memory mock services. No external database, credentials or API keys are required.

## Demo roles

| Role | Available workflow |
|---|---|
| **Doctor** | Patient records, registration, consent, blood requests and emergency-access workflow |
| **Blood-bank staff** | Blood requests, donor registry and stock inventory |
| **Facility admin** | Staff and licence views |
| **Privacy officer** | Audit log and emergency-access reviews |
| **Super admin** | All three portals and available actions |

Role selection and permissions are enforced in the browser for demonstration purposes. They do not establish a verified identity or secure access to data.

## Data and state

The mock service generates deterministic fictional fixtures to make searches, filters and queues useful during a demo.

| Record type | Initial count |
|---|---:|
| Patients | 1,800 |
| Blood requests | 420 |
| Donors | 720 |
| Stock units | 240 |
| Staff | 48 |
| Facilities | 8 |

The seed uses a fixed reference date of **22 December 2026**. In-memory changes reset on page reload. Role selection is stored in session storage, and interface preferences are stored in local storage.

### Request lifecycle

The mock API supports the following progression.

```text
submitted → approved → matching → fulfilled
    └── rejected
submitted / approved / matching → cancelled
```

The mock rejects invalid transitions and records status history. Blood compatibility and clinical suitability require qualified professional assessment outside this prototype.

### Public indicators

The public indicators view uses a stored [World Bank](https://data.worldbank.org/country/somalia) World Development Indicators snapshot for Somalia in [`src/services/world-bank.json`](src/services/world-bank.json). These are national observations with associated years. They do not describe individual facilities or provide Somaliland-specific estimates.

## Architecture

| Layer | Responsibility |
|---|---|
| React workspace | Portal layout, screens, tables, charts, dialogs and navigation |
| Permissions | Client-side role actions and portal selection |
| Feature contracts | TypeScript types and Zod schemas for patient records and blood requests |
| Mock services | Seed data, request transitions, consent changes and prototype audit events |
| Styling | Tailwind CSS and shared CSS for responsive layouts and themes |
| Vite | Local development server and production bundling |

### Project map

```text
src/
├── components/           Screens, tables, charts and dialogs
│   └── glass/            Shared interface controls
├── features/
│   ├── record/           Patient schemas and API contract
│   └── blood/            Blood request schemas and API contract
├── lib/
│   ├── navigation.ts     Workspace view definitions
│   └── permissions.ts    Demo roles and portal access
├── services/
│   ├── mock/api.ts      Fictional fixtures and in-memory operations
│   └── world-bank.json  Stored public-indicator observations
├── main.tsx              Application shell and route handling
└── style.css             Shared styles
tests/                    Data and permission tests
docs/PROGRESS.md           Implementation notes and remaining work
```

## Verification

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and create the production bundle |
| `npm run preview` | Serve the built bundle locally |
| `npm run typecheck` | Run TypeScript checks |
| `npm run lint` | Run Oxlint on the source |
| `npm run test` | Run the Node test suite |

The tests cover fixture counts and links, request transition validation, public indicator values and role permissions. Run the checks with

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

## Prototype boundaries

- Authentication, authorization and audit events are demonstrations. They are not secure or immutable.
- Records are held in browser memory and are not shared between users or persisted across reloads.
- Clinical compatibility is not calculated. Do not use the prototype to make clinical decisions.
- Offline persistence, complete Somali localization, QR printing, full staff onboarding and end-to-end accessibility checks remain unfinished.
- A production deployment would require a protected backend, verified identity, server-side authorization, secure storage, audit controls and clinical and privacy review.

See [progress notes](docs/PROGRESS.md) for the current implementation status.

---

<p align="center">Built by <a href="https://github.com/Shariif-Cabdiraxman">Shariif Cabdiraxman</a></p>
