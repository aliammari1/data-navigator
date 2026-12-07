---
name: ecarts
description: Playbook /ecarts — Diagnostic structuré des écarts entre la période active et sa période de comparaison, en séparant constats vérifiés et hypothèses.
requiredScope:
  - datasetId
  - period
  - comparison
allowedTools:
  - list_metrics
  - evaluate_metric
  - make_chart
  - record_finding
  - request_clarification
requiredEvidence:
  - comparison-result-per-metric
outputSections:
  - perimetre-comparaison
  - constats-verifies
  - hypotheses-a-verifier
  - prochaines-verifications
stopWhen: Chaque métrique demandée dispose d'un résultat de comparaison vérifié et chaque hypothèse indique sa prochaine vérification.
---
Exécute le playbook `/ecarts` sur le périmètre figé du tour :
1. Vérifie que `datasetId`, `period` et `comparison` sont définis ; sinon émets un seul `request_clarification` avant tout calcul.
2. Appelle `list_metrics` puis `evaluate_metric` avec `compare: true` sur chaque métrique pertinente et sur la dimension canal métier.
3. Appelle `record_finding` pour séparer strictement les `constat` (toujours appuyés sur des `resultId`) des `hypothese` (statut `a-verifier`, jamais `etabli`, avec `nextCheckFr`).
4. En cas de nouvelle preuve contredisant un constat ou une hypothèse, rappelle `record_finding` avec `findingId` et `status: "contredit"` sans réécrire l'énoncé initial.
