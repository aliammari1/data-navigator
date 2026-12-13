---
name: chart-creation
description: Create a chart from dataset columns; choose a valid chart type, aggregation, ranking, and exact fields before calling make_chart.
---
Si le tour dispose d'un catalogue de métriques vérifiées (`list_metrics`), n'utilise pas les colonnes brutes : appelle `list_metrics`, puis `evaluate_metric`, et passe le `resultId` obtenu à `make_chart` via `result` avec les `x`/`y` field ids. Réserve `get_schema` et les graphiques x/y/aggregate aux tours sans catalogue de métriques.
1. Use get_schema to identify exact columns of the active dataset. x and y are column identifiers, not titles or invented output aliases. For example, "Channel Type" is not valid unless that exact column exists.
2. Choose aggregate from none, count, sum, avg, min, max. Never invent names like channel_count. count is a category-frequency chart: supply the real category column as x and omit y. The runtime derives y from x and counts non-null category values; any supplied y is ignored. Other aggregations require a real y measure column. Use sum only for a real monetary/quantity column.
3. Choose bar or horizontal-bar for comparisons, line/area for chronological trends, pie/donut for nonnegative shares, scatter for numeric pairs. Put human-friendly labels in title, never in x/y.
4. Call make_chart once the fields and metric are verified. For rankings, specify sort desc and limit 5 or 10. For time trends, preserve chronological ordering rather than ordering by magnitude.
5. If a tool rejects a call, correct the named parameter using its allowed values and schema. Do not repeat unchanged failed arguments. If no column represents the requested business concept, ask a focused clarification rather than substituting a guess.
Synthetic data may be supplied only when the user explicitly requests an example; data is not a way to invent or transcribe real report figures. A report's canals section is not a raw SQL table. To retrieve report data use get_report_context, not read_skill.
Read references/examples.md only for worked examples. Chart acceptance means the renderer will resolve the chart, not that rendering has already succeeded.
