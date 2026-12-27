import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.e2e.ts',
  workers: 2,
  fullyParallel: true,
  timeout: 60000,
  expect: { timeout: 10000 },
  use: {
    baseURL: 'http://127.0.0.1:4176',
    actionTimeout: 10000,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || process.env.CHROMIUM_PATH },
    locale: 'pt-BR',
    timezoneId: 'Europe/Lisbon',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npx vite --host 127.0.0.1 --port 4176 --strictPort',
    url: 'http://127.0.0.1:4176',
    env: { VITE_SUPABASE_URL: 'https://escola.test', VITE_SUPABASE_PUBLISHABLE_KEY: 'teste' },
  },
});
