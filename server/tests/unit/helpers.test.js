import { describe, expect, it } from 'vitest';
import { csvCell, escapeRegExp, parsePagination, startOfIstDay } from '../../src/utils/helpers.js';
import { assertTransitionAllowed } from '../../src/modules/leads/leads.service.js';

describe('csvCell (spreadsheet formula-injection guard)', () => {
  it('prefixes formula-triggering values with a single quote', () => {
    expect(csvCell('=2+5+cmd')).toBe("'=2+5+cmd");
    expect(csvCell('+91 90000')).toBe("'+91 90000");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('quotes and doubles embedded quotes/commas/newlines', () => {
    expect(csvCell('ACME, "Inc"')).toBe('"ACME, ""Inc"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
  });

  it('leaves ordinary values alone', () => {
    expect(csvCell('NorthPeak Traders')).toBe('NorthPeak Traders');
    expect(csvCell('')).toBe('');
    expect(csvCell(null)).toBe('');
  });
});

describe('escapeRegExp', () => {
  it('escapes regex metacharacters so search text is literal', () => {
    const rx = new RegExp(escapeRegExp('a+b.*[x]'), 'i');
    expect(rx.test('A+B.*[x]')).toBe(true);
    expect(rx.test('aaabx')).toBe(false);
  });
});

describe('parsePagination', () => {
  it('caps page size at 100 and floors page at 1', () => {
    expect(parsePagination({ page: '0', limit: '500' })).toEqual({ page: 1, limit: 100, skip: 0 });
    expect(parsePagination({ page: '3', limit: '10' })).toEqual({ page: 3, limit: 10, skip: 20 });
    expect(parsePagination({})).toEqual({ page: 1, limit: 20, skip: 0 });
  });
});

describe('startOfIstDay (Asia/Kolkata business day)', () => {
  it('returns 00:00 IST as the previous UTC evening', () => {
    // 2026-01-15T10:00:00Z is 15:30 IST same day -> IST midnight = 18:30Z previous day.
    const start = startOfIstDay(new Date('2026-01-15T10:00:00.000Z'));
    expect(start.toISOString()).toBe('2026-01-14T18:30:00.000Z');
  });
});

describe('assertTransitionAllowed (pure pipeline rules)', () => {
  const employee = { role: 'EMPLOYEE' };
  const manager = { role: 'MANAGER' };

  it('allows a single forward step for employees', () => {
    expect(() => assertTransitionAllowed(employee, { status: 'NEW' }, 'CONTACTED')).not.toThrow();
  });

  it('rejects skipping stages', () => {
    expect(() => assertTransitionAllowed(employee, { status: 'NEW' }, 'QUALIFIED')).toThrow(/one step at a time/);
  });

  it('rejects backward moves by employees and without a reason', () => {
    expect(() => assertTransitionAllowed(employee, { status: 'QUALIFIED' }, 'CONTACTED', 'oops')).toThrow();
    expect(() => assertTransitionAllowed(manager, { status: 'QUALIFIED' }, 'CONTACTED')).toThrow(/reason/i);
    expect(() => assertTransitionAllowed(manager, { status: 'QUALIFIED' }, 'CONTACTED', 'entered wrong stage')).not.toThrow();
  });

  it('requires a loss reason', () => {
    expect(() => assertTransitionAllowed(employee, { status: 'NEW' }, 'LOST')).toThrow(/reason/i);
    expect(() => assertTransitionAllowed(employee, { status: 'NEW' }, 'LOST', 'no budget')).not.toThrow();
  });

  it('only allows winning from PROPOSAL', () => {
    expect(() => assertTransitionAllowed(employee, { status: 'QUALIFIED' }, 'WON')).toThrow(/PROPOSAL/);
    expect(() => assertTransitionAllowed(employee, { status: 'PROPOSAL' }, 'WON')).not.toThrow();
  });

  it('never reopens terminal leads', () => {
    expect(() => assertTransitionAllowed(manager, { status: 'WON' }, 'CONTACTED', 'reopen please')).toThrow(/cannot be moved/i);
    expect(() => assertTransitionAllowed(manager, { status: 'LOST' }, 'NEW', 'reopen please')).toThrow(/cannot be moved/i);
  });
});
