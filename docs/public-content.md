# Public content

This repository is public: pull requests, issues, comments, reviews, commit messages, tests, and documentation are all visible.

- Don't include confidential information: credentials or tokens, personal or customer data, real telecom datasets, generated DuckDB/parquet dumps, pairing codes, or data from internal sources such as telemetry queries, experiment scorecards, and cost reports
- Aggregates derived from real data (volumes, amounts, counts, rates) are confidential too — describe conclusions qualitatively in PR/commit text. Numbers you measured yourself (tests, benchmarks, synthetic fixtures) are fine as long as they aren't cost figures
- Fixtures must be synthetic and deterministic (see `scripts/generate-telecom-*.mjs`); never add a real extract as a test fixture
- Check the text of a pull request, issue, comment or commit message against these rules before you publish it. Commit messages can't be changed after they are merged
