/**
 * Telecom Status & Error Code Knowledge Graph / Dictionary
 *
 * Provides authoritative definitions, technical root causes, SLA impacts,
 * and operational recovery steps for non-developers, NOC engineers,
 * and financial reconciliation teams.
 */

export type StatusCategory =
  | "SUCCESS"
  | "DECLINED"
  | "INSTANCE"
  | "REFUND"
  | "SUBMITTED"
  | "ERROR_CODE";

export type StatusSeverity = "nominal" | "low" | "medium" | "high" | "critical";

export interface StatusCodeDefinition {
  code: string;
  name: string;
  category: StatusCategory;
  severity: StatusSeverity;
  summary: string;
  technicalDetails: string;
  rootCause: string;
  slaImpact: string;
  recoverySteps: string[];
  occurrenceAdvice: string;
  relatedCodes: string[];
}

export const TELECOM_STATUS_DICTIONARY: Record<string, StatusCodeDefinition> = {
  // ─── SUCCESS ─────────────────────────────────────────────────────────────────
  PST: {
    code: "PST",
    name: "Post / Transaction Réussie",
    category: "SUCCESS",
    severity: "nominal",
    summary:
      "Transaction acceptée, validée et imputée avec succès sur le compte client et le réseau.",
    technicalDetails:
      "Acquittement 200 OK reçu de l'OCS/IN et du switch télécom. Les compteurs d'usage et soldes ont été mis à jour.",
    rootCause: "Flux transactionnel nominal sans anomalie.",
    slaImpact:
      "Comptabilisé positivement dans le taux de disponibilité et le SLA de succès (>99.0%).",
    recoverySteps: ["Aucune action requise. Archiver dans les logs de réconciliation quotidienne."],
    occurrenceAdvice: "Comportement standard attendu sur toutes les plages horaires.",
    relatedCodes: ["PST1", "PST2", "PST7", "PST8", "PST9"],
  },
  PST1: {
    code: "PST1",
    name: "Post Recharge Directe",
    category: "SUCCESS",
    severity: "nominal",
    summary: "Recharge de crédit électronique créditée immédiatement sur la ligne prépayée.",
    technicalDetails: "Imputation directe sur le solde principal sans palier promotionnel.",
    rootCause: "Validation bancaire et acquittement OCS immédiats.",
    slaImpact: "Conforme aux exigences SLA de rechargement rapide (< 2 secondes).",
    recoverySteps: ["Aucune action nécessaire."],
    occurrenceAdvice: "Volume prédominant lors des pics de mi-journée.",
    relatedCodes: ["PST", "PST2"],
  },
  PST2: {
    code: "PST2",
    name: "Post Forfait & Data Bundle",
    category: "SUCCESS",
    severity: "nominal",
    summary: "Activation d'un forfait data/voix avec débit du solde ou prélèvement sur facture.",
    technicalDetails: "Appel du catalogue d'offres et provisionnement de la politique PCRF.",
    rootCause: "Activation de pass Internet ou d'option voix réussie.",
    slaImpact: "Conforme SLA.",
    recoverySteps: ["Vérification des quotas alloués dans le système de facturation."],
    occurrenceAdvice: "Pic habituel en fin de semaine et soirées.",
    relatedCodes: ["PST"],
  },
  PST7: {
    code: "PST7",
    name: "Post Règle B2B / Flotte Corporate",
    category: "SUCCESS",
    severity: "nominal",
    summary: "Paiement ou rechargement groupé pour compte entreprise ou flotte professionnelle.",
    technicalDetails: "Facturation centralisée au compte parent d'entreprise.",
    rootCause: "Autorisation du gestionnaire de flotte validée.",
    slaImpact: "Conforme SLA B2B prioritaire.",
    recoverySteps: ["Notification du gestionnaire de compte B2B."],
    occurrenceAdvice: "Généré aux heures ouvrables.",
    relatedCodes: ["PST"],
  },

  // ─── DECLINED ────────────────────────────────────────────────────────────────
  DCL: {
    code: "DCL",
    name: "Déclin Général (Declined)",
    category: "DECLINED",
    severity: "medium",
    summary: "Transaction refusée par le système de paiement ou la plateforme de médiation.",
    technicalDetails:
      "Rejet émis par le composant amont (banque, passerelle ou OCS) avec code de statut négatif.",
    rootCause: "Carte expirée, paramètres invalides ou refus de la banque émettrice.",
    slaImpact: "Dégrade le taux de succès global. Pris en compte dans le calcul de conversion.",
    recoverySteps: [
      "Vérifier le motif exact dans le champ REMARK ou ERROR_CODE.",
      "Inviter le client à revérifier ses informations de paiement ou essayer un autre canal.",
      "Consulter les alertes de passerelle si le volume DCL augmente anormalement (>5%).",
    ],
    occurrenceAdvice: "Taux nominal attendu : 1% à 3% du volume global.",
    relatedCodes: ["DCT", "DCA", "DCB", "DCR"],
  },
  DCT: {
    code: "DCT",
    name: "Déclin par Expiration de Délai (Timeout)",
    category: "DECLINED",
    severity: "high",
    summary:
      "Refus provoqué par l'absence de réponse de l'opérateur ou de la banque dans le temps imparti.",
    technicalDetails:
      "Timeout applicatif dépassé (généralement 15 à 30 secondes) sur le socket HTTP ou DIAMETER.",
    rootCause:
      "Surcharge temporaire du cœur de réseau, latence du lien interbancaire ou indisponibilité du switch OCS.",
    slaImpact:
      "Impact critique sur l'expérience client et non-respect du SLA de temps de réponse (<3s).",
    recoverySteps: [
      "Contrôler la charge CPU/mémoire et les temps de réponse du connecteur OCS/IN.",
      "Inspecter la connectivité VPN/IPsec avec l'agrégateur bancaire.",
      "Basculer temporairement le trafic vers la liaison redondante si le taux DCT dépasse 8%.",
    ],
    occurrenceAdvice: "Indique généralement un incident réseau ou une surcharge d'infrastructure.",
    relatedCodes: ["DCL", "TTO", "ERR_TIMEOUT"],
  },
  DCA: {
    code: "DCA",
    name: "Refus d'Autorisation Bancaire",
    category: "DECLINED",
    severity: "medium",
    summary:
      "Rejet par le serveur d'autorisation de la banque ou du réseau de cartes (GIM-TEL / CMI).",
    technicalDetails:
      "Code réponse ISO 8583 différent de 00 (ex: 05 Ne pas honorer, 14 Carte invalide).",
    rootCause: "Authentification 3D-Secure échouée, carte bloquée ou refus de l'émetteur.",
    slaImpact: "Responsabilité externe (hors SLA infrastructure télécom).",
    recoverySteps: [
      "Notifier le client que sa banque a refusé l'autorisation.",
      "Orienter l'utilisateur vers un autre moyen de paiement (Wallet mobile, e-Dinar, recharge physique).",
    ],
    occurrenceAdvice: "Fréquent en fin de mois ou lors d'erreurs de saisie OTP.",
    relatedCodes: ["DCL", "ERR_AUTH_FAILED"],
  },
  DCB: {
    code: "DCB",
    name: "Solde Insuffisant (Insufficient Balance)",
    category: "DECLINED",
    severity: "low",
    summary:
      "Refus causé par un solde de crédit ou de compte bancaire inférieur au montant de l'opération.",
    technicalDetails: "Échec de vérification du solde sur le compte prépayé ou le compte bancaire.",
    rootCause:
      "Fonds insuffisants sur le compte du client au moment de l'achat de forfait ou du transfert.",
    slaImpact: "Refus métier normal. Aucun impact sur le SLA technique d'infrastructure.",
    recoverySteps: [
      "Proposer au client une formule de micro-crédit d'urgence (SOS Solde).",
      "Suggérer un palier de forfait inférieur compatible avec le solde restant.",
    ],
    occurrenceAdvice: "Comportement normal des abonnés prépayés.",
    relatedCodes: ["DCL", "ERR_INSUFFICIENT_FUNDS"],
  },
  DCR: {
    code: "DCR",
    name: "Rejet de Routage (Routing Reject)",
    category: "DECLINED",
    severity: "high",
    summary: "Échec de routage de la transaction vers le commutateur ou le nœud destinataire.",
    technicalDetails:
      "La table de routage MSISDN ou le lookup HLR/HSS n'a pas trouvé de point de terminaison valide.",
    rootCause:
      "Numéro de téléphone non attribué, résilié, en cours de portabilité ou table de routage obsolète.",
    slaImpact:
      "Impact SLA modéré à élevé si causé par une désynchronisation des tables de portabilité.",
    recoverySteps: [
      "Vérifier la validité du préfixe MSISDN et le statut de portabilité (MNP).",
      "Rafraîchir les tables de routage de la passerelle USSD / Web.",
    ],
    occurrenceAdvice: "À surveiller particulièrement lors des campagnes de portabilité.",
    relatedCodes: ["DCL", "ERR_NETWORK"],
  },

  // ─── INSTANCE & HOLD ─────────────────────────────────────────────────────────
  HLD: {
    code: "HLD",
    name: "Mise en Instance (Hold)",
    category: "INSTANCE",
    severity: "medium",
    summary:
      "Transaction retenue en attente de vérification manuelle, conformité ou validation anti-fraude.",
    technicalDetails:
      "Score de risque anti-fraude suspect ou montant élevé déclenchant une revue opérationnelle.",
    rootCause: "Règles de conformité AML/KYC ou détection de vélocité anormale d'achats.",
    slaImpact: "Délai de traitement allongé (SLA de déblocage < 2 heures).",
    recoverySteps: [
      "Accéder au module de gestion des risques pour analyser le profil de transaction.",
      "Valider ou rejeter manuellement la transaction après vérification de l'identité du titulaire.",
      "Libérer les fonds si la transaction est légitime.",
    ],
    occurrenceAdvice: "Représente généralement moins de 0.5% du volume global.",
    relatedCodes: ["DBT", "TPP", "PRF"],
  },
  TPP: {
    code: "TPP",
    name: "Attente Partenaire Tiers (Third-Party Pending)",
    category: "INSTANCE",
    severity: "medium",
    summary:
      "Transaction en attente de la notification définitive du partenaire monétique ou opérateur distant.",
    technicalDetails: "Callback asynchrone / webhook en attente de réception.",
    rootCause: "Latence du système externe de compensation ou file d'attente d'envoi encombrée.",
    slaImpact:
      "La transaction reste ouverte jusqu'à expiration du délai maximal (SLA réconciliation).",
    recoverySteps: [
      "Vérifier l'état de l'endpoint webhook entrant et la réception des accusés.",
      "Lancer le processus de réconciliation (polling de statut) auprès du partenaire tiers.",
    ],
    occurrenceAdvice: "Surveiller les accumulations de transactions TPP de plus de 15 minutes.",
    relatedCodes: ["HLD", "TTO", "DBT"],
  },
  TTO: {
    code: "TTO",
    name: "Expiration Session Client (Timeout Pending)",
    category: "INSTANCE",
    severity: "low",
    summary:
      "Session de paiement expirée avant que le client n'ait validé la saisie de son code d'authentification.",
    technicalDetails:
      "Délai de session Web/USSD de 3 à 5 minutes dépassé sans action de l'utilisateur.",
    rootCause:
      "Abandon de la page de paiement par l'utilisateur ou interruption de connectivité mobile.",
    slaImpact: "Aucun impact sur le SLA technique. Indicateur d'abandon de panier.",
    recoverySteps: [
      "Clôturer automatiquement la réservation de solde après temporisation.",
      "Envoyer une notification push ou SMS de relance si autorisé.",
    ],
    occurrenceAdvice: "Pic habituel en fin de parcours de commande mobile.",
    relatedCodes: ["DCT", "HLD"],
  },
  DBT: {
    code: "DBT",
    name: "Statut Douteux (Doubt)",
    category: "INSTANCE",
    severity: "high",
    summary:
      "Incohérence détectée entre la passerelle marchande et le commutateur télécom (état incertain).",
    technicalDetails:
      "La passerelle a débité le compte bancaire mais la confirmation du crédit télécom a été perdue.",
    rootCause:
      "Coupure réseau survenue entre la phase de débit et la phase d'acquittement de la recharge.",
    slaImpact: "Risque financier et risque de contestation client élevé.",
    recoverySteps: [
      "Vérifier immédiatement l'état du journal d'imputation dans la base centrale OCS.",
      "Lancer le script de réconciliation automatique pour forcer l'imputation ou déclencher un remboursement (RFD).",
      "Contacter le client par SMS pour l'informer de la régularisation en cours.",
    ],
    occurrenceAdvice: "Nécessite un traitement prioritaire par l'équipe support & réconciliation.",
    relatedCodes: ["DBA", "RFD", "HLD"],
  },

  // ─── REFUND ──────────────────────────────────────────────────────────────────
  RFD: {
    code: "RFD",
    name: "Remboursement Validé (Refund)",
    category: "REFUND",
    severity: "low",
    summary:
      "Transaction annulée avec restitution intégrale des fonds sur le compte ou la carte de l'abonné.",
    technicalDetails:
      "Opération de crédit compensatoire émise vers l'acquéreur ou le portefeuille prépayé.",
    rootCause: "Contestation client résolue, transaction douteuse réconciliée ou double débit.",
    slaImpact: "Comptabilisé dans les flux de régularisation financière.",
    recoverySteps: [
      "Vérifier que le solde créditeur a bien été positionné sur le relevé de l'abonné.",
      "Clôturer le ticket d'incident associé dans l'outil de réclamation client.",
    ],
    occurrenceAdvice: "Flux normal de gestion des réclamations du service après-vente.",
    relatedCodes: ["RFD3", "RFD4", "DBT"],
  },

  // ─── SUBMITTED ───────────────────────────────────────────────────────────────
  SBM: {
    code: "SBM",
    name: "Soumise en File d'Attente (Submitted)",
    category: "SUBMITTED",
    severity: "nominal",
    summary:
      "Transaction prise en charge par la passerelle et placée dans la file d'attente asynchrone.",
    technicalDetails:
      "Message Kafka/RabbitMQ en cours d'acheminement vers le worker de facturation.",
    rootCause: "Traitement asynchrone standard pour lisser les pics de trafic.",
    slaImpact: "Doit passer à l'état PST ou DCL en moins de 5 secondes.",
    recoverySteps: [
      "Surveiller la profondeur de file (lag Kafka) si le nombre de transactions SBM s'accumule.",
    ],
    occurrenceAdvice: "État transitoire éphémère.",
    relatedCodes: ["PST", "HLD"],
  },

  // ─── ERROR CODES ─────────────────────────────────────────────────────────────
  ERR_TIMEOUT: {
    code: "ERR_TIMEOUT",
    name: "Erreur Expiration Délai Réseau (Network Timeout)",
    category: "ERROR_CODE",
    severity: "high",
    summary:
      "Le serveur distant ou le cœur de réseau n'a pas répondu dans le délai maximal configuré.",
    technicalDetails:
      "SocketTimeoutException ou Gateway Timeout 504 sur la liaison HTTP/REST/SOAP.",
    rootCause:
      "Congestion de la liaison IP, latence excessive du serveur de validation ou blocage de base de données.",
    slaImpact: "Violation des engagements de latence (<3000ms).",
    recoverySteps: [
      "Vérifier le statut du nœud OCS concerné et la latence moyenne de la passerelle.",
      "Activer le pool de serveurs de secours (failover) si la latence persiste.",
    ],
    occurrenceAdvice: "Vérifier si l'erreur est isolée à un opérateur partenaire ou globale.",
    relatedCodes: ["DCT", "TTO", "ERR_NETWORK"],
  },
  ERR_INSUFFICIENT_FUNDS: {
    code: "ERR_INSUFFICIENT_FUNDS",
    name: "Erreur Provision Insuffisante",
    category: "ERROR_CODE",
    severity: "low",
    summary:
      "Le solde du compte client est inférieur au montant requis pour réaliser l'opération demandée.",
    technicalDetails:
      "Échec de pré-autorisation : balance check retournant balance < required_amount.",
    rootCause: "Crédit téléphonique ou solde bancaire épuisé.",
    slaImpact: "Aucun impact SLA technique.",
    recoverySteps: [
      "Inviter le client à effectuer une recharge préalable.",
      "Proposer les options de secours (avance sur solde, SOS rechargement).",
    ],
    occurrenceAdvice: "Erreur usuelle en fin de mois ou après période de forte consommation.",
    relatedCodes: ["DCB", "DCL"],
  },
  ERR_AUTH_FAILED: {
    code: "ERR_AUTH_FAILED",
    name: "Erreur Échec d'Authentification",
    category: "ERROR_CODE",
    severity: "medium",
    summary: "Identifiants de sécurité, code secret PIN, token JWT ou OTP incorrects ou expirés.",
    technicalDetails: "HTTP 401 Unauthorized ou code de sécurité erroné lors du handshake.",
    rootCause: "Saisie erronée par l'abonné, certificat partenaire expiré ou clé API révoquée.",
    slaImpact:
      "Impact critique si causé par l'expiration d'un certificat système côté infrastructure.",
    recoverySteps: [
      "Vérifier la validité des certificats TLS et des secrets API dans le gestionnaire de coffre-fort.",
      "Si l'erreur concerne un abonné, réinitialiser le compteur de tentatives erronées après vérification d'identité.",
    ],
    occurrenceAdvice:
      "Si le volume explose soudainement, vérifier immédiatement la date d'expiration des certificats système.",
    relatedCodes: ["DCA", "DCL"],
  },
  ERR_NETWORK: {
    code: "ERR_NETWORK",
    name: "Erreur Liaison Réseau / Transport",
    category: "ERROR_CODE",
    severity: "critical",
    summary:
      "Interruption physique ou logique de la liaison de communication entre les systèmes télécom.",
    technicalDetails:
      "Connection refused, reset by peer ou DNS resolution failure sur le lien interbancaire/interopérateur.",
    rootCause:
      "Coupure de fibre, dysfonctionnement du tunnel VPN IPsec ou incident chez le fournisseur d'accès.",
    slaImpact:
      "Indisponibilité totale du canal concerné (Impact direct sur l'engagement SLA de disponibilité 99.9%).",
    recoverySteps: [
      "Déclencher immédiatement l'astreinte réseau (NOC niveau 2).",
      "Vérifier le statut des tunnels VPN et basculer sur le lien de secours SD-WAN / 4G backup.",
      "Diffuser un message d'information sur le statut de service aux centres d'appels.",
    ],
    occurrenceAdvice: "Incident majeur nécessitant l'ouverture d'un ticket prioritaire.",
    relatedCodes: ["ERR_TIMEOUT", "DCR"],
  },
  ERR_INVALID_FORMAT: {
    code: "ERR_INVALID_FORMAT",
    name: "Erreur Format de Requête Invalide",
    category: "ERROR_CODE",
    severity: "medium",
    summary:
      "Les paramètres transmis dans la transaction ne respectent pas le schéma de données attendu.",
    technicalDetails:
      "Erreur de validation de schéma JSON/XML (ex: numéro MSISDN à 7 chiffres au lieu de 8, montant négatif).",
    rootCause:
      "Bug applicatif dans l'application cliente ou mise à jour incomplète du firmware des TPE.",
    slaImpact: "Refus au niveau de la couche d'entrée d'API.",
    recoverySteps: [
      "Inspecter le payload de la requête dans les logs d'accès de la passerelle API.",
      "Vérifier le format de numéro national ou international (+216 pour la Tunisie).",
      "Déployer un correctif de validation côté frontend/mobile.",
    ],
    occurrenceAdvice: "Apparaît souvent suite à une mise à jour d'application cliente.",
    relatedCodes: ["DCL"],
  },
  ERR_RATE_LIMIT: {
    code: "ERR_RATE_LIMIT",
    name: "Erreur Dépassement de Quota (Throttling)",
    category: "ERROR_CODE",
    severity: "medium",
    summary:
      "Le volume de requêtes par seconde a dépassé le seuil de protection autorisé pour ce partenaire.",
    technicalDetails: "HTTP 429 Too Many Requests émis par le reverse-proxy ou l'API gateway.",
    rootCause:
      "Script automatisé en boucle, campagne marketing massive non coordonnée ou attaque par déni de service.",
    slaImpact: "Mécanisme d'auto-défense du cœur de réseau évitant l'écroulement de la plateforme.",
    recoverySteps: [
      "Identifier l'adresse IP source ou la clé API du partenaire à l'origine du pic.",
      "Ajuster temporairement les quotas de débit si le trafic correspond à une campagne commerciale validée.",
      "Configurer des temporisations exponentielles (backoff) sur les clients émetteurs.",
    ],
    occurrenceAdvice: "Surveiller les heures de lancement de promotions SMS.",
    relatedCodes: ["ERR_TIMEOUT", "DCL"],
  },
  ERR_CIRCUIT_BREAKER: {
    code: "ERR_CIRCUIT_BREAKER",
    name: "Disjoncteur de Protection Actif (Circuit Breaker)",
    category: "ERROR_CODE",
    severity: "high",
    summary:
      "L'appel vers le service distant a été court-circuité pour protéger l'infrastructure globale.",
    technicalDetails:
      "Le composant Resilience4j/Hystrix est passé à l'état OPEN après un taux d'échec supérieur au seuil critique.",
    rootCause: "Panne prolongée du partenaire ou de la base de données sous-jacente.",
    slaImpact: "Protection du système global au détriment des transactions individuelles.",
    recoverySteps: [
      "Attendre la période de demi-ouverture (Half-Open) du disjoncteur.",
      "Vérifier que le service aval a retrouvé un état de santé nominal avant de forcer le réarmement.",
    ],
    occurrenceAdvice: "Signe que le système de résilience a évité une panne en cascade.",
    relatedCodes: ["ERR_NETWORK", "ERR_TIMEOUT"],
  },
  ERR_DUPLICATE: {
    code: "ERR_DUPLICATE",
    name: "Erreur Transaction Doublon (Duplicate Transaction)",
    category: "ERROR_CODE",
    severity: "low",
    summary: "Une transaction avec un identifiant ou une empreinte identique a déjà été traitée.",
    technicalDetails:
      "Clé d'idempotence (idempotency key) déjà présente dans le cache Redis de déduplication.",
    rootCause:
      "Double-clic de l'utilisateur sur le bouton de paiement ou renvoi automatique par le terminal.",
    slaImpact: "Protection contre les doubles débits clients.",
    recoverySteps: [
      "Retourner le statut de la transaction initiale sans prélever à nouveau l'abonné.",
      "Vérifier que le bouton de soumission est correctement désactivé après le premier clic côté UI.",
    ],
    occurrenceAdvice: "Comportement normal évitant les réclamations de double facturation.",
    relatedCodes: ["PST", "DCL"],
  },
};

