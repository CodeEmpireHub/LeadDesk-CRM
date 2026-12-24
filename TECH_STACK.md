# LeadDesk CRM — Technology Stack, Architecture & API Contract

## 1. Stack (MVP)

| Layer | Technology | Purpose |
|---|---|---|
| Language | JavaScript (ES6+, ES modules) | One explainable language across frontend/backend |
| Frontend | React + Vite | SPA and reusable components |
| UI | Tailwind CSS, accessible HTML, Lucide icons | Consistent design system and layout |
| Navigation | React Router | Protected dashboard routes |
| Server state | TanStack Query + Axios | Fetching, mutation, invalidation and consistent request handling |
| Client state | React state/context | Auth UI and local interaction state; no unnecessary Redux |
| Forms | React Hook Form + Zod | Reusable form validation |
| Charts | Recharts | KPI visualizations from API data |
| Pipeline | dnd-kit | Optional pointer/keyboard drag plus a status menu fallback |
| Backend | Node.js active LTS + Express | REST API, middleware and business services |
| Database | MongoDB + Mongoose | Document schemas, references, indexes and aggregation |
| Authentication | JWT in HttpOnly cookie + bcrypt | Signed sessions and password hashing |
| Security | Helmet, CORS, express-rate-limit, Zod | Secure headers, origin policy, validation and brute-force protection |
| Tests | Vitest, React Testing Library, Supertest, isolated MongoDB | Frontend and backend testing |
| Tooling | Git, GitHub Actions, ESLint, Prettier, Postman | Collaboration, CI and API verification |

Use mutually compatible maintained versions and commit package lockfiles. Prefer native browser controls when possible; don't add heavy dependencies unnecessarily. TypeScript migration and SQL/Prisma are future extensions, not requirements for this JavaScript MERN project.

## 2. System architecture

    React/Vite client
          |
          | HTTPS JSON REST /api/v1 (credentials included)
          v
    Express: headers -> origin/csrf checks -> auth -> role/scope -> validation
          |
          v
    controllers -> domain services -> Mongoose repositories/models
          |
          v
    MongoDB (single organization)
          |
    dashboard aggregation, referenced records, immutable activity history

Separate SPA and API during development. Prefer same-origin deployment (reverse proxy /api or Express serving the compiled SPA) to simplify cookie security. If separate origins are explicitly needed, document strict CORS and cookie/CSRF implications. Do not expose the database directly to the client.

## 3. Proposed folder structure

    leaddesk-crm/
      AGENTS.md
      TECH_STACK.md
      UI_UX.md
      FEATURES.md
      README.md
      .gitignore
      .github/workflows/ci.yml
      docs/
        api.md
        screenshots/
        postman/
      client/
        package.json
        .env.example
        src/
          app/                 # routes, providers, query config
          components/ui/       # shared form, badge, modal, table, toast
          components/layout/   # dashboard shell, sidebar, topbar
          features/
            auth/
            dashboard/
            leads/
            pipeline/
            customers/
            deals/
            tasks/
            team/
            settings/
          services/            # Axios instance and API services
          hooks/
          styles/
          utils/
          tests/
      server/
        package.json
        .env.example
        src/
          app.js               # Express app export (testable without listener)
          server.js            # database connection and listen
          config/
          middleware/          # auth, RBAC, validation, errors, rate limits
          models/
          modules/
            auth/
            users/
            leads/
            customers/
            deals/
            tasks/
            notes/
            activity/
            dashboard/
          utils/
          seeds/
        tests/
          unit/
          integration/

Group each API module's routes, controller, service and validation schema as appropriate. Keep one app entrypoint per project. Avoid extra service/Repository layers unless needed.

## 4. Data design

Use ObjectId references, server-generated timestamps, enums, validated strings and explicit field allowlists. Monetary values are integer paise (INR); never floating point rupees in persisted amounts. Dates in UTC ISO 8601; UI formats Asia/Kolkata. Each record belongs to the one organization; no cross-tenant feature in v1.

