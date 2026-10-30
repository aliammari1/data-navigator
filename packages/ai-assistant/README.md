# @dn/ai-assistant

`@dn/ai-assistant/model` includes the streaming response parser used by Data Navigator, without loading the React UI.

Independently reusable AI assistant (Moudir) capability package.
Provides portable prompt engineering, citation handling, headless chat orchestration, and modular chat panels.
Inversion of Control: LLM generation is injected via the `AIProvider` contract, and data context is provided via `DataContextProvider`.
Zero native runtime coupling.
