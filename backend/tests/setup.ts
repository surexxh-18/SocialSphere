import { execSync } from 'child_process';
import path from 'path';
import { afterAll, beforeAll } from 'vitest';
import { disconnectDatabase, initDatabase } from '../src/database/prisma';

const globalAny = globalThis as { __testDbInitialized?: boolean };

beforeAll(async () => {
  if (!globalAny.__testDbInitialized) {
    execSync('npx prisma db push --skip-generate', {
      cwd: path.resolve(__dirname, '..'),
      env: { ...process.env, DATABASE_URL: 'file:./test.db' },
      stdio: 'pipe',
    });
    globalAny.__testDbInitialized = true;
  }
  await initDatabase();
});

afterAll(async () => {
  await disconnectDatabase();
});

