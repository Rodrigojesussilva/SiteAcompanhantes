import { defineConfig, devices } from '@playwright/test'
import { resolve } from 'node:path'

const backEndRoot = process.cwd()
const port = Number(process.env.E2E_PORT || 5173)
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests', fullyParallel: true, reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } } },
    { name: 'tablet', use: { ...devices['iPad (gen 7)'], viewport: { width: 768, height: 1024 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } } },
  ],
  webServer: { command: `npm run dev:mocks -- --host 127.0.0.1 --port ${port}`, cwd: backEndRoot, url: baseURL, env: { ...process.env, NODE_PATH: resolve(backEndRoot, 'node_modules') }, reuseExistingServer: !process.env.CI, timeout: 120000 },
})
