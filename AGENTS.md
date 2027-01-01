# DaryeelLink: instructions for Codex

## Project
DaryeelLink is a unified health record system for authorized healthcare facilities in Somaliland. Staff register patients, record medical information and share it between facilities with patient consent. Every access is audited. I am building it alone.

## Stack
- Monorepo with npm workspaces: `apps/web`, `apps/api`, `docs`
- Web: React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod
- API: NestJS, TypeScript, class-validator, Helmet, rate limiting, OpenAPI
- Database: PostgreSQL in Docker Compose, Prisma with migrations
- Auth: Argon2id password hashes; JWT in httpOnly, secure, SameSite cookies, with CSRF protection
- Tests: Jest and Supertest (API), Vitest and Testing Library (web), Playwright (one full journey)
- Use free, open-source tools only. Ask before adding any other dependency.

## Version one scope
Login and roles, facilities, users, patients, allergies, diagnoses, medicines, lab results, treatment history, consent and sharing, audit log.

Out of scope: appointments, billing, patient login, emergency access, SHIS or other external connections, SMS, analytics.

## Roles
- SYSTEM_ADMIN: manages facilities and facility admins; no clinical data
- FACILITY_ADMIN: manages own facility's users; reads own facility's audit log
- REGISTRAR: registers and searches patients; records consent
- DOCTOR: reads and writes clinical records
- NURSE: reads clinical records; adds allergies
- LAB: adds lab results; sees only what that task needs

## Access rules (enforced on the server)
- Staff may open patients registered at their own facility, within their role.
- Another facility needs an active consent: recorded, not expired, not withdrawn.
- A search across facilities returns only enough to identify the patient (name, birth year, DaryeelLink number), never clinical data.
- Audit every sign-in, record view, change, consent action and refused attempt. No API may edit or delete audit rows.
- Never merge patients automatically. Show possible duplicates before creating one.

## Milestones (in this order)
1. Setup: workspaces, Docker Compose, Prisma, health check, web page calling the API, `.env.example`, README
2. Login and roles (with the minimum facility and user tables, plus a seeded test admin)
3. Facility and user management
4. Patient registration and search
5. Audit log (also cover the actions built in 2 to 4)
6. Allergies
7. Diagnoses, medicines, lab results, treatment history (one at a time)
8. Consent and sharing
9. Full journey test: login, register, add allergy, consent, view from a second facility, check audit log
10. Security review
11. Backup and restore script, tested
12. Demo deployment and documentation

## How to work
- Do ONE milestone at a time, then stop and wait for my approval.
- Before coding, give a short plan: tables, endpoints, screens, tests. Wait for my OK.
- Inside a milestone: database, then API contract (`docs/openapi.yaml`), backend, screen, tests.
- Field names and formats must match the contract. Dates are `YYYY-MM-DD`; timestamps are UTC.
- Error format: `{ "error": { "code": "...", "message": "..." } }`
- Validate input on the server and check role and facility on every endpoint.
- Never edit a migration that has already been applied; add a new one. Ask before any step that deletes data.
- Use invented patient data only. Never commit secrets or `.env` files.
- One branch per milestone, such as `feature/login`. Do not push or merge unless I ask.
- Before saying a milestone is done, run lint, type check, tests and build. Report the real results, including failures, and tell me how to check it by hand.
- Keep code simple and explain important decisions in plain English.
