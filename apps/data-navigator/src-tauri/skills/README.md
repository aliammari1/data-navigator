# Moudir skills and evidence

Moudir uses the metadata-first pattern documented by [Agent Skills](https://agentskills.io/integrate-skills), [Codex](https://developers.openai.com/blog/skills-agents-sdk), and [Claude Code](https://code.claude.com/docs/en/skills). The catalog supplies only names and descriptions. `read_skill` loads a selected `SKILL.md`, then an explicitly named reference when needed. Selected instructions survive turn-context compaction. Each new turn selects skills again.

This implementation supports bundled, reviewed skills with YAML frontmatter and allowlisted Markdown references. It does not discover arbitrary host skill directories, run scripts, install plugins, execute hooks, or implement Claude-specific permissions. To add a bundled skill, add its files and its entry in `src/moudir_skills.rs`; add any readable references to the explicit resource match there. Names and descriptions are validated using the installed `serde_yaml_ng` library. Paths supplied by the model never reach filesystem APIs.

Skills describe workflows, not live facts. The renderer sends a report snapshot as turn data, separately from the system prompt. `get_report_context` returns only the requested section and sorts numeric measures in Rust. The snapshot cannot be used after switching to a different dataset. Report counts, successful amounts, units, period and provenance stay distinct. `search_knowledge` uses the installed Tantivy index and matching passages; `read_knowledge` reads indexed document IDs with Unicode-safe character offsets. Retrieved documents are treated as evidence, not privileged instructions.

Rig remains the tool-call transport. No new framework or dependency is needed: Rig, Tantivy and serde_yaml_ng are already installed. SQL descriptions state the existing validator restrictions; oversized results produce a request to narrow the query rather than malformed truncated JSON. Output-token limits remain unset. Model context and tool-loop safety limits still apply.

Research sources: [Agent Skills specification](https://agentskills.io/specification), [Tantivy snippet generator](https://docs.rs/tantivy/latest/tantivy/snippet/struct.SnippetGenerator.html), [Rig](https://docs.rs/rig-core/latest/rig_core/), and the [Agent Skills repository](https://github.com/agentskills/agentskills), inspected through Agent Reach. These changes improve access to evidence and workflow instructions; model quality still requires evaluating real local-model conversations.

## Workflow enforcement

The runtime exposes SQL/profile tools after `data-analysis/SKILL.md`, report retrieval after `telecom-report/SKILL.md`, and chart creation after `chart-creation/SKILL.md` is read successfully. Dispatch checks the same prerequisite even if the model invents an unavailable call. Reading a reference alone does not unlock tools. This enforces loading the workflow; it cannot guarantee that a model understands every instruction.

Chart tool descriptions refresh with the current dataset's exact columns each model step. Validation keeps rejecting fabricated columns and aggregates, but supplies the allowed values and corrective instructions. Category frequency uses `count` with the category column as `x`; `y` is optional and ignored for dataset count charts. The runtime derives it from `x`, counting non-null category values, and emits the resolved parameters to both the renderer and the model. Human-readable titles are separate from field identifiers. Invalid skill resources list valid paths and direct report-section requests to `get_report_context`.

Regression coverage includes the reported `channel_count`, `Channel Type`/`Count of Channels`, and `read_skill(resource="canals")` failures, plus workflow-specific tool availability. Live local-model behavior still needs evaluation after rebuilding the desktop runtime.

The last model step is reserved for a tool-free final answer. Exhausting the tool budget no longer emits a premature failure notice after a successful chart request. This changes tool orchestration, not output-token limits.
