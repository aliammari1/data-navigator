---
"@dn/data-navigator": patch
---

Restore the release coverage gate above 75% by adding contract tests for the Tauri desktop bridge wrappers, bump the direct `ws` dependency to the patched workspace catalog version, and drop the Stryker mutation-testing setup (dependency, config, script, and nightly job) that no longer ran against a valid scope.
