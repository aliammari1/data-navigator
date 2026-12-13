import type { PlaybookDescriptor, PlaybookId } from "../contracts/index.js";

/**
 * Operational playbooks available in Moudir chat via leading slash commands.
 */
export const OPERATIONS_PLAYBOOKS: readonly PlaybookDescriptor[] = [
  {
    id: "bilan",
    slashCommand: "/bilan",
    titleFr: "Bilan opérationnel",
    descriptionFr:
      "Synthèse chiffrée de la période active avec indicateurs vérifiés, variations clés et points d'attention.",
    requiredScope: ["datasetId", "period"],
    allowedTools: ["list_metrics", "evaluate_metric", "make_chart", "propose_brief"],
    requiredChecks: [
      "Vérifier le périmètre actif et la complétude journalière",
      "Évaluer les indicateurs principaux sur la période",
      "Séparer faits vérifiés et points ouverts",
    ],
    outputSections: ["situation", "impact", "faitsVerifies", "pointsOuverts"],
    stopWhenFr:
      "Toutes les sections du bilan sont remplies ou explicitement marquées indisponibles.",
  },
  {
    id: "ecarts",
    slashCommand: "/ecarts",
    titleFr: "Analyse des écarts",
    descriptionFr:
      "Comparaison entre la période active et la période de référence pour isoler les principaux contributeurs aux variations.",
    requiredScope: ["datasetId", "period", "comparison"],
    allowedTools: [
      "list_metrics",
      "evaluate_metric",
      "make_chart",
      "record_finding",
      "propose_brief",
    ],
    requiredChecks: [
      "Valider une règle de comparaison explicite",
      "Calculer un résultat comparatif pour chaque indicateur retenu",
      "Distinguer constats établis et hypothèses à vérifier",
    ],
    outputSections: ["situation", "impact", "faitsVerifies", "pointsOuverts"],
    stopWhenFr:
      "Les écarts majeurs sont chiffrés par contributeur et chaque piste causale est classée.",
  },
  {
    id: "qualite",
    slashCommand: "/qualite",
    titleFr: "Contrôle qualité des données",
    descriptionFr:
      "Diagnostic de complétude, valeurs nulles, dénominateurs nuls et cohérence des canaux sur le jeu actif.",
    requiredScope: ["datasetId", "period"],
    allowedTools: ["list_metrics", "evaluate_metric", "profile_column", "record_finding"],
    requiredChecks: [
      "Contrôler les jours incomplets et couvertures inégales",
      "Repérer les catégories nulles ou devises hétérogènes",
      "Consigner chaque anomalie avec sa preuve vérifiée",
    ],
    outputSections: ["situation", "faitsVerifies", "pointsOuverts"],
    stopWhenFr: "Tous les contrôles de complétude et d'anomalies sont documentés avec preuves.",
  },
  {
    id: "passation",
    slashCommand: "/passation",
    titleFr: "Note de passation",
    descriptionFr:
      "Préparation d'un brief structuré de relève d'équipe avec faits établis, hypothèses ouvertes et actions locales.",
    requiredScope: ["datasetId", "period"],
    allowedTools: ["list_metrics", "evaluate_metric", "record_finding", "propose_brief"],
    requiredChecks: [
      "Consolider les constats établis avec leurs identifiants de résultat",
      "Lister explicitement les hypothèses non confirmées",
      "Proposer des actions de suivi sans écraser les responsables existants",
    ],
    outputSections: ["situation", "impact", "faitsVerifies", "pointsOuverts"],
    stopWhenFr: "Le brief de passation est prêt à être relu et édité avant export manuel.",
  },
] as const;

const PLAYBOOK_SLASH_PATTERN =
  /^\/(?<command>bilan|ecarts|qualite|passation)(?:\s+(?<prompt>[\s\S]*))?$/i;

/**
 * Parsed result of a leading operational playbook slash command.
 */
export interface ParsedPlaybookCommand {
  playbook: PlaybookId;
  prompt: string;
}

/**
 * Parses a leading `/bilan`, `/ecarts`, `/qualite`, or `/passation` slash command
 * case-insensitively. Returns `null` for non-playbook text or partial prefix matches.
 */
export function parsePlaybookSlashCommand(input: string): ParsedPlaybookCommand | null {
  const trimmed = input.trim();
  if (!trimmed.startsWith("/")) {
    return null;
  }

  const match = PLAYBOOK_SLASH_PATTERN.exec(trimmed);
  const rawCommand = match?.groups?.command;
  if (!rawCommand) {
    return null;
  }

  const playbook = rawCommand.toLowerCase() as PlaybookId;
  const prompt = (match.groups?.prompt ?? "").trim();
  return { playbook, prompt };
}

/**
 * Input metrics used to derive the collapsed work-log outcome strictly from
 * validated artifacts and execution status (never from elapsed time).
 */
export interface WorkLogOutcomeInput {
  verifiedResults: number;
  findings: number;
  failedTools: number;
  cancelled: boolean;
}

/**
 * Derived status and French summary label for a collapsed Moudir work log.
 */
export interface WorkLogOutcome {
  status: "verified" | "partial" | "cancelled" | "no-evidence";
  labelFr: string;
}

/**
 * Derives a truthful work-log outcome strictly from validated artifacts and
 * execution flags — never from elapsed duration alone.
 */
export function deriveWorkLogOutcome(input: WorkLogOutcomeInput): WorkLogOutcome {
  if (input.cancelled) {
    return {
      status: "cancelled",
      labelFr: "Analyse interrompue",
    };
  }

  const hasValidatedArtifacts = input.verifiedResults > 0 || input.findings > 0;
  if (!hasValidatedArtifacts) {
    return {
      status: "no-evidence",
      labelFr:
        input.failedTools > 0
          ? "Aucune preuve vérifiée (outils en échec)"
          : "Aucune preuve vérifiée",
    };
  }

  if (input.failedTools > 0) {
    return {
      status: "partial",
      labelFr: "Preuves partielles (vérifications incomplètes)",
    };
  }

  return {
    status: "verified",
    labelFr: "Preuves vérifiées",
  };
}
