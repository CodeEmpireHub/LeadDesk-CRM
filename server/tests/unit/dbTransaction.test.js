import mongoose from 'mongoose';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { withRequiredTransaction } from '../../src/utils/dbTransaction.js';
afterEach(() => vi.restoreAllMocks());
describe('required transactions', () => {
  it('never repeats a failed transaction without a session', async () => {
    const failure = Object.assign(new Error('Transaction numbers are only allowed on a replica set member or mongos'), { code: 20 });
    const endSession = vi.fn();
    vi.spyOn(mongoose, 'startSession').mockResolvedValue({ withTransaction: vi.fn().mockRejectedValue(failure), endSession });
    const work = vi.fn();
    await expect(withRequiredTransaction(work)).rejects.toMatchObject({ status: 503, code: 'REPLICA_SET_REQUIRED' });
    expect(work).not.toHaveBeenCalled();
    expect(endSession).toHaveBeenCalledOnce();
  });
});
