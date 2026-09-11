# Research Periods

The acquired dataset `binance-btcusdt-1m-2020-2026-07-v1` is split chronologically to prevent future-data leakage:

- `EXPLORATION`: first 50% of the normalized time span. Used for debugging and initial parameter exploration only.
- `VALIDATION`: next 25%. Used to compare candidate configurations and freeze a candidate configuration.
- `OUT_OF_SAMPLE`: final 25%. Used once for final evaluation and not for tuning.

The split boundaries are calculated from the first and last valid observation timestamps by `simulation/periods.ts`. Observations are not randomly shuffled. Rolling calculations must use only observations at or before the current timestamp.

These are time-based research splits, not claims that each split has identical market-regime composition. Regime labels are heuristic and should be reported alongside the split.

Computed split for the acquired dataset:

- `EXPLORATION`: 2020-01-01 00:00 UTC through 2023-04-16 23:59:30 UTC, 1,728,555 observations.
- `VALIDATION`: 2023-04-16 23:59:30 UTC through 2024-12-07 23:59:15 UTC, 865,440 observations.
- `OUT_OF_SAMPLE`: 2024-12-07 23:59:15 UTC through 2026-07-31 23:59 UTC, 865,440 observations.
