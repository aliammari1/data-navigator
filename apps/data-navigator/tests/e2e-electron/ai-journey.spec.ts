// tests/e2e-electron/ai-journey.spec.ts
import { expect, test } from "@playwright/test";
import {
  closeApp,
  gotoRoute,
  launchApp,
  screenshot,
  signUp,
  TEST_EMAIL,
  TEST_PASSWORD,
} from "./_harness";

/**
 * Moudir AI Chat & Analysis Journey:
 * Tests the complete AI interface in the real Electron app:
 *   1. Initial screen: Header, Local AI status, Model badge, Dataset chip
 *   2. Conversation Sidebar: rail navigation, new conversation creation ("Nouveau")
 *   3. AI Prompt Composer: textarea interaction, prompt staging
 *   4. Command-K Search Palette: modal trigger, search input, dismiss
 *   5. Workspace layout & Canvas split: sidebar toggle and responsiveness
 */
test.describe("AI & Moudir feature journey", () => {
  test("complete AI user experience with screenshots", async () => {
    const { app, window } = await launchApp({
      testName: "ai-journey",
    });

    try {
      // ── Step 1: Navigate to Moudir AI screen ────────────────────────────────
      await test.step("navigate to Moudir AI chat screen", async () => {
        await signUp(window, TEST_EMAIL, TEST_PASSWORD);
        await gotoRoute(window, "/dashboard/moudir");

        await expect(window.getByText("Moudir", { exact: true }).first()).toBeVisible({
          timeout: 30_000,
        });
        await expect(window.getByText(/IA locale/i).first()).toBeVisible({ timeout: 30_000 });

        await screenshot(window, "ai-01-moudir-initial-screen");
      });

      // ── Step 2: Conversation sidebar & new conversation creation ───────────
      await test.step("interact with conversation sidebar", async () => {
        const newChatButton = window.getByRole("button", { name: /Nouveau/i });
        await expect(newChatButton).toBeVisible();
        await newChatButton.click();

        await screenshot(window, "ai-02-conversation-sidebar-active");
      });

      // ── Step 3: Prompt Composer interaction & submission ──────────────────
      await test.step("type natural language prompt in AI composer and submit", async () => {
        const composer = window.getByPlaceholder(/Posez une question/i);
        await expect(composer).toBeVisible();

        const testPrompt =
          "Analyse les transactions par canal de paiement et identifie les anomalies récentes.";
        await composer.fill(testPrompt);
        await expect(composer).toHaveValue(testPrompt);

        await screenshot(window, "ai-03-composer-with-prompt");

        // Submit the prompt and assert message appears in transcript
        const submitBtn = window.getByRole("button", { name: /Envoyer/i });
        if (await submitBtn.isVisible().catch(() => false)) {
          await submitBtn.click();
          await expect(window.locator("body")).toContainText(
            /Analyse les transactions par canal/i,
            {
              timeout: 10_000,
            },
          );
        }
      });

      // ── Step 4: Search Palette (⌘K) ─────────────────────────────────────────
      await test.step("open and inspect conversation search palette", async () => {
        const searchButton = window.getByRole("button", {
          name: /Rechercher dans les conversations/i,
        });

        if (await searchButton.isVisible()) {
          await searchButton.click();

          const paletteDialog = window.getByRole("dialog");
          await expect(paletteDialog).toBeVisible();
          await screenshot(window, "ai-04-chat-search-palette");

          await window.keyboard.press("Escape");
          await expect(paletteDialog).toBeHidden();
        }
      });

      // ── Step 5: Sidebar Collapse & Expand (Focus mode) ──────────────────────
      await test.step("toggle sidebar into focus mode", async () => {
        // Dismiss any modal dialog (e.g., "Modèle local requis" or search palette)
        await window.keyboard.press("Escape");
        await window.waitForTimeout(300);

        const toggleButton = window.getByRole("button", {
          name: /Masquer les conversations|Afficher les conversations/i,
        });

        if (await toggleButton.isVisible().catch(() => false)) {
          // Collapse
          await toggleButton.click();
          await screenshot(window, "ai-05-sidebar-collapsed-focus-mode");

          // Restore if visible
          const restoreButton = window.getByRole("button", {
            name: /Afficher les conversations|Masquer les conversations/i,
          });
          if (await restoreButton.isVisible().catch(() => false)) {
            await restoreButton.click();
          }
        }
      });

      // ── Step 6: Full workspace view with clean canvas ──────────────────────
      await test.step("capture full AI workbench layout", async () => {
        await screenshot(window, "ai-06-full-ai-workbench");
      });
    } finally {
      await closeApp(app);
    }
  });
});
