# Scoped OWASP ASVS 5.0 Verification Matrix — Data Navigator

Source: OWASP ASVS tag `v5.0.0_release` (5.0/en chapters V1, V2, V5–V8, V12 fetched
2026-10-08). IDs cited as v5.0.0-X.Y.Z per the ASVS referencing guide.
Scope: requirements applicable to a single-user offline Electron desktop app with an
opt-in LAN collaboration hub. This is a SELECTED-SUBSET verification — NOT a claim of
full ASVS compliance or certification.

| ASVS ID (v5.0.0) | Security property | Data Navigator component | Verification method | Observed evidence (2026-10-08) | Verdict | Residual risk |
|---|---|---|---|---|---|---|
| 1.2.4 (L1) | DB queries use parameterized queries / protection from SQL injection | Renderer SQL path: `assertReadOnlySql` textual guard + sandboxed read connections | 151 unit tests pass (`tests/security`, pairing suites); `evals/injection-safety.eval.ts` | Read-only verb allowlist, file-function and multi-statement rejection; engine-level directory sandbox | PASS | Resource-heavy read-only queries (bounded by thread/memory clamps) |
| 2.2.1 (L1) | Input validated against allowlist/structure | IPC validation pipeline (Zod per-channel schemas, length caps) | Same test run | Invalid origins, oversized payloads rejected | PASS | None beyond documented caps |
| 2.2.2 (L1) | Validation enforced at trusted service layer | Electron main process (renderer treated as untrusted) | Architecture + `electron-security.test.ts` (50 tests) | Preload bridge, origin guard, `withTrustedSender` | PASS | Same-machine UID peer on loopback (documented) |
| 5.3.2 (L1) | File operations use trusted paths; path traversal/LFI protection | Filesystem allowlist + canonical `path.resolve` | Path-traversal tests in security suite | Outside-allowlist paths rejected; native dialogs grant paths | PASS | User-selected paths explicitly granted by OS dialog |
| 6.5.3 (L2) | Lookup secrets from CSPRNG | `generatePairingCode()` (`node:crypto randomInt`) | Code inspection + `collab-pairing.test.ts` | Rejection-sampled uniform 6-digit codes | PASS | — |
| 6.5.4 (L2) | Lookup secrets ≥ 20 bits entropy | 6-digit room pairing code (persists for hub session; no rotation, no attempt throttling — verified 2026-10-08) | Calculation: log2(900000) ≈ 19.78 bits | Just below the 20-bit bar | FAIL (narrow) | Online guessing needs LAN presence during an active session and is audit-logged; mitigated by CSPRNG, constant-time compare, LAN-local scope. Minimal fix (longer code and/or attempt lockout) proposed, awaiting authorization |
| 6.5.1 (L2) | Lookup secrets single-use | Room pairing code reusable for multi-peer joins (UC-06 A1 requires reuse); pending guest invites expire after 5 min | Code inspection (`collab-pairing.ts` role derivation, `collab-hub-service.ts` 5-min `PENDING_TTL_MS`) | No single-use invalidation; reuse is INTENDED behavior for the shared ceremony code | FAIL (strict letter) | Single-use would break legitimate multi-peer joins; per-guest single-use tokens are the future-work alternative if pursued |
| 6.5.5 (L2) | Defined code lifetime (≤10 min for OOB) | Guest/pending codes expire after 5 min | Code inspection | `expiresAt` enforced; `expired` rejection path | PASS | — |
| 8.2.1 (L1) | Function-level access restricted to explicit permissions | Server-enforced role demotion (hub clamps viewer/reviewer to read-only) | Pairing + LAN security tests | Client role claims ignored; transport `readOnly` enforced | PASS | Plaintext LAN capture without mutual TLS (segmented-subnet assumption) |
| 8.3.1 (L1) | Authorization at trusted service layer, not client-side | Hocuspocus hub `connectionConfig.readOnly` | Same as above | Malicious renderer/hub-client cannot self-elevate | PASS | Same as above |
| 1.2.10 (L3) | CSV/formula injection escaping | `escapeCsvCell` (RFC 4180 quoting only) | Code inspection (`data-exporter.ts`) | No `=,+,-,@` leading-char single-quote prefix | FAIL | Low: exports contain the analyst's own computed aggregates; spreadsheet-import warning is future work |
| V7 session mgmt | Session lifecycle | — (no user sessions; single-user desktop) | — | NOT APPLICABLE | NOT TESTED | — |
| V12 TLS | Transport encryption | Loopback + LAN plaintext by design | Documented residual risk (thesis §5.6) | NOT APPLICABLE | NOT TESTED | LAN capture; requires physically segmented subnet |

Result: 8 PASS, 3 FAIL (documented gaps, none blocking the offline single-user workflow),
2 NOT APPLICABLE — 13 requirements accounted for (8+3+2=13). Evidence: `tests/security/*`, `tests/electron/collab-pairing.test.ts`,
`tests/platform/lan/pairing.test.ts` (151 tests, all passing 2026-10-08).
