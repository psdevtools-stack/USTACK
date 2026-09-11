# PriceShield Simulation Findings

## Status

**Decision gate: MORE RESEARCH REQUIRED**

No suitable historical BTC/USD dataset was present in the repository at the start of Phase 2. The included `simulation/data/example.csv` is a synthetic smoke-test fixture, not market evidence. No claims about the best strategy or production parameters can be made from it.

## What was built

The isolated engine supports deterministic CSV/JSON loading, quality validation, rolling median/mean/EMA smoothing, five strategies, high-water references, fixed and volatility-adjusted thresholds, time/observation confirmation, hysteresis, cooldown, simulated execution outcomes, treasury-only balances, events, timelines, metrics, comparison, and parameter sweeps.

## Current synthetic smoke-test result

The example fixture contains only ten one-minute observations. With the default five-minute confirmation, the strategy comparison produced no completed protection events. A sweep with shorter synthetic confirmation settings demonstrated that threshold and confirmation duration materially affect trigger counts. This is command verification only and must not be interpreted as strategy evidence.

## Required questions and current answer

| Question | Finding |
| --- | --- |
| Does smoothing reduce false triggers? | Not established; requires noisy historical and labeled regime data. |
| Does smoothing delay protection too much? | Not established; measure time-to-protection during sharp crashes. |
| Does volatility adjustment improve performance? | Not established; compare bounded thresholds by volatility regime. |
| Does observation confirmation improve reliability? | The mechanism is implemented; reliability is untested on historical events. |
| Does hysteresis reduce churn? | The mechanism is implemented; requires repeated-crossing replay. |
| Does cooldown reduce unnecessary round trips? | The mechanism is implemented; requires swing and recovery replay. |
| Does conservative high-water perform better? | Requires recovery and long-decline periods. |
| Threshold sensitivity | Must be measured with sweeps and out-of-sample periods. |
| Flash crashes | Requires event detection and replay with realistic observation gaps and execution delay. |
| Sideways markets | Requires labeled/noise periods and cost assumptions. |
| Repeated crossings | Requires designed swing fixtures and historical segments. |
| Delayed execution | Model exists; historical impact is unmeasured. |
| Failed execution | Model exists; recovery/retry semantics need additional tests. |
| Unknown execution | Model preserves uncertainty; production policy still needs approval. |
| Best downside protection | No conclusion without historical data. |
| Most unnecessary conversions | No conclusion without historical data. |
| Estimated execution cost | Only configurable scenario estimates; no Blink cost claim. |
| Robust parameters | None established. |
| Dataset-dependent results | All performance results will be dataset- and assumption-dependent. |
| Evidence still missing | Historical data, labels, source-noise model, execution costs, out-of-sample validation, and operational review. |

## Important implementation limitations

Advanced regime labels for flash crashes, sideways markets, spikes, and wicks are not guessed by the engine. Their metrics remain zero until a documented classifier or labeled scenario input is added. The current simulator is therefore an honest replay foundation, not a completed quantitative validation study.

Additional hardening before relying on results should include a richer strategy state model for explicit UNKNOWN/PARTIAL execution blocking, a crash/restart replay harness, execution-attempt deduplication assertions, and independent tests for all five strategies across synthetic scenarios.

## Recommendation

**MORE RESEARCH REQUIRED.** The simulator is ready for controlled fixture development and historical replay once an approved dataset and execution assumptions are supplied. It is not ready to justify production PriceShield changes or shadow mode.

## Exact next step

Obtain an approved BTC/USD dataset with timestamp provenance and sufficient coverage across crash, recovery, sideways, high/low volatility, gap, and outage regimes. Define fee, spread, slippage, delay, and outcome assumptions. Add labeled synthetic scenario fixtures, then run exploration/validation/out-of-sample comparison and sensitivity reports. Keep production PriceShield untouched until those results and the reconciliation design are reviewed.
