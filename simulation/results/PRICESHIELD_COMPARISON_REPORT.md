# PriceShield Comparison Report

## Status

**MORE RESEARCH REQUIRED**

This report is a result-format placeholder for the first approved historical replay. No suitable historical BTC/USD dataset was available in the repository on 2026-09-03. The included example fixture is synthetic smoke-test data and must not be used as market evidence.

## Required report sections

- Dataset provenance and data-quality report
- Chronological exploration, validation, and out-of-sample splits
- Regime periods and heuristic criteria
- Ideal, base-assumption, and stress execution scenarios
- Benchmark portfolios: BTC buy-and-hold and USD stable
- Five-strategy comparison with downside, false-trigger, churn, cost, recovery, opportunity-cost, exposure, and operational metrics
- Flash-crash, sideways, threshold-chop, delay, failure, unknown, partial, and restart analysis
- Parameter sensitivity and robustness, without a single winner score
- Limitations and missing evidence

Generate machine-readable outputs with:

```powershell
npm run priceshield:quality -- --data <approved-dataset>
npm run priceshield:compare -- --data <approved-dataset>
npm run priceshield:sweep -- --data <approved-dataset>
```
