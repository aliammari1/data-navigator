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
stopWhen: Chaque métrique demandée dispose d'un résultat de comparaison vérifié ou est explicitement marquée indisponible, et chaque hypothèse indique sa prochaine vérification.
---
Exécute le playbook `/ecarts` sur le périmètre figé du tour :
1. Vérifie que `datasetId`, `period` et `comparison` sont définis ; sinon émets un seul `request_clarification` avant tout calcul.
2. `evaluate_metric` exécute les recettes enregistrées pour la période active et ignore `compare`. Pour chaque métrique pertinente et la dimension canal métier, obtiens d'abord le résultat vérifié de la période active. Pour la période de comparaison, n'utilise un résultat vérifié que si le périmètre figé du tour contient déjà une recette enregistrée pour cette période ; sinon marque l'écart « indisponible » et demande une clarification plutôt que d'imaginer un résultat comparatif.
3. Calcule l'écart à partir des deux résultats vérifiés avec leurs `resultId` respectifs ; n'attribue jamais l'écart à un seul `resultId` vérifié. Appelle `record_finding` pour séparer strictement les `constat` des `hypothese` (statut `a-verifier`, jamais `etabli`, avec `nextCheckFr`).
4. En cas de nouvelle preuve contredisant un constat ou une hypothèse, rappelle `record_finding` avec `findingId` et `status: "contredit"` sans réécrire l'énoncé initial.
5. Marque toute comparaison sans résultat vérifié des deux périodes comme indisponible : un `constat` d'écart exige les deux `resultId`.
