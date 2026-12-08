import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

function findCachedChromium(): string | undefined {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH
  }
  const candidates = [
    join(
      homedir(),
      '.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
    ),
    join(homedir(), '.cache/ms-playwright/chromium-1248/chrome-linux/chrome'),
  ]
  return candidates.find((p) => existsSync(p))
}

const executablePath = findCachedChromium()

/**
 * The functional suite renders with SwiftShader so it runs anywhere. The performance suite needs
 * the machine's real GPU: ANGLE over the native GL driver (set PERF_ANGLE=vulkan to compare).
 */
const gpuArgs = [
  '--enable-webgl',
  '--ignore-gpu-blocklist',
  '--enable-gpu',
  '--use-gl=angle',
  `--use-angle=${process.env.PERF_ANGLE ?? 'gl-egl'}`,
  '--no-sandbox',
]

export default defineConfig({
  testDir: './tests',
  testMatch: ['e2e/**/*.spec.ts', 'perf/**/*.spec.ts'],
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4321',
    trace: 'off',
    launchOptions: {
      ...(executablePath ? { executablePath } : {}),
      args: [
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--no-sandbox',
      ],
    },
  },
  projects: [
    {
      name: 'chromium-desktop',
      testMatch: 'e2e/**/*.spec.ts',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      // A 15.6" 1080p laptop panel at 100% scaling
      name: 'perf-gpu',
      testMatch: 'perf/**/*.spec.ts',
      timeout: 240_000,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1920, height: 1080 },
        deviceScaleFactor: 1,
        launchOptions: {
          ...(executablePath ? { executablePath } : {}),
          args: gpuArgs,
        },
      },
    },
  ],
  webServer: {
    command: 'npm run preview -- --port 4321 --host 127.0.0.1',
    url: 'http://127.0.0.1:4321',
    reuseExistingServer: true,
    timeout: 60_000,
  },
})
