# Historical Data Register

## Primary dataset

- Provider: Binance public market data
- Market: Spot
- Symbol: `BTCUSDT`
- Interval: `1m`
- Intended coverage: 2020-01-01 through the latest complete monthly archive published by Binance at acquisition time
- Acquired coverage: 2020-01-01 through 2026-07-31 23:59 UTC
- Dataset version: `binance-btcusdt-1m-2020-2026-07-v1`
- Observations: 3,459,435
- Expected minute slots: 3,461,760
- Missing minute slots: 2,325
- Completeness: 99.9328%
- Longest gap: 21,300 seconds
- Source: `https://data.binance.vision/data/spot/monthly/klines/BTCUSDT/1m/`
- Repository documentation: `https://github.com/binance/binance-public-data`
- Local raw path: `data/priceshield/raw/binance/monthly/`
- Local normalized path: `data/priceshield/normalized/binance-btcusdt-1m.csv`

Binance BTCUSDT is not identical to BTC/USD. It is the primary exchange-series USD proxy for research. Production PriceShield currently uses CoinGecko BTC/USD. Later robustness work should compare the strategy against actual BTC/USD series where freely and legitimately available. Sources must not be blended into one price series.

## Acquisition

```powershell
npm run priceshield:data:download -- --dry-run
npm run priceshield:data:download
npm run priceshield:data:normalize
npm run priceshield:data:validate
```

The downloader discovers the latest published complete month by probing official archive URLs. It preserves ZIP files and checksum files, downloads through `.part` files, verifies SHA-256, and does not re-download an existing archive. Use `--start`, `--end`, `--raw-dir`, and `--output` to override defaults.

## Approval status

**NOT APPROVED - MORE DATA VALIDATION REQUIRED**

The acquisition pipeline is ready, but the dataset is not approved until the full range is acquired, normalized, quality-audited, archive consistency is checked, research splits are generated, and any critical anomalies are understood. No PriceShield parameter or production implementation is changed in this phase.
