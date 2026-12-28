import { defineConfig, devices } from '@playwright/test';

// Ogni test avvia un proprio server sui file di dist/ (vedi e2e/sito.ts).
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: { locale: 'it-IT' },
  projects: [
    { name: 'chromium', use: { ...devices['Pixel 7'] } },
    { name: 'webkit', use: { ...devices['iPhone 15'] } },
  ],
});
