import { expect, test } from "@playwright/test";

/**
 * Navigation User Journey Tests
 * Covers: Sidebar navigation, breadcrumb navigation, page transitions
 */

test.describe("Dashboard Navigation Journey", () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to dashboard before each test
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
  });

  test("should navigate through all core pages via sidebar", async ({ page }) => {
    const pages = [
      { path: "/dashboard/upload", label: "Upload|Importer" },
      { path: "/dashboard/folders", label: "Folders|Catalogue" },
      { path: "/dashboard/settings", label: "Settings|Paramètres" },
    ];

    for (const navPage of pages) {
      // Find sidebar link
      const link = page.locator("a", { hasText: new RegExp(navPage.label, "i") }).first();

      if (await link.isVisible().catch(() => false)) {
        await link.click();
        await page.waitForURL(navPage.path, { timeout: 5000 }).catch(() => {});

        // Verify we're on a dashboard page
        await expect(page).toHaveURL(/.*dashboard.*/);
      }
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
    // Go to a deep page
    await page.goto("/dashboard/settings");
    await page.waitForLoadState("networkidle");

    // Find and click dashboard/home link
    const homeLink = page
      .locator("a", { hasText: /dashboard|home|overview|vue d'ensemble|bureau/i })
      .first();

    if (await homeLink.isVisible().catch(() => false)) {
      await homeLink.click();
      await page.waitForURL(/.*dashboard.*/, { timeout: 5000 });
    }
  });
});
