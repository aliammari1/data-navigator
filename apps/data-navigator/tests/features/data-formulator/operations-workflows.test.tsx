import type { InvestigationRecord, OperationalScope, OperationsBrief } from "@dn/ai-assistant";
import {
  deriveWorkLogOutcome,
  OPERATIONS_PLAYBOOKS,
  parsePlaybookSlashCommand,
} from "@dn/ai-assistant";
import { InvestigationCard, OperationsBriefCard } from "@dn/ai-assistant/components";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const SYNTHETIC_SCOPE: OperationalScope = {
  v: 1,
  datasetId: "ds-ops-synthetic",
  datasetGeneration: "gen-001",
  period: {
    start: "2026-04-01",
    end: "2026-04-02",
    timezone: "Africa/Tunis",
  },
  comparison: { rule: "previous-day" },
  population: "Transactions synthétiques",
  filters: [],
  specFingerprint: "sha256:synthetic",
};

const SYNTHETIC_INVESTIGATION: InvestigationRecord = {
  v: 1,
  id: "inv-01",
  conversationId: "conv-01",
  objectiveFr: "Comprendre la baisse du taux de succès sur le canal USSD",
  scope: SYNTHETIC_SCOPE,
  status: "ouverte",
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_120_000,
  findings: [
    {
      id: "find-1",
      kind: "constat",
      statementFr: "Le taux de succès USSD recule par rapport à la veille.",
      status: "etabli",
      evidenceResultIds: ["res-01"],
      revision: 1,
      events: [],
    },
    {
      id: "find-2",
      kind: "hypothese",
      statementFr: "L'incident proviendrait uniquement des recharges nocturnes.",
      status: "contredit",
      evidenceResultIds: ["res-02"],
      nextCheckFr: "Ventiler par tranche horaire sur la matinée.",
      revision: 2,
      events: [
        {
          id: "evt-1",
          at: 1_700_000_100_000,
          fromStatus: "a-verifier",
          toStatus: "contredit",
          reasonFr: "La dégradation est concentrée entre 10h et 12h selon res-03.",
          evidenceResultIds: ["res-03"],
        },
      ],
    },
  ],
};

function makeSyntheticBrief(overrides?: Partial<OperationsBrief>): OperationsBrief {
  return {
    v: 1,
    id: "brief-01",
    titleFr: "Passation d'équipe — Journée synthétique",
    sourceConversationId: "conv-01",
    revision: 2,
    sections: {
      situation: "Activité stable sur les principaux canaux.",
      impact: "Ralentissement localisé sur un sous-ensemble USSD.",
      faitsVerifies: [
        {
          id: "fact-1",
          textFr: "Le volume total reste conforme à la moyenne hebdomadaire.",
          resultId: "res-10",
        },
      ],
      pointsOuverts: [
        {
          id: "open-1",
          textFr: "Une latence passerelle reste à confirmer côté exploitation.",
          hypothesis: true,
        },
      ],
    },
    actions: [
      {
        id: "act-1",
        textFr: "Vérifier les journaux passerelle USSD",
        ownerLabel: "Équipe N2",
        status: "a-faire",
        revision: 1,
      },
    ],
    pendingProposal: null,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_050_000,
    ...overrides,
  };
}

