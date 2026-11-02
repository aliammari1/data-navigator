// tests/e2e-electron/auth-journey.spec.ts
import { expect, test } from "@playwright/test";
import {
  closeApp,
  gotoRoute,
  launchApp,
  SHARED_PROFILE_DIR,
  screenshot,
  signUp,
  TEST_EMAIL,
  TEST_PASSWORD,
} from "./_harness";

test.describe("Authentication & Security Lifecycle", () => {
  test("exercises signup, lock, unlock, and signout deterministically", async () => {
    test.setTimeout(240_000);

    const { app, window } = await launchApp({
      testName: "auth-security-lifecycle",
      userDataDir: SHARED_PROFILE_DIR,
    });

    try {
      // ── Step 1: Initial Admin Setup / Authentication ───────────────────────
      await test.step("authenticate into application", async () => {
        await signUp(window, TEST_EMAIL, TEST_PASSWORD);
        await expect(window).toHaveURL(/\/dashboard/, { timeout: 30_000 });
        await screenshot(window, "auth-01-dashboard");
      });

      // ── Step 2: Lock Workspace via Global Shortcut ─────────────────────────
      await test.step("lock workspace with global shortcut", async () => {
        await window.evaluate(async () => {
          if ((window as any).dataNavigator?.auth?.lock) {
            await (window as any).dataNavigator.auth.lock();
          }
        });
        await window.bringToFront();
        await window.keyboard.press("ControlOrMeta+l");

        await expect(window).toHaveURL(/\/login\?reason=locked/, { timeout: 15_000 });
        await expect(
          window.getByText(/enter your password to unlock this workspace/i),
        ).toBeVisible();

        await screenshot(window, "auth-02-locked");
      });

      // ── Step 3: Unlock Workspace with Master Password ───────────────────────
      await test.step("unlock workspace with master password", async () => {
        const passwordInput = window.getByPlaceholder(/enter.*password/i);
        const submitBtn = window.getByTestId("auth-submit-btn");

        // Verify invalid password error state
        await passwordInput.fill("WrongPassword999!");
        await submitBtn.click();
        await expect(window.getByTestId("auth-error-message")).toBeVisible({ timeout: 10_000 });

        // Submit correct master password
        await passwordInput.fill(TEST_PASSWORD);
        await submitBtn.click();

        await expect(window).toHaveURL(/\/dashboard/, { timeout: 20_000 });
        await screenshot(window, "auth-03-unlocked");
      });

      // ── Step 4: Sign Out via Account Panel ─────────────────────────────────
      await test.step("sign out terminates session", async () => {
        await gotoRoute(window, "/dashboard/settings?tab=account");

        const signOutBtn = window.getByTestId("account-signout-btn");
        await expect(signOutBtn).toBeVisible({ timeout: 15_000 });
        await signOutBtn.click();

        await expect(window).toHaveURL(/\/login/, { timeout: 15_000 });
        await screenshot(window, "auth-04-logged-out");
      });
    } finally {
      await closeApp(app);
    }
  });
});
