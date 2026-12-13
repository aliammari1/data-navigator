import type {
  AnalysisResultGetInput,
  EvaluateMetricVariantCandidate,
  MetricDimension,
  MetricRecipe,
  MetricUnit,
  OperationalScope,
  RegisterTurnRecipesInput,
  RegisterTurnRecipesOutput,
  ResultField,
  ResultReferenceOwnerKind,
  VerifiedResult,
} from "../contracts/operations-scope.js";
import { getMoudirChatHostPort } from "./host.js";

/**
 * Error thrown when Moudir verified-metric Tauri commands are invoked outside
 * the Tauri desktop runtime (e.g., plain web browser, SSR, or unit tests
 * without an injected invoker).
 */
export class OperationsChatCapabilityError extends Error {
  readonly code = "E_CAPABILITY_UNAVAILABLE" as const;

  constructor(message = "Verified operations-chat commands require the Tauri desktop runtime.") {
    super(message);
    this.name = "OperationsChatCapabilityError";
  }
}

/**
 * Low-level Tauri command invoker signature, injectable for tests.
 */
export type TauriCommandInvoker = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

/**
 * Enriched recipe payload accepted by the Rust `moudir_register_turn_recipes`
 * command (`MetricRecipe` plus optional catalog metadata used by `list_metrics`
 * and `evaluate_metric`).
 */
export interface TurnMetricRecipeRegistration extends MetricRecipe {
  labelFr?: string;
  unit?: MetricUnit;
  currencyCode?: string;
  population?: string;
  denominator?: string;
  exclusions?: string[];
  dimensions?: MetricDimension[];
  fields?: ResultField[];
  zeroDenominatorRule?: string;
  denominatorFieldId?: string;
  measureFieldId?: string;
  variantCandidates?: EvaluateMetricVariantCandidate[];
}

/**
 * Input accepted by `registerTurnRecipes`, compatible with both the portable
 * `RegisterTurnRecipesInput` contract and Rust's enriched recipe metadata.
 */
export interface RegisterTurnRecipesBridgeInput extends Omit<RegisterTurnRecipesInput, "recipes"> {
  scope: OperationalScope;
  recipes: TurnMetricRecipeRegistration[];
}

interface RawRegisterTurnRecipesResult {
  v?: 1;
  handles: string[];
}

async function defaultInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const operations = getMoudirChatHostPort("operations");
  if (!operations || !operations.isAvailable()) {
    throw new OperationsChatCapabilityError(
      `Tauri command "${cmd}" is unavailable outside the desktop runtime.`,
    );
  }
  return operations.invoke<T>(cmd, args);
}

/**
 * Returns true when the host can serve verified operations-chat commands
 * (`moudir_register_turn_recipes`, `analysis_result_get`).
 */
export function isOperationsChatAvailable(): boolean {
  return getMoudirChatHostPort("operations")?.isAvailable() ?? false;
}

/**
 * Registers compiled per-turn metric recipes with the Rust Tauri runtime
 * (`moudir_register_turn_recipes`). Throws `OperationsChatCapabilityError`
 * when called outside the Tauri runtime (unless a custom `invoker` is provided).
 */
