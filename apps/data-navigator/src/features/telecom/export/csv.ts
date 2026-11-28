import { SPEC_CATEGORY_LABELS } from "@/features/telecom/lib/telecom-spec-default";
import type * as Types from "@/features/telecom/types";

export interface CanalHierarchyLevels {
  categorie: string;
  typeProduit: string;
  ligneBeneficiaire: string;
  produit: string;
}

export const CANAL_KEY_HIERARCHY_LEVELS: Record<Types.CanalKey, CanalHierarchyLevels> = {
  bill_payment: {
    categorie: SPEC_CATEGORY_LABELS.billPayment,
    typeProduit: "Paiement de facture",
    ligneBeneficiaire: "Factures & Services",
    produit: "Paiement direct",
  },
  voice_fixed_ttcash: {
    categorie: SPEC_CATEGORY_LABELS.recharge,
    typeProduit: "Voix",
    ligneBeneficiaire: "Lignes Fixes",
    produit: "Par TTCASH (etopup)",
  },
  voice_fixed_voucher: {
    categorie: SPEC_CATEGORY_LABELS.recharge,
    typeProduit: "Voix",
    ligneBeneficiaire: "Lignes Fixes",
    produit: "Par Voucher",
  },
  voice_mobile_ttcash: {
    categorie: SPEC_CATEGORY_LABELS.recharge,
    typeProduit: "Voix",
    ligneBeneficiaire: "Lignes Mobiles",
    produit: "Par TTCASH (etopup)",
  },
  voice_mobile_voucher: {
    categorie: SPEC_CATEGORY_LABELS.recharge,
    typeProduit: "Voix",
    ligneBeneficiaire: "Lignes Mobiles",
    produit: "Par Voucher",
  },
  data_sabba: {
    categorie: SPEC_CATEGORY_LABELS.recharge,
    typeProduit: "DATA",
    ligneBeneficiaire: "Internet Sabba",
    produit: "Par TTCASH",
  },
  data_evoucher: {
    categorie: SPEC_CATEGORY_LABELS.recharge,
    typeProduit: "DATA",
    ligneBeneficiaire: "Evoucher DATA",
    produit: "Par Evoucher",
  },
  voucher_for_payment: {
    categorie: SPEC_CATEGORY_LABELS.voucherForPayment,
    typeProduit: SPEC_CATEGORY_LABELS.voucherForPayment,
    ligneBeneficiaire: SPEC_CATEGORY_LABELS.voucherForPayment,
    produit: "Génération / Rédemption / Remboursement",
  },
  credit_transfer: {
    categorie: SPEC_CATEGORY_LABELS.creditTransfer,
    typeProduit: "Transfert de crédit",
    ligneBeneficiaire: "Lignes Mobiles",
    produit: "Transfert direct",
  },
  voucher_convergent: {
    categorie: SPEC_CATEGORY_LABELS.voucherForRechargeManagement,
    typeProduit: "Voucher Par Batch & Evoucher",
    ligneBeneficiaire: "Cartes & Evouchers",
    produit: "Génération / Activation / Annulation",
  },
};

export function buildKpiCsv(rows: Array<[string, string | number]>): string {
  const body = rows.map(([key, value]) => `"${key}","${value}"`).join("\n");
  return `"Métrique","Valeur"\n${body}`;
}

export function buildHierarchicalCanalCsv(canals: Types.CanalSummary[]): string {
  const header =
    "Catégorie de produits,Type de produits,Lignes bénéficiaires,Produits,Canal,Total,Réussie,Échec,Instance,Annulation,Annulation suite génération,Annulation suite Redemption,Confirmé,TauxRéussite%,MontantTotal_TND,MontantMoyen_TND,Part%";
  const body = canals
    .map((canal) => {
      const h = CANAL_KEY_HIERARCHY_LEVELS[canal.key] ?? {
        categorie: "Autre",
        typeProduit: "Autre",
        ligneBeneficiaire: "Autre",
        produit: "Autre",
      };
      return `"${h.categorie}","${h.typeProduit}","${h.ligneBeneficiaire}","${h.produit}","${canal.label}",${canal.total},${canal.success},${canal.declined},${canal.instance},${canal.refund},${canal.key === "voucher_for_payment" ? (canal.annulationGeneration ?? 0) : ""},${canal.key === "voucher_for_payment" ? (canal.annulationRedemption ?? 0) : ""},${canal.submitted},${canal.successRate.toFixed(2)},${canal.amount.toFixed(3)},${canal.avgAmount.toFixed(3)},${canal.share.toFixed(2)}`;
    })
    .join("\n");
  return `${header}\n${body}`;
}