/**
 * Look up a status code or error code in the dictionary.
 * Performs uppercase matching and prefix/fallback resolution.
 */
export function lookupStatusCode(rawCode: string | null | undefined): StatusCodeDefinition {
  if (!rawCode) {
    return createFallbackDefinition("UNKNOWN", "Statut Non Défini", "other");
  }

  const clean = String(rawCode).trim().toUpperCase();

  // 1. Direct match
  if (TELECOM_STATUS_DICTIONARY[clean]) {
    return TELECOM_STATUS_DICTIONARY[clean];
  }

  // 2. Look for error prefix
  if (clean.startsWith("ERR_")) {
    const errorMatch = Object.values(TELECOM_STATUS_DICTIONARY).find(
      (def) => def.category === "ERROR_CODE" && clean.includes(def.code.replace("ERR_", "")),
    );
    if (errorMatch) return errorMatch;
  }

  // 3. Fallback based on known telecom status groups
  if (clean.startsWith("PST")) {
    return {
      ...TELECOM_STATUS_DICTIONARY.PST,
      code: clean,
      name: `Post / Succès (${clean})`,
    };
  }

  if (clean.startsWith("DCL") || clean.startsWith("RDCL") || clean.startsWith("SDL")) {
    return {
      ...TELECOM_STATUS_DICTIONARY.DCL,
      code: clean,
      name: `Déclin (${clean})`,
    };
  }

  if (clean.startsWith("HLD") || clean.startsWith("RHL") || clean.startsWith("PRF")) {
    return {
      ...TELECOM_STATUS_DICTIONARY.HLD,
      code: clean,
      name: `Instance / Hold (${clean})`,
    };
  }

  if (clean.startsWith("DBT") || clean.startsWith("DBA") || clean.startsWith("RDBT")) {
    return {
      ...TELECOM_STATUS_DICTIONARY.DBT,
      code: clean,
      name: `Statut Douteux (${clean})`,
    };
  }

  if (clean.startsWith("RFD")) {
    return {
      ...TELECOM_STATUS_DICTIONARY.RFD,
      code: clean,
      name: `Remboursement (${clean})`,
    };
  }

  return createFallbackDefinition(clean, `Statut Spécifique (${clean})`, "other");
}

