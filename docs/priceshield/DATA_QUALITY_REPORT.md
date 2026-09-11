# Binance BTCUSDT 1m Data Quality Report

**Dataset version:** `binance-btcusdt-1m-2020-2026-07-v1`

**Audit date:** 2026-09-04

## Coverage

- Provider: Binance
- Market: Spot
- Symbol: `BTCUSDT` (USDT USD proxy, not exact BTC/USD)
- Coverage: 2020-01-01 00:00:00 UTC through 2026-07-31 23:59:00 UTC
- Expected minute slots: 3,461,760
- Actual normalized observations: 3,459,435
- Completeness: 99.9328%
- Missing minute slots: 2,325
- Longest gap: 21,300 seconds (355 minutes)
- Median interval: 60 seconds
- Average interval: 60.0403 seconds

## Validation

- Invalid prices: 0
- Zero prices: 0
- Negative prices: 0
- Malformed Binance rows: 0
- Invalid OHLC relationships: 0
- Exact duplicate rows: 0
- Conflicting duplicate timestamps: 0
- Out-of-order observations after normalization: 0
- Price jumps above the 25% review threshold: 0

The 2,325 missing minutes are preserved as gaps. They were not interpolated or forward-filled. Gap locations are recorded in the machine-readable quality report and the largest gaps require regime-aware review before final strategy conclusions.

## Machine-readable evidence

`simulation/results/data-quality/binance-btcusdt-1m.json`

The normalized file's Binance-specific metadata sidecar is:

`data/priceshield/normalized/binance-btcusdt-1m.csv.metadata.json`

Raw archive checksums and sizes are recorded in:

`data/priceshield/raw/binance/monthly/manifest.json`

## Approval

**APPROVED WITH DOCUMENTED LIMITATIONS**

The dataset is suitable for controlled PriceShield research because provenance, timestamp semantics, normalization, quality checks, deterministic period splitting, and missing-data behavior are documented. Limitations remain: BTCUSDT is a USDT proxy for the production CoinGecko BTC/USD feed, Binance archive files can be revised, no secondary Kraken/Coinbase cross-check was performed in this phase, and the missing-minute periods require care around event attribution.
