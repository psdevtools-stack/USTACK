# Data Limitations

- Binance `BTCUSDT` is a USDT-denominated spot exchange series and only a proxy for the production CoinGecko BTC/USD feed.
- Binance monthly files are exchange klines, not CoinGecko observations. The production cadence and source methodology are different.
- Kline timestamps represent interval open time; the close is used as the point observation. Intraminute highs/lows are retained but do not trigger PriceShield by default.
- The normalized dataset has missing minutes. No interpolation or forward-fill is applied; gaps remain visible in quality reports.
- No Kraken or Coinbase secondary validation was performed in this acquisition pass.
- Binance archive files may be updated by the provider; local ZIP checksums and the manifest are required to identify the exact acquisition.
- The source repository README is MIT licensed, but raw archive redistribution and provider data terms require separate review before committing files.
- This dataset is suitable for controlled historical research after quality review, not proof of production behavior or provider execution costs.
