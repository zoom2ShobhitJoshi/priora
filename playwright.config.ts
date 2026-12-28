import {defineConfig} from '@playwright/test';
import {givenUrl, testDatabaseUrl} from './tests/support/database-url';

const DATABASE_PORT = 55450;
const APP_PORT = 4890;
const databaseUrl = testDatabaseUrl(DATABASE_PORT);
// The tests themselves read and fill the same database.
process.env.DATABASE_URL = databaseUrl;

/** Clicks through the real app in a real browser: npm run test:e2e */
export default defineConfig({
  testDir: './tests/e2e',
  // Every test signs in as the same person, so they take turns.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', {open: 'never'}]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${APP_PORT}`,
    timezoneId: 'Asia/Kolkata',
    trace: 'retain-on-failure',
    // Your own Chrome here, so nothing has to be downloaded.
    channel: process.env.CI ? undefined : 'chrome',
  },
  webServer: [
    ...(givenUrl
      ? []
      : [
          {
            command: `node tests/support/start-database.mjs ${DATABASE_PORT}`,
            port: DATABASE_PORT,
            reuseExistingServer: false,
          },
        ]),
    {
      command: `npm run build && npx next start -H 127.0.0.1 -p ${APP_PORT}`,
      url: `http://127.0.0.1:${APP_PORT}/login`,
      timeout: 240_000,
      reuseExistingServer: false,
      // An empty value also keeps the one in .env out, so no test can reach
      // Google, the AI or the live database.
      env: {
        DATABASE_URL: databaseUrl,
        AUTH_SECRET: 'only-for-end-to-end-tests',
        AUTH_DEV_LOGIN: 'true',
        AUTH_URL: '',
        NEXTAUTH_URL: '',
        AUTH_GOOGLE_ID: '',
        AUTH_GOOGLE_SECRET: '',
        GEMINI_API_KEY: '',
        CRON_SECRET: 'only-for-end-to-end-tests',
      },
    },
  ],
});
