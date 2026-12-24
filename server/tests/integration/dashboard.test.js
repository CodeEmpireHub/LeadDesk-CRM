import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  startTestDb, stopTestDb, clearDb, createBaseUsers,
  employee1Agent, employee3Agent, manager1Agent, adminAgent,
  post, patch, leadPayload, uniqueEmail,
} from '../helpers.js';
import { Lead } from '../../src/models/Lead.js';
import { Deal } from '../../src/models/Deal.js';
import { Task } from '../../src/models/Task.js';

let users;
beforeAll(() => startTestDb('leaddesk_test_dashboard'));
afterAll(stopTestDb);
beforeEach(async () => {
  await clearDb();
  users = await createBaseUsers();
});

async function winLeadViaApi(agent, { amountPaise = 10000000, name = 'Winner Co' } = {}) {
  const lead = (await post(agent, '/api/v1/leads', leadPayload({ name, email: uniqueEmail('win') }))).body.data;
  for (const s of ['CONTACTED', 'QUALIFIED']) {
    expect((await patch(agent, `/api/v1/leads/${lead.id}/status`, { status: s })).status).toBe(200);
  }
  expect((await post(agent, `/api/v1/leads/${lead.id}/deals`, { title: 'Order', amountPaise })).status).toBe(201);
  expect((await patch(agent, `/api/v1/leads/${lead.id}/status`, { status: 'PROPOSAL' })).status).toBe(200);
  expect((await patch(agent, `/api/v1/leads/${lead.id}/status`, { status: 'WON' })).status).toBe(200);
  return lead;
}

describe('dashboard metrics reconcile with persisted records', () => {
  it('employee sees only own numbers; a win flows into revenue, conversion and customers', async () => {
    const emp1 = await employee1Agent();
    const emp3 = await employee3Agent();
    await winLeadViaApi(emp1, { amountPaise: 77777700 });
    await winLeadViaApi(emp3, { amountPaise: 11111100, name: 'Other Team Winner' });
    await post(emp1, '/api/v1/leads', leadPayload({ email: uniqueEmail('open') }));

    const mine = await emp1.get('/api/v1/dashboard/summary');
    expect(mine.status).toBe(200);
    expect(mine.body.data.wonRevenuePaise).toBe(77777700);
    expect(mine.body.data.activeLeads).toBe(1);
    expect(mine.body.data.wonCount).toBe(1);
    expect(mine.body.data.conversionRate).toBe(1);
    expect(mine.body.data.leadsByStatus.find((r) => r.status === 'WON').count).toBe(1);

    const customers = await emp1.get('/api/v1/customers');
    expect(customers.body.meta.total).toBe(1);
    expect(customers.body.data[0].wonValuePaise).toBe(77777700);

    const admin = await adminAgent();
    const org = await admin.get('/api/v1/dashboard/summary');
    expect(org.body.data.wonRevenuePaise).toBe(77777700 + 11111100);
  });

  it('zero denominators yield a 0 conversion rate, never NaN', async () => {
    const emp1 = await employee1Agent();
    await post(emp1, '/api/v1/leads', leadPayload());
    const res = await emp1.get('/api/v1/dashboard/summary');
    expect(res.body.data.conversionDenominator).toBe(0);
    expect(res.body.data.conversionRate).toBe(0);
    expect(res.body.data.wonRevenuePaise).toBe(0);
    expect(res.body.data.monthlyRevenue.every((m) => m.amountPaise === 0)).toBe(true);
  });

  it('invalid ranges are rejected', async () => {
    const emp1 = await employee1Agent();
    expect((await emp1.get('/api/v1/dashboard/summary?from=2026-02-01&to=2026-01-01')).status).toBe(422);
    expect((await emp1.get('/api/v1/dashboard/summary?from=not-a-date')).status).toBe(422);
  });

  it('overdue metric excludes archived leads’ tasks', async () => {
    const emp1 = await employee1Agent();
    const lead = (await post(emp1, '/api/v1/leads', leadPayload())).body.data;
    await Task.create({
      leadId: lead.id, ownerId: lead.ownerId, createdBy: lead.ownerId,
      title: 'Old ring', dueAt: new Date(Date.now() - 3600000), status: 'PENDING',
    });
    let res = await emp1.get('/api/v1/dashboard/summary');
    expect(res.body.data.overdueTasks).toBe(1);

    const mgr = await manager1Agent();
    expect((await patch(mgr, `/api/v1/leads/${lead.id}/archive`, { archived: true })).status).toBe(200);
    res = await emp1.get('/api/v1/dashboard/summary');
    expect(res.body.data.overdueTasks).toBe(0);
    expect(res.body.data.activeLeads).toBe(0);
  });

  it('won revenue in range excludes wins outside the range but keeps monthly buckets', async () => {
    const emp1 = await employee1Agent();
    const won = await winLeadViaApi(emp1);
    // Backdate the win by 90 days directly in the DB (seed-style history).
    const old = new Date(Date.now() - 90 * 86400000);
    await Lead.findByIdAndUpdate(won.id, { closedAt: old });
    await Deal.findOneAndUpdate({ leadId: won.id }, { wonAt: old });

    const last30 = await emp1.get('/api/v1/dashboard/summary');
    expect(last30.body.data.wonRevenuePaise).toBe(0);
    expect(last30.body.data.conversionDenominator).toBe(0);

    const wide = await emp1.get(`/api/v1/dashboard/summary?from=${new Date(Date.now() - 120 * 86400000).toISOString()}&to=${new Date().toISOString()}`);
    expect(wide.body.data.wonRevenuePaise).toBe(10000000);
    expect(wide.body.data.monthlyRevenue.some((m) => m.amountPaise === 10000000)).toBe(true);
  });
});

