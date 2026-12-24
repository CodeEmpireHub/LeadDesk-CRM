import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  startTestDb, stopTestDb, clearDb, createBaseUsers,
  employee1Agent, employee2Agent, employee3Agent, manager1Agent, manager2Agent, adminAgent,
  post, patch, leadPayload,
} from '../helpers.js';
import { Lead } from '../../src/models/Lead.js';
import { Activity } from '../../src/models/Activity.js';

let users;
beforeAll(() => startTestDb('leaddesk_test_leads'));
afterAll(stopTestDb);
beforeEach(async () => {
  await clearDb();
  users = await createBaseUsers();
});

describe('lead CRUD + validation', () => {
  it('creates a lead defaulting to NEW owned by the creator, and it survives re-read', async () => {
    const agent = await employee1Agent();
    const payload = leadPayload({ email: 'persist@test.local' });
    const res = await post(agent, '/api/v1/leads', payload);
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('NEW');
    expect(res.body.data.ownerId).toBe(String(users.employee1._id));

    const again = await agent.get(`/api/v1/leads/${res.body.data.id}`);
    expect(again.status).toBe(200);
    expect(again.body.data.email).toBe('persist@test.local');

    const list = await agent.get('/api/v1/leads?search=persist');
    expect(list.body.meta.total).toBe(1);
  });

  it('rejects blank name, missing contact, malformed email and negative value (422)', async () => {
    const agent = await employee1Agent();
    const cases = [
      leadPayload({ name: '   ', email: 'case1@example.test' }),
      leadPayload({ email: '', phone: '' }),
      leadPayload({ email: 'not-an-email' }),
      leadPayload({ estimatedValuePaise: -5 }),
      leadPayload({ phone: 'abc!!' }),
    ];
    for (const body of cases) {
      const res = await post(agent, '/api/v1/leads', body);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await Lead.countDocuments()).toBe(0);
  });

  it('rejects mass-assignment of status/owner internals on PATCH (422, no change)', async () => {
    const agent = await employee1Agent();
    const created = await post(agent, '/api/v1/leads', leadPayload());
    const id = created.body.data.id;
    const res = await patch(agent, `/api/v1/leads/${id}`, { status: 'WON', ownerId: String(users.employee2._id) });
    expect(res.status).toBe(422);
    const after = await agent.get(`/api/v1/leads/${id}`);
    expect(after.body.data.status).toBe('NEW');
    expect(after.body.data.ownerId).toBe(String(users.employee1._id));
  });

  it('rejects duplicate normalized email with 409, including archived leads', async () => {
    const agent = await employee1Agent();
    const first = await post(agent, '/api/v1/leads', leadPayload({ email: '  Dup@Test.Local ' }));
    expect(first.status).toBe(201);

    const dupe = await post(agent, '/api/v1/leads', leadPayload({ email: 'dup@test.local', name: 'Copycat' }));
    expect(dupe.status).toBe(409);
    expect(dupe.body.error.code).toBe('DUPLICATE_EMAIL');

    // Archive it (as manager) - creating again must still 409 and point to restore.
    const mgr = await manager1Agent();
    const archived = await patch(mgr, `/api/v1/leads/${first.body.data.id}/archive`, { archived: true });
    expect(archived.status).toBe(200);
    const dupe2 = await post(agent, '/api/v1/leads', leadPayload({ email: 'DUP@test.local' }));
    expect(dupe2.status).toBe(409);
    expect(dupe2.body.error.message).toMatch(/restore/i);
  });

  it('edits allowlisted fields and logs a diff; invalid edit leaves data unchanged', async () => {
    const agent = await employee1Agent();
    const created = await post(agent, '/api/v1/leads', leadPayload({ name: 'Before Name' }));
    const id = created.body.data.id;

    const bad = await patch(agent, `/api/v1/leads/${id}`, { email: 'bad-email' });
    expect(bad.status).toBe(422);

    const ok = await patch(agent, `/api/v1/leads/${id}`, { name: 'After Name', priority: 'HIGH', estimatedValuePaise: 500000 });
    expect(ok.status).toBe(200);
    expect(ok.body.data.name).toBe('After Name');

    const activity = await Activity.find({ leadId: id, type: 'LEAD_UPDATED' }).lean();
    expect(activity).toHaveLength(1);
    expect(activity[0].meta.name.before).toBe('Before Name');
  });
});