export async function registerTurnRecipes(
  input: RegisterTurnRecipesBridgeInput,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<RegisterTurnRecipesOutput> {
  const result = await invoker<RawRegisterTurnRecipesResult>("moudir_register_turn_recipes", {
    input,
  });
  return {
    v: 1,
    handles: Array.isArray(result?.handles) ? result.handles : [],
  };
}

/**
 * Error thrown when `chat_scope_set` rejects a write because the conversation's
 * persisted scope revision advanced since the caller last read it.
 */
export class ChatScopeRevisionConflictError extends Error {
  readonly code = "revision-conflict" as const;

  constructor(message = "Conversation scope revision conflict; reload before saving.") {
    super(message);
    this.name = "ChatScopeRevisionConflictError";
  }
}

/**
 * Returns true when an error returned by `chat_scope_set` indicates a
 * `revision-conflict` optimistic-concurrency rejection.
 */
export function isRevisionConflictError(err: unknown): err is ChatScopeRevisionConflictError {
  if (err instanceof ChatScopeRevisionConflictError) {
    return true;
  }
  if (typeof err === "object" && err !== null && "code" in err) {
    if ((err as { code?: unknown }).code === "revision-conflict") {
      return true;
    }
  }
  if (err instanceof Error && err.message.toLowerCase().includes("revision-conflict")) {
    return true;
  }
  if (typeof err === "string" && err.toLowerCase().includes("revision-conflict")) {
    return true;
  }
  return false;
}

/**
 * Persisted operational scope state returned by `chat_scope_get` and `chat_scope_set`.
 */
export interface ChatScopeResponse {
  revision: number;
  scope: OperationalScope | null;
  status: "ready" | "stale-generation" | "unavailable";
}

/**
 * Input payload for `chat_scope_set` with optimistic concurrency revision checking.
 */
export interface ChatScopeSetInput {
  conversationId: string;
  expectedRevision: number;
  scope: OperationalScope;
}

/**
 * Input payload for adding or removing a reference on a persisted analysis result.
 */
export interface AnalysisResultRefInput {
  resultId: string;
  ownerKind: ResultReferenceOwnerKind;
  ownerId: string;
}

/**
 * Fetches a persisted `VerifiedResult` (optionally paginated) from the Rust
 * chat SQLite store (`analysis_result_get`). Throws
 * `OperationsChatCapabilityError` when called outside the Tauri runtime
 * (unless a custom `invoker` is provided).
 */
export async function getAnalysisResult(
  input: AnalysisResultGetInput,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<VerifiedResult> {
  return invoker<VerifiedResult>("analysis_result_get", { input });
}

/**
 * Reads the persisted operational scope and revision for a conversation
 * (`chat_scope_get`).
 */
export async function getChatScope(
  conversationId: string,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<ChatScopeResponse> {
  return invoker<ChatScopeResponse>("chat_scope_get", { conversationId });
}

/**
 * Persists an updated operational scope for a conversation using optimistic
 * concurrency (`chat_scope_set`). Throws `ChatScopeRevisionConflictError`
 * when the runtime reports a `revision-conflict`.
 */
export async function setChatScope(
  input: ChatScopeSetInput,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<ChatScopeResponse> {
  try {
    return await invoker<ChatScopeResponse>("chat_scope_set", { input });
  } catch (err) {
    if (isRevisionConflictError(err)) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new ChatScopeRevisionConflictError(detail);
    }
    throw err;
  }
}

/**
 * Registers a reference keeping a persisted analysis result alive from GC
 * (`analysis_result_ref_add`).
 */
export async function addAnalysisResultRef(
  input: AnalysisResultRefInput,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<void> {
  await invoker<void>("analysis_result_ref_add", { input });
}

/**
 * Removes a reference from a persisted analysis result so it becomes eligible
 * for GC once unreferenced (`analysis_result_ref_remove`).
 */
export async function removeAnalysisResultRef(
  input: AnalysisResultRefInput,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<void> {
  await invoker<void>("analysis_result_ref_remove", { input });
}

// ─── Investigations, Operations Briefs & Refresh Workflows (Slices 4–6) ──────

/**
 * Lifecycle status of an operational investigation.
 */
export type InvestigationStatus = "ouverte" | "en-pause" | "close";

/**
 * Kind of finding recorded in an investigation.
 */
export type FindingKind = "constat" | "hypothese";

/**
 * Verification status of a finding.
 */
export type FindingStatus = "etabli" | "a-verifier" | "contredit" | "abandonne";

/**
 * Append-only status transition event on a finding.
 */
export interface FindingEvent {
  id?: string;
  findingId: string;
  at: number;
  fromStatus: FindingStatus | null;
  toStatus: FindingStatus;
  reasonFr?: string | null;
  evidenceResultIds: string[];
}

/**
 * Individual finding attached to an operational investigation.
 */
export interface InvestigationFinding {
  id: string;
  investigationId: string;
  kind: FindingKind;
  statementFr: string;
  status: FindingStatus;
  nextCheckFr?: string | null;
  revision: number;
  evidenceResultIds?: string[];
  events: FindingEvent[];
}

/**
 * Persisted operational investigation with its findings and status history.
 */
export interface InvestigationDetail {
  id: string;
  conversationId: string | null;
  objectiveFr: string;
  scope: OperationalScope;
  status: InvestigationStatus;
  createdAt: number;
  updatedAt: number;
  findings: InvestigationFinding[];
}

/**
 * Execution status of a local action item on an operations brief.
 */
export type BriefActionStatus = "a-faire" | "en-cours" | "fait";

/**
 * Verified fact claim inside an operations brief, linked to a `VerifiedResult`.
 */
export interface BriefVerifiedFact {
  textFr: string;
  resultId: string;
}

/**
 * Open question or hypothesis inside an operations brief.
 */
export interface BriefOpenPoint {
  textFr: string;
  hypothesis: boolean;
  resultId?: string;
}

/**
 * Structured French sections of an operations brief revision.
 */
export interface BriefSections {
  situation: string;
  impact: string;
  faitsVerifies: BriefVerifiedFact[];
  pointsOuverts: BriefOpenPoint[];
}

/**
 * Single append-only revision of an operations brief.
 */
export interface BriefRevision {
  briefId: string;
  revision: number;
  author: "user" | "model-proposal";
  content: BriefSections;
  createdAt: number;
}

/**
 * Local action item tracked on an operations brief.
 */
export interface BriefAction {
  id: string;
  briefId: string;
  textFr: string;
  ownerLabel: string | null;
  status: BriefActionStatus;
  revision: number;
  updatedAt: number;
}

/**
 * Model proposal staged when a revision conflict prevented auto-applying it.
 */
export interface BriefPendingProposal {
  id: string;
  briefId: string;
  expectedRevision: number;
  content: BriefSections;
  actions?: Array<{ textFr: string }>;
  createdAt: number;
}

/**
 * Summary metadata for a persisted operations brief.
 */
export interface BriefSummary {
  id: string;
  titleFr: string;
  sourceConversationId: string | null;
  currentRevision: number;
  createdAt: number;
  updatedAt: number;
}

/**
 * Full operations brief payload including current sections, actions, and pending proposals.
 */
export interface BriefDetail extends BriefSummary {
  currentContent: BriefSections | null;
  revisions?: BriefRevision[];
  actions: BriefAction[];
  pendingProposals: BriefPendingProposal[];
}

/**
 * Input payload for `brief_save_revision`.
 */
export interface SaveBriefRevisionInput {
  briefId: string;
  expectedRevision: number;
  content: BriefSections;
}

/**
 * Output payload returned by `brief_save_revision`.
 */
export interface SaveBriefRevisionOutput {
  revision: number;
}

/**
 * Input payload for `brief_action_update`.
 */
export interface UpdateBriefActionInput {
  actionId: string;
  expectedRevision: number;
  ownerLabel?: string | null;
  status?: BriefActionStatus;
}

/**
 * Output payload returned by `brief_action_update`.
 */
export interface UpdateBriefActionOutput {
  revision: number;
}

/**
 * Error thrown when `brief_save_revision` or `brief_action_update` rejects a
 * write because the persisted revision advanced since the caller last read it.
 */
export class BriefRevisionConflictError extends Error {
  readonly code = "revision-conflict" as const;

  constructor(message = "Conflit de révision sur le brief ; rechargez avant d'enregistrer.") {
    super(message);
    this.name = "BriefRevisionConflictError";
  }
}

/**
 * Input payload for `source_family_bind`, explicitly binding a dataset
 * generation to an existing or newly created source family.
 */
export type BindSourceFamilyInput =
  | { datasetId: string; generation: string; sourceFamilyId: string }
  | { datasetId: string; generation: string; create: string };

/**
 * Output payload returned by `source_family_bind`.
 */
export interface BindSourceFamilyOutput {
  sourceFamilyId?: string;
  compatible: boolean;
  reasonFr?: string | null;
}

/**
 * Period selection rule for a saved analysis refresh.
 */
export type SavedAnalysisPeriodRule =
  | { kind: "absolute"; start: string; end: string; timezone: string }
  | {
      kind: "rolling";
      windowDays: number;
      timezone: string;
      comparisonRule?: OperationalScope["comparison"]["rule"];
    };

/**
 * Input payload for `saved_analysis_create`.
 */
export interface CreateSavedAnalysisInput {
  fromResultIds: string[];
  titleFr: string;
  sourceFamilyId: string;
  periodRule: SavedAnalysisPeriodRule;
}

/**
 * Input payload for `saved_analysis_set_refresh`.
 */
export interface SetSavedAnalysisRefreshInput {
  id: string;
  enabled: boolean;
}

/**
 * Persisted saved analysis eligible for import-triggered refresh.
 */
export interface SavedAnalysis {
  id: string;
  titleFr: string;
  sourceFamilyId: string;
  metricRequests?: unknown[];
  periodRule: SavedAnalysisPeriodRule;
  definitionFingerprint: string;
  baselineResultIds: string[];
  refreshEnabled: boolean;
  lastRunId: string | null;
  createdAt: number;
}

/**
 * Input payload for `refresh_on_import_committed`.
 */
export interface ImportCommittedInput {
  datasetId: string;
  generation: string;
}

/**
 * Output payload returned by `refresh_on_import_committed`.
 */
export interface ImportCommittedOutput {
  runIds: string[];
}

/**
 * Lifecycle status of an import-triggered refresh run.
 */
export type RefreshRunStatus =
  | "en-attente"
  | "en-cours"
  | "termine"
  | "echoue"
  | "incompatible"
  | "annule";

/**
 * Provenance and comparability summary computed for a refresh run.
 */
export interface RefreshRunDiff {
  previousGeneration?: string;
  targetGeneration?: string;
  previousPeriod?: string;
  targetPeriod?: string;
  unequalComparison?: boolean;
  incompleteDays?: string[];
  summaryFr?: string;
}

/**
 * Persisted execution record of a saved analysis refresh.
 */
export interface RefreshRun {
  id: string;
  savedAnalysisId: string;
  targetGeneration: string;
  definitionFingerprint: string;
  status: RefreshRunStatus;
  resultIds: string[];
  diff?: RefreshRunDiff | null;
  errorFr?: string | null;
  startedAt: number | null;
  finishedAt: number | null;
}

/**
 * Target destination when explicitly adopting a completed refresh run.
 */
export type AdoptRefreshRunTarget = { briefId: string } | { pinId: string };

/**
 * Input payload for `refresh_adopt`.
 */
export interface AdoptRefreshRunInput {
  runId: string;
  target: AdoptRefreshRunTarget;
}

/**
 * Output payload returned by `refresh_adopt`.
 */
export interface AdoptRefreshRunOutput {
  revision?: number;
  pinId?: string;
}

/**
 * Fetches an investigation with its findings and append-only event history
 * (`investigation_get`).
 */
export async function getInvestigation(
  investigationId: string,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<InvestigationDetail> {
  return invoker<InvestigationDetail>("investigation_get", { investigationId });
}

/**
 * Lists persisted operations briefs (`brief_list`).
 */
export async function listBriefs(
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<BriefSummary[]> {
  return invoker<BriefSummary[]>("brief_list", {});
}

/**
 * Fetches a single operations brief with its current revision, actions, and
 * pending proposals (`brief_get`).
 */
export async function getBrief(
  briefId: string,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<BriefDetail> {
  return invoker<BriefDetail>("brief_get", { briefId });
}

/**
 * Saves an edited revision of an operations brief (`brief_save_revision`).
 * Throws `BriefRevisionConflictError` when the runtime reports a
 * `revision-conflict`.
 */
export async function saveBriefRevision(
  input: SaveBriefRevisionInput,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<SaveBriefRevisionOutput> {
  try {
    return await invoker<SaveBriefRevisionOutput>("brief_save_revision", { input });
  } catch (err) {
    if (isRevisionConflictError(err)) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new BriefRevisionConflictError(detail);
    }
    throw err;
  }
}

/**
 * Updates the owner or status of a brief action item (`brief_action_update`).
 * Throws `BriefRevisionConflictError` when the runtime reports a
 * `revision-conflict`.
 */
export async function updateBriefAction(
  input: UpdateBriefActionInput,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<UpdateBriefActionOutput> {
  try {
    return await invoker<UpdateBriefActionOutput>("brief_action_update", { input });
  } catch (err) {
    if (isRevisionConflictError(err)) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new BriefRevisionConflictError(detail);
    }
    throw err;
  }
}

/**
 * Explicitly binds a dataset generation to an existing or newly created source
 * family (`source_family_bind`). Never infers compatibility from filenames.
 */
export async function bindSourceFamily(
  input: BindSourceFamilyInput,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<BindSourceFamilyOutput> {
  return invoker<BindSourceFamilyOutput>("source_family_bind", { input });
}

/**
 * Creates a saved analysis eligible for import-triggered refresh
 * (`saved_analysis_create`).
 */
export async function createSavedAnalysis(
  input: CreateSavedAnalysisInput,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<SavedAnalysis> {
  return invoker<SavedAnalysis>("saved_analysis_create", { input });
}

/**
 * Enables or pauses automatic refresh for a saved analysis
 * (`saved_analysis_set_refresh`).
 */
export async function setSavedAnalysisRefresh(
  input: SetSavedAnalysisRefreshInput,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<SavedAnalysis> {
  return invoker<SavedAnalysis>("saved_analysis_set_refresh", { input });
}

/**
 * Notifies the runtime that a dataset import has committed with an explicit
 * `(datasetId, generation)` pair (`refresh_on_import_committed`).
 */
export async function notifyImportCommitted(
  input: ImportCommittedInput,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<ImportCommittedOutput> {
  const result = await invoker<ImportCommittedOutput>("refresh_on_import_committed", { input });
  return {
    runIds: Array.isArray(result?.runIds) ? result.runIds : [],
  };
}

/**
 * Lists refresh runs recorded for a saved analysis (`refresh_run_list`).
 */
export async function listRefreshRuns(
  savedAnalysisId: string,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<RefreshRun[]> {
  return invoker<RefreshRun[]>("refresh_run_list", { savedAnalysisId });
}

/**
 * Cancels an in-progress or pending refresh run (`refresh_run_cancel`).
 */
export async function cancelRefreshRun(
  runId: string,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<RefreshRun> {
  return invoker<RefreshRun>("refresh_run_cancel", { runId });
}

/**
 * Explicitly adopts a completed refresh run into a new brief revision or pin
 * without overwriting existing manual edits (`refresh_adopt`).
 */
export async function adoptRefreshRun(
  input: AdoptRefreshRunInput,
  invoker: TauriCommandInvoker = defaultInvoke,
): Promise<AdoptRefreshRunOutput> {
  return invoker<AdoptRefreshRunOutput>("refresh_adopt", { input });
}
