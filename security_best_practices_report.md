# Security Best Practices Report — Data Navigator

**Date:** 2026-10-23  
**Scope:** Next.js App Router, React/TypeScript renderer, Electron main/preload, LAN collaboration hub, DuckDB/SQL paths.  
**References used:** `javascript-typescript-nextjs-web-server-security.md`, `javascript-general-web-frontend-security.md`, `javascript-typescript-react-web-frontend-security.md` (spot checks), in-repo `scripts/security-audit.mjs`, `electron/security.ts`.

## Executive summary

The codebase shows deliberate security investment: Electron hardening (context isolation, loopback IPC origin checks, CSP), SQL guardrails, LAN IP approval for guest paths, and an automated audit script (37/37 checks passed in this run). Remaining risk clusters around **LAN guest hosting** (by design exposed on the local network), **invite/signing secrets in the browser**, and **HTML sinks** where content is not strictly sanitized. No evidence of committed production secrets was found by the repo scanner.

---

## Critical

### SEC-001 — Predictable host signing secret fallback

| Field | Value |
| --- | --- |
| Rule ID | NEXT-AUTH-SECRET / FE-SECRET-EXPOSURE |
| Severity | **Critical** (if fallback path is reachable in production builds) |
| Location | `src/platform/lan/lan-common.ts` — `HOST_SECRET_FALLBACK`, `getOrCreateHostSecretSync()` (~lines 216–247) |
| Evidence | `HOST_SECRET_FALLBACK = "data-navigator-dev-secret-do-not-use-in-prod"` used when `generateRandomSecret()` throws. |
| Impact | Forged guest invite/session JWTs if an attacker knows the static fallback and your app used that path at runtime. |
| Fix | Never use a compile-time fallback in production; fail closed (disable guest invites) if secret generation fails. Require `DATA_NAVIGATOR_HOST_SECRET` or Electron main-provided secret in packaged builds. |
| Mitigation | Document mandatory env for web/LAN deployments; CI assert secret is set for release artifacts. |
| False positive | Electron path may always supply `getHostSecret()` from main; verify packaged app never hits fallback. |

---

## High

### SEC-002 — Host secret fetchable from renderer (`/api/guest/secret`)

| Field | Value |
| --- | --- |
| Rule ID | NEXT-AUTHZ-01 |
| Severity | **High** |
| Location | `src/platform/lan/lan-common.ts` — `getHostSecretAsync()` (~lines 285–297) |
| Evidence | Browser renderer calls `fetch("/api/guest/secret", { cache: "no-store" })` and caches `data.secret`. |
| Impact | If the route returns the signing secret to unauthenticated callers on a reachable Next server, anyone on the network could mint invite tokens. |
| Fix | Route must be loopback-only or host-authenticated; prefer IPC-only secret in Electron and remove public HTTP secret endpoint for LAN-facing binds. |
| Mitigation | Bind dashboard to localhost unless explicitly hosting guests; enforce `approved-lan-ips` and auth on all guest APIs. |
| False positive | Route implementation not fully audited here (App Router files may be restricted in tooling); **verify handler auth at runtime**. |

### SEC-003 — LAN hub listens on all interfaces

| Field | Value |
| --- | --- |
| Rule ID | SSRF-NET-EXPOSURE |
| Severity | **High** (context-dependent) |
| Location | `electron/collab-hub-service.ts` (~line 388 `host: "0.0.0.0"`), `scripts/lan-server.mjs` |
| Evidence | Collaboration HTTP/WebSocket sidecar advertises on `0.0.0.0`. |
| Impact | On untrusted networks (coffee shop Wi‑Fi), other users can probe `/lan/status`, attempt guest join, or file upload endpoints if pairing weak. |
| Fix | Default bind to LAN IP or loopback + explicit opt-in “expose on network”; firewall documentation for operators. |
| Mitigation | Strong pairing codes, host approval (`JoinRequestDialog`), `approved-lan-ips.ts` proxy gating. |
| False positive | Intended for single-install + browser guests on trusted office LAN. |

### SEC-004 — Pairing codes and LAN settings in `localStorage`

| Field | Value |
| --- | --- |
| Rule ID | FE-STORAGE-01 |
| Severity | **High** (after XSS) |
| Location | `src/platform/lan/lan-collab.ts` — `readLANSettings` / `saveLANSettings` (~lines 302–334) |
| Evidence | `pairingCode`, WebSocket URL, peer id stored in `localStorage`. |
| Impact | Any XSS in the app exfiltrates LAN credentials; guest session hijack on shared machine. |
| Fix | Prefer sessionStorage for pairing; httpOnly cookies for server-mediated guest flows; shorten code lifetime. |
| Mitigation | Strict CSP in Electron renderer; audit all `dangerouslySetInnerHTML` sinks (SEC-005). |

