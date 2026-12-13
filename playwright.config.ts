import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const systemChromium = '/usr/bin/chromium'
export default defineConfig({
  testDir: 'tests',
  workers: 2,
  use: { baseURL: 'http://127.0.0.1:4173/augsweeper/', trace: 'retain-on-failure' },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        launchOptions:
          !process.env.CI && existsSync(systemChromium) ? { executablePath: systemChromium } : {},
      },
    },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173/augsweeper/',
    reuseExistingServer: false,
  },
})
