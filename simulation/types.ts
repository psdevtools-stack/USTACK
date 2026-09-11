export type StrategyState = "BTC" | "CONFIRMING_PROTECTION" | "PROTECTED" | "COOLDOWN" | "CONFIRMING_RECOVERY" | "WAIT";
export type Decision = "HOLD_BTC" | "CONFIRMING_PROTECTION" | "ENTER_PROTECTION" | "HOLD_PROTECTED" | "CONFIRMING_RECOVERY" | "RECOVER_TO_BTC" | "WAIT";
export type ExecutionOutcome = "SUCCESS" | "FAILED" | "UNKNOWN" | "PARTIAL";

export interface PriceObservation {
  timestamp: string;
  priceUsd: number;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  volume?: number;
  quoteVolume?: number;
  tradeCount?: number;
  source?: string;
  sourceTimestamp?: string;
  receivedTimestamp?: string;
  isValid?: boolean;
  isStale?: boolean;
}

export interface HistoricalDatasetMetadata {
  datasetId: string;
  provider: string;
  instrument: string;
  quoteCurrency: string;
  resolution: string;
  timestampSemantics: string;
  timezone: string;
  retrievedAt: string;
  coverageStart: string | null;
  coverageEnd: string | null;
  sourceUrl?: string;
  license?: string;
  transformationNotes?: string[];
}

export interface BinanceDataQuality {
  malformedRows: number;
  invalidOhlcRows: number;
  duplicateRows: number;
  conflictingTimestamps: number;
  conflicts: Array<{ timestamp: string; files: string[]; values: number[][] }>;
}

export interface DataQualityReport {
  datasetId: string;
  metadata: HistoricalDatasetMetadata;
  observations: number;
  validObservations: number;
  invalidObservations: number;
  duplicateTimestamps: number;
  outOfOrderObservations: number;
  zeroPrices: number;
  negativePrices: number;
  extremeJumps: number;
  firstTimestamp: string | null;
  lastTimestamp: string | null;
  totalDurationSeconds: number;
  expectedObservations: number | null;
  missingObservations: number | null;
  longestGapSeconds: number;
  averageIntervalSeconds: number | null;
  medianIntervalSeconds: number | null;
  maximumIntervalSeconds: number | null;
  warnings: string[];
}

export interface SimulationConfig {
  initialBtc: number;
  initialUsd: number;
  staleAfterSeconds: number;
  confirmationDurationSeconds: number;
  minimumObservations: number;
  smoothing: { enabled: boolean; method: "none" | "median" | "mean" | "ema"; windowSize: number; emaAlpha: number };
  threshold: { base: number; minimum: number; maximum: number; volatilityAdjustment: boolean; volatilityWindow: number; volatilityCoefficient: number };
  hysteresis: { enabled: boolean; pct: number };
  cooldown: { enabled: boolean; durationSeconds: number };
  referencePolicy: "conservative" | "recovery_reset";
  execution: { executionDelaySeconds: number; feePct: number; slippagePct: number; spreadPct: number; failureRate: number; unknownRate: number; partialRate: number };
  randomSeed: number;
}

export interface SimulationEvent {
  timestamp: string;
  type: string;
  strategy: string;
  price: number;
  stateBefore: StrategyState;
  stateAfter: StrategyState;
  reason: string;
  metadata?: Record<string, unknown>;
}

export interface ExecutionRecord {
  direction: "SELL_BTC" | "BUY_BTC";
  triggerTimestamp: string;
  triggerPrice: number;
  decisionTimestamp: string;
  executionTimestamp: string;
  executionPrice: number;
  amountBtc: number;
  amountUsd: number;
  fee: number;
  spread: number;
  slippage: number;
  executionDelaySeconds: number;
  result: ExecutionOutcome;
}

export interface TreasuryState {
  btc: number;
  usd: number;
  feesPaid: number;
  state: StrategyState;
  referencePrice: number;
  entryThreshold: number;
  recoveryThreshold: number;
  cooldownUntil: string | null;
}

