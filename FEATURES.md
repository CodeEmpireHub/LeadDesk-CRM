# LeadDesk CRM — Product Requirements, Business Logic & Acceptance Tests

## 1. Product problem and goal

Small service companies need one place to track prospective customers, assign sales work, record conversations and follow-ups, monitor opportunities and convert qualified prospects into paying customers. LeadDesk replaces scattered spreadsheets with a role-based, auditable full-stack workflow.

MVP: one demo organization; Admin, Manager, Employee. Target real business behavior and interview-worthy backend logic, not every feature of Salesforce.

## 2. Mandatory feature matrix

| Feature | Admin | Manager | Employee |
|---|---|---|---|
| Login / logout / profile | Own account | Own account | Own account |
| Manage users/roles and deactivation | All | No | No |
| View/create/edit leads | All | Self/direct reports | Own |
| Assign/reassign lead | Active authorized staff | Self/direct reports | No |
| Move sales stage / close deal | All | In scope | Own |
| Archive/restore leads | All | In scope | No |
| View customers and deals | All | In scope | Own |
| Add notes, tasks, complete/reschedule | All | In scope | Own |
| View audit history | All | In scope | Own |
| Dashboard | Organization | Team | Personal |
| Team reports/CSV | All | In scope | No |

Scope always enforced by backend. Manager must not see another manager's team unless a record is assigned to their own direct report. Employee cannot assign to someone else or access a different owner's record.

## 3. Core user journeys and acceptance criteria

### F1. Authentication and team accounts (Must)

Admin is created by seed, not public registration. Admin creates Manager and Employee accounts with valid email, role, strong password and valid manager relationship. User signs in, displays role, sees permitted navigation; invalid credentials show generic error. Inactive accounts are blocked. Password stored hashed; sessions use configured JWT cookie. User logs out; protected API denies reuse of revoked token.

Acceptance:
- Valid login returns safe user data; invalid password 401; no sensitive fields exposed.
- Employee cannot create admin, change own role, access /users or forge role via API.
- Expired or invalid session causes controlled login redirect; logout clears cookie and revokes session.
- Admin cannot deactivate last active Admin or leave existing active leads without a valid owner. Require reassignment first or perform authorized atomic reassignment.

### F2. Leads and ownership (Must)

Lead fields: name, company, email or phone (at least one), source, priority, estimated deal value, status, owner, createdBy and timestamps. Create defaults to NEW and assigned to oneself unless authorized assignment is requested. Leads are persisted and list reflects filters, search, sort and pagination. Editing accepts only allowed fields; status, owner and archive changes have dedicated endpoints.

Acceptance:
- New record appears after reload and can be edited; blank name, missing contact, malformed email, negative value rejected.
- Same normalized email rejected (409), including simultaneous create attempts. Handle archived duplicates by restoring original rather than silently creating a second.
- Admin assigns a lead to an active employee. Manager assigns within own team only. Employee cannot reassign via request manipulation.
- Archive removes from active views but preserves history and related records. Restore available to Admin/Manager in scope.
- Unauthorized fetch/patch/notes/tasks/deals by guessed ID are denied.
- Owner changes are logged and related record access follows current owner.

### F3. Sales pipeline, deals and customer conversion (Must)

Stages: NEW -> CONTACTED -> QUALIFIED -> PROPOSAL -> WON, with LOST allowed from any nonterminal stage. Allow backward correction only by Admin/Manager between adjacent nonterminal stages, with a mandatory reason logged. WON and LOST are terminal; no reopen in v1. Employee normal forward transitions cannot skip stages. Won requires QUALIFIED -> PROPOSAL -> WON, a valid open deal and positive deal amount. Lost requires reason. Only one deal per lead in v1. Create deal from QUALIFIED/PROPOSAL lead, persist title and amount. Open deal editable; closed deal immutable. On LOST mark open deal LOST if it exists. On WON create linked customer, mark deal WON, persist timestamps, record activity atomically. Avoid duplicate customer on double-click/concurrent calls.

Acceptance:
- Kanban status change persists; refreshed board reflects the same stage.
- Invalid transition returns 409/422, no partial writes. Lost requires reason. Won requires valid deal; no direct status bypass.
- Conversion creates exactly one customer, closes corresponding deal and logs events together. Concurrent requests must not duplicate customers.
- Customer directory and dashboard revenue reflect the successful conversion.
- Failure in transaction rolls back intermediate writes; user receives helpful error.

### F4. Follow-ups and notes (Must)

User schedules a task against a scoped lead with title and future due date; rescheduling updates due date. Today/Upcoming/Overdue/Completed derived from due date, status and India timezone. User completes task with server timestamp; completed task cannot be silently reopened in MVP. Notes are plain-text conversation records with author and timestamp. Keep history readable; no fake emails, notifications, automatic calls or external messages.

