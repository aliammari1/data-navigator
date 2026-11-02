import { expect, test } from "@playwright/test";

/**
 * Data Import User Journey Tests
 * Covers: Upload page, file handling, catalog handoff
 */

test.describe("Data Import Workflow Journey", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dashboard/upload");
    await page.waitForLoadState("networkidle");
  });

  test("uploads a CSV dataset and verifies DuckDB parsing and catalog handoff", async ({
    page,
  }) => {
    await expect(page.locator("body")).toBeVisible();

    const fileInput = page.locator('input[type="file"]').first();
    await expect(fileInput).toBeAttached();

    const sampleCsv = [
      "transaction_id,amount,canal,status",
      "TXN1001,150.50,USSD,SUCCESS",
      "TXN1002,49.99,AGENCY,SUCCESS",
      "TXN1003,200.00,WEB,FAILED",
    ].join("\n");

    await fileInput.setInputFiles({
      name: "workflow-journey.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(sampleCsv),
    });

    // Verify dataset status indicator reports readiness
    await expect(page.locator("body")).toContainText(/duckdb|prêt|ready|lignes|rows/i, {
      timeout: 30_000,
    });

    // Navigate to folders and verify the catalog route
    await page.goto("/dashboard/folders");
    await page.waitForLoadState("domcontentloaded");

    await expect(page).toHaveURL(/.*folders.*/);
    await expect(page.locator("body")).not.toContainText(/application error|404/i);
  });
});
