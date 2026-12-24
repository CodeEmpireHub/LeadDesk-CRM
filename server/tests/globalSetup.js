import fs from 'node:fs';
import path from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

// One shared in-memory replica set for the whole run (started once, stopped
// once). Each test file connects to its own database name on it, so suites
// stay isolated without paying mongod start/stop churn per file.
//
// The mongod data path lives on the workspace disk (not os.tmpdir()): some
// CI/dev sandboxes mount /tmp as a small tmpfs, which mongod quickly fills.
let replSet = null;
let dbPath = null;

export async function setup() {
  const baseDir = path.join(process.cwd(), '.tmp-mongo');
  fs.mkdirSync(baseDir, { recursive: true });
  dbPath = fs.mkdtempSync(path.join(baseDir, 'run-'));
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    instanceOpts: [{ launchTimeout: 120000, dbPath }],
  });
  process.env.LEADDESK_TEST_URI = replSet.getUri();
}

export async function teardown() {
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
  if (dbPath) {
    fs.rmSync(dbPath, { recursive: true, force: true });
    dbPath = null;
  }
}
