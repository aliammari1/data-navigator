# Telecom configuration

The desktop app combines its bundled specification with an optional `telecom-spec.config.yaml` in the application data directory. The YAML editor displays the exact path and lets you copy it. Objects merge with the bundled rules; arrays replace their corresponding default arrays.

Application preferences are stored separately in `databases/settings.db`. Telecom session settings (such as column mappings) belong to session state; canal rules come from the specification. Neither writes the specification YAML. Saving in the YAML editor writes only the local override, preserving its comments and formatting.

While the dashboard is mounted, the app reads the local override every two seconds. Manual edits, file creation, deletion and editor saves that replace the file are picked up automatically. Valid rules update the active spec and its analytics fingerprint. Invalid YAML or schema values leave the last valid rules active and show an error in the YAML editor; on first load, bundled defaults remain active. Unchanged reads preserve the spec object so they do not repeatedly invalidate analytics caches.

An unsaved editor draft survives an external file change. Copy the draft if needed, then choose **Charger le Fichier** to load the external version and merge your changes. Saving and resetting compare the file with the revision the editor saw and reject stale revisions. The native process serializes its writes and uses temporary-file replacement. External editors do not participate in that lock, so do not deliberately save from two applications at precisely the same instant.

Before replacing or removing an existing override, the app saves its previous contents next to it as `telecom-spec.config.yaml.bak`. This is a single previous-version backup, not a version history. Reset requires confirmation and removes only the override. Restore a backup manually by copying it to the displayed override path.

The repository file `apps/data-navigator/telecom-spec.config.yaml` is a separate development input. `pnpm --filter @dn/data-navigator run telecom:spec:sync` generates `packages/telecom/src/domain/telecom-spec-default.ts` from it. That command overwrites the generated TypeScript file, not the source YAML or the user override. An installed app does not watch the repository file; use the local override path for live configuration. Build-time constants remain bundled defaults; runtime consumers of the active spec and its fingerprint respond to reloads.
