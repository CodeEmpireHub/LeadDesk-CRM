import { createApp } from './app.js';
import { assertServerEnv, env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';

async function main() {
  assertServerEnv();
  const db = await connectDB();
  console.log(`[leaddesk] MongoDB connected (${db.persistent ? 'persistent URI' : 'in-memory replica set (dev fallback)'})`);
  if (!db.persistent) {
    // Sandbox/demo convenience only: with no MONGODB_URI the in-memory DB
    // starts empty, so populate the fictional demo data for this process.
    // Real deployments configure MONGODB_URI and run `npm run seed` explicitly.
    const { runSeed } = await import('./seeds/seed.js');
    await runSeed();
  }
  const app = createApp();
  const server = app.listen(env.port, env.host, () => {
    console.log(`[leaddesk] API listening on http://${env.host}:${env.port} (env=${env.nodeEnv})`);
  });
  const shutdown = async (signal) => {
    console.log(`[leaddesk] ${signal} received, shutting down…`);
    server.close(async () => {
      await disconnectDB().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('[leaddesk] failed to start:', err.message);
  process.exit(1);
});
