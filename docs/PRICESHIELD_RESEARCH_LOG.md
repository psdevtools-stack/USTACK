# PriceShield Research Log

## Phase 2.1 start

- Date: 2026-09-03
- Scope: historical-data and simulation validation only.
- Initial repository state: dirty working tree with pre-existing production and documentation changes. Production PriceShield files were already modified before this phase and were not reverted.
- Repository data search: no suitable historical BTC/USD dataset found. Only the production `btc_prices` schema/export and synthetic simulator fixture were available.
- Dataset selected: none. No external source was downloaded and no market results were fabricated.
- Synthetic fixture: `simulation/data/example.csv`, used only for smoke tests.

## Implemented research controls

- Provenance and quality model for CSV/JSON inputs.
- Deterministic quality report output.
- Objective, transparent heuristic regime classifier.
- Ideal/base/stress execution assumptions with verified facts and unknowns separated.
- Treasury-only benchmark/value accounting and opportunity-cost metrics.
- Deterministic crash/restart and duplicate-worker scenario model.
- Comparison CSV/JSON and expanded threshold/confirmation sweep.

## Experiments run

- Simulator unit and data-quality tests.
- Synthetic comparison across all five strategies.
- Synthetic threshold/confirmation sweep.
- Quality report generation.

## Current result

The synthetic fixture is too short to support historical conclusions. The decision gate remains `MORE RESEARCH REQUIRED`. No parameters were selected, frozen, or promoted.

## Required next experiment

Acquire an approved long-duration BTC/USD dataset with timestamp provenance and licensing review. Record metadata, normalize without interpolation, produce the quality report, split chronologically into exploration/validation/out-of-sample periods, then run execution-sensitivity and regime-specific comparisons.
