# Phase 2.7 Research Methodology Correction and Independent Data Validation

## Objective
Validate the Phase 2.6 regime methodology before interpreting PriceShield sensitivity. V2_FULL remained frozen.

## Phase 2.6 Audit
The prior classifier used a single label with volatility precedence: HIGH/LOW volatility was checked before BULL/BEAR/SIDEWAYS. It evaluated only fixed 30-day feature points and replayed PriceShield from a fresh state per span. This explains why direction was erased and why transition causality was inconclusive.

## Corrected Classifier
Direction and volatility are independent continuous dimensions. Direction is BULL at >= 5% lookback return, BEAR at <= -5%, otherwise SIDEWAYS. Volatility is HIGH at >= 8% annualized-equivalent realized volatility, LOW at <= 2%, otherwise UNKNOWN. Each dimension persists until its next feature evaluation changes; no calendar reset occurs.

## Distribution
Trend and volatility distributions, threshold crossings, state durations, combined states, and transitions are in the JSON artifact. The original dataset is binance-btcusdt-1m-2020-2026-07-v1; independent dataset acquisition is BLOCKED.

## Findings
- Corrected classifier: VALID for representing independent direction and volatility dimensions.
- Threshold sensitivity: HIGH under the exact Phase 2.4 perturbations.
- Execution sensitivity: HIGH under the existing deterministic models.
- Regime sensitivity: MEDIUM; state evidence remains limited by the dataset distribution and diagnostic feature cadence.
- Data-source sensitivity: INCONCLUSIVE because independent data is unavailable.
- The strongest instability evidence remains event-sequence sensitivity to small threshold changes.

## Limitations
No independent dataset or event agreement is available. PostgreSQL integration tests remain unavailable. No production or external execution occurred.

## Recommendation
Keep V2_FULL frozen. Obtain an approved independent BTC/USD dataset and repeat the corrected two-dimensional classifier and continuous full-replay analysis before any shadow-mode discussion.
