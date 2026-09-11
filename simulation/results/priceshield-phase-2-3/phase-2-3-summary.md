# PriceShield Phase 2.3

Decision: CONDITIONAL - Requires Research Review

Dataset: binance-btcusdt-1m-2020-2026-07-v1. Binance BTCUSDT is a USDT proxy for production CoinGecko BTC/USD. Results are descriptive historical research, not production evidence.

## Periods
Periods use contiguous, non-overlapping half-open index intervals [start,end). Validation boundary: 2024-12-07T23:59:15.000Z; exact validation last observation: 2024-12-07T23:59:00.000Z; OOS boundary: 2024-12-07T23:59:15.000Z; exact OOS first observation: 2024-12-08T00:00:00.000Z; exact OOS last observation: 2026-07-31T23:59:00.000Z. No observation is duplicated between periods.

## Frozen Configuration
The frozen candidate is V2_FULL. Its configuration hash is 06e3b4214d529e2a02b9b2e3ed0c75321b6fd980b8277206d68403543e087931; OOS values were not used to select or alter it.

## Validation
V2_FULL: return 24.02%, final portfolio value $37583.20, portfolio maximum drawdown 15.00%, switches 131, whipsaws 1, execution cost $0.00.

## Out Of Sample
| Strategy | Return | Final value | Portfolio max drawdown | BTC max drawdown | Switches | Whipsaws | Execution cost | Missed upside |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| BUY_AND_HOLD | -37.04% | $62887.88 | 54.10% | 54.10% | 0 | 0 | $0.00 | 0.00% |
| ALWAYS_STABLE | 0.00% | $99880.00 | 0.00% | 54.10% | 0 | 0 | $0.00 | -37.04% |
| CURRENT_BASELINE | -26.02% | $73891.09 | 35.72% | 54.10% | 119 | 0 | $29453.16 | -11.02% |
| SIMPLE_DEFENSIVE | -23.10% | $76812.24 | 27.50% | 54.10% | 43 | 0 | $11129.44 | -13.94% |
| V2_FULL | -14.49% | $85403.48 | 20.80% | 54.10% | 41 | 0 | $10944.16 | -22.54% |

Cost sensitivity is reported in cost-sensitivity.json. Robustness classification: HIGHLY SENSITIVE. Drawdown events, whipsaw events, and compact accounting audits are included in the JSON artifacts. Protection effectiveness and limitations remain descriptive historical evidence only. This correction pass does not authorize shadow mode or production execution.
