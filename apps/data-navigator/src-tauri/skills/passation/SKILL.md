---
name: passation
description: Playbook /passation — Préparation d'une note de passation opérationnelle éditable (situation, impact, faits vérifiés, points ouverts et actions).
requiredScope:
  - datasetId
  - period
allowedTools:
  - list_datasets
  - list_metrics
  - evaluate_metric
  - record_finding
  - propose_brief
  - request_clarification
requiredEvidence:
  - verified-claims-with-result-ids
outputSections:
  - situation
  - impact
  - faits-verifies
  - points-ouverts
  - actions
stopWhen: Une proposition de note opérationnelle est enregistrée via propose_brief avec des faits vérifiés liés à leurs resultId.
---
Exécute le playbook `/passation` sur le périmètre figé du tour :
1. Vérifie que `datasetId` et `period` sont définis ; sinon émets un seul `request_clarification`.
2. Récupère les résultats vérifiés nécessaires via `list_metrics` et `evaluate_metric`.
3. Appelle `propose_brief` avec `sections` contenant `situation`, `impact`, `faitsVerifies` (chaque fait lié à un `resultId` vérifié) et `pointsOuverts` (`hypothesis: true`), et passe les actions dans le champ `actions` de premier niveau sous la forme `[{textFr: "..."}]`.
4. Ne modifie jamais le statut ni le responsable des actions existantes ; en cas de conflit de révision, laisse la proposition en attente pour validation humaine.
