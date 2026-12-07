---
name: telecom-report
description: Interpret the active telecom report, its business channels, transaction volumes, successful amounts, statuses, and reporting period.
---
Call get_report_context for the needed section: for channels use {"section":"canals","sortBy":"total","limit":5}. canals is report data, not a resource path for read_skill. Read references/metrics.md for metric definitions before comparing volume and money.
For top channels by volume and amount, retrieve canals twice: sortBy total and sortBy amount, limit 5. These are independent rankings. Preserve the returned period and provenance.
Use the report's business classifications directly. Never invent a canals SQL table or join report objects to dataset metadata. If the report is unavailable, use data-analysis and verify the required classification and measures before querying raw rows.
Return a concise table for each ranking, with clearly named units. Never relabel successful transaction count as revenue. If amount does not establish accounting revenue, label it successful transaction amount and explain the distinction.
