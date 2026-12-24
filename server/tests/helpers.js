import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Lead } from '../src/models/Lead.js';
import { Deal } from '../src/models/Deal.js';
import { Customer } from '../src/models/Customer.js';
import { Task } from '../src/models/Task.js';
import { Note } from '../src/models/Note.js';
import { Activity } from '../src/models/Activity.js';

let replSet = null;
export const app = createApp();

export const PASSWORDS = {
  admin: 'AdminPass123!',
  manager: 'ManagerPass123!',
  employee: 'EmployeePass123!',
};

export async function startTestDb(dbName = 'leaddesk_test') {
  const sharedUri = process.env.LEADDESK_TEST_URI;
  if (sharedUri) {
    // Shared replica set from tests/globalSetup.js; isolate by database name.
    const url = new URL(sharedUri);
    url.pathname = `/${dbName}`;
    await mongoose.connect(url.toString());
    return url.toString();
  }
  // Standalone fallback (e.g. ad-hoc debug scripts outside Vitest).
  const baseDir = path.join(process.cwd(), '.tmp-mongo');
  fs.mkdirSync(baseDir, { recursive: true });
  const dbPath = fs.mkdtempSync(path.join(baseDir, 'run-'));
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    instanceOpts: [{ launchTimeout: 120000, dbPath }],
  });
  const uri = replSet.getUri(dbName);
  await mongoose.connect(uri);
  return uri;
}

export async function stopTestDb() {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
  replSet = null;
}

export async function clearDb() {
  await Promise.all([
    Activity.deleteMany({}), Note.deleteMany({}), Task.deleteMany({}),
    Deal.deleteMany({}), Customer.deleteMany({}), Lead.deleteMany({}), User.deleteMany({}),
  ]);
}

async function makeUser(name, email, role, password, managerId = null, active = true) {
  return User.create({
    name, email, role, managerId, active,
    passwordHash: await User.hashPassword(password),
  });
}

/**
 * Standard cast:
 * admin; manager1 (+employee1, employee2); manager2 (+employee3, employee4)
 */
export async function createBaseUsers() {
  const admin = await makeUser('Test Admin', 'admin@test.local', 'ADMIN', PASSWORDS.admin);
  const manager1 = await makeUser('Manager One', 'manager1@test.local', 'MANAGER', PASSWORDS.manager);
  const manager2 = await makeUser('Manager Two', 'manager2@test.local', 'MANAGER', PASSWORDS.manager);
  const employee1 = await makeUser('Employee One', 'employee1@test.local', 'EMPLOYEE', PASSWORDS.employee, manager1._id);
  const employee2 = await makeUser('Employee Two', 'employee2@test.local', 'EMPLOYEE', PASSWORDS.employee, manager1._id);
  const employee3 = await makeUser('Employee Three', 'employee3@test.local', 'EMPLOYEE', PASSWORDS.employee, manager2._id);
  const employee4 = await makeUser('Employee Four', 'employee4@test.local', 'EMPLOYEE', PASSWORDS.employee, manager2._id);
  return { admin, manager1, manager2, employee1, employee2, employee3, employee4 };
}

export async function agentFor(email, password) {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

export const adminAgent = () => agentFor('admin@test.local', PASSWORDS.admin);
export const manager1Agent = () => agentFor('manager1@test.local', PASSWORDS.manager);
export const manager2Agent = () => agentFor('manager2@test.local', PASSWORDS.manager);
export const employee1Agent = () => agentFor('employee1@test.local', PASSWORDS.employee);
export const employee2Agent = () => agentFor('employee2@test.local', PASSWORDS.employee);
export const employee3Agent = () => agentFor('employee3@test.local', PASSWORDS.employee);

async function csrfToken(agent) {
  const res = await agent.get('/api/v1/auth/csrf');
  if (res.status !== 200) throw new Error(`csrf fetch failed: ${res.status}`);
  return res.body.data.csrfToken;
}

// Mutations need the CSRF header matching the cookie the agent holds.
export async function post(agent, url, body) {
  const token = await csrfToken(agent);
  return agent.post(url).set('X-CSRF-Token', token).send(body);
}
export async function patch(agent, url, body) {
  const token = await csrfToken(agent);
  return agent.patch(url).set('X-CSRF-Token', token).send(body);
}
export async function patchWithToken(agent, url, body, token) {
  return agent.patch(url).set('X-CSRF-Token', token).send(body);
}
export async function getCsrfToken(agent) {
  return csrfToken(agent);
}

let counter = 0;
export function uniqueEmail(prefix = 'lead') {
  counter += 1;
  return `${prefix}${counter}@example.test`;
}

export function leadPayload(overrides = {}) {
  return {
    name: 'Demo Prospect',
    company: 'Demo Prospect Ltd',
    email: uniqueEmail(),
    phone: '+91 90000 10001',
    source: 'WEBSITE',
    priority: 'MEDIUM',
    estimatedValuePaise: 10000000,
    ...overrides,
  };
}
