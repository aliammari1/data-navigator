# Slice Evidence: Composition C (mascot, LAN chrome, settings)

Relocation is not ownership: the reusable implementation moved into packages; the app keeps only host bindings.

## Moved

| From (`apps/data-navigator/src/composition/…`) | To | Lines |
| --- | --- | --- |
| `shell/companion/moudir-mascot.tsx`, `-awareness.ts`, `-context.ts`, `-drop.ts` | `packages/desktop/src/companion/` (exported via `@dn/desktop/ui`), host port `mascot-host.tsx` (`MascotHost`, `MascotHostProvider`) | 1738+301+360+158 → 1687+293+360+161 (+84 port) |
| `shell/components/lan-control-center.tsx` | `packages/collaboration/src/ui/components/LanControlCenter.tsx` (`LanControlCenterHost` prop) | 836 → 899 |
| `shell/components/lan-access-gate.tsx` | `packages/collaboration/src/ui/components/LanAccessGate.tsx` | 495 → 514 |
| `settings/SettingsScreen.tsx` + 13 `settings/panels/*` | `packages/settings/src/screens/**` (`SettingsScreen` via `@dn/settings/ui`; panels via new `@dn/settings/panels` entry), host port `host.tsx` (`SettingsHost`, `SettingsHostProvider`) | 2475 → 2543 (+190 port) |
| `SettingsStore` type declarations in `core/stores/settings-store.ts` | `packages/settings/src/state.ts` (`SettingsState`); store re-exports the same type names | 97 |

Host bindings added: `adapters/desktop/mascot.tsx` (130), `adapters/collab/lan-chrome.tsx` (51), `adapters/settings/settings-screen.tsx` (143). Mascot hosts inject router/theme, data store, telecom period label, access-filtered destinations, import-path check and the assistant chat store plus glance card. Settings hosts inject the settings store, router/Link, desktop window services, auth session/IPC, runtime mode and `OnlineModeGate`, notification permission/`notify`, acoustic sound engine, storage backup/stats, AI model picker and `ModelDownloadPanel`, Pyodide and remote settings bridge, update bridge, branding, shortcuts. Importers were rewritten (`dashboard-client-shell`, `collab-shell-bar`, `app-registry`, settings page) and tests retargeted (`moudir-mascot-{awareness,context,drop}`, `acoustic-themes`, `connection-panel`, `app-registry`).

Persisted keys, store identity and hydration precedence are untouched: the settings store, collab hub store, data store and chat store remain app singletons; packages only read them through the ports.

## Retained app-local (reason)

- `composition/shell/components/live-cursors.tsx` (27): already a thin binding of `@dn/collaboration/ui` `LiveCursors` to the LAN transport adapter.
- `composition/shell/components/collab-shell-bar.tsx` (89): shell chrome glue combining the app `useLanStatus` hook with the bound LAN control center; not reusable outside this layout.
- `composition/shell/components/dashboard-client-shell.tsx` (95), `workspace-reveal-controller.tsx` (98): route/layout glue wiring providers and route-reveal behavior (not extracted in this slice).

## Package manifests (lead: run `pnpm install`)

`packages/settings/package.json` gained `@tanstack/react-form` 1.33.0, `motion` 12.42.2, `sonner` 2.0.7 (same versions as the app), `zustand` devDependency 5.0.14 (peer `^5.0.0` was declared), the `./panels` export, and `src/panels.ts` in `tsdown.config.ts`. Lockfile not updated by this worker; builds resolved via existing hoisting.

## Verification

| Check | Result |
| --- | --- |
| build `@dn/collaboration`, `@dn/desktop`, `@dn/settings` | pass |
| package tests: collaboration 113, settings 27, desktop 6 | pass |
| app vitest: `tests/features/{settings,collaboration,dashboard-shell}`, `tests/platform/lan`, `app-registry` | 547 pass, 2 fail (`app-registry.test.tsx` name-branch loader; `@/adapters/desktop/desktop-apps` mock lacks `FileExplorerScreen`: another worker's in-flight area) |
| `typecheck:app` | zero errors in my files; remaining errors are other workers' (`data-explorer-screen`, `widgets-layer`, `app-registry`, `FileRouteScreen`) |
| `check:architecture` | pass (24 advisory warnings, mine: adapters importing `nav-config`, `model-download-panel`, `online-mode-gate`, `shortcuts`) |
| `check:deps:packages` | 1 error `no-circular-in-packages`: `packages/desktop/src/chrome-host.tsx` ↔ `command/commands.ts` (command-palette worker's files, not mine) |
| `biome check --write` on changed files | no errors (pre-existing warnings in untouched settings components) |

## Remaining gaps

- `collab-shell-bar`, `dashboard-client-shell`, `workspace-reveal-controller` still app-local (see above).
- `hardware-model-fit-card` moved with the AI panel but has no consumer-visible host need; no dedicated test added.
- No new tests for `LanControlCenter`/`LanAccessGate` (behavior covered only by type/build); no e2e run.
