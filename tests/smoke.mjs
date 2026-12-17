import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [360, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    await page.goto("http://localhost:3000/login");
    await page.getByLabel("Show password").click();
    await page.getByText("Dark mode").click();
    await page.getByText("Light mode").click();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({ path: "screenshots/login-" + width + ".png" });
  }
} finally {
  await browser.close();
}
