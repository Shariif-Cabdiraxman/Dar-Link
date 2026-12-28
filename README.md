# Dar-Link

Dar-Link is a staff workspace for patient records, blood requests, inventory and facility administration. It combines the existing React interface with a Node API and SQLite storage.

## Local development

Use Node.js 24 or newer and npm.

```sh
npm ci
npm run dev
```

Open the Vite URL printed in the terminal. The development command starts the API on port 3001 and Vite on port 5173. Set `DAR_API_PORT` to change the API port. Vite arguments can be passed after `--`, for example `npm run dev -- --port 5187`.

Development seeds fictional data into `.data/dev.sqlite` on first start. The role shortcuts on the sign-in screen fill in the local demo credentials. All demo accounts use `DarLinkDemo!2026` and the addresses below.

| Role | Email |
| --- | --- |
| Doctor | doctor@dar-link.test |
| Blood-bank staff | blood@dar-link.test |
| Facility admin | admin@dar-link.test |
| Privacy officer | privacy@dar-link.test |
| Super admin | super@dar-link.test |

The development database persists changes between restarts. To reset it, stop the application and remove the development database and its SQLite sidecar files. Keep this database separate from any real environment.

## Workflows

- Doctors can search patients, register records, record consent, edit clinical summaries, print identifier-only QR labels and request blood. Emergency access requires a reason and creates a reviewable audit event.
- Blood-bank staff can review requests, move them through permitted statuses, record donor and stock entries, and review donor records.
- Facility administrators can create and manage doctor and blood-bank accounts. Doctor accounts require manual verification before clinical access.
- Privacy officers can inspect audit events and mark emergency access events reviewed.
- Super administrators can access all portals and manage all staff roles. An administrator cannot change their own account status.

Request progression follows submitted, approved, matching and fulfilled. Staff may reject a submitted request, and authorized users may cancel an open request. Clinical suitability and transfusion decisions require qualified professional assessment.

## Architecture

| Directory | Purpose |
| --- | --- |
| `src/` | React workspace, navigation, forms and API client |
| `server/app.mjs` | HTTP API, validation, authorization and workflow rules |
| `server/db.mjs` | SQLite schema, password hashing and optional demo seed |
| `server-seed.json` | Fictional development fixtures |
| `tests/` | API, persistence, permission and fixture tests |
| `e2e/` | Playwright browser tests |

The original mock service remains available for fixture tests. The application uses the HTTP API. Public indicator charts use the stored World Bank Somalia snapshot in `src/services/world-bank.json`. National observations do not describe individual facilities.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Set `PLAYWRIGHT_CHANNEL=msedge` to use an installed Microsoft Edge instead. Browser tests start an isolated development server on ports 5188 and 3008 and use `.data/e2e.sqlite`.

## Deployment configuration

Build the client with `npm run build`. The Node server serves the built client in production mode. Set the following environment variables through the deployment environment.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV=production` | Enables secure cookies and serves the built client |
| `APP_ORIGIN` | Required public HTTPS origin, without a trailing slash |
| `DATABASE_PATH` | Persistent SQLite file path |
| `HOST` | Listen address, defaults to 127.0.0.1 |
| `PORT` | API and web port, defaults to 3001 |

Terminate TLS at a trusted reverse proxy. Production refuses demo-seeded databases and does not enable demo sign-in shortcuts. Use a new database and provision the first administrator with the CLI. The password is read from `NEW_USER_PASSWORD` and must be at least 12 characters.

```sh
node scripts/create-user.mjs admin@example.org "Super admin" "Administrator"
npm start
```

Set `DATABASE_PATH` consistently for provisioning and startup. Set `NEW_USER_PASSWORD` securely for the provisioning command and remove it afterward. Staff created in the workspace receive an initial password from the administrator. Establish a secure delivery and rotation procedure before deployment.

## Security and limitations

The API uses scrypt password hashes, random session tokens stored as hashes, HttpOnly SameSite cookies, origin checks for mutations, input validation and server-side role checks. Production cookies require HTTPS. Audit events are append-only through SQLite triggers, with reviews stored separately. Login throttling is local to the server process.

This implementation has not undergone a clinical, privacy or independent security assessment. SQLite files are not encrypted by this application. Before handling real health information, establish encryption and backup controls, verified identity and credential management, facility-level access rules, operational monitoring, retention policies and incident response. Database administrators can alter the database and its audit triggers. Offline synchronization and complete Somali localization remain unfinished.

See [implementation notes](docs/PROGRESS.md) for details.
