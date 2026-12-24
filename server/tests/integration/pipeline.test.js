import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  startTestDb, stopTestDb, clearDb, createBaseUsers,
  employee1Agent, employee2Agent, manager1Agent,
  post, patch, patchWithToken, getCsrfToken, leadPayload,
} from '../helpers.js';
import { Lead } from '../../src/models/Lead.js';
import { Deal } from '../../src/models/Deal.js';
import { Customer } from '../../src/models/Customer.js';
import { Activity } from '../../src/models/Activity.js';

let users;
beforeAll(() => startTestDb('leaddesk_test_pipeline'));
afterAll(stopTestDb);
beforeEach(async () => {
  await clearDb();
  users = await createBaseUsers();
});

async function createLead(agent, overrides = {}) {
  const res = await post(agent, '/api/v1/leads', leadPayload(overrides));
  expect(res.status).toBe(201);
  return res.body.data;
}
async function move(agent, id, status, reason) {
  return patch(agent, `/api/v1/leads/${id}/status`, reason ? { status, reason } : { status });
}
async function moveTo(agent, id, target) {
  const order = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON'];
  const lead = (await agent.get(`/api/v1/leads/${id}`)).body.data;
  let current = lead.status;
  while (current !== target) {
    const next = order[order.indexOf(current) + 1];
    const res = await move(agent, id, next);
    expect(res.status, `move ${current}->${next}`).toBe(200);
    current = next;
  }
}

describe('stage transitions', () => {
  it('forward steps persist across re-reads; skipping is rejected without writes', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    expect((await move(agent, lead.id, 'CONTACTED')).status).toBe(200);

    const skip = await move(agent, lead.id, 'PROPOSAL');
    expect(skip.status).toBe(409);
    expect((await agent.get(`/api/v1/leads/${lead.id}`)).body.data.status).toBe('CONTACTED');
  });

  it('employees cannot move backwards; managers need a reason and it is logged', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    await moveTo(agent, lead.id, 'QUALIFIED');

    expect((await move(agent, lead.id, 'CONTACTED', 'mistake')).status).toBe(403);

    const mgr = await manager1Agent();
    expect((await move(mgr, lead.id, 'CONTACTED')).status).toBe(422);
    const ok = await move(mgr, lead.id, 'CONTACTED', 'moved too fast, correcting');
    expect(ok.status).toBe(200);
    const act = await Activity.find({ leadId: lead.id, type: 'STATUS_CHANGED' }).sort({ createdAt: -1 }).lean();
    expect(act[0].meta.reason).toMatch(/correcting/);
  });

  it('lost requires a reason, closes the lead and its open deal; terminal leads never reopen', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    await moveTo(agent, lead.id, 'QUALIFIED');
    const dealRes = await post(agent, `/api/v1/leads/${lead.id}/deals`, { title: 'Pilot order', amountPaise: 25000000 });
    expect(dealRes.status).toBe(201);

    expect((await move(agent, lead.id, 'LOST')).status).toBe(422);
    const lost = await move(agent, lead.id, 'LOST', 'chose a competitor');
    expect(lost.status).toBe(200);
    expect(lost.body.data.status).toBe('LOST');
    expect(lost.body.data.closedAt).toBeTruthy();

    const deal = await Deal.findOne({ leadId: lead.id }).lean();
    expect(deal.stage).toBe('LOST');
    expect(deal.lostReason).toBe('chose a competitor');

    expect((await move(agent, lead.id, 'CONTACTED')).status).toBe(409);
  });
});

describe('deals', () => {
  it('deal can be created only from QUALIFIED/PROPOSAL, once, with a positive amount', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);

    const early = await post(agent, `/api/v1/leads/${lead.id}/deals`, { title: 'Too early', amountPaise: 1000 });
    expect(early.status).toBe(422);

    await moveTo(agent, lead.id, 'QUALIFIED');
    const badAmount = await post(agent, `/api/v1/leads/${lead.id}/deals`, { title: 'Zero', amountPaise: 0 });
    expect(badAmount.status).toBe(422);

    const ok = await post(agent, `/api/v1/leads/${lead.id}/deals`, { title: 'Real deal', amountPaise: 12345600 });
    expect(ok.status).toBe(201);
    expect(ok.body.data.ownerId).toBe(String(users.employee1._id));

    const dupe = await post(agent, `/api/v1/leads/${lead.id}/deals`, { title: 'Second', amountPaise: 100 });
    expect(dupe.status).toBe(409);
  });

  it('open deal is editable; stage cannot be forged through the deal API', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    await moveTo(agent, lead.id, 'QUALIFIED');
    const deal = (await post(agent, `/api/v1/leads/${lead.id}/deals`, { title: 'Editable', amountPaise: 5000000 })).body.data;

    const forged = await patch(agent, `/api/v1/deals/${deal.id}`, { stage: 'WON' });
    expect(forged.status).toBe(422);

    const edited = await patch(agent, `/api/v1/deals/${deal.id}`, { amountPaise: 6000000, title: 'Edited deal' });
    expect(edited.status).toBe(200);
    expect(edited.body.data.amountPaise).toBe(6000000);
  });
});

