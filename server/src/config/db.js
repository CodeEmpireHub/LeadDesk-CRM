import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { env } from './env.js';

let memoryReplSet = null;

/**
 * Connect to MongoDB.
 * - In real use: MONGODB_URI (local replica set or Atlas cluster).
 * - In this sandbox / quick demo when no URI is configured: an in-memory
 *   single-node replica set. A replica set is required because winning a
 *   lead writes Lead + Deal + Customer + Activity atomically (transactions).
 * Data in memory mode lives as long as the server process runs; use a real
 * MONGODB_URI for persistent local development (see README).
 */
export async function connectDB() {
  if (env.mongoUri) {
    await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 10000 });
    if (env.isProduction) {
      const hello = await mongoose.connection.db.admin().command({ hello: 1 });
      if (!hello.setName && hello.msg !== 'isdbgrid') {
        await mongoose.disconnect();
        throw new Error('Production requires a MongoDB replica set or sharded cluster for safe transactions.');
      }
    }
    return { persistent: true };
  }
  // Keep mongod's data files on the project disk rather than os.tmpdir(),
  // which is a small tmpfs in some sandboxes.
  const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const baseDir = path.join(serverRoot, '.local-mongo');
  fs.mkdirSync(baseDir, { recursive: true });
  const dbPath = fs.mkdtempSync(path.join(baseDir, 'inst-'));
  // This is a development-only dependency, not required by production startup.
  const { MongoMemoryReplSet } = await import('mongodb-memory-server');
  memoryReplSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
    instanceOpts: [{ launchTimeout: 120000, dbPath }],
  });
  const uri = memoryReplSet.getUri('leaddesk_crm');
  await mongoose.connect(uri);
  return { persistent: false };
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryReplSet) {
    await memoryReplSet.stop();
    memoryReplSet = null;
  }
}

export function isConnected() {
  return mongoose.connection.readyState === 1;
}
