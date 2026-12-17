import { defineConfig } from "@playwright/test";
process.loadEnvFile(".env.seed");
process.loadEnvFile(".env.local");
if (process.env.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:54321")
  throw Error("Local Supabase only");
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 60000,
  use: { baseURL: "http://localhost:3000" },
  projects: ["chromium", "firefox", "webkit"].map((name, i) => ({
    name,
    use: {
      browserName: name as "chromium" | "firefox" | "webkit",
      viewport: { width: [1440, 768, 360][i], height: 960 },
    },
  })),
  webServer: {
    command: "npm run start",
    url: "http://localhost:3000/login",
    reuseExistingServer: false,
  },
});
