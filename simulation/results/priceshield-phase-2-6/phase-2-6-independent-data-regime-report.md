# Phase 2.6 Independent Data Validation and State-Continuous Regime Analysis

## Objective
Close the independent-data and fixed-window gaps without changing V2_FULL or using OOS for selection.

## Frozen Baseline
V2_FULL on binance-btcusdt-1m-2020-2026-07-v1. SHA-256: 06e3b4214d529e2a02b9b2e3ed0c75321b6fd980b8277206d68403543e087931. Original dataset SHA-256: ca142a3a14c9358b37ba7d4a0db97f3b4c1cce9bfa70295faacb2ed0c56edaf5. The configuration was not changed.

## Independent Dataset and Reconciliation
Independent dataset acquisition: BLOCKED. No approved independent real BTC/USD source was available or retrieved; no copied or synthetic substitute was used. Dataset reconciliation and event agreement are therefore INCONCLUSIVE/BLOCKED.

## Continuous Regime Methodology
A fixed 43200-minute feature window is evaluated at fixed feature boundaries. A regime persists until the next evaluation changes its label. Bull requires window return >= 5% with volatility below 8%; bear requires <= -5%; sideways is otherwise between the volatility bounds; high volatility overrides direction at >= 8%; low volatility overrides direction at <= 2%.

## High-Volatility Investigation
Minimum, maximum, mean, median, standard deviation, percentiles, observations above threshold, qualifying spans, and longest duration are recorded in the JSON artifact. The threshold was not lowered after inspection.

## Findings
1. Does HIGH threshold sensitivity remain? YES, classified HIGH in continuous-regime diagnostics.
2. Is it concentrated in a market state? The available continuous spans are dominated by the fixed volatility override; state-specific evidence is therefore limited and not sufficient to isolate one state.
3. Is it concentrated at transitions? Transition diagnostics are recorded; no causal conclusion is claimed because regime spans reset strategy state.
4. Does execution sensitivity remain HIGH? YES under the existing deterministic execution models.
5. Does independent data change decisions? INCONCLUSIVE because acquisition is blocked.
6. Is high-volatility behavior adequately represented? Only diagnostically: qualifying spans exist under the fixed definition, but independent-data validation is absent and the state-reset design limits inference.
7. Strongest evidence for structural instability: small threshold changes alter execution events while the frozen hash remains fixed; this is evidence of decision-mechanism sensitivity, not proof of production-level architectural failure.

## Results
The JSON artifact contains continuous spans, frozen V2_FULL metrics by regime, threshold sensitivity, execution sensitivity by regime, transition diagnostics, volatility distribution, and provenance. Threshold sensitivity is HIGH; regime sensitivity is INCONCLUSIVE; execution sensitivity is HIGH.

## Limitations
Independent-data validation is blocked. Event agreement across providers cannot be calculated. Continuous regime runs reset strategy state at each span, so regime metrics are diagnostic rather than cumulative portfolio performance. PostgreSQL integration tests remain unavailable because local PostgreSQL is not running.

## Recommendation
Obtain and approve an independent BTC/USD dataset, reconcile it without modification, then repeat state-continuous analysis. Keep V2_FULL frozen and do not enter shadow mode.
