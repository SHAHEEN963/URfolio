import { test, expect } from "@playwright/test";

/**
 * A smoke test, not full coverage: confirms the production build loads clean
 * (no console errors, one H1, the whole page reachable) at each of the four
 * breakpoints the brief calls for, and saves a full-page screenshot of each
 * for visual review — see test-results/ after running.
 */
test("loads with no console errors and correct landmarks", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await expect(page).toHaveTitle(/URfolio/);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("main#main")).toBeVisible();
  await expect(page.locator("footer")).toBeVisible();

  // Reduced motion so signature animations settle to their final state
  // immediately, rather than racing the screenshot.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.waitForLoadState("networkidle");

  await page.screenshot({
    path: testInfo.outputPath(`full-page-${testInfo.project.name}.png`),
    fullPage: true,
  });

  expect(errors, `console errors: ${errors.join("\n")}`).toEqual([]);
});

test("shares a preview image", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  await expect(page.locator('meta[name="twitter:image"]')).toHaveCount(1);
});

test("counters keep their decimals", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const rating = page.locator("[data-stat]").last();
  await rating.scrollIntoViewIfNeeded();
  await expect(rating).toContainText("4.9/5");
});

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(`mobile menu opens and closes (motion: ${reducedMotion})`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ reducedMotion });
    await page.goto("/");
    const menu = page.locator("#mobile-menu");
    for (let i = 0; i < 2; i++) {
      await page.getByRole("banner").getByRole("button", { name: "Open menu" }).click();
      await expect(menu).toBeVisible();
      await menu.getByRole("button", { name: "Close menu" }).click();
      await expect(menu).toBeHidden();
    }
  });
}

test("page is uncovered even if scripts never load", async ({ page }) => {
  await page.route("**/*.js*", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("#urfolio-preloader")).toBeHidden({ timeout: 8000 });
});
