# LeadDesk CRM

**A full-stack, role-based sales and customer relationship workspace for small B2B teams.**

LeadDesk replaces scattered spreadsheets with a guided, auditable sales process: capture an inquiry, follow up, prepare a quotation and convert it into a customer. Built as an MCA developer portfolio project with real MongoDB-backed workflows, not a static dashboard.

[Architecture](#architecture) · [Local demo](#quick-start-local-demo) · [Features](#features) · [Tests](#testing-and-quality) · [API docs](docs/api.md)

## Product walkthrough

**New inquiry → Contacted → Interested → Quotation sent → Converted**

The interface uses approachable business labels. The server retains explicit status enums and enforces allowed transitions, ownership and role permissions.

- Create an inquiry with contact details and assign it to the correct sales representative.
- Record conversations, schedule follow-ups and track a quotation.
- Confirm an accepted offer. The lead, deal, customer record and audit events are written together in a MongoDB transaction.
- Review role-scoped metrics, customer records, activity and reports.

## Features

| Module | Implemented capability |
| --- | --- |
| Authentication | JWT in HttpOnly cookies, bcrypt password hashing, session revocation, login rate limits, CSRF checks |
| Leads & inquiries | CRUD, search, filters, pagination, normalized unique email, assignment and archive/restore |
| Sales pipeline | Six stages, guided next actions, accessible stage controls, drag and drop, closure rules |
| Deals & customers | One quotation per lead, positive amount validation, transaction-protected customer conversion |
| Follow-ups & notes | Scheduling, overdue/today/upcoming/completed views, plain-text history |
| Team & reporting | Admin/Manager/Employee roles, record-level access, dashboards, team reporting and safe CSV export |
| Interface | Responsive SaaS workspace, light/dark preference, Motion transitions, AutoAnimate lists and accessible Radix dialogs |

### Access control

| Role | Data visibility | Main capabilities |
| --- | --- | --- |
| Admin | All records | Manage team accounts, assignment, archive, reports |
| Manager | Own records + direct reports | Manage team inquiries, assignments, reports |
| Employee | Own records | Manage inquiries, follow-ups, notes and quotations |

Access is enforced in the API, not merely by hiding UI buttons. Out-of-scope record requests return 404.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, React Router, TanStack Query, Axios, React Hook Form, Zod, Recharts |
| UI & motion | Lucide, Motion, AutoAnimate, Radix Dialog and Tooltip |
| Backend | Node.js, Express, REST APIs, Mongoose, Zod |
| Database | MongoDB replica set / Atlas, unique and compound indexes, transactions, aggregation pipelines |
| Security | JWT, HttpOnly cookies, bcrypt, RBAC, CSRF, Helmet, CORS, rate limiting |
| Testing | Vitest, React Testing Library, Supertest, isolated MongoDB replica set |
| Tooling | Git, GitHub Actions, ESLint, Postman collection |

## Architecture

```mermaid
flowchart TD
    A[React client] -->|REST JSON, session cookie| B[Express API]
    B --> C[Auth / CSRF / RBAC / validation]
    C --> D[Controllers]
    D --> E[Domain services]
    E --> F[(MongoDB)]
    E --> G[Audit history + scoped analytics]
    G --> F
```

The frontend separates reusable UI, feature pages, services and utilities. The backend separates routing, controllers, validation, domain rules, models and authorization. User-supplied identifiers and fields are validated server-side. Amounts are stored as integer paise; dates are ISO UTC with India-time display.

## Quick start: local demo

**Requirements:** Node.js 22 or later (the lockfiles were tested on Node 22), npm, and Internet access on the first install. The isolated demo uses a temporary MongoDB replica set and may download a compatible MongoDB binary on first startup.

```bash
git clone https://github.com/CodeEmpireHub/LeadDesk-CRM.git
cd LeadDesk-CRM
npm run setup
```

In terminal 1:

```bash
npm run demo
```

In terminal 2:

```bash
npm run dev:client
```

Open **http://localhost:5173**. The API is on port 5000.

| Role | Fictional demo email | Local demo password |
| --- | --- | --- |
| Admin | admin@example.test | DemoAdmin123! |
| Manager | manager1@example.test | DemoManager123! |
| Employee | employee1@example.test | DemoEmployee123! |

The demo command explicitly ignores any configured database URI, binds to loopback, uses a random JWT secret and seeds fictional records. Demo data is temporary and resets when the demo is restarted. Do not use these passwords with production or real customer data.

### Persistent local development

1. Copy `server/.env.example` to `server/.env`.
2. Configure a strong `JWT_SECRET` (32+ characters), a MongoDB Atlas or **local replica-set** URI, and `CLIENT_ORIGIN=http://localhost:5173`.
3. Run `npm --prefix server run seed` once against a new development database, then `npm run dev:server`.
4. Start the client with `npm run dev:client`.

A standalone MongoDB instance supports basic reads and CRUD, but transactions for conversion, assignment and user management deliberately fail safely rather than partially updating records. Use the isolated demo or a replica set for the complete workflow. Existing database records are not migrated or deleted automatically.

Environment configuration: [server example](server/.env.example) · [client example](client/.env.example).

## Testing and quality

```bash
npm run lint
npm run test
npm run build
```

The test suite exercises authentication, revoked sessions, role/record permissions, duplicate email, archived records, valid stage transitions, concurrent conversion, task ownership, activity history, dashboard aggregation and formula-safe CSV export. Frontend tests cover login, formatting, permission-aware UI, theme persistence, accessible overlays and guided next actions.

Backend integration tests start their own isolated MongoDB replica set. They do not use the configured development database. For Windows with a compatible locally installed MongoDB binary, set `MONGOMS_SYSTEM_BINARY` to its executable if a test binary download is unavailable.

Local release verification: 68 backend tests and 26 frontend tests passed (94 total), along with both lint checks and the production build. GitHub Actions is configured to install dependencies, lint, test and build. Check the Actions tab for the most recent verified CI result.

## API

Base URL: `/api/v1`

| Area | Example endpoint |
| --- | --- |
| Auth | `POST /auth/login`, `GET /auth/me` |
| Leads | `GET /leads`, `POST /leads`, `PATCH /leads/:id/status` |
| Deals | `POST /leads/:id/deals`, `GET /deals` |
| Customers | `GET /customers` |
| Tasks | `POST /tasks`, `GET /tasks`, `PATCH /tasks/:id` |
| Dashboard | `GET /dashboard/summary` |
| Reports | `GET /reports/team`, `GET /reports/leads.csv` |

Full [API contract](docs/api.md) and [Postman collection](docs/postman/leaddesk.postman_collection.json).

## Security and engineering decisions

- Password hashes are never returned. The server uses bcrypt, unique user emails, session-token version checks and generic invalid-login messages.
- Cookie-authenticated mutations require CSRF protection; passwords and JWT secrets stay on the backend.
- Role and ownership checks prevent cross-team data access. Request schemas reject unexpected fields.
- Archive/restore preserves history while archived records reject mutations. Multi-document operations require transactions; no sequential fallback after a transaction failure.
- CSV export neutralizes formula-leading cells. Error responses avoid leaking stack traces and credentials.
- Motion follows reduced-motion preferences. Radix manages dialogs, keyboard focus and accessibility. Feature routes load lazily to reduce startup cost.

## Repository layout

```text
client/          React features, UI components, API client, tests
server/          Express routes, domain services, models, tests, demo seed
docs/            API reference, Postman collection and screenshots
.github/         GitHub Actions workflow
```

## Screenshots

The repository retains earlier UI screenshots made with fictional demo records: [dashboard](docs/screenshots/dashboard.png), [sales pipeline](docs/screenshots/pipeline.png), [lead form](docs/screenshots/lead-create-drawer.png). The current interface includes the newer branded login, redesigned dashboard, light/dark mode and guided actions; run the demo to see the latest design.

## Deployment notes

The source is published on GitHub; this is **not a claim of a hosted live demo**. For HTTPS hosting, build the client, install production server dependencies, configure a replica-set MongoDB URI and strong secrets, and set `NODE_ENV=production`. Express serves the static client build and API from the same origin. Use unique credentials for any hosted demonstration; the temporary demo mode is local-only.

### Scope and limitations

- Single organization, no multi-tenant billing; one quotation/deal per lead.
- Closed outcomes are terminal in v1; no public sign-up or email-based password reset.
- Pipeline view loads the first 100 scoped leads; search and pagination are available in Leads.
- AI note summarization is a planned optional enhancement, not an implemented feature.

## Author

**CodeEmpireHub** · [GitHub profile](https://github.com/CodeEmpireHub)

Portfolio focus: MERN full-stack development, practical business logic, REST APIs, MongoDB, security, automated tests and responsive user experience.
