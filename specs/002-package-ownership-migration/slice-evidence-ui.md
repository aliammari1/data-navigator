# Slice evidence: @dn/ui primitives

## Moved (pure primitives, 59 files incl. existing button)
accordion alert-dialog alert animated-grid-pattern aspect-ratio attachment avatar badge breadcrumb bubble button-group button calendar card carousel chart checkbox collapsible command context-menu dialog direction drawer dropdown-menu empty field file-upload hover-card input-group input-otp input item kbd label marker menubar message native-select navigation-menu pagination popover progress radio-group resizable scroll-area select separator sheet skeleton slider sonner spinner switch table tabs textarea toggle-group toggle tooltip 

Each is now `packages/ui/src/<name>.tsx`, exported as `@dn/ui/<name>` (wildcard subpath export `./*` in package.json, tsdown entry `src/*.{ts,tsx}`) and re-exported from `@dn/ui`. The app file is a forwarding shim (`export * from "@dn/ui/<name>"`, with `"use client"` kept where the source had it). Sibling imports (`@/components/ui/x`, `@/shared/utils`) became `./x` and `./utils`.

## Retained in the app
- `sidebar.tsx`: imports `@/hooks/use-mobile` (app hook).
- `combobox.tsx`, `message-scroller.tsx`, `questionnaire.tsx`: import `@base-ui/react` and `@shadcn/react/*`, which are not installed anywhere (these already fail typecheck in the app at HEAD). Moving them would break the `@dn/ui` typecheck and build, and the task allows no new packages.
- `code-block.tsx`, `trace.tsx`: untracked app files, not in HEAD, owned by other work; untouched.

## Dependencies
Added to `packages/ui` dependencies, same versions as the app: cmdk, embla-carousel-react, input-otp, lucide-react, motion, next-themes, react-day-picker, react-dropzone, react-resizable-panels, recharts, sonner, vaul. They stay in the app too because other app code and the retained files still use them. `pnpm install --offline` ran once.

## Working-tree note
The app `components/ui/*.tsx` files at the start of this task were uncommitted shadcn regenerations (61 modified files). They imported `cn` from the stray `cn` npm package and used a different style. I used the HEAD versions as the source of truth and overwrote the working copies with shims. A backup of the previous working copies is in the session scratchpad (`.../scratchpad/ui-backup`). The `"cn": "^0.5.2"` entry in apps/data-navigator/package.json is uncommitted and was not touched; nothing in the moved code needs it now.

## Validation
- `pnpm --filter @dn/ui run build`: pass.
- `pnpm --filter @dn/ui run typecheck`: pass.
- `pnpm --filter @dn/ui run test`: 2 files, 4 tests pass.
- `"use client"` is the first line of both `dist/<name>.js` and `dist/<name>.cjs` for every moved module whose source has it (script check, 0 missing), and of `dist/index.js`.
- `pnpm run typecheck:app`: 2 errors, none in components/ui or @dn/ui: `moudir-chat/canvas-file-tree.tsx(164)` and `features/desktop/store/desktop-store.ts(1287)` (other workers' in-progress files; pre-existing relative to this slice).
- `vitest run tests/a11y/dialog-form.a11y.test.tsx` (renders dialog) and `tests/components` (1 file, 6 tests): pass.
- `pnpm run check:architecture`: fails on core to platform import and retired `@/lib/highlighter` in `use-highlighted-code.ts`; neither touches packages/ui.
- `pnpm run check:deps:packages`: 10 errors, all circulars in packages/telecom and packages/ai-assistant; none in packages/ui.

## Risks
- `./*` wildcard export means every `dist/*` file is importable; fine for a private package.
- `next.config.ts` already lists `@dn/ui` in transpilePackages and globals.css already has the `@source`; neither edited.
- The app resolves `@dn/ui` through built dist, so `pnpm --filter @dn/ui run build` must run before app tests/typecheck on a fresh checkout (turbo handles this).
