// smartplayapps.com home on a phone (2026-12-07 mobile cleanup): no blank images, no two adjacent
// tiles with the same image, one contact block, and the SmartPlay AI platform tile in place of Build Engine.
import { test, expect } from "@playwright/test";

test("phone home: no blank images, no repeated adjacent tile images, one contact block, SmartPlay AI tile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  // Production has the smartplayaiLive flag on; a local static serve has no /api/flags, so apply it the same way.
  await page.evaluate(() => window.__spaiApplyFlags?.({ smartplayaiLive: true }));
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 400) await page.evaluate((v) => window.scrollTo(0, v), y);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 15_000 });

  const { blanks, dupes } = await page.evaluate(() => {
    const visible = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const blanks = [...document.images].filter((i) => visible(i) && i.naturalWidth === 0).map((i) => i.currentSrc || i.src);
    const dupes = [];
    for (const grid of document.querySelectorAll(".eco, ul, .grid")) {
      const srcs = [...grid.children].filter(visible).map((t) => t.querySelector("img")?.getAttribute("src") ?? null);
      srcs.forEach((s, i) => { if (s && i > 0 && s === srcs[i - 1]) dupes.push(s); });
    }
    return { blanks, dupes };
  });
  expect(blanks, "blank images").toEqual([]);
  expect(dupes, "adjacent tiles with the same image").toEqual([]);

  await expect(page.locator("#talk")).toHaveCount(0);
  await expect(page.locator(".spai-contact")).toHaveCount(1);
  const tile = page.locator("article.card", { has: page.getByRole("heading", { name: "SmartPlay AI™ platform" }) });
  await expect(tile).toHaveCount(1);
  await expect(tile.locator(".chip")).toHaveText("Beta");
  await expect(tile.locator("a.try")).toHaveAttribute("href", "https://smartplayai.com");
  await expect(page.getByRole("heading", { name: "Build Engine", exact: true })).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
