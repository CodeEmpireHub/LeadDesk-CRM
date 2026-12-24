/**
 * Idempotent demo seed - fictional data only (@example.test addresses).
 *
 * Usage:
 *   npm run seed          -> creates data if the users collection is empty
 *   npm run seed:reset    -> wipes + recreates (local/demo ONLY, guarded)
 *
 * Demo passwords come from SEED_*_PASSWORD env vars (see .env.example).
 * In production the seed refuses to run without explicit passwords.
 */
import mongoose from 'mongoose';
import { pathToFileURL } from 'node:url';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Lead } from '../models/Lead.js';
import { Deal } from '../models/Deal.js';
import { Customer } from '../models/Customer.js';
import { Task } from '../models/Task.js';
import { Note } from '../models/Note.js';
import { Activity } from '../models/Activity.js';
import { logActivity } from '../modules/activity/activity.service.js';

const RESET = process.argv.includes('--reset');
const dayMs = 24 * 60 * 60 * 1000;
const now = Date.now();
const daysAgo = (n, hours = 0) => new Date(now - n * dayMs + hours * 3600000);
const daysFromNow = (n, hours = 0) => new Date(now + n * dayMs + hours * 3600000);
const inr = (rupees) => rupees * 100;

function seedPassword(name, fallback) {
  const value = process.env[name];
  if (value && (!env.isProduction || value !== fallback)) return value;
  if (env.isProduction) throw new Error(`Set a unique ${name} in server/.env before seeding production.`);
  return fallback;
}

async function makeUser({ name, email, password, role, managerId = null }) {
  return User.create({
    name,
    email,
    passwordHash: await User.hashPassword(password),
    role,
    managerId,
    active: true,
  });
}

