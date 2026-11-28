import path from "node:path";
import { expect, type Page, test as setup } from "@playwright/test";

export const AUTH_STATE_PATH = path.join(process.cwd(), ".playwright", "auth.json");

const E2E_OWNER = {
  name: "Playwright E2E Owner",
  email: "playwright-owner@example.test",
  password: "Playwright-E2E-2026!",
} as const;

const SIGN_UP_ENDPOINT = /\/api\/auth\/sign-up\/email(?:\?|$)/;
const SIGN_IN_ENDPOINT = /\/api\/auth\/sign-in\/email(?:\?|$)/;

async function submitCredentials(page: Page, authEndpoint: RegExp) {
  const authenticatedResponse = page.waitForResponse(
    (response) => authEndpoint.test(response.url()) && response.request().method() === "POST",
  );
  await page.getByTestId("auth-submit-btn").click();
  const response = await authenticatedResponse;
  expect(response.ok(), `Better Auth rejected ${response.url()}`).toBe(true);
}

async function signIn(page: Page) {
  const email = page.getByPlaceholder(/name@example\.com/i);
  if (await email.isVisible().catch(() => false)) {
    await email.fill(E2E_OWNER.email);
  }
  await page.getByPlaceholder(/enter your password/i).fill(E2E_OWNER.password);
  await submitCredentials(page, SIGN_IN_ENDPOINT);
}

setup("authenticate browser journeys", async ({ page }) => {
  setup.setTimeout(90_000);

  await page.goto("/login", { waitUntil: "domcontentloaded" });

  const submit = page.getByTestId("auth-submit-btn");
  await expect(submit).toBeVisible({ timeout: 60_000 });

  const label = (await submit.textContent())?.trim() ?? "";
  console.log(`[e2e-auth] initial mode: ${label || "<empty>"}`);

  if (/create workspace/i.test(label)) {
    await page.getByPlaceholder(/name \(optional\)/i).fill(E2E_OWNER.name);
    await page.getByPlaceholder(/^admin@example\.com$/i).fill(E2E_OWNER.email);
    await page.getByPlaceholder(/at least 8 characters/i).fill(E2E_OWNER.password);
    await page.getByPlaceholder(/enter the password again/i).fill(E2E_OWNER.password);
    await submitCredentials(page, SIGN_UP_ENDPOINT);

    // Sign-up ends its own session so the new owner confirms the password at the unlock screen.
    await expect(page.getByText(/account created\. sign in to continue/i)).toBeVisible();
    await signIn(page);
  } else if (/unlock workspace/i.test(label)) {
    await signIn(page);
  } else {
    throw new Error(`Unexpected authentication mode: "${label}"`);
  }

  const sessionCookie = (await page.context().cookies()).find(
    (cookie) => cookie.name === "better-auth.session_token",
  );
  expect(sessionCookie, "Better Auth did not issue a browser session cookie").toBeDefined();

  await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, { timeout: 60_000 });

  await page.context().storageState({ path: AUTH_STATE_PATH });
});
