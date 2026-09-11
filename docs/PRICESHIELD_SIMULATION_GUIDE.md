# PriceShield Simulation Guide

## Dataset format

Use CSV with a header:

```csv
timestamp,priceUsd,source,sourceTimestamp,receivedTimestamp
2026-01-01T00:00:00Z,88420.32,approved-source,,
```

`timestamp` and positive finite `priceUsd` are required. Optional source fields are retained when present; do not fabricate them. JSON is also accepted as an array of `PriceObservation` objects.

The loader sorts input chronologically, marks invalid rows, reports duplicate/non-monotonic timestamps and gaps over ten minutes, and does not turn bad prices into valid prices.

## Commands

```powershell
npm run test:priceshield
npm run priceshield:simulate -- --strategy CURRENT_BASELINE --data simulation/data/btc_usd.csv
npm run priceshield:simulate -- --strategy V2_FULL --data simulation/data/btc_usd.csv --config simulation/configs/v2-full.json
npm run priceshield:compare -- --data simulation/data/btc_usd.csv
npm run priceshield:sweep -- --data simulation/data/btc_usd.csv
```

Available strategies:

- `CURRENT_BASELINE`
- `V2_SMOOTHED_FIXED`
- `V2_VOLATILITY_ADAPTIVE`
- `V2_OBSERVATION_CONFIRMATION`
- `V2_FULL`

## Configuration

Pass a JSON file containing any subset of the configuration. Important fields include `confirmationDurationSeconds`, `minimumObservations`, `smoothing`, `threshold`, `hysteresis`, `cooldown`, `referencePolicy`, and `execution`. Execution rates are simulation assumptions only, not verified Blink costs.

## Results

Each run writes deterministic JSON and timeline CSV under `simulation/results/<simulation-id>`. The simulator does not write production tables or balances. Existing results should be treated as disposable research artifacts and should not be committed as historical evidence unless the dataset and assumptions are recorded.

## Data-quality and scenario coverage

Use datasets or generated fixtures containing normal movement, slow declines, sharp and flash crashes, recoveries, sideways/high-noise periods, gaps, stale observations, invalid values, spikes, wicks, and repeated threshold crossings. The current fixture is synthetic and intentionally small.

For publication-quality findings, split exploration, validation, and out-of-sample periods. Do not select parameters and report them on the same data as independent evidence.

## Charting

The engine exports `timeline.csv` and structured event/metrics JSON. These are the chart inputs for price/state, exposure, drawdown, conversion cost, and state timeline charts. No chart dependency is installed in the production application.
