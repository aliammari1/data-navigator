---
"@dn/data-navigator": patch
---

Restore the release coverage gate above 75% by adding contract tests for the Tauri desktop bridge wrappers, bump the direct `ws` dependency to the patched workspace catalog version, and repair the mutation-testing scope so the nightly job runs instead of crashing on a Rust source file.
