import { PrismaClient } from '@prisma/client';
import { readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
const fixture = JSON.parse(await readFile('.verification/database.json', 'utf8'));
const env = { DATABASE_URL: fixture.url, NODE_ENV: 'test', JWT_SECRET: 'verification-access-secret-123456', JWT_REFRESH_SECRET: 'verification-refresh-secret-123456', RATE_LIMIT_MAX_REQUESTS: '10000', AUTH_RATE_LIMIT_MAX: '1000', CORS_ORIGIN: 'http://localhost:3100,http://127.0.0.1:3100', APP_BASE_URL: 'http://localhost:3100', PORT: '5100', ALLOW_PUBLIC_REGISTER: 'true', STRIPE_SECRET_KEY: '', STRIPE_WEBHOOK_SECRET: '' };
await writeFile('.verification/runtime.json', JSON.stringify(env));
const result = spawnSync(process.execPath, ['--import', 'tsx', 'prisma/seed.ts'], { env: { ...process.env, ...env }, stdio: 'inherit' });
process.exit(result.status ?? 1);
