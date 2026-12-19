# Coding standards

## Markdown

- Do not hard-wrap Markdown prose to a fixed line width. Keep each paragraph on one source line and let the editor or renderer wrap it naturally. Preserve structural line breaks in lists, tables, code blocks, and intentional Markdown hard breaks.

## Indentation

- 2 spaces, double quotes, semicolons, trailing commas — enforced by `biome.json`. Run `bun run lint` / `bun run format` instead of hand-formatting.

## Naming conventions

- Use PascalCase for `type` and component names
- Use camelCase for `function` and `method` names
- Use camelCase for `property` names and `local variables`
- Use whole words in names when possible
- Branches and commit scopes follow Conventional Commits (`type/scope` where scope is the codebase area) — no versions, spec codes, or usernames in branch/file/scope names

## Types

- Do not export `types` or `functions` unless you need to share them across multiple components
- Do not introduce new `types` or `values` to the global namespace

## Comments

- Use JSDoc style comments for exported `functions`, `interfaces`, `enums`, and `classes`

## Strings

- User-visible copy uses double quotes and stays local to the component
- Formatted messages use the component's existing copy pattern with placeholders — no string concatenation

## UI labels

- Use title-style capitalization for buttons, menu items, and tabs (each word capitalized)
- Don't capitalize prepositions of four or fewer letters unless it's the first or last word (e.g. "in", "with", "for")

## Designing UI

- When creating, editing, or reviewing any visual surface, reason in **design terms, not pixels**: name the **feeling** (Calm, Focused, Consistent, Delightful), find the **principle** it breaks, then reach for the **move** (token/tier/ramp) that restores it. Reuse design-system tokens (`packages/ui`, Tailwind) instead of inventing spacing, radii, or colors.

## Style

- Use arrow functions for callbacks over anonymous function expressions
- Only surround arrow function parameters when necessary:
  ```typescript
  x => x + x
  (x, y) => x + y
  ```
- Always surround loop and conditional bodies with curly braces
- Open curly braces always go on the same line as whatever necessitates them
- Whenever possible, in top-level scopes, use `export function x(…) {…}` instead of `export const x = (…) => {…}` — the `function` keyword gives better stack traces when debugging

## Code quality

- Prefer `async` and `await` over `Promise` and `then` calls
- Don't add tests to the wrong test suite (e.g., adding to the end of a file instead of inside the relevant suite)
- Look for existing test patterns before creating new structures
- Use `describe` and `test` consistently with existing patterns
- Prefer regex capture groups with names over numbered capture groups
- If you create any temporary new files, scripts, or helper files for iteration, clean up these files by removing them at the end of the task
- Never duplicate imports. Always reuse existing imports if they are present
- When removing an import, do not leave behind blank lines where the import was. Keep the surrounding code compact
- Do not use `any` or `unknown` as the type for variables, parameters, or return values unless absolutely necessary. If they need type annotations, define proper types or interfaces
- Do not duplicate code. Always look for existing utility functions, helpers, or patterns in the codebase before implementing new functionality. Reuse and extend existing code whenever possible
- Service dependencies MUST be declared in constructors and MUST NOT be accessed through a service locator at any other point in time
- You MUST NOT use storage keys of another component only to make changes to that component. Come up with a proper API to change another component
- Avoid using `bind()`, `call()` and `apply()` solely to control `this` or partially apply arguments; prefer arrow functions or closures to capture the necessary context, and use these methods only when required by an API or interoperability
- Avoid using events to drive control flow between components. Instead, prefer direct method calls or service interactions to ensure clearer dependencies and easier traceability of logic. Events should be reserved for broadcasting state changes or notifications rather than orchestrating behavior across components

## Learnings

- Minimize the amount of assertions in tests. Prefer one snapshot-style equality check over multiple precise assertions, as they are much more difficult to understand and to update
- Do not stub a global object or use `any` casts to install fakes in tests. Instead, make the dependency injectable: add an optional parameter on the production class that defaults to the real implementation, and have the test pass a fake that implements the real interface
- Keep diffs small, reviewable, and reversible. Prefer deletion, existing utilities, and existing patterns before new abstractions; add dependencies only when explicitly requested
- Verify with lint, typecheck, and tests after changes; final reports include changed files, simplifications, and remaining risks
