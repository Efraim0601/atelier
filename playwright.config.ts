import { defineConfig } from '@playwright/test';

const SYNC = process.env.E2E_SYNC ?? 'mock';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    timezoneId: 'Africa/Douala',
    locale: 'fr-FR',
    trace: 'off',
    // Grayscale, unhinted text whatever the machine: the captures have no subpixel fringes.
    launchOptions: { args: ['--disable-lcd-text', '--font-render-hinting=none'] },
  },
  webServer: [
    {
      command: 'npx tsx tools/mock-server.ts',
      port: 8787,
      reuseExistingServer: true,
      env: { MOCK_PORT: '8787', PUBLIC_PAY_URL: 'http://localhost:5174' },
    },
    {
      command: 'npm run dev -w apps/web',
      port: 5173,
      reuseExistingServer: true,
      env: { VITE_SYNC_MODE: SYNC, VITE_MOCK_URL: 'http://localhost:8787', VITE_PUBLIC_PAY_URL: 'http://localhost:5174' },
    },
    {
      command: 'npm run dev -w apps/public',
      port: 5174,
      reuseExistingServer: true,
      env: { VITE_API_MODE: 'mock', VITE_MOCK_URL: 'http://localhost:8787' },
    },
  ],
});
