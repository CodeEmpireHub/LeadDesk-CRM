import { describe, expect, it } from 'vitest';
import { allowedLeadTransitions, nextLeadAction } from '../src/utils/leadWorkflow.js';

describe('guided inquiry workflow', () => {
  it('moves from new inquiry to contacted, then interested', () => {
    expect(nextLeadAction({ status: 'NEW' }).status).toBe('CONTACTED');
    expect(nextLeadAction({ status: 'CONTACTED' }).status).toBe('QUALIFIED');
  });
  it('guides the user to create an open quotation before marking it sent or converting', () => {
    expect(nextLeadAction({ status: 'QUALIFIED' }).kind).toBe('quote');
    expect(nextLeadAction({ status: 'PROPOSAL', deal: { stage: 'OPEN', amountPaise: 0 } }).kind).toBe('quote');
    const deal = { stage: 'OPEN', amountPaise: 50000 };
    expect(nextLeadAction({ status: 'QUALIFIED', deal }).status).toBe('PROPOSAL');
    expect(nextLeadAction({ status: 'PROPOSAL', deal }).status).toBe('WON');
  });
  it('never suggests an action on closed or archived leads', () => {
    expect(nextLeadAction({ status: 'WON' })).toBeNull();
    expect(nextLeadAction({ status: 'LOST' })).toBeNull();
    expect(nextLeadAction({ status: 'NEW', archivedAt: '2026-12-01' })).toBeNull();
  });
  it('only shows valid adjacent changes and role-allowed corrections', () => {
    expect(allowedLeadTransitions({ status: 'QUALIFIED' }, 'EMPLOYEE')).toEqual(['PROPOSAL', 'LOST']);
    expect(allowedLeadTransitions({ status: 'QUALIFIED' }, 'MANAGER')).toEqual(['PROPOSAL', 'LOST', 'CONTACTED']);
    expect(allowedLeadTransitions({ status: 'WON' }, 'ADMIN')).toEqual([]);
  });
});
