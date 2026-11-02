import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Authentication", () => {
  test("should display the current local authentication screen", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveTitle(/sign in|connexion/i);

    const submit = page.getByTestId("auth-submit-btn");
    await expect(submit).toBeVisible({ timeout: 30_000 });
    await expect(submit).toHaveText(/unlock workspace|create workspace/i);
  });

  test("should protect the dashboard when no session cookie is present", async ({ page }) => {
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/login\?reason=expired/, { timeout: 15_000 });
  });

  test("should reject invalid login attempts and remain on login screen", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    const submit = page.getByTestId("auth-submit-btn");
    await expect(submit).toBeVisible({ timeout: 30_000 });

    const isSetupMode = await page
      .locator("#setup-password")
      .isVisible()
      .catch(() => false);
    if (isSetupMode) {
      // In setup mode: try submitting mismatched passwords
      await page.locator("#setup-email").fill("admin@example.com");
      await page.locator("#setup-password").fill("SuperSecret123!");
      await page.locator("#setup-confirm-password").fill("MismatchPassword999!");
      // Button should be disabled or submitting should show error
      const isSubmitDisabled = await submit.isDisabled();
      if (!isSubmitDisabled) {
        await submit.click();
        const errorMsg = page.getByTestId("auth-error-message");
        await expect(errorMsg).toBeVisible({ timeout: 5_000 });
        await expect(errorMsg).toHaveText(/do not match/i);
      } else {
        expect(isSubmitDisabled).toBe(true);
      }
    } else {
      // In lock mode: try submitting wrong password
      const emailInput = page.locator("#login-email");
      if (await emailInput.isVisible().catch(() => false)) {
        await emailInput.fill("admin@example.com");
      }
      await page.locator("#login-password").fill("WrongPassword123!");
      await submit.click();
      const errorMsg = page.getByTestId("auth-error-message");
      await expect(errorMsg).toBeVisible({ timeout: 10_000 });
    }

    // Must NOT navigate to dashboard
    await expect(page).not.toHaveURL(/\/dashboard/);
  });
});
