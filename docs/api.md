# LeadDesk CRM API Documentation

Base path: `/api/v1` · JSON · Money is **integer paise (INR)** · Dates are UTC ISO 8601 (UI shows Asia/Kolkata).

## Authentication & CSRF

- `POST /auth/login` sets a short-lived JWT in an **HttpOnly cookie** (`leaddesk_token`, `SameSite=Lax`, `Secure` in production). There is no token in `localStorage` and no public sign-up.
- The login response also sets a readable CSRF cookie. Call `GET /auth/csrf` after login, then send the returned token as the `X-CSRF-Token` header on every `POST`/`PATCH` request (double-submit pattern, server-enforced). Login itself is Origin-checked and rate-limited.
- `POST /auth/logout` increments the user's `tokenVersion`, revoking **all** of that user's sessions (documented MVP behaviour), and clears the cookies.
- Every protected request re-loads the user from MongoDB and checks `active` + `tokenVersion`.

## Authorization (enforced server-side on every route)

| Role | Scope |
|---|---|
| ADMIN | All records, all users, organization reporting |
| MANAGER | Self + direct reports (`User.managerId`), their leads/customers/deals/notes/tasks; team reports; no user management |
| EMPLOYEE | Own leads and related records only; no assignment, archive, user management or reports |

Out-of-scope IDs return **404** (existence is not revealed). Clearly forbidden *actions* (e.g. employee reassigning) return **403**.

## Errors

```json
{ "error": { "code": "DUPLICATE_EMAIL", "message": "A lead with this email already exists.", "details": [{ "field": "email", "message": "Duplicate email." }] } }
```

| HTTP | Meaning |
|---|---|
| 400 | Malformed JSON |
| 401 | Unauthenticated / invalid credentials (generic) / revoked session |
| 403 | Forbidden action (incl. CSRF/origin failures) |
| 404 | Not found **or out of scope** |
| 409 | Conflict: duplicate email/deal, invalid stage transition, closed deal/task edits, already converted… |
| 422 | Validation (field details included), invalid owner/manager, deal required to win, loss reason required, invalid date range |
| 429 | Login rate limit |
| 500 | Sanitized internal error (no stack traces) |
| 503 | REPLICA_SET_REQUIRED: configure a MongoDB replica set or use the isolated demo for transaction-protected operations. |

## Endpoints

### System & auth

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/health` | public | `{status:"ok"}` — no secrets |
| POST | `/auth/login` | public | `{email,password}` → user + csrfToken, sets cookies |
| POST | `/auth/logout` | any user | Revokes all sessions for the user |
| GET | `/auth/me` | any user | Current safe user profile |
| GET | `/auth/csrf` | any user | Issues/refreshes CSRF token |

### Users & team (Admin-managed)

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/users?page=&limit=` | ADMIN | Paginated safe user list |
| POST | `/users` | ADMIN | `{name,email,password,role,managerId?}` — EMPLOYEE requires an active MANAGER as `managerId`; duplicate email → 409 |
| PATCH | `/users/:id` | ADMIN | `{name?,role?,active?,managerId?,password?,reassignToId?}` — cannot deactivate/demote the last active Admin, cannot orphan a manager's reports, deactivating an owner of active leads requires `reassignToId` (atomic) |
| GET | `/users/team` (alias `/team`) | ADMIN, MANAGER | Admin: all staff · Manager: self + direct reports |
| GET | `/users/assignable` | any user | Users the caller may assign leads to (Employee: self) |

