---
name: bilan
description: Playbook /bilan — Synthèse opérationnelle de la période active avec indicateurs vérifiés, répartition par canal métier et faits marquants.
requiredScope:
  - datasetId
  - period
allowedTools:
  - list_metrics
  - evaluate_metric
  - make_chart
  - record_finding
  - propose_brief
  - request_clarification
requiredEvidence:
  - verified-metric
outputSections:
  - situation
  - indicateurs-cles
  - repartition-canaux
  - points-attention
stopWhen: Toutes les sections obligatoires sont remplies à partir de résultats vérifiés ou explicitement marquées indisponibles.
---
Exécute le playbook `/bilan` sur le périmètre figé du tour :
1. Vérifie que le périmètre (`datasetId`, `period`) est complet ; sinon émets un seul `request_clarification` avant tout calcul.
2. Appelle `list_metrics` puis `evaluate_metric` pour les indicateurs clés (volume, transactions réussies, montant réussi, taux de succès) et la ventilation par canal métier.
3. Enregistre les constats établis via `record_finding` avec les `resultId` correspondants.
4. Présente la synthèse structurée en français sans jamais confondre volume, montant réussi et taux de succès. Pour le montant réussi, indique la devise/unité, la période et la source ; si la devise ou la définition du revenu est absente des preuves, dis-le explicitement plutôt que de présenter le montant comme un revenu net.