Acceptance:
- Add note and follow-up; both visible on lead detail.
- Past-due seeded task appears overdue; complete removes from overdue and adds to Completed.
- Reschedule pending tasks; completed task cannot be rescheduled.
- Non-owner cannot read/complete/reschedule another employee's private task or note.
- Display submitted text safely, without HTML/script injection.

### F5. Activity history and audit trail (Must)

Record key events: lead created, fields changed (allowlisted diff), assignment, status transition with reason, archived/restored, deal creation/update/closure, note creation and follow-up creation/completion/reschedule. Actor and timestamp generated on server. Append-only; no history-edit or delete API. Avoid storing passwords, JWTs or sensitive secrets in logs. Activity browsing is scoped to lead access.

Acceptance:
- Lead detail timeline shows actor, type, time and relevant before/after values.
- Unsuccessful mutation does not produce false success history.
- User cannot forge actor/role/timestamp through request body or edit audit records.

### F6. Dashboard, reporting and export (Must)

Aggregate from database, respecting user scope. Define metrics clearly:
- Active leads: non-archived leads in nonterminal stages.
- Open pipeline value: sum amount of open deals on non-archived scoped leads (no double-count of estimates).
- Won revenue: sum WON deal amounts with wonAt within selected date range; archived historical won deals remain included in historical revenue.
- Conversion rate (closed outcomes): won leads / (won + lost leads) with closure date in selected range; show 0 if denominator zero. Label denominator in tooltip. Use Lead.closedAt, set atomically during the closing transition.
- Overdue tasks: pending tasks due before current timestamp on non-archived active leads.
- Lead-stage chart: current non-archived leads grouped by stage. Monthly revenue: won deals grouped by month; optionally display months with zero values.
- Team performance: grouped by current owner (explain attribution convention); Admin organization, Manager direct team only.
- Admin/Manager export current filtered lead list as CSV, respecting scope; escape fields and prefix formula-triggering values to prevent spreadsheet formula injection. No raw hashes/tokens.

Acceptance:
- Create lead and deal, move through pipeline, win and refresh; counts and revenue match persisted data.
- Test zero denominators, empty report, invalid range and employee isolation.
- Filter export accurately excludes out-of-scope rows. CSV fields escaped.

## 4. Optional enhancement (only after MVP passes)

**AI lead-note summarizer (Phase 2):** authorized user clicks "Summarize notes" on lead detail. Server fetches only scoped notes, excludes unnecessary contact data, caps input and output, calls configured LLM API with instructions to treat notes as untrusted data, and returns short bullet summary + suggested follow-up. Obtain owner approval before sending actual customer data to external provider; use fictional demo records by default. User reviews suggestions; never autonomously sends emails, edits leads or assigns tasks. API key server-side, feature disabled without configuration, timeouts and fallback message, rate limiting. Use mocked model in integration tests. If provider unavailable, core CRM still works. No RAG, agents, vector database or automatic outreach needed.

Possible later enhancements: TypeScript migration, secure invitation/reset email, multi-organization tenancy, advanced charts, responsive dark theme. Do not add until explicitly prioritized.

## 5. Seed data and end-to-end demo

Seed fictional organization with 1 Admin, 2 Managers and at least 4 Employees (two per manager), 20+ leads with varied sources/priorities/stages, related deals/customers, notes and tasks with today/future/overdue/completed examples. Use unique demo email addresses (e.g. example.test), synthetic names, no actual contact info. Idempotent seed; reset must explicitly target local demo DB only.

Demo sequence for an interview:
1. Login as Manager; show role-scoped dashboard and team.
2. Create a genuine new demo lead, reject duplicate email, assign to direct report.
3. Login as assigned Employee; update to CONTACTED then QUALIFIED; create open deal; add note/follow-up.
4. Move to PROPOSAL and then WON, verify customer + won revenue + audit entry.
5. Login as other team's Employee; direct API access to the lead fails.
6. Login as Admin; show organization results and filtered export.

## 6. Minimum acceptance test inventory

Auth (valid/invalid, revoked token, inactive user); permissions (role, direct report scope, object ID access, forged fields); validation (lead, task, query); duplicate email concurrency; lead create/edit/archive/restore; assignment scope and related access; stage transitions and lost reason; deal amount validation; atomic conversion and concurrent double-win; note plain-text handling; task due/completion/reschedule; history; KPI metrics/zero/filters; scoped CSV and formula injection. Browser tests of login, navigation, lead form, pipeline transition, task completion, logout and responsive widths.

Record actual test execution and results. Do not mark complete based on source appearance alone.
