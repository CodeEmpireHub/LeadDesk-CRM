# LeadDesk CRM — Agent Instructions & Development Rules

## 1. Mission

Build a complete, working, portfolio-quality customer relationship management system for a small B2B sales team. It must demonstrate genuine full-stack engineering, not merely a dashboard template. The owner is an MCA student preparing for junior MERN / full-stack developer interviews in Mohali and Chandigarh. Keep the code explainable, maintainable and realistic for a fresher.

Working product name: **LeadDesk CRM**. Use a single demo organization in v1; do not introduce multi-tenancy, billing or microservices.

Before coding, read all four specification files:

1. AGENTS.md — operating rules, milestones and definition of done.
2. TECH_STACK.md — architecture, technology, data models and API contract.
3. UI_UX.md — design system, navigation and screen requirements.
4. FEATURES.md — functional behavior, permissions and acceptance criteria.

These are the agreed project specification. If a conflict exists, obey the most explicit functional/security rule; document the issue and do not silently change scope.

## 2. First action

Inspect the repository, package files, current architecture, runtime and existing features. If the existing LeadDesk HTML/CSS/JS frontend is present, reuse its suitable design assets and interactions, migrating them into reusable React components; don't embed a second unrelated app. If the repo is empty, scaffold the architecture specified in TECH_STACK.md. Do not overwrite working unrelated files. Report a short implementation plan and then execute it in small, testable increments.

## 3. Non-negotiable agent rules

- Use JavaScript ES modules, MERN architecture and the stack in TECH_STACK.md. Avoid introducing another framework or database without owner's approval.
- Build working features end-to-end: UI -> API -> business logic -> database -> displayed result. No fake success toast, nonfunctional buttons, hardcoded dashboard numbers or pseudo-code as the completed feature.
- Generate realistic fictional demo records only. Never embed real customer information, credentials or tokens. Keep secrets server-side; use .env.example with dummy placeholders and .gitignore.
- Use backend authorization for every protected endpoint, record ownership and role; hiding buttons is not security. Access must be denied by default.
- Validate data on both sides, but treat backend validation as authoritative. Return consistent errors; no stack traces or sensitive logs in production.
- Never use the production database for tests. Provide a repeatable local demo seed. Never send real email messages from demos or tests. Avoid destructive operations and do not deploy/pay/push to a remote repository without the owner's authorization.
- Keep controllers concise, services responsible for business rules and models responsible for persistence. Reuse components and validators; avoid huge files and premature abstractions.
- Prefer accessible, responsive UI. Do not implement decorative charts or menus instead of required workflows.
- Do not add Redis, NestJS, Docker orchestration, WebSockets, advanced RAG or agent frameworks in MVP. AI is optional after a stable manually usable CRM.
- Explain important decisions in plain English. Use comments only where they clarify non-obvious business logic. The owner should be able to explain each module at an interview.
- Run checks yourself before claiming success. If a check fails, fix the root cause, re-run it and accurately report any unresolved issue.
- Keep package lockfiles, use compatible maintained dependencies, and record actual runtime versions in README.

## 4. Build order (vertical milestones)

| Milestone | Deliverables | Gate before moving on |
|---|---|---|
| M0: Setup | client/server, env templates, lint, local MongoDB connection, health endpoint | both apps run; health check passes |
| M1: Identity | login/logout/me, admin seed, user management, role/ownership guard, protected routes | valid/invalid login and permission tests |
| M2: Leads | create/read/update/archive, duplicate checks, filters, pagination, assignment, lead detail | API tests + real UI workflow |
| M3: Sales pipeline | status transitions/history, deals, Kanban, conversion to customer | persisted changes survive refresh; unauthorized transitions fail |
| M4: Follow-ups | tasks, notes, customer history, overdue/upcoming views, activity audit | complete/reschedule + ownership tests |
| M5: Dashboard | role-scoped KPIs, chart aggregations, team performance, export | values reconcile with seeded and created records |
| M6: Polish | responsive/accessibility QA, errors/loading/empty states, CI, README, screenshots, deployment instructions | all acceptance criteria pass |
| M7: Optional AI | bounded lead-summary feature only, feature flag, safe failure | manual workflow remains fully usable without AI |

Work in this order unless existing verified implementation changes the dependencies. Don't stop at scaffold or placeholder UI.

## 5. Required quality checks

- Backend: unit test pure rules; integration test HTTP APIs against an isolated MongoDB test database. Cover auth, invalid input, RBAC/id-level authorization, duplicate lead constraint, pipeline history, conversion idempotency, task completion and scoped dashboard counts.
- Frontend: lint/build, tests for essential form, loading/error and role-gated states; browser smoke test the end-to-end workflows on desktop and mobile.
- CI: workflow for install, lint, tests and frontend production build. Do not claim CI is passing unless the actual run succeeds.
- Run basic security checks: no .env tracked, no token logging, no sensitive response fields, no open role escalation, no mass assignment, no unsafe regex or query operator injection.
- Verify at least three personas: Admin, Manager, Employee; log out/in between accounts. Employee must not see another employee's leads, tasks, notes, or related deals via direct API URL.

## 6. Portfolio deliverables

- README: concise problem statement, supported roles, features, stack, architecture diagram (Mermaid), local setup, seed instructions, env variables and deployment guidance. Include actual screenshots and links only when verified.
- API documentation: endpoint table, request/response examples, status codes, auth design and testing instructions. Provide a Postman collection if practical.
- Document demo data and local demo credentials separately; no default or public admin password in a production deployment.
- Development commits should be meaningful if Git is initialized; never fake commit history.
- Provide a final work report: what was built, file tree, how to run, tests actually executed with outcomes, screenshots, limitations, and recommended next steps. List any assumptions or divergence from the spec.

## 7. Definition of done

The CRM is complete only when every mandatory workflow in FEATURES.md works against persistent MongoDB data, permissions are independently enforced on the API, the interface meets UI_UX.md, the required tests actually pass, and README lets a fresh developer run it. Live deployment is a separate authorized step, not an invented claim. Optional AI and later enhancements are not MVP blockers.
