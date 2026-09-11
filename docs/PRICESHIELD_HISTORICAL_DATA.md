# PriceShield Historical Data Register

## Dataset status

Phase 2.2 acquired and normalized the official Binance BTCUSDT 1-minute monthly archive from 2020-01 through 2026-07. The dataset is a USDT-denominated exchange series used as a USD proxy, not an identical reconstruction of the production CoinGecko BTC/USD feed.

## Required dataset

The acquired dataset contains long multi-regime BTCUSDT history at one-minute resolution. Record whether each timestamp is a candle open, candle close, trade, index observation, or provider retrieval time. Normalize internally to UTC without interpolating missing market observations.

Recommended local layout:

```text
simulation/data/raw/<provider-dataset>.csv
simulation/data/normalized/<dataset-id>.csv
simulation/results/data-quality/<dataset-id>.json
```

Required normalized CSV columns:

```csv
timestamp,priceUsd,source,sourceTimestamp,receivedTimestamp
```

## Provenance record

Before replay, create metadata containing provider, instrument, quote currency, resolution, timestamp semantics, timezone, retrieval date, coverage dates, source URL, license/redistribution status, and transformation notes. Do not commit raw data unless the provider permits redistribution.

## Candidate source policy

A source is acceptable only after the research owner approves its terms, timestamp semantics, coverage, and methodology. Random scraping and undocumented downloads are not acceptable. If data cannot be committed, store the documented retrieval procedure and expected local filename instead.

## Current fixture

`simulation/data/example.csv` is synthetic, generated for deterministic smoke tests only. It has no external provenance and must not be used to select a production strategy or parameters.

## Current acquired dataset

Dataset version: `binance-btcusdt-1m-2020-2026-07-v1`.

Coverage is 2020-01-01 through 2026-07-31 23:59 UTC. The normalized dataset has 3,459,435 observations, 2,325 missing minute slots, no duplicate or conflicting timestamps, and no invalid OHLC rows. See `docs/priceshield/DATA_QUALITY_REPORT.md`.
