# PriceShield Data Quality

The simulator's loader calculates a machine-readable quality report for every input. The report includes observation count, valid/invalid prices, zero and negative values, duplicate timestamps, out-of-order rows, extreme jumps, coverage, expected/missing observations, and interval statistics.

Run a report with:

```powershell
npm run priceshield:quality -- --data simulation/data/example.csv
```

Reports are written to `simulation/results/data-quality/<dataset-id>.json`. The current example fixture is synthetic and is not market evidence. Missing observations are reported; the loader does not interpolate them.

Quality rules:

- Required timestamp must parse as a date.
- Price must be finite and strictly positive.
- Internal timestamps are normalized to ISO UTC.
- Input is sorted for replay, while out-of-order source rows are reported.
- Exact duplicate timestamps are reported.
- Gaps greater than ten minutes are reported.
- A price jump above 25% between adjacent valid rows is flagged for review, not silently removed.
- Source and timestamp semantics are metadata obligations; they are not inferred from a filename.
