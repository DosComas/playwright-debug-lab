import { defineConfig, devices } from '@playwright/test';

/**
 * Read environment variables (test login) from the .env file.
 * Built into Node 20.12+, so no extra package is needed.
 */
process.loadEnvFile();
for (const name of ['TEST_USER', 'TEST_PASS']) {
  if (!process.env[name])
    throw new Error(`Missing ${name}: add it to the .env file in the project root`);
}

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './tests',
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 1 : 2,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('')`. */
    baseURL: 'http://localhost:3000',
    ...devices['Desktop Chrome'],
    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'retain-on-failure',
  },

  /* Configure projects for major browsers */
  projects: [
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    {
      name: 'store',
      testMatch: /store\.spec\.ts$/,
      use: { storageState: '.auth/user.json' },
      dependencies: ['setup'],
    },
  ],

  /* Run your local dev server before starting the tests */
  webServer: {
    command: 'node pw-flaky-lab-app/server.js',
    url: 'http://localhost:3000/',
    reuseExistingServer: !process.env.CI,
  },
});
