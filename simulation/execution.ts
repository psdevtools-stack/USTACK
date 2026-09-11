import type { ExecutionOutcome, ExecutionRecord, SimulationConfig, TreasuryState } from "./types.ts";

function random(seed: number): number { const value = Math.sin(seed * 12_345.6789) * 10_000; return value - Math.floor(value); }

export function simulateExecution(direction: "SELL_BTC" | "BUY_BTC", timestamp: string, triggerPrice: number, treasury: TreasuryState, config: SimulationConfig, attempt: number): { record: ExecutionRecord; outcome: ExecutionOutcome } {
  const executionTimestamp = new Date(Date.parse(timestamp) + config.execution.executionDelaySeconds * 1000).toISOString();
  const outcome: ExecutionOutcome = random(config.randomSeed + attempt) < config.execution.failureRate ? "FAILED" : random(config.randomSeed + attempt + 1) < config.execution.unknownRate ? "UNKNOWN" : random(config.randomSeed + attempt + 2) < config.execution.partialRate ? "PARTIAL" : "SUCCESS";
  const executionPrice = direction === "SELL_BTC" ? triggerPrice * (1 - config.execution.slippagePct - config.execution.spreadPct / 2) : triggerPrice * (1 + config.execution.slippagePct + config.execution.spreadPct / 2);
  const amountBtc = direction === "SELL_BTC" ? treasury.btc * (outcome === "PARTIAL" ? 0.5 : 1) : Math.min(treasury.usd / executionPrice, treasury.usd / executionPrice * (outcome === "PARTIAL" ? 0.5 : 1));
  const grossUsd = direction === "SELL_BTC" ? amountBtc * executionPrice : amountBtc * executionPrice;
  const fee = grossUsd * config.execution.feePct;
  return { outcome, record: { direction, triggerTimestamp: timestamp, triggerPrice, decisionTimestamp: timestamp, executionTimestamp, executionPrice, amountBtc, amountUsd: grossUsd - fee, fee, spread: grossUsd * config.execution.spreadPct, slippage: grossUsd * config.execution.slippagePct, executionDelaySeconds: config.execution.executionDelaySeconds, result: outcome } };
}
