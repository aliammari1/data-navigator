# Scoped WCAG 2.2 Evaluation — Data Navigator

Source: WCAG 2.2 Recommendation, https://www.w3.org/TR/WCAG22/ (+ Understanding docs).
No claim of WCAG AA conformance — that requires full manual audit. Automated and manual
evidence are separated below.

## A. Automated (executed 2026-10-08, all passing)

| Check | Method | Evidence | Result |
|---|---|---|---|
| axe core rules on `StatusStep` component | vitest-axe (jsdom): `tests/features/data-import/helpers.test.tsx` | 10 tests pass, `toHaveNoViolations()` | PASS |
| axe on Radix dialog + labelled pairing-code input + button | NEW vitest-axe spec `tests/a11y/dialog-form.a11y.test.tsx` | 1 test passes: dialog role present, label association, no violations | PASS |
| RTL prose directionality | FIX 2026-10-08: `dir="auto"` on Moudir prose paragraphs (`message-content.tsx`); regression spec `tests/a11y/message-content-dir.test.tsx` (2 tests pass) | Arabic renders RTL per first-strong-character rule; French/English layout unchanged | FIXED |
| Dialog focus behavior primitives | Code inspection: `src/components/ui/dialog.tsx` uses Radix Dialog (focus trap, Escape, labelledby/describedby wiring) | Static | PASS (primitive-level; app-level walkthrough not tested) |

axe in jsdom does NOT evaluate color contrast, target size, or focus visibility — those are
manual checks below.

## B. Static review (code inspection 2026-10-08)

| Criterion | Finding | Verdict |
|---|---|---|
| 3.1.1 Language of Page | Root `<html lang="fr">` (`src/app/layout.tsx:78`); UI ships EN/FR/AR sessions | PARTIAL — wrong default for non-French sessions |
| 3.1.2 Language of Parts | No `lang="ar"` / `dir="rtl"` on Arabic Moudir passages found in `src/`; 2026-10-08 fix adds `dir="auto"` (directionality) but NOT `lang` markup (needs script-detection logic) | GAP (partially fixed: direction only) |
| 2.4.7 Focus Visible | Interactive elements keep Tailwind `outline-ring/50` + Radix focus styles; the single `outline: none` rule is scoped to the non-interactive `.dn-window` container | OK at primitive level; full keyboard walkthrough NOT TESTED |
| 3.3.2 Labels or Instructions | Pairing-code input pattern verified labelled in new spec | PASS (sampled) |

## C. Manual / interactive — NOT TESTED

No Playwright browsers installed in this environment (only ffmpeg artifact cached) and no
display server, so the following were NOT executed: keyboard-only walkthrough, screen-reader
pass, contrast measurement (1.4.3), target-size measurement (2.5.8), focus-obscured check
(2.4.11), RTL visual rendering, error-announcement behavior (3.3.1/4.1.3 live regions).
The existing `@axe-core/playwright` storybook spec exists but could not run here.