describe("operations-playbooks", () => {
  it("exposes all four operational playbooks with French metadata", () => {
    expect(OPERATIONS_PLAYBOOKS.map((p) => p.id)).toEqual([
      "bilan",
      "ecarts",
      "qualite",
      "passation",
    ]);
    expect(OPERATIONS_PLAYBOOKS.map((p) => p.slashCommand)).toEqual([
      "/bilan",
      "/ecarts",
      "/qualite",
      "/passation",
    ]);
  });

  it("parses all four playbook slash commands case-insensitively and ignores non-playbook text", () => {
    expect(parsePlaybookSlashCommand("/bilan journée du 1er avril")).toEqual({
      playbook: "bilan",
      prompt: "journée du 1er avril",
    });
    expect(parsePlaybookSlashCommand("  /ECARTS canal USSD  ")).toEqual({
      playbook: "ecarts",
      prompt: "canal USSD",
    });
    expect(parsePlaybookSlashCommand("/Qualite")).toEqual({
      playbook: "qualite",
      prompt: "",
    });
    expect(parsePlaybookSlashCommand("/PaSsAtIoN équipe soir")).toEqual({
      playbook: "passation",
      prompt: "équipe soir",
    });

    expect(parsePlaybookSlashCommand("Bonjour Moudir")).toBeNull();
    expect(parsePlaybookSlashCommand("/inconnu test")).toBeNull();
    expect(parsePlaybookSlashCommand("/bilan2 extra")).toBeNull();
    expect(parsePlaybookSlashCommand("Texte avant /bilan")).toBeNull();
  });

  it("derives collapsed work-log outcomes strictly from validated artifacts and status", () => {
    expect(
      deriveWorkLogOutcome({
        verifiedResults: 2,
        findings: 1,
        failedTools: 0,
        cancelled: false,
      }),
    ).toEqual({
      status: "verified",
      labelFr: "Preuves vérifiées",
    });

    expect(
      deriveWorkLogOutcome({
        verifiedResults: 1,
        findings: 0,
        failedTools: 1,
        cancelled: false,
      }),
    ).toEqual({
      status: "partial",
      labelFr: "Preuves partielles (vérifications incomplètes)",
    });

    expect(
      deriveWorkLogOutcome({
        verifiedResults: 0,
        findings: 0,
        failedTools: 0,
        cancelled: false,
      }),
    ).toEqual({
      status: "no-evidence",
      labelFr: "Aucune preuve vérifiée",
    });

    expect(
      deriveWorkLogOutcome({
        verifiedResults: 3,
        findings: 2,
        failedTools: 0,
        cancelled: true,
      }),
    ).toEqual({
      status: "cancelled",
      labelFr: "Analyse interrompue",
    });
  });
});

describe("InvestigationCard", () => {
  it("renders findings distinguishing Constat vs Hypothèse, preserves contradicted statement, and shows history and evidence chips", () => {
    const onSelectResult = vi.fn();

    render(
      <InvestigationCard investigation={SYNTHETIC_INVESTIGATION} onSelectResult={onSelectResult} />,
    );

    expect(screen.getByTestId("investigation-status-badge")).toHaveTextContent("Ouverte");
    expect(screen.getByTestId("finding-kind-find-1")).toHaveTextContent("Constat");
    expect(screen.getByTestId("finding-status-find-1")).toHaveTextContent("Établi");
    expect(screen.getByTestId("finding-kind-find-2")).toHaveTextContent("Hypothèse");
    expect(screen.getByTestId("finding-status-find-2")).toHaveTextContent("Contredit");

    // Original statement is preserved intact even after contradiction
    expect(screen.getByTestId("finding-statement-find-2")).toHaveTextContent(
      "L'incident proviendrait uniquement des recharges nocturnes.",
    );

    // Contradiction history is visible by default for contradicted findings
    const historyBlock = screen.getByTestId("finding-history-find-2");
    expect(historyBlock).toHaveTextContent("À vérifier → Contredit");
    expect(historyBlock).toHaveTextContent(
      "La dégradation est concentrée entre 10h et 12h selon res-03.",
    );

    // Clicking evidence chip calls onSelectResult with the resultId
    fireEvent.click(screen.getByTestId("finding-evidence-res-01"));
    expect(onSelectResult).toHaveBeenCalledWith("res-01");
  });
});

