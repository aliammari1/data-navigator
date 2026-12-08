# Report metrics
canals is a JSON section of the precomputed report, not a database table.
total: transaction count (volume).
success: successful transaction count, not money.
canals.amount: sum of transaction amounts satisfying the report's businessSuccess rule, in dataset currency; statuses.amount sums all transaction amounts for each status. Neither is automatically net accounting revenue.
successRatePercent and sharePercent: percentages on a 0–100 scale.
Channel key/label: business classifications derived by the report; not necessarily raw CHANNEL values.
Use source, table, computedAt, activePeriod and units from tool output. Compare metrics from the same snapshot and scope. Missing currency or revenue definitions must stay explicit.
