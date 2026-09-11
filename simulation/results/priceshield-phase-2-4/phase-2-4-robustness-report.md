# PriceShield Phase 2.4 Robustness Investigation

## Objective
Determine whether the Phase 2.3 HIGHLY SENSITIVE classification is driven by one parameter, parameter interactions, architecture, or insufficient evidence. This is research-only; no parameter was selected or changed.

## Frozen Baseline
V2_FULL, dataset binance-btcusdt-1m-2020-2026-07-v1, SHA-256 06e3b4214d529e2a02b9b2e3ed0c75321b6fd980b8277206d68403543e087931. Validation and OOS boundaries are inherited unchanged from Phase 2.3.

## Existing Methodology
Phase 2.3 used six small perturbations: threshold base +/-0.002, cooldown +/-300 seconds, and confirmation duration +/-60 seconds. It classified sensitivity only from the validation-return range and recorded no event-level overlap. That was incomplete because it omitted event sequence stability and used OOS only as an observation. This Phase 2.4 run keeps those perturbations, evaluates validation and OOS separately, and adds event timestamp overlap, protection counts, protected time, whipsaws, drawdown, and opportunity cost.

## Parameter Sensitivity Ranking
1. threshold-lower (threshold.base): validation return impact 11.92 pp, drawdown impact 0.88 pp, switch impact 10, event overlap 5.7%.
2. threshold-higher (threshold.base): validation return impact 6.22 pp, drawdown impact 1.83 pp, switch impact 12, event overlap 7.6%.
3. confirmation-longer (confirmationDurationSeconds): validation return impact 1.64 pp, drawdown impact 0.79 pp, switch impact 6, event overlap 0.0%.
4. confirmation-shorter (confirmationDurationSeconds): validation return impact 0.25 pp, drawdown impact 0.26 pp, switch impact 2, event overlap 0.0%.
5. cooldown-shorter (cooldown.durationSeconds): validation return impact 0.00 pp, drawdown impact 0.00 pp, switch impact 0, event overlap 100.0%.
6. cooldown-longer (cooldown.durationSeconds): validation return impact 0.00 pp, drawdown impact 0.00 pp, switch impact 0, event overlap 100.0%.

## Event-Level Stability
The frozen validation event sequence has 131 execution events and the frozen OOS sequence has 41. Perturbations with materially different event sequences (validation overlap below 80% or switch change above 5) were: threshold-lower, threshold-higher, confirmation-longer, confirmation-shorter.

## Structural Findings
Threshold perturbations are the dominant tested source of sensitivity when they materially alter event sequences and returns. Cooldown and confirmation perturbations are secondary in this grid. This does not prove the architecture is robust: the grid is intentionally small, execution-model sensitivity is not isolated here, and event overlap is timestamp-exact. The evidence supports parameter sensitivity, with possible threshold/confirmation interaction, rather than a conclusion that the sample is too small.

## Limitations
No optimization was performed. OOS results were not used for selection. This analysis does not test alternative trend detectors, feed sources, execution venues, or longer independent datasets. The six-hour/5% whipsaw rule remains a research convention. PostgreSQL-backed integration tests were unavailable because the local PostgreSQL dependency was not running; this does not invalidate the historical simulation tests.

## Recommendation
Keep V2_FULL frozen. Expand research with regime-stratified and execution-model perturbations, review event chronology, and validate on an independently sourced BTC/USD dataset before any shadow-mode consideration.
