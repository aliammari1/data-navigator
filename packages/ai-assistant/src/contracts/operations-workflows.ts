import type { MetricId, OperationalScope } from "./operations-scope.js";

/**
 * Canonical identifiers for the four Moudir operational playbooks.
 */
export type PlaybookId = "bilan" | "ecarts" | "qualite" | "passation";

/**
 * Metadata describing an operational playbook invoked via a slash command in Moudir chat.
 */
export interface PlaybookDescriptor {
  id: PlaybookId;
  slashCommand: `/${PlaybookId}`;
  titleFr: string;
  descriptionFr: string;
  requiredScope: readonly string[];
  allowedTools: readonly string[];
  requiredChecks: readonly string[];
  outputSections: readonly string[];
  stopWhenFr: string;
}

/**
 * Epistemic category of an investigation finding: a verified fact (`constat`)
 * or an unconfirmed explanation (`hypothese`).
 */
export type FindingKind = "constat" | "hypothese";

/**
 * Lifecycle status of an investigation finding.
 */
export type FindingStatus = "etabli" | "a-verifier" | "contredit";

/**
 * Append-only audit entry recording a status transition on a finding without
 * rewriting the original statement.
 */
export interface FindingEvent {
  id?: string;
  findingId?: string;
  at: number;
  fromStatus: FindingStatus | null;
  toStatus: FindingStatus;
  reasonFr: string;
  evidenceResultIds: string[];
}

/**
 * Single finding tracked inside an operational investigation.
 */
export interface InvestigationFinding {
  id: string;
  investigationId?: string;
  kind: FindingKind;
  statementFr: string;
  status: FindingStatus;
  evidenceResultIds: string[];
  nextCheckFr?: string | null;
  revision: number;
  events: FindingEvent[];
}

/**
 * Lifecycle status of an operational investigation.
 */
export type InvestigationStatus = "ouverte" | "en-pause" | "close";

/**
 * Persisted operational investigation with its frozen scope and append-only findings.
 */
export interface InvestigationRecord {
  v: 1;
  id: string;
  conversationId: string | null;
  objectiveFr: string;
  scope: OperationalScope;
  status: InvestigationStatus;
  findings: InvestigationFinding[];
  createdAt: number;
  updatedAt: number;
}

/**
 * Verified claim in an operations brief backed by an immutable `VerifiedResult`.
 */
export interface BriefVerifiedFact {
  id?: string;
  textFr: string;
  resultId: string;
}

/**
 * Open question or unconfirmed hypothesis in an operations brief.
 */
export interface BriefOpenPoint {
  id?: string;
  textFr: string;
  hypothesis: true;
}

/**
 * Structured sections of an editable operations brief.
 */
export interface BriefSections {
  situation: string;
  impact: string;
  faitsVerifies: BriefVerifiedFact[];
  pointsOuverts: BriefOpenPoint[];
}

/**
 * Execution status of a local follow-up action on an operations brief.
 */
export type BriefActionStatus = "a-faire" | "en-cours" | "fait";

/**
 * Local follow-up action row tracked on an operations brief.
 */
export interface BriefActionItem {
  id: string;
  briefId?: string;
  textFr: string;
  ownerLabel: string;
  status: BriefActionStatus;
  revision: number;
  updatedAt?: number;
}

/**
 * Pending model-generated revision queued when a brief was edited concurrently.
 */
export interface BriefPendingProposal {
  proposalId: string;
  baseRevision: number;
  sections: BriefSections;
  createdAt: number;
  summaryFr?: string;
}

/**
 * Editable, versioned operations brief with verified facts, open hypotheses,
 * local actions, and optional pending model proposal.
 */
export interface OperationsBrief {
  v: 1;
  id: string;
  titleFr: string;
  sourceConversationId: string | null;
  revision: number;
  sections: BriefSections;
  actions: BriefActionItem[];
  pendingProposal?: BriefPendingProposal | null;
  createdAt: number;
  updatedAt: number;
}

/**
 * Result of explicitly binding an imported dataset generation to a source family.
 */
export interface SourceFamilyBindingResult {
  v?: 1;
  sourceFamilyId: string;
  labelFr?: string;
  compatible: boolean;
  reasonFr?: string | null;
}

/**
 * Metric specification persisted inside a `SavedAnalysis`.
 */
export interface SavedAnalysisMetricRequest {
  metricId: MetricId;
  variant: string;
  dimensionId?: string | null;
}

/**
 * Period strategy persisted inside a `SavedAnalysis`.
 */
export type SavedAnalysisPeriodRule =
  | { kind: "absolute"; start: string; end: string; timezone: string }
  | { kind: "rolling"; days: number; timezone: string };

/**
 * Saved operational analysis eligible for import-triggered refresh runs.
 */
export interface SavedAnalysis {
  v: 1;
  id: string;
  titleFr: string;
  sourceFamilyId: string;
  metricRequests: SavedAnalysisMetricRequest[];
  periodRule: SavedAnalysisPeriodRule;
  definitionFingerprint: string;
  baselineResultIds: string[];
  refreshEnabled: boolean;
  lastRunId: string | null;
  createdAt: number;
}

/**
 * Execution status of an import-triggered refresh run.
 */
export type RefreshRunStatus = "en-attente" | "en-cours" | "termine" | "echoue" | "annule";

/**
 * Persisted record of a single refresh execution for a saved analysis.
 */
export interface RefreshRun {
  v: 1;
  id: string;
  savedAnalysisId: string;
  targetGeneration: string;
  definitionFingerprint: string;
  status: RefreshRunStatus;
  resultIds: string[];
  diffSummaryFr?: string | null;
  errorFr?: string | null;
  startedAt: number | null;
  finishedAt: number | null;
}
