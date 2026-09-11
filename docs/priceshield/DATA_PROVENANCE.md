# Data Provenance

## Binance kline semantics

The Binance public-data README states that spot kline archives are obtained from the Binance `/api/v3/klines` endpoint and contain open time, open, high, low, close, volume, close time, quote asset volume, number of trades, taker-buy volumes, and an ignore field. Spot archive timestamps from 2025 onward use microseconds; earlier files use milliseconds. The normalizer detects the unit from magnitude and emits ISO UTC timestamps.

The source timestamp is the **kline open time**, not the close time or local retrieval time. Each row represents the interval `[open_time, open_time + 60 seconds)`. The simulator's primary PriceShield observation is the kline close associated with that open-time observation. Intraminute high/low are retained for later analysis and are not used to trigger the strategy by default.

## Source distinction

- Production decision feed: CoinGecko BTC/USD.
- Research primary series: Binance spot BTCUSDT 1-minute.
- Meaning: BTCUSDT is a USDT-denominated exchange series used as a USD proxy, not an identical USD feed.
- Secondary sources: Kraken/Coinbase may validate anomalies only; their prices must not be merged into the primary series.

## Integrity and licensing notes

The official Binance public-data repository README documents the archive structure and checksum files and is MIT licensed. Archive redistribution and data-use terms must still be reviewed before committing raw files. Raw archives are ignored by Git and remain in the configurable research-data directory.

Every acquisition records the exact archive URL, checksum URL, local SHA-256, byte size, and acquisition timestamp in a manifest. Normalization records the transformation version and output metadata. No interpolation or forward-fill is performed.
