import type * as Types from "@/features/telecom/types";

export interface CanalHierarchyLevels {
  categorie: string;
  typeProduit: string;
  ligneBeneficiaire: string;
  produit: string;
}

export const CANAL_KEY_HIERARCHY_LEVELS: Record<Types.CanalKey, CanalHierarchyLevels> = {
  bill_payment: {
    categorie: "Bill Payment",
    typeProduit: "Paiement de facture",
    ligneBeneficiaire: "Factures & Services",
    produit: "Paiement direct",
  },
  voice_fixed_ttcash: {
    categorie: "Recharge",
    typeProduit: "Voix",
    ligneBeneficiaire: "Lignes Fixes",
    produit: "Par TTCASH (etopup)",
  },
  voice_fixed_voucher: {
    categorie: "Recharge",
    typeProduit: "Voix",
    ligneBeneficiaire: "Lignes Fixes",
    produit: "Par Voucher",
  },
  voice_mobile_ttcash: {
    categorie: "Recharge",
    typeProduit: "Voix",
    ligneBeneficiaire: "Lignes Mobiles",
    produit: "Par TTCASH (etopup)",
  },
  voice_mobile_voucher: {
    categorie: "Recharge",
    typeProduit: "Voix",
    ligneBeneficiaire: "Lignes Mobiles",
    produit: "Par Voucher",
  },
  data_sabba: {
    categorie: "Recharge",
    typeProduit: "DATA",
    ligneBeneficiaire: "Internet Sabba",
    produit: "Par TTCASH",
  },
  data_evoucher: {
    categorie: "Recharge",
    typeProduit: "DATA",
    ligneBeneficiaire: "Evoucher DATA",
    produit: "Par Evoucher",
  },
  voucher_for_payment: {
    categorie: "Voucher For Payment",
    typeProduit: "Voucher For Payment",
    ligneBeneficiaire: "Voucher For Payment",
    produit: "Génération / Rédemption / Remboursement",
  },
  credit_transfer: {
    categorie: "Credit Transfer",
    typeProduit: "Transfert de crédit",
    ligneBeneficiaire: "Lignes Mobiles",
    produit: "Transfert direct",
  },
  voucher_convergent: {
    categorie: "Voucher Convergent",
    typeProduit: "Voucher Par Batch & Evoucher",
    ligneBeneficiaire: "Cartes & Evouchers",
    produit: "Génération / Activation / Annulation",
  },
};

export function buildKpiCsv(rows: Array<[string, string | number]>): string {
  const body = rows.map(([key, value]) => `"${key}","${value}"`).join("\n");
  return `"Métrique","Valeur"\n${body}`;
}

export function buildCanalCsv(canals: Types.CanalSummary[]): string {
  const header =
    "Canal,Total,Réussie,Échec,Instance,Annulation,Confirmé,TauxRéussite%,MontantTotal_TND,MontantMoyen_TND,Part%";
  const body = canals
    .map(
      (canal) =>
        `"${canal.label}",${canal.total},${canal.success},${canal.declined},${canal.instance},${canal.refund},${canal.submitted},${canal.successRate.toFixed(2)},${canal.amount.toFixed(3)},${canal.avgAmount.toFixed(3)},${canal.share.toFixed(2)}`,
    )
    .join("\n");
  return `${header}\n${body}`;
}

export function buildHierarchicalCanalCsv(canals: Types.CanalSummary[]): string {
  const header =
    "Catégorie de produits,Type de produits,Lignes bénéficiaires,Produits,Canal,Total,Réussie,Échec,Instance,Annulation,Confirmé,TauxRéussite%,MontantTotal_TND,MontantMoyen_TND,Part%";
  const body = canals
    .map((canal) => {
      const h = CANAL_KEY_HIERARCHY_LEVELS[canal.key] ?? {
        categorie: "Autre",
        typeProduit: "Autre",
        ligneBeneficiaire: "Autre",
        produit: "Autre",
      };
      return `"${h.categorie}","${h.typeProduit}","${h.ligneBeneficiaire}","${h.produit}","${canal.label}",${canal.total},${canal.success},${canal.declined},${canal.instance},${canal.refund},${canal.submitted},${canal.successRate.toFixed(2)},${canal.amount.toFixed(3)},${canal.avgAmount.toFixed(3)},${canal.share.toFixed(2)}`;
    })
    .join("\n");
  return `${header}\n${body}`;
}
