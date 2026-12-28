import path from 'node:path';
import {defineConfig} from 'vitest/config';
import {INTEGRATION_PORT, testDatabaseUrl} from './tests/support/database-url';

/** Tests that need a real database: npm run test:integration */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/integration/**/*.test.ts'],
    globalSetup: './tests/integration/setup.ts',
    env: {DATABASE_URL: testDatabaseUrl(INTEGRATION_PORT)},
    // The files share one database.
    fileParallelism: false,
  },
  resolve: {alias: {'@': path.resolve(__dirname, './src')}},
});