describe('team report scope', () => {
  it('manager report includes direct reports only; employee is denied', async () => {
    const emp1 = await employee1Agent();
    const emp3 = await employee3Agent();
    await post(emp1, '/api/v1/leads', leadPayload({ email: uniqueEmail('t1') }));
    await post(emp3, '/api/v1/leads', leadPayload({ email: uniqueEmail('t3') }));

    const mgr1 = await manager1Agent();
    const report = await mgr1.get('/api/v1/reports/team');
    expect(report.status).toBe(200);
    const ownerIds = report.body.data.map((r) => r.ownerId);
    expect(ownerIds).toContain(String(users.employee1._id));
    expect(ownerIds).not.toContain(String(users.employee3._id));

    expect((await emp1.get('/api/v1/reports/team')).status).toBe(403);
    expect((await emp1.get('/api/v1/reports/leads.csv')).status).toBe(403);
  });
});

describe('CSV export scope + safety', () => {
  it('exports only scoped leads, escaping commas/quotes and neutralizing formulas', async () => {
    const emp1 = await employee1Agent();
    const emp3 = await employee3Agent();
    await post(emp1, '/api/v1/leads', leadPayload({ name: 'ACME, "Inc"', company: '=2+5+cmd', email: 'acme-csv@example.test' }));
    await post(emp1, '/api/v1/leads', leadPayload({ name: 'Normal Co', email: 'normal-csv@example.test' }));
    await post(emp3, '/api/v1/leads', leadPayload({ name: 'Secret Other Team', email: 'secret-csv@example.test' }));

    const mgr1 = await manager1Agent();
    const res = await mgr1.get('/api/v1/reports/leads.csv');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    const csv = res.text;
    expect(csv).toContain('ACME, ""Inc"""');
    expect(csv).toContain("'=2+5+cmd"); // formula cell neutralized
    expect(csv).not.toContain('secret-csv@example.test');
    expect(csv).not.toContain('password');
    expect(csv).not.toContain('leaddesk_token');
  });

  it('status filter narrows the export', async () => {
    const emp1 = await employee1Agent();
    const lead = (await post(emp1, '/api/v1/leads', leadPayload({ email: 'filterme@example.test' }))).body.data;
    await patch(emp1, `/api/v1/leads/${lead.id}/status`, { status: 'CONTACTED' });

    const mgr1 = await manager1Agent();
    const wonOnly = await mgr1.get('/api/v1/reports/leads.csv?status=WON');
    expect(wonOnly.text).not.toContain('filterme@example.test');
    const contacted = await mgr1.get('/api/v1/reports/leads.csv?status=CONTACTED');
    expect(contacted.text).toContain('filterme@example.test');
  });
});
