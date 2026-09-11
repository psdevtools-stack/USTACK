# PriceShield Simulator Architecture

## Scope and safety boundary

The simulator is an offline, deterministic research tool. It imports no production PriceShield, treasury, database, Blink, webhook, notification, or balance code. It has no database connection and no network calls. All execution is mathematical and uses simulated treasury balances only.

Production code remains under `src/`; simulation code is under `simulation/` and is run directly with `tsx`.

## Data flow

```text
CSV/JSON -> loader and validation -> normalized observations -> strategy
                                      -> replay clock -> simulated execution
                                      -> event log, timeline, metrics -> JSON/CSV results
```

`PriceObservation` preserves timestamp, BTC/USD price, optional source metadata, validity, and stale status. The loader sorts observations, reports invalid prices, duplicate/non-monotonic timestamps, and large gaps. It does not invent source timestamps.

## Strategy interface

`PriceShieldStrategy` exposes `initialize`, `onPriceObservation`, and `getState`. Every strategy receives the same normalized observation sequence. `StatefulStrategy` implements the shared state machine and supports `CURRENT_BASELINE`, `V2_SMOOTHED_FIXED`, `V2_VOLATILITY_ADAPTIVE`, `V2_OBSERVATION_CONFIRMATION`, and `V2_FULL`.

The baseline intentionally models raw prices, a high-water reference, 2% entry, five-minute confirmation, same-line recovery, no hysteresis, and no cooldown. Candidate defaults enable only the features named by each strategy. Configuration can override candidate values for experiments.

## Replay and simulated time

`replay()` feeds observations in chronological order. Timestamps in the dataset are the only clock. Execution delay advances the recorded execution timestamp but does not make network or wall-clock calls. Simulation IDs hash dataset identity, strategy, configuration, and observations, making repeated runs reproducible.

## Execution model

`simulateExecution()` models sell and buy actions with configurable delay, fee, spread, slippage, and deterministic seeded outcome rates for SUCCESS, FAILED, UNKNOWN, and PARTIAL. No real provider call occurs. UNKNOWN is never treated as confirmed success.

## Metrics and events

The replay records state/decision events, execution records, and a time series containing price, reference, thresholds, state, and BTC exposure. Metrics cover conversions, round trips, execution costs, drawdown, time protected, feed quality, and unresolved/failed/partial/unknown executions. Some advanced classification metrics, such as flash-crash and sideways labels, remain explicit follow-up work because they require a documented regime detector rather than arbitrary heuristics.

## Output format

A simulation run writes `simulation/results/<simulation-id>/summary.json`, `events.json`, `metrics.json`, `config.json`, and `timeline.csv`. Comparison writes `simulation/results/comparison.json`; sweep writes `simulation/results/sweep.json`.

The timeline CSV is intentionally chart-friendly. It can be plotted by any approved analysis tool without adding a production visualization dependency.

## Adding strategies

Add a strategy mode/configuration in `simulation/strategies.ts` and preserve the common interface. Do not import a production service. A strategy should describe decisions; the replay owns execution, event recording, and metrics so comparisons remain fair.

## Commands

```text
npm run priceshield:simulate -- --strategy CURRENT_BASELINE --data simulation/data/btc_usd.csv
npm run priceshield:compare -- --data simulation/data/btc_usd.csv
npm run priceshield:sweep -- --data simulation/data/btc_usd.csv
npm run test:priceshield
```

The included `simulation/data/example.csv` is synthetic and exists only for smoke tests and command verification. It is not historical market evidence.
