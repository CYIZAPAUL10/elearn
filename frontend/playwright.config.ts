import { defineConfig, devices } from "@playwright/test";

// CI and E2E_PROD=1 test the production build.
const useBuild = Boolean(process.env.CI || process.env.E2E_PROD);
// Needs the backend running and the accounts from `npm run seed:e2e`.
const signedIn = Boolean(process.env.E2E_SIGNED_IN);
const desktop = devices["Desktop Chrome"];

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:3000", trace: "on-first-retry" },
  projects: [
    { name: "chromium", use: { ...desktop }, testIgnore: /\.signed-in\.spec\.ts$/ },
    ...(signedIn
      ? [
          { name: "setup", testMatch: /auth\.setup\.ts$/ },
          {
            name: "admin",
            testMatch: /(admin|studio|editor|ribbon|shortcuts|dialogs|panels|find)\.signed-in\.spec\.ts$/,
            dependencies: ["setup"],
            use: { ...desktop, storageState: "e2e/.auth/admin.json" },
          },
          {
            name: "learner",
            testMatch: /(learner|performance)\.signed-in\.spec\.ts$/,
            dependencies: ["setup"],
            use: { ...desktop, storageState: "e2e/.auth/learner.json" },
          },
          {
            name: "flow",
            testMatch: /flow\.signed-in\.spec\.ts$/,
            dependencies: ["setup"],
            use: { ...desktop },
          },
        ]
      : []),
  ],
  webServer: {
    command: useBuild ? "npm run start" : "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !useBuild,
    timeout: 120_000,
  },
});