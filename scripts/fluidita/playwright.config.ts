import { defineConfig, devices } from '@playwright/test';

// `npm run fluidita`: quanto sono fluidi i movimenti, con un processore rallentato: `fluidita.ts` con 500 libri,
// `circolo.ts` con un circolo di 30 persone e 3.300 libri, primo ingresso compreso.
// Una misura per volta: due insieme si ruberebbero il processore.
export default defineConfig({
  testDir: '.',
  testMatch: ['fluidita.ts', 'circolo.ts'],
  workers: 1,
  reporter: 'list',
  timeout: 240_000,
  use: { ...devices['Pixel 7'], browserName: 'chromium', locale: 'it-IT' },
});
