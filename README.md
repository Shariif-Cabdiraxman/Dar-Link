# Hodan Health frontend

A fictional-data prototype of the Somaliland Unified Health Record and Blood Search workspace.

## Run locally

Use Node.js 22.16 or newer and pnpm. Run `pnpm install`, then `pnpm dev` and open the displayed URL. The initial workspace is a verified doctor demo. Open the account menu at the bottom of the sidebar to switch demo roles.

Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build` for the available checks.

## Structure

- `src/features` contains typed record and blood contracts.
- `src/services/mock` contains in-memory fictional data and mock operations.
- `src/lib/permissions.ts` defines role permissions.
- `src/main.tsx` contains the workspace, navigation and screens.
- `src/style.css` contains responsive themes and presentation.

## Limitations

This is a frontend prototype. Changes reset on refresh. Authentication, authorization, audit integrity and clinical decisions require a production backend. The demo role switcher is available in this prototype. Blood compatibility is not calculated. Offline persistence, full Somali localization, QR printing, complete staff onboarding, and end-to-end accessibility tests remain unfinished. Do not enter real patient or donor data.