| Collection | Key fields / constraints |
|---|---|
| User | name, normalized email unique, passwordHash excluded by default, role (ADMIN/MANAGER/EMPLOYEE), active, managerId (Employee only), tokenVersion, timestamps |
| Lead | name, company, email normalized, phone, source, status, priority, ownerId, createdBy, estimatedValuePaise, nextFollowUpAt (computed from open tasks if stored), closedAt (set on WON/LOST), archivedAt, timestamps |
| Customer | leadId unique, name, company, email, phone, ownerId, convertedAt, timestamps |
| Deal | leadId, customerId optional until conversion, title, amountPaise, stage (OPEN/WON/LOST), wonAt, lostReason, ownerId (derived from lead; don't trust client), timestamps |
| Task | leadId, ownerId (derived from current lead owner), title, dueAt, status (PENDING/COMPLETED), completedAt, timestamps |
| Note | leadId, authorId, body, timestamps |
| Activity | leadId, actorId, type, safe previous/new values, createdAt (append-only; no secrets) |

Lead status enum: NEW, CONTACTED, QUALIFIED, PROPOSAL, WON, LOST. Priority: LOW/MEDIUM/HIGH. Source: WEBSITE, REFERRAL, EMAIL, PHONE, OTHER. Disallow empty lead names; require at least email or phone. Normalize email case/whitespace. Duplicate prevention based on normalized nonempty email (global unique partial index in this single-org CRM); archived leads still reserve email, restore rather than duplicate. Do not attempt arbitrary phone identity matching; validate phone format. If email is absent, omit the field (no null duplicates). Use database uniqueness plus HTTP 409 for collisions. Index leads by owner/status/archive and createdAt; tasks by owner/status/dueAt; activities by lead/time.

### Integrity and conversions

For the MVP, support one deal per lead (enforce unique leadId on Deal; reopen not supported after terminal state). On conversion to WON, create a single Customer and update the existing deal (if present) to WON. Make the transition, customer creation, deal update and history entry atomic where needed using MongoDB transactions with a replica set (Atlas or local replica-set setup). Document this development requirement. For other multi-record writes such as assignment propagation, use transactions or derive ownership directly from the source lead; never leak access through stale owner copies. Fail safely; retry/reconcile on transient failures. No duplicate customers when concurrent requests try to win.

## 5. Authorization policy

- ADMIN: all records and teams; may manage users, deactivate/reassign, and see organization reporting.
- MANAGER: self + direct assigned employees, their leads, customers, deals, notes and tasks. May create and reassign leads among self/active direct reports, view team reports. No admin user management or other managers' records.
- EMPLOYEE: own leads and their related records only; may create their own leads, update allowed status and add notes/follow-ups. No assignment, user management or team-wide reporting.
- All requests derive user id/role from verified session and active DB user, not from incoming request. Reject object IDs outside caller scope even if guessed; consistent resource-scoped 404 may be used to avoid revealing existence. Use 403 for clearly forbidden actions. Archived leads hidden by default; Admin/Manager restore within scope. Related records must follow lead scope.
- Sign-in POST sets short-lived JWT HttpOnly cookie, Secure in production, SameSite=Lax (same-site deployment), path '/', configurable expiry. Logout clears exact cookie. Server checks tokenVersion and active user; increment on logout, password reset or deactivation to revoke sessions (document that logout revokes all user's sessions in MVP). No JWT in localStorage. CSRF: verify trusted Origin/Referer for unsafe cookie-auth methods and implement per-session CSRF token on state-changing requests; login origin checks and rate limiting. Never use wildcard credentialed CORS.
- No public signup or role selection; admin creates accounts. Password hashes never returned. Rate-limit auth, cap payload size, safely escape search text and validate all IDs and query parameters. Avoid indiscriminate updates from request body.

## 6. API contract

Base path /api/v1. Public: GET /health (no secrets), POST /auth/login. Account creation is Admin-only. Authenticated: GET /auth/me, POST /auth/logout, GET /auth/csrf (or equivalent documented CSRF exchange).

| Method | Endpoint | Behavior |
|---|---|---|
| GET / POST | /users | Admin lists/creates; correct role/manager relationship |
| PATCH | /users/:id | Admin allowed profile/role/active changes; don't deactivate last active Admin; prevent orphaned assigned records |
| GET | /team | Admin sees all staff; Manager sees self/direct reports, safe fields only |
| GET | /users/assignable | Admin active staff; Manager self/direct reports; Employee self |
| GET / POST | /leads | scoped paginated list / create |
| GET / PATCH | /leads/:id | detail / editable allowlisted fields only |
| PATCH | /leads/:id/assignment | authorized manager/admin owner change with activity |
| PATCH | /leads/:id/status | explicit valid transition, create related records when won |
| PATCH | /leads/:id/archive | archive or restore (admin/manager only) |
| GET | /leads/:id/activity | scoped history newest first |
| GET / POST | /leads/:id/notes | list/add plain-text note |
| GET | /deals | scoped paginated deals list; filters by stage, search, date |
| GET / POST | /leads/:id/deals | list one / create one deal |
| PATCH | /deals/:id | update title/amount of open deal; stage changes use lead transition API |
| GET | /customers | scoped, paginated list |
| GET | /customers/:id | converted customer and linked activity |
| GET / POST | /tasks | list scoped tasks / create for scoped lead |
| PATCH | /tasks/:id | complete, reschedule, update permitted task fields |
| GET | /dashboard/summary | role-scoped KPI and chart aggregations; date range |
| GET | /reports/team | Admin / Manager team metrics |
| GET | /reports/leads.csv | export filtered scoped data only (Admin/Manager), safe CSV |

Example list: GET /leads?page=1&limit=20&search=demo&status=QUALIFIED&priority=HIGH&sort=createdAt:desc . Cap page size at 100, whitelist filters and sorts. Response: {"data":[...],"meta":{"page":1,"limit":20,"total":42,"totalPages":3}}.
Detail response: {"data":{...}}. Errors: {"error":{"code":"DUPLICATE_EMAIL","message":"A lead with this email already exists.","details":[]}}. Use HTTP 201 creation, 200 success, 400 malformed, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict, 422 semantic validation, 429 rate limit, 500 sanitized error. Choose one consistent validation convention.

## 7. Environment and deployment

Server .env.example: PORT, NODE_ENV, MONGODB_URI, JWT_SECRET, JWT_TTL, CLIENT_ORIGIN, optional AI_API_KEY/AI_ENABLED. No real values. Client: VITE_API_BASE_URL (or relative /api/v1 in production). Never put API keys in VITE variables. Provide npm scripts dev/start/test/lint, frontend build, seed and setup instructions. Test DB URI must explicitly be isolated and cannot equal live URI. Seed fictional users and sales records, with local demo passwords set by environment.
