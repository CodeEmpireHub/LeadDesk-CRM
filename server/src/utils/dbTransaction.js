import mongoose from 'mongoose';
import { AppError } from './AppError.js';

// Never replay a failed multi-document transaction as sequential writes.
export async function withRequiredTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => { result = await work(session); });
    return result;
  } catch (error) {
    if (error?.code === 20 && /transaction numbers are only allowed/i.test(String(error.message))) {
      throw new AppError(503, 'REPLICA_SET_REQUIRED', 'This action requires MongoDB Atlas or a local replica set. Use the demo server for a complete local workflow.');
    }
    throw error;
  } finally {
    await session.endSession();
  }
}
