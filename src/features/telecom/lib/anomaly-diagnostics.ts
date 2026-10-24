export interface AnomalyDiagnostic {
  key: string;
  canal: string;
  hourLabel: string;
  z: number;
  total: number;
  successRate: number;
  failedCount: number;
  severity: "critical" | "high" | "moderate";
  probableRootCause: string;
  technicalCategory: string;
  impactSummary: string;
  remediationRunbook: string[];
  recommendedAction: string;
}

/**
 * Analyzes an operational telecom anomaly and generates an actionable root cause
 * diagnosis and remediation runbook checklist for NOC engineers and operations teams.
 */
export function diagnoseTelecomAnomaly(anomaly: {
  key: string;
  canal: string;
  hourLabel: string;
  z: number;
  total: number;
  successRate: number;
  reason?: string;
}): AnomalyDiagnostic {
  const { key, canal, hourLabel, z, total, successRate } = anomaly;
  const failedCount = Math.max(1, Math.round(total * (1 - successRate / 100)));
  const canalUpper = canal.toUpperCase();

  const severity: "critical" | "high" | "moderate" =
    z >= 4 || successRate < 90 ? "critical" : z >= 3 ? "high" : "moderate";

  let probableRootCause = "";
  let technicalCategory = "";
  let recommendedAction = "";
  const remediationRunbook: string[] = [];

  if (canalUpper.includes("USSD") || canalUpper.includes("SOLDE")) {
    technicalCategory = "Passerelle USSD & Core HLR";
    probableRootCause =
      "Saturation des files d'attente de session USSD et latence de réponse HLR/VLR dépassant le seuil critique de 5000ms.";
    recommendedAction =
      "Délester 30% du trafic USSD vers le nœud HLR secondaire et purger les sessions orphelines.";
    remediationRunbook.push(
      "Étape 1 : Vérifier la file d'attente MAP_PROCESS_UNSTRUCTURED_SS_REQ sur la passerelle USSD.",
      "Étape 2 : Inspecter le taux d'erreur ERR_TIMEOUT (> 3500ms) et isoler les nœuds MSC impactés.",
      "Étape 3 : Déclencher le circuit-breaker USSD pour éviter l'avalanche de retries abonnés.",
      "Étape 4 : Confirmer le retour du temps de réponse moyen sous les 1200ms avant fermeture.",
    );
  } else if (
    canalUpper.includes("CONVERGENT") ||
    canalUpper.includes("WEB") ||
    canalUpper.includes("APP")
  ) {
    technicalCategory = "API Gateway & Négociation Sécurisée";
    probableRootCause =
      "Dégradation des connecteurs API Gateway ou blocage temporaire lors de l'authentification token OAuth / TLS.";
    recommendedAction =
      "Redémarrer les pods d'API Gateway en rolling-update et vérifier le cache Redis des sessions.";
    remediationRunbook.push(
      "Étape 1 : Analyser les codes HTTP 504 Gateway Timeout et 401/403 Invalid Token dans les logs d'accès.",
      "Étape 2 : Vérifier la consommation mémoire et la latence du cluster Redis de gestion de session.",
      "Étape 3 : Effectuer un basculement de routage DNS vers la zone de disponibilité miroir.",
      "Étape 4 : Valider le taux de succès avec une requête de contrôle synthétique (Health Probe).",
    );
  } else if (
    canalUpper.includes("TPE") ||
    canalUpper.includes("POS") ||
    canalUpper.includes("FACTURES")
  ) {
    technicalCategory = "Liaison Monétique & APN Bancaire";
    probableRootCause =
      "Instabilité de la liaison réseau APN privée monétique ou temps de réponse excessif du switch bancaire central.";
    recommendedAction =
      "Contacter le NOC du commutateur bancaire et vérifier la qualité du signal APN 4G/GPRS des terminaux.";
    remediationRunbook.push(
      "Étape 1 : Vérifier le statut de la connexion IPsec VPN avec le serveur d'autorisation bancaire.",
      "Étape 2 : Comparer le ratio des déclins techniques DCT (Timeout) par rapport aux déclins métier DCL (Solde).",
      "Étape 3 : Réinitialiser la passerelle APN monétique en cas de paquets TCP retransmis > 5%.",
      "Étape 4 : Informer le support commerçants et diffuser une alerte d'exploitation préventive.",
    );
  } else {
    technicalCategory = "Plateforme Transactionnelle Télécom";
    probableRootCause =
      "Concentration anormale d'échecs de transactions due à un ralentissement des services de facturation en temps réel.";
    recommendedAction =
      "Activer la surveillance proactive sur le canal et inspecter les alertes système associées.";
    remediationRunbook.push(
      "Étape 1 : Extraire les 50 dernières transactions en échec pour identifier le code d'erreur dominant.",
      "Étape 2 : Contrôler la charge CPU/IOPS de la base de données de facturation (OCS / BSS).",
      "Étape 3 : Ajuster temporairement les règles de rate-limiting sur le canal.",
      "Étape 4 : Vérifier l'indicateur SLA 24h et tracer l'incident dans le registre d'exploitation.",
    );
  }

  const impactSummary = `${failedCount} transactions compromises (${total} tx au total) · Taux d'échec : ${(100 - successRate).toFixed(1)}% · Écart statistique : z=${z.toFixed(1)}`;

  return {
    key,
    canal,
    hourLabel,
    z,
    total,
    successRate,
    failedCount,
    severity,
    probableRootCause,
    technicalCategory,
    impactSummary,
    remediationRunbook,
    recommendedAction,
  };
}

/**
 * Formats a clean, professional incident report memo ready to be pasted into NOC tickets,
 * Slack channels, or operational post-mortems.
 */
export function formatIncidentReport(diag: AnomalyDiagnostic): string {
  return `🚨 [ALERTE INCIDENT TÉLÉCOM NOC]
Canal impacté       : ${diag.canal} (${diag.technicalCategory})
Créneau horaire     : ${diag.hourLabel}
Gravité             : ${diag.severity.toUpperCase()} (z-score = ${diag.z.toFixed(1)})
Volume & Échecs     : ${diag.total} tx (${diag.failedCount} échecs, Taux succès : ${diag.successRate.toFixed(1)}%)
Cause racine prob.  : ${diag.probableRootCause}
Action recommandée  : ${diag.recommendedAction}

Plan de remédiation :
${diag.remediationRunbook.map((step) => ` - ${step}`).join("\n")}
`;
}
