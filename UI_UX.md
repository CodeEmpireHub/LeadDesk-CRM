# LeadDesk CRM — UI/UX Design & Application Structure

## 1. Visual direction

Design an original modern B2B SaaS dashboard that feels plausible for a small sales team, not a landing page, template clone or gaming UI. Clean, compact, calm and readable, inspired by contemporary enterprise CRM patterns without copying a specific company's branding. Use English throughout the product. Brand: LeadDesk CRM.

### Design tokens

| Token | Target |
|---|---|
| App background | #F5F7FB |
| Surface/cards | #FFFFFF |
| Sidebar | #111827 (dark navy) |
| Primary | #2563EB (blue); hover #1D4ED8 |
| Secondary text | #64748B |
| Main text | #0F172A |
| Borders | #E2E8F0 |
| Success | #16A34A |
| Warning | #D97706 |
| Danger | #DC2626 |
| Font | Inter when available, system sans fallback |
| Radius | 8–12px for cards, buttons and inputs |
| Spacing | 4/8/12/16/24/32px scale |
| Typography | 14px body, 12px helper, 16–18px section, 24–30px heading |

Use subtle borders/shadows, generous hierarchy and meaningful whitespace. Avoid gradients, glassmorphism, heavy animations, excess rounded pills and clutter. A card should convey a number or useful action, not empty decoration.

## 2. Application shell

Desktop: 240–256px sidebar with brand at top, navigation, user role indicator and account menu. Content: responsive width with 24px page padding. Top bar: page breadcrumb, contextual actions, compact search/filter where useful, avatar menu with logout. Do not show a global omnibox unless it truly works; page-scoped search is sufficient. Mobile: collapsible drawer, sticky header, single-column cards, table horizontal scroll with compact essential fields, no clipping. Support 360px mobile, 768px tablet, 1440px desktop.

Navigation based on role:
- Dashboard (all)
- Leads (all)
- Pipeline (all)
- Customers (all)
- Deals (all, lead-linked)
- Follow-ups (all)
- Team (Admin/Manager; manager sees direct reports read-only)
- Reports (Admin/Manager)
- Settings (account info/logout; Admin-only account management via Team)
Do not render links to pages that aren't implemented. Access checks handle bookmarked routes as well.

## 3. Pages and components

### Login (/login)
Split or centered login card with brand, headline, email, password show/hide toggle, sign-in button and inline error. No marketing sign-up or password-reset links unless implemented. Local demo credentials may be documented, not broadcast on production login screen. Redirect valid sessions to dashboard; expired sessions go to login with a message.

### Dashboard (/dashboard)
Header: greeting, role scope and date range where applicable. KPI grid: active leads, open pipeline value, won revenue, conversion rate, overdue tasks. Cards display meaningful labels, INR formatting and zero states. Main charts: lead counts by status and monthly won revenue; no fabricated charts. Follow-up panel (today/overdue) with actions; recent activity panel. Manager/Admin additionally see team breakdown. Every number uses scoped API aggregation, not client-side guesses.

### Lead list (/leads)
Header "Leads", primary "+ New lead", export only for permitted role. Search by name/company/email; status, source, priority, owner filters (scope enforced); sort; pagination. Table columns: lead/customer name + company, status badge, priority, owner, value, next follow-up, last updated, contextual action menu. Create/edit via labeled side drawer or accessible modal. Show inline errors on invalid input. Empty state with "Create a lead" or "Clear filters". Assignment control only for permitted roles. Archive confirmation with explicit effect.

### Lead details (/leads/:id)
Title and status badge, quick status update, edit, assignment (if permitted). Summary cards for owner, company/email/phone, estimated value and created date. Tabs or sections: Overview, Deal, Follow-ups, Notes, Activity. Activity is chronological and server-generated. Note creation uses plain text; display author and timestamp. Show contact information as text, not automatically email/call unless user explicitly clicks a working link.

### Pipeline (/pipeline)
Kanban in exact stage order: New, Contacted, Qualified, Proposal, Won, Lost. Count per column reflects loaded, scoped leads; render values if computed. Cards: name/company, value, owner initial, priority, next follow-up. Moving a card must call status endpoint and respect allowed transitions. Offer accessible status dropdown with same behavior. On failure revert optimistic change or re-fetch and show explanation. Won/Lost require appropriate confirmation or loss reason. On small screens horizontal board or filtered list view; never rely solely on dragging.

### Customers (/customers, /customers/:id)
Read-only derived customer directory with list/search, company, owner, linked original lead, won value and converted date. Detail shows lead and activity. Do not silently create customer from arbitrary form; conversion is explicit.

### Deals (/deals)
Scoped table of deals with title, amount (INR), linked lead, customer when converted, owner, stage and date. New deal starts from qualified/proposal lead detail; edit open deal through modal. Mark won/lost through lead stage flow so records remain consistent.

### Follow-ups (/tasks)
Filters: Today (Asia/Kolkata), Upcoming, Overdue, Completed, All. Rows have task title, lead, owner, due time and status. Add follow-up from lead detail or task form with scoped lead picker. Complete/reschedule actions, confirmation where necessary. No fake notifications; overdue is derived from real due date.

### Team (/team)
Admin sees user table, role, manager, active status, manage/invite via create-account modal (no external email). Manager sees direct reports and relevant counts; no role/deactivation controls. Admin confirms deactivation/reassignment.

### Reports (/reports)
Admin/Manager date filter and team-level counts, won value, lead conversion chart and overdue follow-up count, filtered CSV export. Show metric definitions via tooltip or help text. Display zero/loading/error states and readable table for chart data.

### Settings (/settings)
Account card, name/email/role display, logout and an app-info block. Add only implemented controls. No empty "Integrations" or billing badges.

## 4. Shared component standards

- Buttons: primary, secondary, ghost, danger; clear disabled/loading state; icon-only buttons have accessible names and tooltips.
- Forms: visible labels, required indicators, errors beneath fields, submit states; keyboard focus on first error. Use field-level validation and server error mapping.
- Dialogs/drawers: focus trap, Escape/close, restore focus, confirm destructive changes.
- Tables: accessible header cells, clear sort indicator, skeleton, pagination; no hidden actions required for keyboard use.
- Status colors are supplemental, not the only signal: NEW slate, CONTACTED blue, QUALIFIED indigo, PROPOSAL amber, WON green, LOST red. Text labels always shown.
- Async behavior: skeleton or spinner on load, retry button on failure; empty state is explanatory, not a blank screen. Show toasts only when a real operation succeeds/fails. Preserve form values on failed submit.

## 5. UX acceptance checks

- All routes and visible actions work, no placeholder buttons.
- Sidebar role visibility matches server permissions, navigation remains consistent.
- At 360px, login and lead creation can be completed without page overflow. The desktop pipeline and table remain readable.
- Keyboard-only navigation can complete login, create lead, use status menu, create follow-up, logout.
- Text contrast is legible (target WCAG AA); focus rings obvious; icons have labels; reduced-motion respected; charts have explanatory data.
- Currency values display as INR (e.g., ₹25,000); dates are formatted in India time with UTC persistence.
- Use synthetic data for screenshots and demo. Capture actual dashboard, leads table, pipeline and lead detail only after implementation and successful smoke test.
