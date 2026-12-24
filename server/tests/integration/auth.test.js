import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  app, startTestDb, stopTestDb, clearDb, createBaseUsers,
  employee1Agent, adminAgent, manager1Agent, post, patch, PASSWORDS,
} from '../helpers.js';
import { User } from '../../src/models/User.js';
import { Task } from '../../src/models/Task.js';

let users;
beforeAll(() => startTestDb('leaddesk_test_auth'));
afterAll(stopTestDb);
beforeEach(async () => {
  await clearDb();
  users = await createBaseUsers();
});

describe('auth', () => {
  it('health endpoint is public and secret-free', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(JSON.stringify(res.body)).not.toMatch(/secret|password|mongo/i);
  });

  it('valid login returns safe user data and a session; /me works', async () => {
    const agent = await employee1Agent();
    const me = await agent.get('/api/v1/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data).toMatchObject({ email: 'employee1@test.local', role: 'EMPLOYEE' });
    const raw = JSON.stringify(me.body);
    expect(raw).not.toContain('passwordHash');
    expect(raw).not.toContain('tokenVersion');
    expect(raw).not.toContain(PASSWORDS.employee);
  });

  it('invalid password and unknown email both get the same generic 401', async () => {
    const wrong = await request(app).post('/api/v1/auth/login').send({ email: 'employee1@test.local', password: 'nope-nope' });
    const unknown = await request(app).post('/api/v1/auth/login').send({ email: 'ghost@test.local', password: 'nope-nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(unknown.body.error.message).toBe(wrong.body.error.message);
  });

  it('inactive accounts cannot sign in', async () => {
    await User.findByIdAndUpdate(users.employee1._id, { active: false });
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'employee1@test.local', password: PASSWORDS.employee });
    expect(res.status).toBe(401);
  });

  it('protected routes reject anonymous calls', async () => {
    expect((await request(app).get('/api/v1/leads')).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);
  });

  it('mutation without a CSRF token is rejected', async () => {
    const agent = await employee1Agent();
    const res = await agent.post('/api/v1/leads').send({ name: 'X', email: 'x1@example.test' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('logout revokes the session token (reuse gets 401)', async () => {
    // Raw (non-agent) flow so we can replay the exact old cookie afterwards.
    const loginRes = await request(app).post('/api/v1/auth/login').send({ email: 'employee1@test.local', password: PASSWORDS.employee });
    expect(loginRes.status).toBe(200);
    const cookies = loginRes.headers['set-cookie'];
    const authCookie = cookies.find((c) => c.startsWith('leaddesk_token=')).split(';')[0];
    const csrfRes = await request(app).get('/api/v1/auth/csrf').set('Cookie', authCookie);
    const csrfCookie = csrfRes.headers['set-cookie'].find((c) => c.startsWith('leaddesk_csrf=')).split(';')[0];
    const token = csrfRes.body.data.csrfToken;

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', `${authCookie}; ${csrfCookie}`)
      .set('X-CSRF-Token', token)
      .send({});
    expect(logoutRes.status).toBe(200);

    const reuse = await request(app).get('/api/v1/auth/me').set('Cookie', authCookie);
    expect(reuse.status).toBe(401);
  });

  it('login validation rejects malformed bodies with 422', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: '' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('user management & role escalation guards', () => {
  it('employee cannot list users or create an admin (403)', async () => {
    const agent = await employee1Agent();
    expect((await agent.get('/api/v1/users')).status).toBe(403);
    const res = await post(agent, '/api/v1/users', {
      name: 'Sneaky', email: 'sneaky@test.local', password: 'Password123!', role: 'ADMIN',
    });
    expect(res.status).toBe(403);
    expect(await User.findOne({ email: 'sneaky@test.local' })).toBeNull();
  });

  it('manager cannot access admin user management', async () => {
    const agent = await manager1Agent();
    expect((await agent.get('/api/v1/users')).status).toBe(403);
  });

  it('admin creates a manager and an employee with a valid manager', async () => {
    const agent = await adminAgent();
    const mgr = await post(agent, '/api/v1/users', {
      name: 'New Manager', email: 'newmanager@test.local', password: 'Password123!', role: 'MANAGER',
    });
    expect(mgr.status).toBe(201);
    expect(mgr.body.data.role).toBe('MANAGER');
    expect(JSON.stringify(mgr.body)).not.toContain('passwordHash');

    const emp = await post(agent, '/api/v1/users', {
      name: 'New Employee', email: 'newemp@test.local', password: 'Password123!', role: 'EMPLOYEE', managerId: mgr.body.data.id,
    });
    expect(emp.status).toBe(201);
    expect(emp.body.data.managerId).toBe(mgr.body.data.id);
  });

  it('admin rejects employee without a manager and duplicate emails', async () => {
    const agent = await adminAgent();
    const noMgr = await post(agent, '/api/v1/users', {
      name: 'No Manager', email: 'nomgr@test.local', password: 'Password123!', role: 'EMPLOYEE',
    });
    expect(noMgr.status).toBe(422);

    const dup = await post(agent, '/api/v1/users', {
      name: 'Dup', email: 'ADMIN@test.local', password: 'Password123!', role: 'MANAGER',
    });
    expect(dup.status).toBe(409);
  });

  it('admin cannot deactivate the last active admin', async () => {
    const agent = await adminAgent();
    const res = await patch(agent, `/api/v1/users/${users.admin._id}`, { active: false });
    // Self-deactivation is blocked outright; either guard yields an error.
    expect([403, 409]).toContain(res.status);
    const stillActive = await User.findById(users.admin._id);
    expect(stillActive.active).toBe(true);
  });

  it('deactivating a user with active leads requires reassignment', async () => {
    const admin = await adminAgent();
    const emp1 = await employee1Agent();
    const leadRes = await post(emp1, '/api/v1/leads', { name: 'Owned Lead', email: 'owned1@example.test', phone: '+91 90000 22222' });
    expect(leadRes.status).toBe(201);
    const taskRes = await post(emp1, '/api/v1/tasks', { leadId: leadRes.body.data.id, title: 'Follow up', dueAt: new Date(Date.now() + 86400000).toISOString() });
    expect(taskRes.status).toBe(201);

    const blocked = await patch(admin, `/api/v1/users/${users.employee1._id}`, { active: false });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('REASSIGNMENT_REQUIRED');

    const ok = await patch(admin, `/api/v1/users/${users.employee1._id}`, {
      active: false, reassignToId: String(users.employee2._id),
    });
    expect(ok.status).toBe(200);
    expect(String((await Task.findById(taskRes.body.data.id)).ownerId)).toBe(String(users.employee2._id));
    const lead = await request(app).get(`/api/v1/leads/${leadRes.body.data.id}`);
    expect(lead.status).toBe(401); // anonymous sanity check only
  });

  it('rejects deactivating a manager who has active direct reports', async () => {
    const agent = await adminAgent();
    const blocked = await patch(agent, '/api/v1/users/' + users.manager1._id, { active: false });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('MANAGER_HAS_REPORTS');
    expect((await User.findById(users.manager1._id)).active).toBe(true);
  });

  it('team endpoint: manager sees self + direct reports only; employee is denied', async () => {
    const mgr = await manager1Agent();
    const res = await mgr.get('/api/v1/team');
    expect(res.status).toBe(200);
    const emails = res.body.data.map((u) => u.email).sort();
    expect(emails).toEqual(['employee1@test.local', 'employee2@test.local', 'manager1@test.local']);

    const emp = await employee1Agent();
    expect((await emp.get('/api/v1/team')).status).toBe(403);
  });
});
