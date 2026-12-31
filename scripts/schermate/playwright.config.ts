import { defineConfig } from '@playwright/test';

// `npm run schermate`: rifà le immagini del README con l'app vera e una libreria inventata.
export default defineConfig({
  testDir: '.',
  testMatch: 'schermate.ts',
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: { browserName: 'chromium', locale: 'it-IT', timezoneId: 'Europe/Rome' },
});
