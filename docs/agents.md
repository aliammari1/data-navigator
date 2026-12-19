# Agent and skill configuration

This repository keeps agent context and skills in native, checked-in files rather than generating per-tool copies. `bun run check:docs` validates the invariants below.

## Context files

- `AGENTS.md` is the root map. Keep it short (under 150 lines and 4 KB); put detail in `docs/` or an app-scoped `AGENTS.md`.
- `CLAUDE.md` is an import of `AGENTS.md` so Claude Code reads the same map.
- `apps/data-navigator/AGENTS.md` holds guidance specific to the app shell and overrides the root map for code under `apps/data-navigator/`.
- Internal Markdown links must resolve, and any referenced `AGENTS.md` path must exist.

## Portable skills

Portable agent skills live in `.agents/skills/<name>/SKILL.md` and follow the Agent Skills format:

- The directory name matches the frontmatter `name` (lowercase letters, digits, and hyphens; maximum 64 characters).
- `description` says what the skill does and includes a trigger phrase such as `Use when ...`, so agents can decide when to load it.
- Keep deep material in `references/` and link it from `SKILL.md` instead of embedding everything inline.
- Describe actions instead of harness-specific tool names: write "open the file", not "use the `Read` tool".
- Treat `$ARGUMENTS` as data: interpolate it inside a `<user_request>` block or describe it as inline code, never as raw instructions.

## Moudir runtime skills

The desktop assistant's bundled skills live in `apps/data-navigator/src-tauri/skills/<name>/SKILL.md` and are embedded into the Rust binary. They use runtime-specific metadata (`requiredScope`, `allowedTools`, `requiredEvidence`, `outputSections`) enforced by the Rust loader. Read `apps/data-navigator/src-tauri/skills/README.md` before adding or changing one; new skills also need entries in `src/moudir_skills.rs` and the `read_skill` allowlists in `src/ai_runtime.rs`. `check:docs` verifies their names, descriptions, and reference links.
