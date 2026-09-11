# Data Normalization

Binance monthly archives are retained unchanged under `data/priceshield/raw/binance/monthly/`. Extraction produces source-derived CSV files under `data/priceshield/raw/binance/extracted/`.

The normalizer emits `data/priceshield/normalized/binance-btcusdt-1m.csv` with:

```text
timestamp,priceUsd,open,high,low,close,volume,quoteVolume,tradeCount,source,sourceTimestamp
```

The `timestamp` is Binance kline open time normalized to ISO UTC. The `priceUsd`/PriceShield observation is the kline close. Binance `BTCUSDT` is preserved as the instrument identity; `priceUsd` is a simulator-compatible field name and does not mean the series is identical to BTC/USD.

Rows with malformed fields or invalid OHLC relationships are rejected from the normalized output and counted in the metadata sidecar. Exact duplicate rows are counted and one copy is retained. Conflicting values sharing a timestamp are recorded and excluded. Missing minutes are never interpolated or forward-filled.

Normalization is intended to be deterministic for the same ordered source files. The raw archives, checksums, manifest, normalized file, and metadata sidecar together provide the reproducibility record.
