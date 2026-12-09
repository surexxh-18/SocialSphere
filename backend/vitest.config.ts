import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    fileParallelism: false,
    testTimeout: 20000,
    setupFiles: ['./tests/setup.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'file:./test.db',
      MESSAGE_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      HMAC_SECRET: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
      HOST_ADMIN_SETUP_SECRET: 'test-only-bootstrap-secret-0123456789abcdef',
    },
  },
});
