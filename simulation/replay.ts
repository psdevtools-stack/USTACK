import { createHash } from "node:crypto";
import { simulateExecution } from "./execution.ts";
import { validateObservation } from "./data.ts";
import { createStrategy } from "./strategies.ts";
import type { DrawdownEvent, PortfolioAudit, PriceObservation, SimulationConfig, SimulationEvent, SimulationMetrics, SimulationResult, WhipsawEvent } from "./types.ts";

export interface ReplayOptions { recordTimeline?: boolean; recordEvents?: boolean; simulationId?: string; startIndex?: number; endIndex?: number; }

export function replay(observations: PriceObservation[], strategyName: string, config: SimulationConfig, dataset = "inline", options: ReplayOptions = {}): SimulationResult {
  const strategy = createStrategy(strategyName, config);
  const events: SimulationEvent[] = [];
  const executions = [] as SimulationResult["executions"];
  const timeline: SimulationResult["timeline"] = [];
    const startIndex = Math.max(0, options.startIndex ?? 0);
    const endIndex = Math.min(options.endIndex ?? observations.length, observations.length);
  const firstObservation = observations[startIndex];
  const lastObservation = observations[endIndex - 1];
  let previous: PriceObservation | undefined;
  let attempt = 0;
  let peak = 0;
  let maxDrawdown = 0;
  let portfolioPeak = 0;
  let portfolioPeakTimestamp = firstObservation?.timestamp ?? "";
  let portfolioMaximumDrawdownPct = 0;
  let activeDrawdown: { peakTimestamp: string; peakValue: number; troughTimestamp: string; troughValue: number; state: SimulationResult["timeline"][number]["state"] } | null = null;
  const drawdownEvents: DrawdownEvent[] = [];
  const whipsawEvents: WhipsawEvent[] = [];
  let protectionEntry: { timestamp: string; price: number } | null = null;
  const pendingWhipsaws: Array<{ protectionEntryTimestamp: string; protectionExitTimestamp: string; entryPrice: number; exitPrice: number; opportunityCostUsd: number; opportunityCostPct: number; expiresAt: number }> = [];
  let drawdownSum = 0;
  let protectedSeconds = 0;
  let lastProtectedAt: number | null = null;
  let previousConversionAt: number | null = null;
  const conversionIntervals: number[] = [];
  const drawdownsBefore: number[] = [];
  const drawdownsAfter: number[] = [];
  let stale = 0; let invalid = 0; let gaps = 0;
  let minimumPortfolioValue = Number.POSITIVE_INFINITY;
  let minimumBtcBalance = Number.POSITIVE_INFINITY;
  let minimumUsdBalance = Number.POSITIVE_INFINITY;
  let maximumBtcBalance = 0;
  let maximumUsdBalance = 0;
  const negativeBalanceEvents: PortfolioAudit["negativeBalanceEvents"] = [];
  for (let observationIndex = startIndex; observationIndex < endIndex; observationIndex++) {
    const observation = observations[observationIndex]!;
    const quality = validateObservation(observation, previous, config.staleAfterSeconds);
    if (!quality.valid) invalid++;
    if (quality.stale) stale++;
    if (quality.gap) gaps++;
    if (quality.gap && options.recordEvents !== false) events.push(event(observation, strategyName, "FEED_GAP", strategy.getState().state, "WAIT", "observation gap"));
    const before = strategy.getState();
    const decision = strategy.onPriceObservation({ ...observation, isValid: quality.valid, isStale: quality.stale });
    if (options.recordEvents !== false && !quality.valid) events.push(event(observation, strategyName, "FEED_INVALID", before.state, decision.state, "invalid price"));
    else if (options.recordEvents !== false && quality.stale) events.push(event(observation, strategyName, "FEED_STALE", before.state, decision.state, "stale observation"));
    if (options.recordEvents !== false && decision.reason !== "HOLD_BTC" && decision.reason !== "HOLD_PROTECTED" && decision.reason !== "PROTECTION_CONFIRMING" && decision.reason !== "RECOVERY_CONFIRMING" && decision.reason !== "WAIT") events.push(event(observation, strategyName, decision.reason, before.state, decision.state, decision.reason));
    if (decision.decision === "ENTER_PROTECTION" || decision.decision === "RECOVER_TO_BTC") {
      const direction = decision.decision === "ENTER_PROTECTION" ? "SELL_BTC" : "BUY_BTC";
      const execution = simulateExecution(direction, observation.timestamp, decision.price, strategy.getState(), config, attempt++);
      executions.push(execution.record);
      const executionEvent = execution.outcome === "SUCCESS" ? `${direction === "SELL_BTC" ? "PROTECTION" : "RECOVERY"}_EXECUTED` : `${direction === "SELL_BTC" ? "PROTECTION" : "RECOVERY"}_${execution.outcome}`;
      if (options.recordEvents !== false) events.push(event(observation, strategyName, executionEvent, before.state, decision.state, `execution ${execution.outcome}`, { direction }));
      strategy.applyExecution(direction, execution.outcome, execution.record.executionTimestamp, execution.record.amountBtc, execution.record.amountUsd, execution.record.fee);
      const now = Date.parse(observation.timestamp);
      if (previousConversionAt !== null) conversionIntervals.push(Math.max(0, now - previousConversionAt) / 1000);
      previousConversionAt = now;
      if (direction === "SELL_BTC") { drawdownsBefore.push(peak ? (peak - decision.price) / peak * 100 : 0); if (strategy.getState().state !== "BTC") { lastProtectedAt = now; protectionEntry = { timestamp: observation.timestamp, price: decision.price }; } }
      else if (lastProtectedAt !== null) {
        drawdownsAfter.push(peak ? (peak - decision.price) / peak * 100 : 0); lastProtectedAt = null;
        if (protectionEntry) {
          const recoveryState = strategy.getState();
          const recoveryValue = recoveryState.btc * decision.price + recoveryState.usd;
          const holdValue = config.initialBtc * decision.price + config.initialUsd;
          const opportunityCostUsd = Math.max(0, holdValue - recoveryValue);
          pendingWhipsaws.push({ protectionEntryTimestamp: protectionEntry.timestamp, protectionExitTimestamp: observation.timestamp, entryPrice: protectionEntry.price, exitPrice: decision.price, opportunityCostUsd, opportunityCostPct: holdValue ? opportunityCostUsd / holdValue * 100 : 0, expiresAt: now + 6 * 60 * 60 * 1000 });
          protectionEntry = null;
        }
      }
    }
    const state = strategy.getState();
    peak = Math.max(peak, observation.priceUsd);
    const drawdown = peak ? (peak - observation.priceUsd) / peak * 100 : 0;
    maxDrawdown = Math.max(maxDrawdown, drawdown);
    if (state.state === "PROTECTED" || state.state === "COOLDOWN" || state.state === "CONFIRMING_RECOVERY") { if (lastProtectedAt !== null && previous) protectedSeconds += Math.max(0, Date.parse(observation.timestamp) - Date.parse(previous.timestamp)) / 1000; }
    const portfolioValueUsd = state.btc * observation.priceUsd + state.usd;
    if (portfolioValueUsd >= portfolioPeak) {
      if (activeDrawdown && activeDrawdown.troughValue < activeDrawdown.peakValue * 0.95) drawdownEvents.push(makeDrawdown(activeDrawdown, observation.timestamp, strategyName));
      portfolioPeak = portfolioValueUsd; portfolioPeakTimestamp = observation.timestamp; activeDrawdown = null;
    } else {
      const portfolioDrawdown = portfolioPeak ? (portfolioPeak - portfolioValueUsd) / portfolioPeak * 100 : 0;
      portfolioMaximumDrawdownPct = Math.max(portfolioMaximumDrawdownPct, portfolioDrawdown); drawdownSum += portfolioDrawdown;
      if (!activeDrawdown && portfolioDrawdown >= 5) activeDrawdown = { peakTimestamp: portfolioPeakTimestamp, peakValue: portfolioPeak, troughTimestamp: observation.timestamp, troughValue: portfolioValueUsd, state: state.state };
      else if (activeDrawdown && portfolioValueUsd < activeDrawdown.troughValue) { activeDrawdown.troughTimestamp = observation.timestamp; activeDrawdown.troughValue = portfolioValueUsd; activeDrawdown.state = state.state; }
    }
    for (let index = pendingWhipsaws.length - 1; index >= 0; index--) {
      const pending = pendingWhipsaws[index]!;
      const now = Date.parse(observation.timestamp);
      if (now <= pending.expiresAt && observation.priceUsd >= pending.exitPrice * 1.05 && pending.opportunityCostUsd > 0) { whipsawEvents.push({ ...pending, reversalTimestamp: observation.timestamp, reversalPrice: observation.priceUsd }); pendingWhipsaws.splice(index, 1); }
      else if (now > pending.expiresAt) pendingWhipsaws.splice(index, 1);
    }
    minimumPortfolioValue = Math.min(minimumPortfolioValue, portfolioValueUsd); minimumBtcBalance = Math.min(minimumBtcBalance, state.btc); minimumUsdBalance = Math.min(minimumUsdBalance, state.usd); maximumBtcBalance = Math.max(maximumBtcBalance, state.btc); maximumUsdBalance = Math.max(maximumUsdBalance, state.usd);
    if (state.btc < -1e-9 || state.usd < -1e-9) negativeBalanceEvents.push({ timestamp: observation.timestamp, btcBalance: state.btc, usdBalance: state.usd });
    if (options.recordTimeline !== false) timeline.push({ timestamp: observation.timestamp, price: observation.priceUsd, referencePrice: state.referencePrice, entryThreshold: state.entryThreshold, recoveryThreshold: state.recoveryThreshold, state: state.state, btcBalance: state.btc, usdBalance: state.usd, portfolioValueUsd, btcExposurePct: portfolioValueUsd > 0 ? state.btc * observation.priceUsd / portfolioValueUsd * 100 : 0 });
    previous = observation;
  }
  const success = executions.filter((execution) => execution.result === "SUCCESS");
  const initialValue = (config.initialBtc * (firstObservation?.priceUsd ?? 1)) + config.initialUsd;
  const finalValue = strategy.getState().btc * (lastObservation?.priceUsd ?? firstObservation?.priceUsd ?? 1) + strategy.getState().usd;
  const buyHoldFinalValue = (config.initialBtc * (lastObservation?.priceUsd ?? firstObservation?.priceUsd ?? 1)) + config.initialUsd;
  const metrics: SimulationMetrics = { protectionTriggers: executions.filter((e) => e.direction === "SELL_BTC").length, successfulProtections: success.filter((e) => e.direction === "SELL_BTC").length, recoveryEvents: executions.filter((e) => e.direction === "BUY_BTC").length, successfulRecoveries: success.filter((e) => e.direction === "BUY_BTC").length, falseTriggers: 0, flashCrashTriggers: 0, sidewaysTriggers: 0, spikeTriggers: 0, btcToUsdConversions: executions.filter((e) => e.direction === "SELL_BTC").length, usdToBtcConversions: executions.filter((e) => e.direction === "BUY_BTC").length, roundTrips: Math.min(executions.filter((e) => e.direction === "SELL_BTC").length, executions.filter((e) => e.direction === "BUY_BTC").length), averageTimeBetweenConversionsSeconds: conversionIntervals.length ? conversionIntervals.reduce((a, b) => a + b, 0) / conversionIntervals.length : null, shortestRoundTripSeconds: conversionIntervals.length ? Math.min(...conversionIntervals) : null, feesPaid: executions.reduce((sum, e) => sum + e.fee, 0), spreadCost: executions.reduce((sum, e) => sum + e.spread, 0), slippageCost: executions.reduce((sum, e) => sum + e.slippage, 0), totalExecutionCost: executions.reduce((sum, e) => sum + e.fee + e.spread + e.slippage, 0), costPctOfInitialValue: initialValue ? executions.reduce((sum, e) => sum + e.fee + e.spread + e.slippage, 0) / initialValue * 100 : 0, averageDrawdownPct: observations.length ? drawdownSum / observations.length : 0, maximumDrawdownPct: maxDrawdown, averageDrawdownBeforeProtectionPct: drawdownsBefore.length ? drawdownsBefore.reduce((a, b) => a + b, 0) / drawdownsBefore.length : null, averageDrawdownAfterProtectionPct: drawdownsAfter.length ? drawdownsAfter.reduce((a, b) => a + b, 0) / drawdownsAfter.length : null, drawdownReductionPct: null, timeToProtectionSeconds: null, percentageTimeProtected: observations.length > 1 ? protectedSeconds / Math.max(1, (Date.parse(observations.at(-1)?.timestamp ?? observations[0]?.timestamp ?? "") - Date.parse(observations[0]?.timestamp ?? "")) / 1000) * 100 : 0, staleObservations: stale, invalidObservations: invalid, feedGaps: gaps, unresolvedExecutions: executions.filter((e) => e.result === "UNKNOWN").length, failedExecutions: executions.filter((e) => e.result === "FAILED").length, partialExecutions: executions.filter((e) => e.result === "PARTIAL").length, unknownExecutions: executions.filter((e) => e.result === "UNKNOWN").length, repeatedExecutionAttempts: 0, initialPortfolioValueUsd: initialValue, finalPortfolioValueUsd: finalValue, btcBuyAndHoldReturnPct: initialValue ? (buyHoldFinalValue / initialValue - 1) * 100 : 0, strategyReturnPct: initialValue ? (finalValue / initialValue - 1) * 100 : 0, opportunityCostVsBtcPct: initialValue ? ((buyHoldFinalValue - finalValue) / initialValue) * 100 : 0, missedUpsideAfterProtectionPct: 0 };
  if (activeDrawdown && activeDrawdown.troughValue < activeDrawdown.peakValue * 0.95) drawdownEvents.push(makeDrawdown(activeDrawdown, null, strategyName));
  const totalExecutionCost = executions.reduce((sum, execution) => sum + execution.fee + execution.spread + execution.slippage, 0);
  const unresolvedExecutions = executions.filter((execution) => execution.result === "UNKNOWN").length;
  Object.assign(metrics, { maximumDrawdownPct: portfolioMaximumDrawdownPct, portfolioMaximumDrawdownPct, underlyingBtcMaximumDrawdownPct: maxDrawdown });
  const audit: PortfolioAudit = { startingPortfolioValueUsd: initialValue, endingPortfolioValueUsd: finalValue, minimumPortfolioValueUsd: Number.isFinite(minimumPortfolioValue) ? minimumPortfolioValue : initialValue, minimumBtcBalance: Number.isFinite(minimumBtcBalance) ? minimumBtcBalance : config.initialBtc, minimumUsdBalance: Number.isFinite(minimumUsdBalance) ? minimumUsdBalance : config.initialUsd, maximumBtcBalance, maximumUsdBalance, executionCount: executions.length, totalExecutionCost, unresolvedExecutions, negativeBalanceEvents };
  const simulationId = options.simulationId ?? createHash("sha256").update(JSON.stringify({ dataset, strategy: strategyName, config, start: firstObservation?.timestamp, end: lastObservation?.timestamp, count: endIndex - startIndex })).digest("hex").slice(0, 16);
  return { simulationId, dataset, strategy: strategyName, dateRange: { start: firstObservation?.timestamp ?? null, end: lastObservation?.timestamp ?? null }, config, metrics, events, executions, audit, drawdownEvents, whipsawEvents, timeline };
}
function makeDrawdown(drawdown: { peakTimestamp: string; peakValue: number; troughTimestamp: string; troughValue: number; state: SimulationResult["timeline"][number]["state"] }, recoveryTimestamp: string | null, strategy: string): DrawdownEvent { return { peakTimestamp: drawdown.peakTimestamp, peakPortfolioValueUsd: drawdown.peakValue, troughTimestamp: drawdown.troughTimestamp, troughPortfolioValueUsd: drawdown.troughValue, drawdownPct: (drawdown.peakValue - drawdown.troughValue) / drawdown.peakValue * 100, drawdownAmountUsd: drawdown.peakValue - drawdown.troughValue, recoveryTimestamp, recoveryDurationSeconds: recoveryTimestamp ? (Date.parse(recoveryTimestamp) - Date.parse(drawdown.peakTimestamp)) / 1000 : null, strategy, stateAtTrough: drawdown.state }; }
function event(observation: PriceObservation, strategy: string, type: string, stateBefore: SimulationResult["timeline"][number]["state"], stateAfter: SimulationResult["timeline"][number]["state"], reason: string, metadata?: Record<string, unknown>): SimulationEvent { return { timestamp: observation.timestamp, type, strategy, price: observation.priceUsd, stateBefore, stateAfter, reason, metadata }; }
