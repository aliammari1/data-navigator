# Synthetic schema examples
These legacy examples use raw dataset columns and apply only when the turn has no verified metric catalog. With a metric catalog, call `list_metrics`, then `evaluate_metric`, then `make_chart` with `result` and the result's `x`/`y` field ids, for example {"chart_type":"bar","result":"<resultId>","x":"<fieldId>","y":"<fieldId>","title":"..."}.
These identifiers are examples; replace them with exact get_schema columns.
If get_schema returns CHANNEL and AMOUNT:
Category frequency: {"chart_type":"bar","x":"CHANNEL","aggregate":"count","title":"Nombre de transactions par canal","sort":"desc","limit":5}
Amount comparison: {"chart_type":"horizontal-bar","x":"CHANNEL","y":"AMOUNT","aggregate":"sum","title":"Montant par canal","sort":"desc","limit":5}
COUNT(CHANNEL) excludes null CHANNEL values. SUM(AMOUNT) alone does not apply business-success or refund rules; do not label it revenue unless those definitions are satisfied by the dataset.
Skill files teach workflows. Report sections contain live evidence: read_skill(name="telecom-report") loads instructions; get_report_context(section="canals", sortBy="total", limit=5) retrieves ranked counts.
