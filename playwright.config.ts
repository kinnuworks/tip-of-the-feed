import { defineConfig } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3217);

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? `http://localhost:${port}`,
    video: "on",
    viewport: { width: 1280, height: 800 },
  },
  outputDir: ".kit/e2e-results",
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: `npx next dev -p ${port}`, port, reuseExistingServer: false, timeout: 120_000 },
});
