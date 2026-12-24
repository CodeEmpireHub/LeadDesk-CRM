import { describe, expect, it } from 'vitest';
import { formatDate, formatINR, paiseToRupeesInput, rupeesToPaise, STATUS_LABELS } from '../src/utils/format.js';

describe('INR formatting (paise in, ₹ out)', () => {
  it('formats integer paise as whole rupees with Indian grouping', () => {
    expect(formatINR(2500000)).toContain('25,000');
    expect(formatINR(0)).toContain('0');
    expect(formatINR(100)).toContain('1');
  });

  it('converts between rupees input and paise storage', () => {
    expect(rupeesToPaise('2,50,000')).toBe(25000000);
    expect(rupeesToPaise('')).toBe(0);
    expect(paiseToRupeesInput(45000000)).toBe('450000');
    expect(paiseToRupeesInput(0)).toBe('');
  });
});

describe('date formatting in Asia/Kolkata', () => {
  it('shows the IST calendar date for a UTC instant', () => {
    // 2026-01-15T20:00Z is already 16 Jan in IST.
    const rendered = formatDate('2026-01-15T20:00:00.000Z');
    expect(rendered).toContain('16 Jan 2026');
  });

  it('handles missing dates', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('not-a-date')).toBe('—');
  });
});

describe('status labels', () => {
  it('has a human label for every pipeline stage', () => {
    expect(Object.keys(STATUS_LABELS)).toEqual(
      expect.arrayContaining(['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'])
    );
  });
});
