"use client";

/**
 * Portable CRDT collaboration substrate: the singleton app doc, room handles,
 * awareness/presence, durable IndexedDB persistence and collab-hub accessors.
 * LAN/WebSocket transport and auth stay in the host app adapters.
 */

export * from "./awareness.js";
export * from "./collab.js";
export * from "./collab-hub-doc.js";
export * from "./copy-text.js";
export * from "./persistence.js";
export * from "./room-doc.js";
export * from "./types.js";
