import { defineConfig, devices } from '@playwright/test';

// `npm run fluidita`: quanto sono fluidi i movimenti, con 500 libri e un processore rallentato.
// Una misura per volta: due insieme si ruberebbero il processore.
export default defineConfig({
  testDir: '.',
  testMatch: 'fluidita.ts',
  workers: 1,
  reporter: 'list',
  timeout: 90_000,
  use: { ...devices['Pixel 7'], browserName: 'chromium', locale: 'it-IT' },
});
