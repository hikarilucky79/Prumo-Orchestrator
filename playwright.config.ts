import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

function findInstalledChromium(): string | undefined {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) return undefined;
  const cacheDir = join(localAppData, "ms-playwright");
  if (!existsSync(cacheDir)) return undefined;
  const entries = readdirSync(cacheDir).sort().reverse();
  for (const name of entries) {
    if (name.startsWith("chromium_headless_shell-")) {
      const candidate = join(
        cacheDir,
        name,
        "chrome-headless-shell-win64",
        "chrome-headless-shell.exe",
      );
      if (existsSync(candidate)) return candidate;
    }
    if (name.startsWith("chromium-")) {
      const candidate = join(cacheDir, name, "chrome-win", "chrome.exe");
      if (existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

const executablePath = findInstalledChromium();

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  timeout: 30_000,
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: [["list"]],
  use: {
    headless: true,
    viewport: { width: 1440, height: 900 },
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
});
