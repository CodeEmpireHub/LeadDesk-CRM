import { randomBytes } from 'node:crypto';

// Explicit, isolated, local-only demo: never reads or modifies a configured real database.
process.env.NODE_ENV = 'development';
process.env.MONGODB_URI = '';
process.env.HOST = '127.0.0.1';
process.env.PORT = process.env.DEMO_PORT || '5000';
process.env.CLIENT_ORIGIN = 'http://localhost:5173';
process.env.JWT_SECRET = randomBytes(32).toString('hex');
process.env.SEED_ADMIN_PASSWORD = 'DemoAdmin123!';
process.env.SEED_MANAGER_PASSWORD = 'DemoManager123!';
process.env.SEED_EMPLOYEE_PASSWORD = 'DemoEmployee123!';
await import('./server.js');