describe('ownership, assignment and scope', () => {
  it('employee cannot create a lead owned by someone else', async () => {
    const agent = await employee1Agent();
    const res = await post(agent, '/api/v1/leads', leadPayload({ ownerId: String(users.employee2._id) }));
    expect(res.status).toBe(403);
  });

  it('employee cannot reassign via the assignment endpoint', async () => {
    const agent = await employee1Agent();
    const created = await post(agent, '/api/v1/leads', leadPayload());
    const res = await patch(agent, `/api/v1/leads/${created.body.data.id}/assignment`, { ownerId: String(users.employee2._id) });
    expect(res.status).toBe(403);
  });

  it('admin reassigns; access follows the new owner and the change is logged', async () => {
    const admin = await adminAgent();
    const emp1 = await employee1Agent();
    const created = await post(emp1, '/api/v1/leads', leadPayload());
    const id = created.body.data.id;

    const res = await patch(admin, `/api/v1/leads/${id}/assignment`, { ownerId: String(users.employee2._id) });
    expect(res.status).toBe(200);
    expect(res.body.data.ownerId).toBe(String(users.employee2._id));

    expect((await emp1.get(`/api/v1/leads/${id}`)).status).toBe(404);
    const emp2 = await employee2Agent();
    expect((await emp2.get(`/api/v1/leads/${id}`)).status).toBe(200);

    const act = await Activity.find({ leadId: id, type: 'LEAD_ASSIGNED' }).lean();
    expect(act).toHaveLength(1);
  });

  it('manager assigns within own team but not to the other manager’s report', async () => {
    const mgr1 = await manager1Agent();
    const emp1 = await employee1Agent();
    const created = await post(emp1, '/api/v1/leads', leadPayload());
    const id = created.body.data.id;

    const outside = await patch(mgr1, `/api/v1/leads/${id}/assignment`, { ownerId: String(users.employee3._id) });
    expect(outside.status).toBe(422);

    const inside = await patch(mgr1, `/api/v1/leads/${id}/assignment`, { ownerId: String(users.employee2._id) });
    expect(inside.status).toBe(200);
  });

  it('out-of-scope guessed IDs are denied (404) for read/patch/notes/tasks', async () => {
    const emp1 = await employee1Agent();
    const created = await post(emp1, '/api/v1/leads', leadPayload());
    const id = created.body.data.id;

    const emp3 = await employee3Agent(); // other manager's employee
    expect((await emp3.get(`/api/v1/leads/${id}`)).status).toBe(404);
    expect((await patch(emp3, `/api/v1/leads/${id}`, { name: 'Hijacked' })).status).toBe(404);
    expect((await post(emp3, `/api/v1/leads/${id}/notes`, { body: 'private?' })).status).toBe(404);
    expect((await post(emp3, '/api/v1/tasks', { leadId: id, title: 'sneaky', dueAt: new Date(Date.now() + 86400000).toISOString() })).status).toBe(404);
    expect((await emp3.get(`/api/v1/leads/${id}/activity`)).status).toBe(404);
  });

  it('manager does not see another manager’s team leads in the list', async () => {
    const emp3 = await employee3Agent();
    await post(emp3, '/api/v1/leads', leadPayload({ email: 'team2only@example.test' }));
    const mgr1 = await manager1Agent();
    const list = await mgr1.get('/api/v1/leads?search=team2only');
    expect(list.body.meta.total).toBe(0);
    const mgr2 = await manager2Agent();
    const list2 = await mgr2.get('/api/v1/leads?search=team2only');
    expect(list2.body.meta.total).toBe(1);
  });
});

describe('archive / restore + list behaviour', () => {
  it('employee cannot archive; manager archives, list hides it, restore brings it back', async () => {
    const emp1 = await employee1Agent();
    const created = await post(emp1, '/api/v1/leads', leadPayload());
    const id = created.body.data.id;

    expect((await patch(emp1, `/api/v1/leads/${id}/archive`, { archived: true })).status).toBe(403);

    const mgr = await manager1Agent();
    expect((await patch(mgr, `/api/v1/leads/${id}/archive`, { archived: true })).status).toBe(200);
    expect((await emp1.get(`/api/v1/leads?search=${created.body.data.email}`)).body.meta.total).toBe(0);
    expect((await mgr.get('/api/v1/leads?archived=true')).body.meta.total).toBe(1);
    expect((await patch(mgr, '/api/v1/leads/' + id, { name: 'Changed while archived' })).status).toBe(409);
    expect((await patch(mgr, '/api/v1/leads/' + id + '/status', { status: 'CONTACTED' })).status).toBe(409);
    expect((await post(mgr, '/api/v1/leads/' + id + '/notes', { body: 'New note' })).status).toBe(409);
    expect((await post(mgr, '/api/v1/tasks', { leadId: id, title: 'Future task', dueAt: new Date(Date.now() + 86400000).toISOString() })).status).toBe(409);

    expect((await patch(mgr, `/api/v1/leads/${id}/archive`, { archived: false })).status).toBe(200);
    expect((await emp1.get(`/api/v1/leads?search=${created.body.data.email}`)).body.meta.total).toBe(1);
  });

  it('filters, search and pagination metadata are consistent', async () => {
    const emp1 = await employee1Agent();
    for (let i = 0; i < 25; i += 1) {
      await post(emp1, '/api/v1/leads', leadPayload({ name: `Bulk Lead ${i}`, priority: i < 3 ? 'HIGH' : 'LOW' }));
    }
    const page1 = await emp1.get('/api/v1/leads?page=1&limit=20');
    expect(page1.body.meta).toMatchObject({ page: 1, limit: 20, total: 25, totalPages: 2 });
    expect(page1.body.data).toHaveLength(20);

    const high = await emp1.get('/api/v1/leads?priority=HIGH&limit=100');
    expect(high.body.meta.total).toBe(3);

    const capped = await emp1.get('/api/v1/leads?limit=500');
    expect(capped.body.meta.limit).toBe(100);

    const badFilter = await emp1.get('/api/v1/leads?status=NOPE');
    expect(badFilter.status).toBe(422);
  });
});