---

## Medium

### SEC-005 — DOM XSS sinks (`dangerouslySetInnerHTML` / `innerHTML`)

| Field | Value |
| --- | --- |
| Rule ID | FE-XSS-01 |
| Severity | **Medium** |
| Location | `src/features/desktop/components/snapshot-artifact.tsx` (~152); `src/features/desktop/screens/PowerPointEditingWorkspace.tsx` (~973); `src/features/desktop/lib/powerpoint-exporter.ts` (~321–332); `src/components/ui/chart.tsx` (~88) |
| Evidence | HTML injection for snapshots, slides, chart theming. |
| Impact | If attacker-controlled HTML enters snapshots or AI-generated slide markup, script execution in renderer. |
| Fix | Sanitize with a maintained library (DOMPurify) at boundary; or iframe `sandbox` for previews. |
| Mitigation | `word-diff.tsx` escapes HTML before injection (~lines 13–27) — good pattern to replicate. |

### SEC-006 — Next.js global headers without CSP

| Field | Value |
| --- | --- |
| Rule ID | NEXT-HEADERS-01 |
| Severity | **Medium** |
| Location | `next.config.ts` `headers()` (~lines 47–68) |
| Evidence | Sets `X-Content-Type-Options`, `X-Frame-Options`, etc.; no `Content-Security-Policy` for standalone Next HTTP. |
| Impact | Browser-only access to `http://LAN:3000` relies on weaker defaults than Electron-injected CSP. |
| Fix | Align `next.config.ts` CSP with `electron/security.ts` policy where feasible; document that Electron is the hardened path. |
| False positive | Production may be Electron-only; verify deployment model. |

### SEC-007 — Unauthenticated LAN discovery endpoint

| Field | Value |
| --- | --- |
| Rule ID | API-AUTHZ-01 |
| Severity | **Medium** |
| Location | `electron/collab-hub-service.ts` — `/lan/status`, `/lan/discover` (~903–905) |
| Evidence | `sendJson` status without pairing for discovery. |
| Impact | Reconnaissance on LAN (room name, hub presence). |
| Fix | Acceptable for discovery UX; rate-limit and omit sensitive fields in public status payload. |

### SEC-008 — Dev `allowedDevOrigins` includes all interface IPs

| Field | Value |
| --- | --- |
| Rule ID | NEXT-DEV-01 |
| Severity | **Medium** (dev only) |
| Location | `next.config.ts` `getLocalIPs()` / `allowedDevOrigins` (~lines 4–21) |
| Evidence | All local NIC addresses allowed for dev HMR/host header checks. |
| Impact | Dev server bound to `0.0.0.0` is reachable on LAN without extra origin config. |
| Fix | Document; never use `next dev` on untrusted networks; use `127.0.0.1` bind for sensitive data. |

---

## Low

### SEC-009 — Guest API routes depend on LAN approval file

| Field | Value |
| --- | --- |
| Severity | **Low** |
| Location | `src/server/approved-lan-ips.ts` `mayRequestLanPath` (~52–69) |
| Evidence | Guest join/waiting allowed before IP approval; approve/deny APIs blocked until approved. |
| Impact | Model is coherent for staged guest access; ensure proxy layer always applies `mayRequestLanPath`. |

### SEC-010 — Incremental IDs in guest memory store

| Field | Value |
| --- | --- |
| Severity | **Low** |
| Location | `electron/collab-hub-service.ts` guest status by `id` query param (~878–880) |
| Impact | Guessable guest request IDs on LAN; prefer opaque UUIDs for pending guests. |

---

## Strengths (no action required)

- **Electron:** `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true` (`electron/main.ts` ~1857–1864).
- **Filesystem IPC:** Path canonicalization and symlink rejection (`electron/security.ts`).
- **SQL:** `sanitizeSql`, filter guardrails, read-only AST checks (verified by `scripts/security-audit.mjs`).
- **Defaults:** Runtime mode offline (`src/platform/runtime-mode.ts`); collaboration opt-in.
- **Repo scan:** No hardcoded cloud keys in automated scan (this run).

---

## Recommended fix order

1. SEC-001 — Remove production use of `HOST_SECRET_FALLBACK`; fail closed.
2. SEC-002 — Audit and lock down `/api/guest/secret` (or remove from browser path).
3. SEC-004 + SEC-005 — Reduce XSS blast radius on LAN secrets and HTML sinks.
4. SEC-003 + SEC-006 — Document network bind and CSP for operators running browser guests.

---

## Verification performed

- `node scripts/security-audit.mjs` — **37/37 passed**, 0 violations (2026-10-23).
- Manual review of LAN collab, Next headers, Electron security module, and frontend HTML sinks.
