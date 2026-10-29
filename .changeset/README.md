# Changesets

Changesets record user-visible changes before they are collected into an
application release.

## Add a release note

Run:

```bash
pnpm changeset
```

Select `@dn/data-navigator`, choose the SemVer impact, and write a concise
user-facing summary:

- `patch`: fixes and compatible improvements
- `minor`: new backward-compatible functionality
- `major`: breaking behavior or migration requirements

Commit the generated Markdown file with the code change. Internal maintenance
that does not affect the shipped application does not require a changeset.

## Release flow

1. Changesets accumulate on `main`.
2. `.github/workflows/release.yml` creates or updates the release pull request.
3. The release pull request updates `apps/data-navigator/package.json` and its
   `CHANGELOG.md`, synchronizes the root `package.json` to the app version,
   and updates `pnpm-lock.yaml`. The root version determines the desktop
   installer version, while the app package owns the release version.
4. Merging the release pull request creates a `vX.Y.Z` Git tag and a GitHub Release.

This package is private. The release workflow versions and tags the application
but never publishes it to npm.

The private release command only validates the two versions and release notes,
then emits the package marker expected by the pinned Changesets action. The
workflow creates the product tag after its quality gates. Release automation
uses the pinned Changesets CLI as a root development tool.

## Recover a failed release

If a release fails after its tag was created, keep that tag and all published
versions intact. Fix the failing gate, add a patch changeset that summarizes
any changes not yet available in a published release, and merge the generated
release pull request for the next version. A successful workflow run with no
pending changeset only validates the source; it does not publish a release.
