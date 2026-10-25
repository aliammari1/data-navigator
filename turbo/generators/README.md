# Data Navigator workspace generator

Create a package with `pnpm exec turbo gen package`. The prompts ask for a lowercase kebab-case name and one runtime: `portable`, `browser`, or `native`. For a scripted run, pass those answers in order:

```sh
pnpm exec turbo gen package --args feature-knowledge portable
pnpm install
pnpm --filter @dn/feature-knowledge build
```

The generator adds a package under `packages/` with a public source entry, tsdown build, TypeScript configuration, workspace manifest, and Turbo runtime tag. Existing package paths are rejected. Add a meaningful public API and tests before using the new package.
