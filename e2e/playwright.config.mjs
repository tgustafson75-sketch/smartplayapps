// Phone checks for smartplayapps.com. The site has no package.json (static); e2e/ has its own and is in .vercelignore.
// Run from e2e/: npm install, then
//   E2E_BASE_URL=https://www.smartplayapps.com npm test
// Without E2E_BASE_URL it serves the repo on :4173 (vercel.json rewrites not applied; / is enough).
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: ".",
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:4173" },
  webServer: process.env.E2E_BASE_URL ? undefined : { command: "npx -y serve -l 4173 ..", port: 4173, timeout: 60_000, reuseExistingServer: true },
});
