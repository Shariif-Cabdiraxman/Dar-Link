# DaryeelLink

DaryeelLink is a health record platform for authorized facilities. Milestones 1–3 cover project setup, authentication, and facility administration.

## Local setup

Install Node.js, npm, and Docker Desktop with Linux containers. Copy `.env.example` to `.env`. Replace JWT_SECRET with at least 32 random characters and set a unique SEED_ADMIN_PASSWORD of at least 12 characters. Keep `.env` private.

```powershell
npm install
docker compose up -d
npm run db:generate
npm run db:deploy
npm run db:seed
npm run dev
```

Open http://localhost:5173. The seed creates one SYSTEM_ADMIN using SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD. Running the seed again leaves an existing account unchanged. If using http://127.0.0.1:5173, set WEB_ORIGIN and VITE_API_URL in `.env` to the matching 127.0.0.1 addresses.

## Manual checks

### Milestone 1
Open http://localhost:5173/health and http://localhost:3000/health. Both should report a healthy API and database. Stop the database with `docker compose stop db` and confirm the API returns 503. Start it again with `docker compose start db`.

### Milestone 2
Open /login. Sign in with the seeded administrator. Try an incorrect password, then sign in correctly. Open /dashboard, sign out, and confirm /dashboard redirects to /login. The session cookie is HTTP-only and uses Secure in production. Production deployment requires HTTPS.

### Milestone 3
As SYSTEM_ADMIN, open Manage facilities. Create two facilities and an administrator for each. Edit and deactivate a facility. Sign in as a FACILITY_ADMIN of the active facility, open Manage facility users, and create or edit a staff account. A facility administrator can only manage staff in their own facility. Deactivating an account or facility revokes its sessions.

## Checks

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. API tests use database doubles. The live health endpoint checks PostgreSQL. The full clinical Playwright journey belongs to the later journey milestone.

## Local verification installation

This machine also has PostgreSQL 16.16 installed under `%LOCALAPPDATA%\DaryeelLink\pgsql16`. Its development data is in `%LOCALAPPDATA%\DaryeelLink\data16`, and it currently listens on port 5432. This was used to verify migrations, login, and facility isolation while Windows administrator access for Docker was unavailable.

Before starting the Compose database, stop the local server to free port 5432.

```powershell
& "$env:LOCALAPPDATA\DaryeelLink\pgsql16\bin\pg_ctl.exe" -D "$env:LOCALAPPDATA\DaryeelLink\data16" -w stop
docker compose up -d
npm run db:deploy
npm run db:seed
```

The local data directory remains intact. To use it again, stop the Compose database and start the local server.

```powershell
docker compose stop db
& "$env:LOCALAPPDATA\DaryeelLink\pgsql16\bin\pg_ctl.exe" -D "$env:LOCALAPPDATA\DaryeelLink\data16" -l "$env:LOCALAPPDATA\DaryeelLink\postgres.log" -o '-h localhost -p 5432' -w start
```
