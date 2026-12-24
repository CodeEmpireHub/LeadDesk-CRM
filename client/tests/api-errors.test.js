import { describe, expect, it } from 'vitest';
import { apiErrorMessage } from '../src/services/api.js';

describe('Login API error messages', () => {
  it('keeps the generic invalid-credentials message', () => {
    expect(apiErrorMessage({ response: { status: 401, data: { error: { message: 'Invalid email or password.' } } } })).toBe('Invalid email or password.');
  });
  it('does not report a Vite proxy failure as incorrect credentials', () => {
    expect(apiErrorMessage({ response: { status: 500, data: '' } }, 'Invalid email or password.')).toContain('server is unavailable');
  });
  it('explains a network error or a timeout', () => {
    expect(apiErrorMessage({ code: 'ERR_NETWORK' })).toContain('Cannot reach the server');
    expect(apiErrorMessage({ code: 'ECONNABORTED' })).toContain('Cannot reach the server');
  });
});
