import { expect, test } from "@playwright/test";

/**
 * Navigation User Journey Tests
 * Covers: Sidebar navigation, breadcrumb navigation, page transitions
 */

test.describe("Dashboard Navigation Journey", () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to overview before each test to ensure chrome/sidebar is mounted
    await page.goto("/dashboard/telecom-report/overview");
    await page.waitForLoadState("networkidle");
  });

  test("should navigate through all core pages via sidebar", async ({ page }) => {
    test.setTimeout(60_000);
    const pages = [
      { path: "/dashboard/folders", label: "Folders|Catalogue" },
      { path: "/dashboard/settings", label: "Settings|Paramètres" },
      { path: "/dashboard/telecom-report/overview", label: "Vue d'ensemble|Overview|Dashboard" },
      { path: "/dashboard/upload", label: "Upload|Importer" },
    ];

    for (const navPage of pages) {
      const link = page.locator(`#app-sidebar a[href="${navPage.path}"]`).first();
      await expect(link).toBeVisible({ timeout: 15_000 });
      await link.click();
      await expect(page).toHaveURL(new RegExp(navPage.path.replace(/\//g, "\\/")), {
        timeout: 15_000,
      });
    }
  });

  test("should navigate to collaborative workspace", async ({ page }) => {
    await page.goto("/dashboard/collaborative");
    await page.waitForLoadState("networkidle");

    await expect(page.locator("body")).toBeVisible();
  });

  test("should navigate to telecom report section", async ({ page }) => {
    await page.goto("/dashboard/telecom-report/overview");
    await page.waitForLoadState("domcontentloaded");
    await expect(page).toHaveURL(/.*telecom-report\/overview.*/);
  });

  test("should navigate back to home from any page", async ({ page }) => {
    await page.goto("/dashboard/settings");
    await page.waitForLoadState("networkidle");

    const homeLink = page
      .locator("a", { hasText: /dashboard|home|overview|vue d'ensemble|bureau/i })
      .first();

    await expect(homeLink).toBeVisible({ timeout: 10_000 });
    await homeLink.click();
    await expect(page).toHaveURL(/\/dashboard(?:\/telecom-report\/overview|\/upload)?\/?$/);
  });
});
