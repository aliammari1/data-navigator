<div align="center">

# Data Navigator

**Local-first, AI-powered data analytics and visualization desktop application.**
Engineered for privacy, zero-cloud dependency, and high-performance tabular computation.

[![Bun Version](https://img.shields.io/badge/bun-%3E%3D1.4.5-fbf0df.svg)](https://bun.sh/)
[![Tauri](https://img.shields.io/badge/Tauri-2-24C8D8.svg)](https://tauri.app/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF.svg)](https://vite.dev/)
[![React](https://img.shields.io/badge/React-19.2.7-61DAFB.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0.3-3178C6.svg)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-Private-red.svg)](#)

[Getting Started](#-getting-started) • [Architecture](#-architecture--tech-stack) • [Development](#-developer-quickstart) • [Quality & Testing](#-testing--quality-gates)

</div>

---

## 📖 Overview

**Data Navigator** is a modern desktop platform that combines high-performance analytical compute engines, offline local large language models (LLMs), sandboxed code execution, and LAN-first real-time collaboration. It empowers analysts and teams to transform, explore, analyze, and visualize complex datasets entirely on their local hardware—with zero cloud telemetry, zero remote data leaks, and uncompromising privacy.

---

## 🚀 Key Capabilities

### ⚡ Local-First Analytical Compute
- **In-Process Analytical Engine**: Execute ultra-fast analytical queries over millions of rows using in-process **DuckDB** (`@duckdb/node-api`) backed by a local Parquet cache.
- **Zero-Copy Streaming**: Process tabular formats via **Apache Arrow**, **Arquero**, and **Flechette** with minimal memory overhead.
- **Encrypted Local Storage**: Project schemas and chat records persisted in **SQLite** via `better-sqlite3-multiple-ciphers` with SQLCipher AES-256 encryption and schema safety backed by **Drizzle ORM**.

### 🤖 Offline Local AI & Code Sandbox
- **Native GGUF Inference**: On-device text generation via the local `llama-server` sidecar orchestrated by `rig-core` in the Rust runtime.
- **Sandboxed Python Runtime**: Client-side Python execution via a sandboxed **Pyodide** WebWorker isolated under a custom `pyodide://` security protocol.
- **Schema-Guaranteed Outputs**: Grammar-constrained structured outputs validated with **Zod** schemas.

### 👥 LAN-First Real-Time Collaboration
- **Zero-Cloud Pairing**: Collaborate securely over the local network with no internet connection or external servers required.
- **CRDT Synchronization**: Conflict-free document state syncing driven by **Yjs** and **Hocuspocus** WebSocket server.
- **Zero-Config Discovery**: Automatic peer and host discovery over local Wi-Fi / Ethernet using mDNS and **Bonjour** services (`bonjour-service`).
- **Cryptographic Role Derivation**: Dynamic Host, Editor, and Viewer permission levels determined by access codes.

### 📊 Modern Visualization & Canvas
- **High-Fidelity Charts**: Interactive visual exploration powered by **ECharts**, **Recharts**, and ultra-fast canvas charts via **uPlot**.
- **Visual Node Workflows**: Node-based transformation pipelines and data lineage graphs built on **XYFlow** (`@xyflow/react`).
- **Polished Interface**: Built with **Tailwind CSS 4**, **Shadcn/UI**, **Radix UI**, and Lucide icons.

---

## 🛠️ Architecture & Tech Stack

```
┌────────────────────────────────────────────────────────────────────────┐
│                          TAURI 2 SHELL                                │
├───────────────────────────────────┬────────────────────────────────────┤
│         RUST RUNTIME              │         VITE RENDERER              │
│  • In-process DuckDB engine       │  • React 19 + TypeScript           │
│  • SQLite / SQLCipher auth store  │  • Tailwind CSS 4 + Shadcn/UI      │
│  • rig-core + llama-server sidecar│  • ECharts / Recharts / uPlot      │
│  • orPC IPC + capability ACLs     │  • Yjs Client / y-indexeddb        │
│  • Hocuspocus CRDT server         │  • Pyodide WebWorker Sandbox       │
│  • pyodide:// protocol handler    │  • Portable @dn/* capability pkgs  │
└───────────────────────────────────┴────────────────────────────────────┘
```

| Domain | Technologies & Libraries |
| --- | --- |
| **Core Desktop & Web** | Tauri 2 (Rust shell), Vite 8, React 19, TypeScript |
| **Data & Query Engines** | DuckDB (`@duckdb/node-api`), Apache Arrow, Arquero, Flechette |
| **Database & Encryption** | SQLite (`rusqlite` with SQLCipher), scrypt password hashing, Drizzle ORM |
| **Local AI & Code Sandbox** | `rig-core` + local `llama-server` sidecar, Moudir AI, Pyodide (WASM Python sandbox), Zod |
| **Collaboration & Sync** | Yjs, Hocuspocus (`@hocuspocus/server` & `@hocuspocus/provider`), Bonjour Service |
| **UI & Visualizations** | Tailwind CSS 4, Shadcn/UI, Radix UI, ECharts, Recharts, uPlot, XYFlow |
| **Testing & Verification** | Vitest, Playwright |
| **Tooling & Code Quality** | Biome (lint & format), Knip (dead code), Turborepo boundaries, prek, Changesets |

---

## 🎯 Getting Started

### Prerequisites

- **Bun**: `>=1.4.5` (runtime and package manager)
- **Rust** (stable via rustup) and, on Linux, **clang + lld** — the committed `apps/data-navigator/src-tauri/.cargo/config.toml` fast-linker config requires them for x86_64 builds

> [!IMPORTANT]
> This repository strictly enforces `bun@1.4.5`. Do not use `npm`, `yarn`, or `pnpm` as they bypass `bun.lock` integrity and trusted dependency build handling.

### Installation

Clone the repository and install dependencies:

```bash
git clone https://github.com/aliammari1/data-navigator.git
cd data-navigator

# Install dependencies using Bun
bun install
```

### Running Development

Launch the Tauri shell with the Vite renderer:

```bash
bun run dev:app
```

This builds the workers, starts Vite on `http://127.0.0.1:3000`, and opens the Tauri window. For renderer-only work, `bun run dev:web` starts Vite without the native shell. Local GGUF sidecar binaries are fetched with `bun run --filter @dn/data-navigator sidecars:fetch`.

---

## 💻 Developer Command Reference

### Development & Build

| Command | Description |
| --- | --- |
| `bun run dev` | Starts every workspace in dev mode via Turbo |
| `bun run dev:app` | Starts Vite + Tauri dev (workers, renderer, native shell) |
| `bun run dev:web` | Starts Vite only, without the Tauri shell |
| `bun run build` | Builds all workspaces via Turbo |
| `bun run desktop:build` | Builds workers + renderer, then `tauri build` for all bundle targets |
| `bun run --filter @dn/data-navigator dev:lan` | Launches the standalone LAN collaboration relay server |

### Packaging & Distribution (Tauri)

| Command | Description |
| --- | --- |
| `bun run desktop:build` | Builds and bundles the desktop app for the current platform |
| `bun run package` | Alias for `desktop:build` |
| `bun run --filter @dn/data-navigator package:linux` | Linux desktop build |
| `bun run --filter @dn/data-navigator package:win` | Windows desktop build |

### Models

| Command | Description |
| --- | --- |
| `bun run --filter @dn/data-navigator models:prepare` | Prepares and validates local GGUF model assets |
| `bun run --filter @dn/data-navigator models:hash` | Verifies SHA-256 hashes of packaged GGUF weights |
| `bun run --filter @dn/data-navigator sidecars:fetch` | Fetches the llama-server and MCP sidecar binaries |

---

## ✅ Testing & Quality Gates

Data Navigator enforces a rigorous multi-tier testing and verification pyramid:

```bash
# Run standard unit, component, and security tests (Vitest)
bun run test

# Run Vitest with V8 coverage thresholds
bun run test:coverage

# Run performance benchmarks (DuckDB, engines)
bun run bench:duckdb
bun run bench:engines
```

### Static Analysis, Linting & Architecture Gates

```bash
# Run comprehensive quality check suite (workspaces, biome, tsc, architecture, tests)
bun run check

# Run Biome linter and formatter checks
bun run lint
bun run format:check

# Run TypeScript typechecker
bun run typecheck

# Validate package tags and boundaries with Turborepo
bun run check:workspaces

# Detect unused dependencies and dead code with Knip
bun run check:deadcode
```

---

## 🔒 Security & Sandboxing

- **Privilege Boundary**: The Vite renderer reaches native capabilities only through Tauri IPC guarded by capability ACLs; native secrets stay in the Rust runtime and the auth database is encrypted at rest.
- **Python Execution Sandbox**: Pyodide runs in an isolated worker under an opaque origin using custom `pyodide://` URI scheme handlers with strict Content Security Policy (CSP).
- **At-Rest Encryption**: User datasets and session histories are encrypted locally using SQLCipher (`better-sqlite3-multiple-ciphers`).
- **LAN Perimeter**: Real-time collaboration uses ephemeral LAN-only pairing tokens with zero external cloud connectivity.

---

## 🦋 Versioning & Releases

Data Navigator uses [Changesets](https://github.com/changesets/changesets) to manage release versions and maintain an accurate `CHANGELOG.md`:

```bash
# Generate a new changeset entry
bunx changeset

# Inspect changeset status
bun run release:status

# Bump application version and update lockfile
bun run release:version

# Publish release assets
bun run release:publish
```

---

This project is private and proprietary.
