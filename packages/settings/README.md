# @dn/settings

Portable configuration validation and backup/restore behavior used by the production settings screen.

`createSettingsBackupService(adapter)` owns export fallback, payload validation, sequential writes,
error results, and post-restore rehydration. The application adapter supplies the Electron
settings bridge, the persisted key, live Zustand state, and rehydration. Browser file reading
and download stay in the application. Existing backup envelopes and persistence keys are preserved.

`createSettingsNotifier(adapter)` owns category gating and default error behavior. The app
adapter reads the current Zustand notification switches and displays through Sonner.