function createFallbackDefinition(code: string, name: string, _type: string): StatusCodeDefinition {
  return {
    code,
    name,
    category: "DECLINED",
    severity: "medium",
    summary: `Code télécom "${code}" enregistré dans le jeu de données transactionnel.`,
    technicalDetails: `Code spécifique rapporté par la plateforme de médiation sans description étendue intégrée.`,
    rootCause: `Code d'état ou code d'erreur transactionnel personnalisé.`,
    slaImpact: `Évalué selon la règle sémantique associée dans la configuration télécom.`,
    recoverySteps: [
      `Consulter les logs de médiation pour ce code spécifique.`,
      `Contacter le responsable de l'infrastructure ou l'administrateur de données si ce code représente plus de 1% des transactions.`,
    ],
    occurrenceAdvice: `Vérifier la configuration du mapping de statuts dans l'onglet Configuration.`,
    relatedCodes: [],
  };
}

/**
 * Filter the dictionary by search query and optional category
 */
export function searchStatusDictionary(
  query: string = "",
  category?: StatusCategory | "ALL",
): StatusCodeDefinition[] {
  const q = query.trim().toLowerCase();
  return Object.values(TELECOM_STATUS_DICTIONARY).filter((def) => {
    if (category && category !== "ALL" && def.category !== category) {
      return false;
    }
    if (!q) return true;
    return (
      def.code.toLowerCase().includes(q) ||
      def.name.toLowerCase().includes(q) ||
      def.summary.toLowerCase().includes(q) ||
      def.rootCause.toLowerCase().includes(q) ||
      def.technicalDetails.toLowerCase().includes(q)
    );
  });
}
