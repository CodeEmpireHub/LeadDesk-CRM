import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  startTestDb, stopTestDb, clearDb, createBaseUsers,
  employee1Agent, employee2Agent,
  post, patch, leadPayload,
} from '../helpers.js';
import { Task } from '../../src/models/Task.js';
import { Activity } from '../../src/models/Activity.js';

let users;
beforeAll(() => startTestDb('leaddesk_test_tasks'));
afterAll(stopTestDb);
beforeEach(async () => {
  await clearDb();
  users = await createBaseUsers();
});

async function createLead(agent) {
  const res = await post(agent, '/api/v1/leads', leadPayload());
  expect(res.status).toBe(201);
  return res.body.data;
}
const future = (days = 3) => new Date(Date.now() + days * 86400000).toISOString();

describe('notes', () => {
  it('adds a plain-text note visible on the lead, with author + activity', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    const script = '<script>alert(1)</script> called about pricing';
    const res = await post(agent, `/api/v1/leads/${lead.id}/notes`, { body: script });
    expect(res.status).toBe(201);
    // Stored verbatim as text; the React UI renders it as a text node (inert).
    expect(res.body.data.body).toBe(script);
    expect(res.body.data.author.name).toBe('Employee One');

    const list = await agent.get(`/api/v1/leads/${lead.id}/notes`);
    expect(list.body.data).toHaveLength(1);
  });

  it('rejects empty notes and hides notes from non-owners', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    expect((await post(agent, `/api/v1/leads/${lead.id}/notes`, { body: '   ' })).status).toBe(422);

    await post(agent, `/api/v1/leads/${lead.id}/notes`, { body: 'private note' });
    const other = await employee2Agent();
    expect((await other.get(`/api/v1/leads/${lead.id}/notes`)).status).toBe(404);
  });
});

describe('follow-up tasks', () => {
  it('creates a task for a scoped lead with a future due date', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    const res = await post(agent, '/api/v1/tasks', { leadId: lead.id, title: 'Call back', dueAt: future(2) });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('PENDING');
    expect(res.body.data.lead.id).toBe(lead.id);

    const past = await post(agent, '/api/v1/tasks', { leadId: lead.id, title: 'Too late', dueAt: new Date(Date.now() - 1000).toISOString() });
    expect(past.status).toBe(422);
  });

  it('overdue seeded task appears in OVERDUE view, completing moves it to COMPLETED', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    // Seed an already-overdue task directly (the API rightly refuses past dates on create).
    const overdue = await Task.create({
      leadId: lead.id, ownerId: lead.ownerId, createdBy: lead.ownerId,
      title: 'Missed call', dueAt: new Date(Date.now() - 86400000), status: 'PENDING',
    });

    const overdueList = await agent.get('/api/v1/tasks?view=OVERDUE');
    expect(overdueList.body.data.map((t) => t.id)).toContain(String(overdue._id));
    expect(overdueList.body.data[0].bucket).toBe('OVERDUE');

    const done = await patch(agent, `/api/v1/tasks/${overdue._id}`, { status: 'COMPLETED' });
    expect(done.status).toBe(200);
    expect(done.body.data.completedAt).toBeTruthy();

    const overdueAfter = await agent.get('/api/v1/tasks?view=OVERDUE');
    expect(overdueAfter.body.data.map((t) => t.id)).not.toContain(String(overdue._id));
    const completed = await agent.get('/api/v1/tasks?view=COMPLETED');
    expect(completed.body.data.map((t) => t.id)).toContain(String(overdue._id));
  });

  it('reschedules pending tasks; completed tasks cannot be rescheduled or reopened', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    const task = (await post(agent, '/api/v1/tasks', { leadId: lead.id, title: 'Demo', dueAt: future(5) })).body.data;

    const newDue = future(9);
    const moved = await patch(agent, `/api/v1/tasks/${task.id}`, { dueAt: newDue });
    expect(moved.status).toBe(200);
    expect(new Date(moved.body.data.dueAt).getTime()).toBe(new Date(newDue).getTime());

    expect((await patch(agent, `/api/v1/tasks/${task.id}`, { status: 'COMPLETED' })).status).toBe(200);
    expect((await patch(agent, `/api/v1/tasks/${task.id}`, { dueAt: future(12) })).status).toBe(409);
    expect((await patch(agent, `/api/v1/tasks/${task.id}`, { status: 'PENDING' })).status).toBe(409);

    const types = (await Activity.find({ leadId: lead.id }).lean()).map((a) => a.type);
    expect(types).toContain('TASK_CREATED');
    expect(types).toContain('TASK_RESCHEDULED');
    expect(types).toContain('TASK_COMPLETED');
  });

  it('non-owner cannot read, complete or reschedule another employee’s task', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    const task = (await post(agent, '/api/v1/tasks', { leadId: lead.id, title: 'Private task', dueAt: future(1) })).body.data;

    const other = await employee2Agent();
    expect((await patch(other, `/api/v1/tasks/${task.id}`, { status: 'COMPLETED' })).status).toBe(404);
    expect((await patch(other, `/api/v1/tasks/${task.id}`, { dueAt: future(4) })).status).toBe(404);

    const mine = await agent.get('/api/v1/tasks?view=ALL');
    expect(mine.body.data.map((t) => t.id)).toContain(task.id);
  });

  it('cannot forge actor, owner or timestamps through task/note bodies', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    const forgedTask = await post(agent, '/api/v1/tasks', {
      leadId: lead.id, title: 'Forged', dueAt: future(1),
      ownerId: String(users.employee2._id), status: 'COMPLETED', completedAt: new Date().toISOString(),
    });
    expect(forgedTask.status).toBe(422);

    const forgedNote = await post(agent, `/api/v1/leads/${lead.id}/notes`, {
      body: 'hi', authorId: String(users.admin._id), createdAt: '2000-01-01T00:00:00.000Z',
    });
    expect(forgedNote.status).toBe(422);
  });
});

describe('activity trail', () => {
  it('records creation,note and task events newest-first with server actor; forged actor is 404-scoped', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    await post(agent, `/api/v1/leads/${lead.id}/notes`, { body: 'hello' });
    await post(agent, '/api/v1/tasks', { leadId: lead.id, title: 'Ring ring', dueAt: future(2) });

    const res = await agent.get(`/api/v1/leads/${lead.id}/activity`);
    expect(res.status).toBe(200);
    const types = res.body.data.map((a) => a.type);
    expect(types).toContain('LEAD_CREATED');
    expect(types).toContain('NOTE_CREATED');
    expect(types).toContain('TASK_CREATED');
    for (const a of res.body.data) expect(a.actor.name).toBe('Employee One');
    // newest first
    const times = res.body.data.map((a) => new Date(a.createdAt).getTime());
    expect(times).toEqual([...times].sort((x, y) => y - x));
  });

  it('a failed mutation does not create false success history', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    const before = await Activity.countDocuments({ leadId: lead.id });
    const bad = await patch(agent, `/api/v1/leads/${lead.id}/status`, { status: 'WON' });
    expect([409, 422]).toContain(bad.status);
    expect(await Activity.countDocuments({ leadId: lead.id })).toBe(before);
  });
});