describe('winning = atomic conversion', () => {
  async function proposalLeadWithDeal(agent, amountPaise = 30000000) {
    const lead = await createLead(agent);
    await moveTo(agent, lead.id, 'QUALIFIED');
    const dealRes = await post(agent, `/api/v1/leads/${lead.id}/deals`, { title: 'Win me', amountPaise });
    expect(dealRes.status).toBe(201);
    // move QUALIFIED -> PROPOSAL
    expect((await move(agent, lead.id, 'PROPOSAL')).status).toBe(200);
    return { lead, deal: dealRes.body.data };
  }

  it('won without an open deal fails with 422 and writes nothing', async () => {
    const agent = await employee1Agent();
    const lead = await createLead(agent);
    await moveTo(agent, lead.id, 'PROPOSAL');
    const res = await move(agent, lead.id, 'WON');
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('DEAL_REQUIRED');
    const after = await Lead.findById(lead.id).lean();
    expect(after.status).toBe('PROPOSAL');
    expect(after.closedAt).toBeNull();
    expect(await Customer.countDocuments({ leadId: lead.id })).toBe(0);
  });

  it('successful win creates exactly one customer, closes the deal and logs history', async () => {
    const agent = await employee1Agent();
    const { lead, deal } = await proposalLeadWithDeal(agent, 42424200);
    const res = await move(agent, lead.id, 'WON');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('WON');

    const customers = await Customer.find({ leadId: lead.id }).lean();
    expect(customers).toHaveLength(1);
    expect(customers[0].name).toBe(lead.name);

    const wonDeal = await Deal.findById(deal.id).lean();
    expect(wonDeal.stage).toBe('WON');
    expect(wonDeal.wonAt).toBeTruthy();
    expect(String(wonDeal.customerId)).toBe(String(customers[0]._id));

    const types = (await Activity.find({ leadId: lead.id }).lean()).map((a) => a.type);
    expect(types).toContain('CUSTOMER_CONVERTED');
    expect(types).toContain('DEAL_WON');

    const closedEdit = await patch(agent, `/api/v1/deals/${deal.id}`, { title: 'Too late' });
    expect(closedEdit.status).toBe(409);

    // Re-winning a terminal lead is impossible (no duplicate customer).
    expect((await move(agent, lead.id, 'WON')).status).toBe(409);
    expect(await Customer.countDocuments({ leadId: lead.id })).toBe(1);
  });

  it('concurrent double-win cannot duplicate the customer', async () => {
    const agentA = await employee1Agent();
    const { lead } = await proposalLeadWithDeal(agentA, 10000000);

    const agentB = await employee1Agent();
    const tokenA = await getCsrfToken(agentA);
    const tokenB = await getCsrfToken(agentB);

    const [r1, r2] = await Promise.all([
      patchWithToken(agentA, `/api/v1/leads/${lead.id}/status`, { status: 'WON' }, tokenA),
      patchWithToken(agentB, `/api/v1/leads/${lead.id}/status`, { status: 'WON' }, tokenB),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);
    expect(await Customer.countDocuments({ leadId: lead.id })).toBe(1);
    expect(await Deal.countDocuments({ leadId: lead.id, stage: 'WON' })).toBe(1);
  });

  it('another employee cannot win someone else’s lead', async () => {
    const agent = await employee1Agent();
    const { lead } = await proposalLeadWithDeal(agent);
    const other = await employee2Agent();
    const res = await patch(other, `/api/v1/leads/${lead.id}/status`, { status: 'WON' });
    expect(res.status).toBe(404);
  });
});