export async function runSeed() {
  if (RESET) {
    if (env.isProduction && process.env.ALLOW_SEED_RESET !== 'true') {
      throw new Error('Refusing to reset a production database. Set ALLOW_SEED_RESET=true only for a deliberate local demo reset.');
    }
    await Promise.all([
      Activity.deleteMany({}), Note.deleteMany({}), Task.deleteMany({}),
      Deal.deleteMany({}), Customer.deleteMany({}), Lead.deleteMany({}), User.deleteMany({}),
    ]);
    console.log('[seed] cleared existing demo data');
  } else {
    const existing = await User.countDocuments();
    if (existing > 0) {
      console.log('[seed] users already exist - nothing to do (idempotent). Use seed:reset to rebuild demo data.');
      return { skipped: true };
    }
  }

  const adminPassword = seedPassword('SEED_ADMIN_PASSWORD', 'DemoAdmin123!');
  const managerPassword = seedPassword('SEED_MANAGER_PASSWORD', 'DemoManager123!');
  const employeePassword = seedPassword('SEED_EMPLOYEE_PASSWORD', 'DemoEmployee123!');

  await makeUser({ name: 'Aarav Kapoor', email: 'admin@example.test', password: adminPassword, role: 'ADMIN' });
  const manager1 = await makeUser({ name: 'Ananya Sharma', email: 'manager1@example.test', password: managerPassword, role: 'MANAGER' });
  const manager2 = await makeUser({ name: 'Vikram Mehta', email: 'manager2@example.test', password: managerPassword, role: 'MANAGER' });
  const emp1 = await makeUser({ name: 'Rohit Verma', email: 'employee1@example.test', password: employeePassword, role: 'EMPLOYEE', managerId: manager1._id });
  const emp2 = await makeUser({ name: 'Priya Nair', email: 'employee2@example.test', password: employeePassword, role: 'EMPLOYEE', managerId: manager1._id });
  const emp3 = await makeUser({ name: 'Arjun Singh', email: 'employee3@example.test', password: employeePassword, role: 'EMPLOYEE', managerId: manager2._id });
  const emp4 = await makeUser({ name: 'Sneha Kapoor', email: 'employee4@example.test', password: employeePassword, role: 'EMPLOYEE', managerId: manager2._id });

  // [name, company, emailPrefix, phone, source, priority, status, owner, estRupees, createdDaysAgo, dealRupees?]
  const leadSpecs = [
    ['NorthPeak Traders', 'NorthPeak Traders', 'northpeak', '+91 98765 41001', 'WEBSITE', 'HIGH', 'PROPOSAL', emp1, 450000, 18, 450000],
    ['GreenLeaf Foods', 'GreenLeaf Foods', 'greenleaf', '+91 98765 41002', 'REFERRAL', 'MEDIUM', 'QUALIFIED', emp1, 180000, 12, 195000],
    ['Skyline Logistics', 'Skyline Logistics', 'skyline', '+91 98765 41003', 'EMAIL', 'HIGH', 'CONTACTED', emp2, 320000, 6],
    ['BrightPath Education', 'BrightPath Education', 'brightpath', '+91 98765 41004', 'WEBSITE', 'LOW', 'NEW', emp2, 75000, 2],
    ['MetroNest Realty', 'MetroNest Realty', 'metronest', '+91 98765 41005', 'PHONE', 'MEDIUM', 'PROPOSAL', manager1, 900000, 21, 880000],
    ['SpiceRoute Restaurants', 'SpiceRoute Restaurants', 'spiceroute', '+91 98765 41006', 'REFERRAL', 'MEDIUM', 'WON', emp1, 260000, 25, 260000],
    ['FitFuel Gyms', 'FitFuel Gyms', 'fitfuel', '+91 98765 41007', 'WEBSITE', 'HIGH', 'WON', emp2, 140000, 20, 140000],
    ['UrbanKart Retail', 'UrbanKart Retail', 'urbankart', '+91 98765 41008', 'EMAIL', 'LOW', 'LOST', emp1, 60000, 28],
    ['Harbor Hotels', 'Harbor Hotels', 'harbor', '+91 98765 41009', 'PHONE', 'HIGH', 'QUALIFIED', emp2, 520000, 9, 520000],
    ['LearnHub Institute', 'LearnHub Institute', 'learnhub', '+91 98765 41010', 'WEBSITE', 'MEDIUM', 'NEW', emp1, 95000, 1],
    ['AutoCare Motors', 'AutoCare Motors', 'autocare', '+91 98765 41011', 'REFERRAL', 'MEDIUM', 'CONTACTED', emp2, 210000, 4],
    ['CloudBite Kitchenware', 'CloudBite Kitchenware', 'cloudbite', '+91 98765 41012', 'EMAIL', 'HIGH', 'QUALIFIED', emp3, 380000, 11, 365000],
    ['RiverStone Constructions', 'RiverStone Constructions', 'riverstone', '+91 98765 41013', 'WEBSITE', 'HIGH', 'PROPOSAL', emp3, 1250000, 16, 1250000],
    ['PetPals Veterinary', 'PetPals Veterinary', 'petpals', '+91 98765 41014', 'OTHER', 'LOW', 'NEW', emp4, 45000, 3],
    ['StyleStudio Apparel', 'StyleStudio Apparel', 'stylestudio', '+91 98765 41015', 'INSTAGRAM' in {} ? 'OTHER' : 'WEBSITE', 'MEDIUM', 'CONTACTED', emp4, 165000, 7],
    ['MediScan Labs', 'MediScan Labs', 'mediscan', '+91 98765 41016', 'REFERRAL', 'HIGH', 'WON', emp3, 480000, 22, 480000],
    ['EcoPack Solutions', 'EcoPack Solutions', 'ecopack', '+91 98765 41017', 'EMAIL', 'MEDIUM', 'LOST', emp4, 110000, 19],
    ['TurboFit Studios', 'TurboFit Studios', 'turbofit', '+91 98765 41018', 'PHONE', 'LOW', 'QUALIFIED', manager2, 85000, 8, 90000],
    ['GoldenGrain Bakery', 'GoldenGrain Bakery', 'goldengrain', '+91 98765 41019', 'WEBSITE', 'MEDIUM', 'NEW', emp3, 70000, 1],
    ['PrimeMove Packers', 'PrimeMove Packers', 'primemove', '+91 98765 41020', 'OTHER', 'HIGH', 'PROPOSAL', emp4, 290000, 14, 290000],
    ['WellNest Clinics', 'WellNest Clinics', 'wellnest', '+91 98765 41021', 'REFERRAL', 'MEDIUM', 'CONTACTED', manager1, 230000, 5],
    ['BookBarn Stores', 'BookBarn Stores', 'bookbarn', '+91 98765 41022', 'EMAIL', 'LOW', 'NEW', emp4, 55000, 0],
  ];

  const order = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'];
  const createdLeads = [];
  for (const [name, company, prefix, phone, source, priority, status, owner, estRupees, ageDays, dealRupees] of leadSpecs) {
    const createdAt = daysAgo(ageDays, 3);
    const isClosed = ['WON', 'LOST'].includes(status);
    const closedAt = isClosed ? daysAgo(Math.max(0, ageDays - 5), 5) : null;
    const lead = await Lead.create({
      name, company, email: `${prefix}@example.test`, phone, source, priority,
      status, ownerId: owner._id, createdBy: owner._id,
      estimatedValuePaise: inr(estRupees), closedAt,
      lostReason: status === 'LOST' ? 'Budget postponed to next quarter' : '',
      archivedAt: null,
      createdAt, updatedAt: closedAt || daysAgo(Math.max(0, ageDays - 2), 6),
    });
    createdLeads.push(lead);
    await logActivity({ leadId: lead._id, actorId: owner._id, type: 'LEAD_CREATED', summary: `Lead created by ${owner.name}`, meta: { status: 'NEW' } });
    const targetIdx = order.indexOf(status);
    const maxStep = status === 'LOST' ? 3 : targetIdx;
    for (let i = 1; i <= maxStep; i += 1) {
      await logActivity({
        leadId: lead._id, actorId: owner._id, type: 'STATUS_CHANGED',
        summary: `Status changed from ${order[i - 1]} to ${order[i]}`,
        meta: { status: { before: order[i - 1], after: order[i] } },
      });
    }
    if (status === 'LOST') {
      await logActivity({ leadId: lead._id, actorId: owner._id, type: 'STATUS_CHANGED', summary: 'Status changed from QUALIFIED to LOST — Budget postponed to next quarter', meta: { status: { before: 'QUALIFIED', after: 'LOST' }, reason: 'Budget postponed to next quarter' } });
    }
    if (dealRupees) {
      const stage = status === 'WON' ? 'WON' : 'OPEN';
      const deal = await Deal.create({
        leadId: lead._id, title: `${company} — annual order`, amountPaise: inr(dealRupees),
        stage, ownerId: owner._id, wonAt: status === 'WON' ? closedAt : null,
        createdAt: daysAgo(Math.max(1, ageDays - 4), 4), updatedAt: closedAt || daysAgo(1, 4),
      });
      await logActivity({ leadId: lead._id, actorId: owner._id, type: 'DEAL_CREATED', summary: `Deal created: ${deal.title}`, meta: { amountPaise: deal.amountPaise } });
      if (status === 'WON') {
        const customer = await Customer.create({
          leadId: lead._id, name, company, email: `${prefix}@example.test`, phone,
          ownerId: owner._id, convertedAt: closedAt,
          createdAt: closedAt, updatedAt: closedAt,
        });
        deal.customerId = customer._id;
        await deal.save();
        await logActivity({ leadId: lead._id, actorId: owner._id, type: 'DEAL_WON', summary: `Deal won for ₹${dealRupees.toLocaleString('en-IN')}`, meta: { amountPaise: deal.amountPaise } });
        await logActivity({ leadId: lead._id, actorId: owner._id, type: 'CUSTOMER_CONVERTED', summary: 'Lead converted to customer', meta: { customerId: String(customer._id) } });
      }
    }
  }

  const byEmailPrefix = (p) => createdLeads.find((l) => l.email.startsWith(p));
  const taskSpecs = [
    [byEmailPrefix('northpeak'), 'Send revised proposal pricing', daysAgo(0, -2), 'PENDING'], // overdue today-ish (past)
    [byEmailPrefix('greenleaf'), 'Confirm delivery schedule', daysFromNow(0, 4), 'PENDING'],
    [byEmailPrefix('skyline'), 'Intro call with operations head', daysFromNow(2), 'PENDING'],
    [byEmailPrefix('brightpath'), 'Welcome call and needs discovery', daysAgo(1), 'PENDING'], // overdue
    [byEmailPrefix('harbor'), 'Share menu engineering case study', daysFromNow(3), 'PENDING'],
    [byEmailPrefix('cloudbite'), 'Product demo for purchase team', daysFromNow(1), 'PENDING'],
    [byEmailPrefix('riverstone'), 'Site visit planning call', daysAgo(0, -5), 'PENDING'], // overdue
    [byEmailPrefix('spiceroute'), 'Onboarding paperwork received', daysAgo(10), 'COMPLETED'],
    [byEmailPrefix('metronest'), 'Finance review meeting', daysFromNow(5), 'PENDING'],
    [byEmailPrefix('autocare'), 'Send service catalogue', daysAgo(3), 'COMPLETED'],
  ];
  for (const [lead, title, dueAt, status] of taskSpecs) {
    if (!lead) continue;
    const leadDoc = await Lead.findById(lead._id);
    const task = await Task.create({
      leadId: lead._id, ownerId: leadDoc.ownerId, createdBy: leadDoc.ownerId,
      title, dueAt, status, completedAt: status === 'COMPLETED' ? daysAgo(2, 2) : null,
    });
    await logActivity({ leadId: lead._id, actorId: leadDoc.ownerId, type: status === 'COMPLETED' ? 'TASK_COMPLETED' : 'TASK_CREATED', summary: `${status === 'COMPLETED' ? 'Follow-up completed' : 'Follow-up scheduled'}: ${title}`, meta: { taskId: String(task._id), dueAt: new Date(dueAt).toISOString() } });
  }

  const noteSpecs = [
    [byEmailPrefix('northpeak'), 'Spoke to their ops head. Interested in a phased rollout starting with two warehouses. Pricing sensitivity is moderate.'],
    [byEmailPrefix('greenleaf'), 'They liked the referral demo. Asked for delivery slots in Mohali and Chandigarh for next month.'],
    [byEmailPrefix('skyline'), 'Call went well. They currently manage enquiries in a spreadsheet and want views per branch.'],
    [byEmailPrefix('spiceroute'), 'Invoice #1042 paid. Customer asked for quarterly review meeting in April.'],
    [byEmailPrefix('riverstone'), 'Large opportunity. Decision maker is the director, procurement team evaluates vendors this month.'],
  ];
  for (const [lead, body] of noteSpecs) {
    if (!lead) continue;
    const leadDoc = await Lead.findById(lead._id);
    const note = await Note.create({ leadId: lead._id, authorId: leadDoc.ownerId, body, createdAt: daysAgo(2, 5), updatedAt: daysAgo(2, 5) });
    await logActivity({ leadId: lead._id, actorId: leadDoc.ownerId, type: 'NOTE_CREATED', summary: `Note added by ${leadDoc.ownerId === emp1._id ? emp1.name : 'team member'}`, meta: { noteId: String(note._id), length: body.length } });
  }

  // One archived lead to demonstrate restore (Admin/Manager only).
  const archivedLead = await Lead.create({
    name: 'OldKart Distributors', company: 'OldKart Distributors', email: 'oldkart@example.test',
    phone: '+91 98765 41099', source: 'OTHER', priority: 'LOW', status: 'CONTACTED',
    ownerId: emp2._id, createdBy: emp2._id, estimatedValuePaise: inr(40000),
    archivedAt: daysAgo(6), createdAt: daysAgo(40), updatedAt: daysAgo(6),
  });
  await logActivity({ leadId: archivedLead._id, actorId: manager1._id, type: 'LEAD_ARCHIVED', summary: `Lead archived by ${manager1.name}`, meta: {} });

  console.log('[seed] demo data created');
  console.log('[seed] admin:', 'admin@example.test');
  console.log('[seed] managers:', 'manager1@example.test, manager2@example.test');
  console.log('[seed] employees:', 'employee1..4@example.test');
  return { skipped: false, leadCount: createdLeads.length + 1 };
}

async function main() {
  await connectDB();
  try {
    await runSeed();
  } finally {
    await disconnectDB();
    await mongoose.disconnect().catch(() => {});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(() => process.exit(0)).catch((e) => { console.error('[seed] failed:', e.message); process.exit(1); });
}