### Leads

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/leads` | scoped | Filters: `search,status,priority,source,ownerId,archived,from,to`; `sort=field:asc\|desc` (whitelist: createdAt, updatedAt, estimatedValuePaise, name, status, priority); page size capped at 100. Response `{data, meta:{page,limit,total,totalPages}}`. Each lead includes `nextFollowUpAt` and `deal` summary. |
| POST | `/leads` | scoped | `{name,company?,email?,phone?,source?,priority?,estimatedValuePaise?,ownerId?}` — at least email or phone; status always starts `NEW`; owner defaults to caller, or an authorized assignee; duplicate normalized email → 409 (archived leads reserve the email — restore them) |
| GET | `/leads/:id` | scoped | Enriched detail |
| PATCH | `/leads/:id` | scoped | Allowlisted fields only (strict schema rejects `status`/`ownerId`/…). Logs a field diff |
| PATCH | `/leads/:id/assignment` | ADMIN/MANAGER | `{ownerId}` — must be active & in caller's team scope; logged; related access follows the new owner |
| PATCH | `/leads/:id/status` | scoped | `{status, reason?}` — see transition rules below |
| PATCH | `/leads/:id/archive` | ADMIN/MANAGER | `{archived:true\|false}` — hides from active views, preserves history |
| GET | `/leads/:id/activity` | scoped | Newest-first audit trail (append-only; no write/delete API) |
| GET/POST | `/leads/:id/notes` | scoped | Plain-text notes `{body}` (max 2000 chars), author stamped by server |

**Stage transitions:** `NEW → CONTACTED → QUALIFIED → PROPOSAL → WON`, one step at a time; `LOST` from any non-terminal stage **with a reason**; backwards one step only by Admin/Manager **with a reason**; `WON`/`LOST` are terminal (no reopen). `WON` requires `PROPOSAL` + a positive OPEN deal and atomically creates exactly one Customer, marks the deal WON, sets `closedAt`, and writes audit entries (concurrent double-wins cannot duplicate the customer).

### Deals, customers, tasks

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/deals` | scoped | Filters: `stage,search,from,to`; paginated |
| GET/POST | `/leads/:id/deals` | scoped | Create only from QUALIFIED/PROPOSAL; **one deal per lead** → 409 on second; owner derived from lead |
| PATCH | `/deals/:id` | scoped | `{title?,amountPaise?}` on OPEN deals only; `stage` in body → 422 (outcomes go through lead status) |
| GET | `/customers` | scoped | Derived directory; search + pagination; includes won value |
| GET | `/customers/:id` | scoped | Customer + linked deal/lead |
| GET | `/tasks?view=ALL\|TODAY\|UPCOMING\|OVERDUE\|COMPLETED` | scoped | Asia/Kolkata day buckets, derived server-side |
| POST | `/tasks` | scoped | `{leadId,title,dueAt}` — future due date required; owner derived from lead |
| GET | `/tasks/lead/:leadId` | scoped | Tasks for one lead |
| PATCH | `/tasks/:id` | scoped | Complete `{status:"COMPLETED"}`, reschedule `{dueAt}`, retitle; completed tasks are immutable (409) |

### Dashboard & reports

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/dashboard/summary?from=&to=` | scoped | KPIs + `leadsByStatus`, `monthlyRevenue` (zero-filled), today/overdue follow-ups, recent activity, `teamPerformance` (Admin/Manager) |
| GET | `/reports/team?from=&to=` | ADMIN, MANAGER | Per-owner metrics grouped by **current** lead owner |
| GET | `/reports/leads.csv` | ADMIN, MANAGER | Filtered (`search,status,priority,source,ownerId,from,to`) scoped CSV export; formula-injection escaped (`=`, `+`, `-`, `@` prefixed) |

**Metric definitions:** Active leads = non-archived, non-terminal. Open pipeline = OPEN deals on non-archived scoped leads. Won revenue = WON deals with `wonAt` in range (archived history included). Conversion = won ÷ (won+lost) by `closedAt` in range, `0` when denominator is 0. Overdue = PENDING past due on non-archived scoped leads.

## Examples

Create a lead:

```bash
curl -b cookies.txt -c cookies.txt -X POST localhost:5000/api/v1/auth/login \
  -H 'Content-Type: application/json' -d '{"email":"manager1@example.test","password":"<password>"}'
CSRF=$(curl -b cookies.txt -c cookies.txt localhost:5000/api/v1/auth/csrf | jq -r .data.csrfToken)
curl -b cookies.txt -X POST localhost:5000/api/v1/leads -H "X-CSRF-Token: $CSRF" \
  -H 'Content-Type: application/json' \
  -d '{"name":"NorthPeak Traders","email":"northpeak@example.test","estimatedValuePaise":45000000}'
# 201 { "data": { "id": "...", "status": "NEW", ... } }
```

List (contract):

```bash
curl -b cookies.txt "localhost:5000/api/v1/leads?page=1&limit=20&search=demo&status=QUALIFIED&priority=HIGH&sort=createdAt:desc"
# { "data": [...], "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }
```

## Tests

```bash
cd server && npm test        # unit + integration (isolated in-memory MongoDB replica set)
cd client && npm test        # component/unit tests (jsdom)
```

A Postman collection with a ready-made login → CSRF → leads flow is in `docs/postman/leaddesk.postman_collection.json`.
