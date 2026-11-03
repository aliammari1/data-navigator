import { expect, test } from "@playwright/test";

/**
 * Settings User Journey Tests
 * Covers: Settings page access, theme changes, appearance customization
 */

test.describe("Settings Configuration Journey", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dashboard/settings");
    await page.waitForLoadState("networkidle");
  });

  test("should display settings page with sections", async ({ page }) => {
    // Verify settings page loads
    await expect(page.locator("body")).toBeVisible();
    await expect(page).toHaveURL(/.*settings.*/);

    // Look for common settings sections
    const settingsText = page.locator("text=/theme|appearance|notification|data|performance/i");
    const count = await settingsText.count();
    expect(count).toBeGreaterThan(0);
  });

  test("should allow toggling settings switches", async ({ page }) => {
    const toggles = page.locator('[role="switch"]');
    await expect(toggles.first()).toBeVisible({ timeout: 15_000 });

    const firstToggle = toggles.first();
    const initialState = await firstToggle.getAttribute("aria-checked");
    const expectedState = initialState === "true" ? "false" : "true";

    await firstToggle.click();
    await expect(firstToggle).toHaveAttribute("aria-checked", expectedState, { timeout: 5000 });
  });

  test("should navigate to settings from dashboard", async ({ page }) => {
    // Navigate from dashboard overview where sidebar chrome is rendered
    await page.goto("/dashboard/telecom-report/overview");
    await page.waitForLoadState("networkidle");

    const settingsLink = page
      .locator('#app-sidebar a[href*="settings"], a[href*="settings"]')
      .first();
    await expect(settingsLink).toBeVisible({ timeout: 15_000 });
    await settingsLink.click();
    await expect(page).toHaveURL(/.*settings.*/);
  });

  test("should persist settings after page reload", async ({ page }) => {
    const toggle = page.locator('[role="switch"]').first();
    await expect(toggle).toBeVisible({ timeout: 15_000 });

    const initialState = await toggle.getAttribute("aria-checked");
    const toggledState = initialState === "true" ? "false" : "true";

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", toggledState, { timeout: 5000 });

    // Reload page
    await page.reload();
    await page.waitForLoadState("networkidle");

    // Verify toggle state persisted
    const afterToggle = page.locator('[role="switch"]').first();
    await expect(afterToggle).toHaveAttribute("aria-checked", toggledState, { timeout: 5000 });
  });
});
