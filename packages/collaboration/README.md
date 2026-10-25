# @dn/collaboration

Independently buildable, portable collaboration capability package.

Provides headless collaboration domains, participant presence, permissions, comment threads, activity streams, and composition UI (`CollaborationWorkspace`).
Runtime services are injected via the `CollaborationServices` interface (Inversion of Control), enabling integration with LAN hubs, Yjs, WebSockets, or mock local adapters without native runtime coupling.
