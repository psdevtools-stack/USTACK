import type { PriceObservation, SimulationResult } from "./types.ts";

export interface BenchmarkResult { name: string; startValueUsd: number; endValueUsd: number; returnPct: number; maxDrawdownPct: number; }

export function benchmarkPortfolios(observations: PriceObservation[], result: SimulationResult): BenchmarkResult[] {
  const startPrice = observations[0]?.priceUsd ?? 0;
  const endPrice = observations.at(-1)?.priceUsd ?? startPrice;
  const startValue = result.config.initialBtc * startPrice + result.config.initialUsd;
  const endValue = result.timeline.at(-1) ? result.timeline.at(-1)!.price * result.config.initialBtc + result.config.initialUsd : startValue;
  return [
    { name: "100%_BTC_BUY_AND_HOLD", startValueUsd: startValue, endValueUsd: result.config.initialBtc * endPrice + result.config.initialUsd, returnPct: startValue ? (endPrice * result.config.initialBtc + result.config.initialUsd) / startValue * 100 - 100 : 0, maxDrawdownPct: result.metrics.maximumDrawdownPct },
    { name: "100%_USD_STABLE", startValueUsd: startValue, endValueUsd: startValue, returnPct: 0, maxDrawdownPct: 0 },
    { name: result.strategy, startValueUsd: startValue, endValueUsd: endValue, returnPct: startValue ? (endValue / startValue - 1) * 100 : 0, maxDrawdownPct: result.metrics.maximumDrawdownPct },
  ];
}