describe("OperationsBriefCard", () => {
  it("saves edited Situation and Impact with expected revision, updates action status, and exports only on explicit click", () => {
    const onSaveRevision = vi.fn();
    const onUpdateAction = vi.fn();
    const onExport = vi.fn();
    const onSelectResult = vi.fn();

    render(
      <OperationsBriefCard
        brief={makeSyntheticBrief()}
        onSaveRevision={onSaveRevision}
        onUpdateAction={onUpdateAction}
        onExport={onExport}
        onSelectResult={onSelectResult}
      />,
    );

    // Never auto-exports on render
    expect(onExport).not.toHaveBeenCalled();

    // Distinct Faits vérifiés vs Points ouverts sections
    expect(screen.getByTestId("brief-verified-facts-section")).toHaveTextContent(
      "Le volume total reste conforme à la moyenne hebdomadaire.",
    );
    expect(screen.getByTestId("brief-open-points-section")).toHaveTextContent("Hypothèse");
    expect(screen.getByTestId("brief-open-points-section")).toHaveTextContent(
      "Une latence passerelle reste à confirmer côté exploitation.",
    );

    fireEvent.click(screen.getByTestId("brief-fact-evidence-res-10"));
    expect(onSelectResult).toHaveBeenCalledWith("res-10");

    // Edit Situation & Impact and save
    fireEvent.change(screen.getByTestId("brief-situation-input"), {
      target: { value: "Situation mise à jour par l'opérateur." },
    });
    fireEvent.change(screen.getByTestId("brief-impact-input"), {
      target: { value: "Impact confirmé sur un seul lot." },
    });
    fireEvent.click(screen.getByTestId("brief-save-button"));

    expect(onSaveRevision).toHaveBeenCalledWith("brief-01", 2, {
      situation: "Situation mise à jour par l'opérateur.",
      impact: "Impact confirmé sur un seul lot.",
      faitsVerifies: [
        {
          id: "fact-1",
          textFr: "Le volume total reste conforme à la moyenne hebdomadaire.",
          resultId: "res-10",
        },
      ],
      pointsOuverts: [
        {
          id: "open-1",
          textFr: "Une latence passerelle reste à confirmer côté exploitation.",
          hypothesis: true,
        },
      ],
    });

    // Update action status
    fireEvent.change(screen.getByTestId("brief-action-status-act-1"), {
      target: { value: "en-cours" },
    });
    expect(onUpdateAction).toHaveBeenCalledWith("act-1", 1, { status: "en-cours" });

    // Explicit export only
    expect(onExport).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("brief-export-md-button"));
    expect(onExport).toHaveBeenCalledWith("brief-01", "md");
    fireEvent.click(screen.getByTestId("brief-export-pdf-button"));
    expect(onExport).toHaveBeenCalledWith("brief-01", "pdf");
  });

  it("displays pending proposal banner and conflict warning without clobbering unsaved user edits", () => {
    const onSaveRevision = vi.fn();
    const onUpdateAction = vi.fn();
    const onExport = vi.fn();

    const initialBrief = makeSyntheticBrief();
    const { rerender } = render(
      <OperationsBriefCard
        brief={initialBrief}
        onSaveRevision={onSaveRevision}
        onUpdateAction={onUpdateAction}
        onExport={onExport}
      />,
    );

    const situationInput = screen.getByTestId("brief-situation-input") as HTMLTextAreaElement;
    fireEvent.change(situationInput, {
      target: { value: "Brouillon utilisateur en cours de rédaction" },
    });

    // A pending proposal arrives on the same revision with different text
    const briefWithProposal = makeSyntheticBrief({
      pendingProposal: {
        proposalId: "prop-01",
        baseRevision: 2,
        createdAt: 1_700_000_200_000,
        sections: {
          ...initialBrief.sections,
          situation: "Proposition du modèle qui ne doit pas écraser l'éditeur",
        },
      },
    });

    rerender(
      <OperationsBriefCard
        brief={briefWithProposal}
        revisionConflict
        onSaveRevision={onSaveRevision}
        onUpdateAction={onUpdateAction}
        onExport={onExport}
      />,
    );

    expect(screen.getByTestId("brief-pending-proposal-banner")).toBeInTheDocument();
    expect(screen.getByTestId("brief-conflict-warning")).toHaveRole("alert");
    // User's unsaved edit is strictly preserved
    expect(situationInput.value).toBe("Brouillon utilisateur en cours de rédaction");
  });
});
