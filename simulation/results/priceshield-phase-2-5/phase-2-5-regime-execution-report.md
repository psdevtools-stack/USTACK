# Phase 2.5 Regime-Stratified and Execution-Model Robustness Research

## Objective
Investigate whether Phase 2.4 HIGH sensitivity is regime-dependent, execution-amplified, data-source-dependent, or structurally broader. V2_FULL remained frozen and no optimization occurred.

## Frozen Baseline
Dataset: binance-btcusdt-1m-2020-2026-07-v1. Strategy: V2_FULL. Configuration SHA-256: 06e3b4214d529e2a02b9b2e3ed0c75321b6fd980b8277206d68403543e087931.

## Independent Dataset
Unavailable in the existing repository. The synthetic example dataset was not treated as an independent BTC/USD source. Data-source sensitivity is therefore INCONCLUSIVE, not favorable by assumption.

## Regime Methodology
Fixed 30-day windows. Bull is window return >= +5%; bear <= -5%; sideways otherwise. High volatility is annualized-equivalent realized 1-minute RMS >= 8%; low volatility <= 2%. Labels may overlap. No labels were selected after seeing performance.

## Results
Machine-readable regime, threshold, execution, reconciliation limitation, and event-overlap results are in phase-2-5-regime-execution.json. Threshold sensitivity is HIGH; execution sensitivity is HIGH.

## Interpretation
The Phase 2.4 threshold sensitivity remains HIGH in the tested regime-stratified diagnostic. The independent-data question is INCONCLUSIVE because no second real BTC/USD dataset was available. Regime sub-runs are diagnostic because each fixed window resets strategy state; they must not be read as a continuous investment result.

## Limitations and Recommendation
Do not change V2_FULL or enter shadow mode. Obtain and approve an independent BTC/USD dataset, then repeat reconciliation and state-continuous regime analysis. Review event chronology and execution assumptions before any deployment decision.
