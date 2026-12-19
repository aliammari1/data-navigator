---
"@dn/data-navigator": patch
---

Remove the offline-LLM eval harness: the `evals/` suites, their dedicated Vitest config and `test:eval` scripts, the external-eval TPC-H script, the offline-LLM eval CI gate, and the eval-only `autoevals` and `cross-env` dependencies. Drop the stale Storybook story-file exemptions from the coverage, build, and architecture configs.
