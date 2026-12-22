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

## Interactive exploration

The home dial supports pointer hover, slice selection, arrow-key navigation and Enter to open matching records. Its display menu filters facility sources and toggles the previous-period and pace layers. The sidebar contains expandable workflow groups. Locked views explain which demo role is needed. Use the account menu to switch roles and the header menu to pin a view.

The fictional operational dataset contains 1,800 patients, 420 blood requests, 720 donors, 240 stock units and 48 staff records. Tables support search, filtering, sorting, selection, pagination and CSV export. Data changes live in memory and reset on reload.

The Public health indicators view contains a snapshot of World Bank World Development Indicators for Somalia, retrieved from the [World Bank API](https://api.worldbank.org/v2/country/SOM/indicator/SP.POP.TOTL?format=json). The view includes the indicator codes, years and a link to the [country data page](https://data.worldbank.org/country/so). National estimates are not Somaliland-specific facility data. Individual clinical records remain fictional.
