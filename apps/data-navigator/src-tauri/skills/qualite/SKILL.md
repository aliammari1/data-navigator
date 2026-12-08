---
name: qualite
description: Playbook /qualite — Contrôle qualité et complétude des données de la période active (couverture journalière, valeurs nulles, anomalies de statuts).
requiredScope:
  - datasetId
  - period
allowedTools:
  - list_metrics
  - evaluate_metric
  - get_schema
  - profile_column
  - record_finding
  - request_clarification
requiredEvidence:
  - completeness-check
outputSections:
  - couverture-periode
  - completude-champs
  - anomalies-constatees
  - actions-correctives
stopWhen: Les contrôles de complétude et les anomalies identifiées sont documentés avec leurs résultats vérifiés ou marqués indisponibles.
---
Exécute le playbook `/qualite` sur le périmètre figé du tour :
1. Vérifie que `datasetId` et `period` sont définis ; sinon émets un seul `request_clarification`.
2. Évalue les métriques vérifiées via `list_metrics` et `evaluate_metric`. Le champ `completeness` ne signale que les limites que l'évaluateur détecte réellement (aujourd'hui les dénominateurs nuls) : ne lui fais pas porter les jours incomplets, devises mixtes ou catégories nulles. Établis ces conditions avec `get_schema`, `profile_column` et les résultats, ou marque-les indisponibles.
3. Enregistre chaque anomalie vérifiée comme `constat` via `record_finding` et toute piste d'explication comme `hypothese` (`a-verifier`).
4. Restitue un bilan qualité clair en français avec les limites exactes de couverture.