export interface SimulationMetrics {
  protectionTriggers: number;
  successfulProtections: number;
  recoveryEvents: number;
  successfulRecoveries: number;
  falseTriggers: number;
  flashCrashTriggers: number;
  sidewaysTriggers: number;
  spikeTriggers: number;
  btcToUsdConversions: number;
  usdToBtcConversions: number;
  roundTrips: number;
  averageTimeBetweenConversionsSeconds: number | null;
  shortestRoundTripSeconds: number | null;
  feesPaid: number;
  spreadCost: number;
  slippageCost: number;
  totalExecutionCost: number;
  costPctOfInitialValue: number;
  averageDrawdownPct: number;
  maximumDrawdownPct: number;
  averageDrawdownBeforeProtectionPct: number | null;
  averageDrawdownAfterProtectionPct: number | null;
  drawdownReductionPct: number | null;
  timeToProtectionSeconds: number | null;
  percentageTimeProtected: number;
  staleObservations: number;
  invalidObservations: number;
  feedGaps: number;
  unresolvedExecutions: number;
  failedExecutions: number;
  partialExecutions: number;
  unknownExecutions: number;
  repeatedExecutionAttempts: number;
  initialPortfolioValueUsd: number;
  finalPortfolioValueUsd: number;
  btcBuyAndHoldReturnPct: number;
  strategyReturnPct: number;
  opportunityCostVsBtcPct: number;
  missedUpsideAfterProtectionPct: number;
  underlyingBtcMaximumDrawdownPct: number;
  portfolioMaximumDrawdownPct: number;
}

export interface PortfolioAudit {
  startingPortfolioValueUsd: number;
  endingPortfolioValueUsd: number;
  minimumPortfolioValueUsd: number;
  minimumBtcBalance: number;
  minimumUsdBalance: number;
  maximumBtcBalance: number;
  maximumUsdBalance: number;
  executionCount: number;
  totalExecutionCost: number;
  unresolvedExecutions: number;
  negativeBalanceEvents: Array<{ timestamp: string; btcBalance: number; usdBalance: number }>;
}

export interface DrawdownEvent {
  peakTimestamp: string;
  peakPortfolioValueUsd: number;
  troughTimestamp: string;
  troughPortfolioValueUsd: number;
  drawdownPct: number;
  drawdownAmountUsd: number;
  recoveryTimestamp: string | null;
  recoveryDurationSeconds: number | null;
  strategy: string;
  scenario?: string;
  stateAtTrough: StrategyState;
}

export interface WhipsawEvent {
  protectionEntryTimestamp: string;
  protectionExitTimestamp: string;
  reversalTimestamp: string;
  entryPrice: number;
  exitPrice: number;
  reversalPrice: number;
  opportunityCostUsd: number;
  opportunityCostPct: number;
}

export interface SimulationResult {
  simulationId: string;
  dataset: string;
  strategy: string;
  dateRange: { start: string | null; end: string | null };
  config: SimulationConfig;
  metrics: SimulationMetrics;
  events: SimulationEvent[];
  executions: ExecutionRecord[];
  audit: PortfolioAudit;
  drawdownEvents: DrawdownEvent[];
  whipsawEvents: WhipsawEvent[];
  timeline: Array<{ timestamp: string; price: number; referencePrice: number; entryThreshold: number; recoveryThreshold: number; state: StrategyState; btcBalance: number; usdBalance: number; portfolioValueUsd: number; btcExposurePct: number }>;
}

export const DEFAULT_CONFIG: SimulationConfig = {
  initialBtc: 1,
  initialUsd: 0,
  staleAfterSeconds: 300,
  confirmationDurationSeconds: 300,
  minimumObservations: 1,
  smoothing: { enabled: false, method: "none", windowSize: 5, emaAlpha: 0.3 },
  threshold: { base: 0.02, minimum: 0.01, maximum: 0.05, volatilityAdjustment: false, volatilityWindow: 20, volatilityCoefficient: 1 },
  hysteresis: { enabled: false, pct: 0 },
  cooldown: { enabled: false, durationSeconds: 0 },
  referencePolicy: "recovery_reset",
  execution: { executionDelaySeconds: 0, feePct: 0, slippagePct: 0, spreadPct: 0, failureRate: 0, unknownRate: 0, partialRate: 0 },
  randomSeed: 1,
};
