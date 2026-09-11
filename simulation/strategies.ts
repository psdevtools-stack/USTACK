import { smooth, standardDeviation } from "./smoothing.ts";
import type { Decision, PriceObservation, SimulationConfig, StrategyState, TreasuryState } from "./types.ts";

export interface SimulationContext { config: SimulationConfig; }
export interface StrategyDecision { decision: Decision; state: StrategyState; price: number; referencePrice: number; entryThreshold: number; recoveryThreshold: number; reason: string; }
export interface PriceShieldStrategy { name: string; initialize(context: SimulationContext): void; onPriceObservation(observation: PriceObservation): StrategyDecision; getState(): TreasuryState; }

class StaticStrategy implements PriceShieldStrategy {
  private treasury!: TreasuryState;
  private initialBtc = 0;
  constructor(public readonly name: string, private readonly stable: boolean) {}
  initialize(context: SimulationContext): void { this.initialBtc = context.config.initialBtc; this.treasury = { btc: this.stable ? 0 : context.config.initialBtc, usd: this.stable ? context.config.initialUsd : context.config.initialUsd, feesPaid: 0, state: this.stable ? "PROTECTED" : "BTC", referencePrice: 0, entryThreshold: 0, recoveryThreshold: 0, cooldownUntil: null }; }
  onPriceObservation(observation: PriceObservation): StrategyDecision { if (!this.treasury.referencePrice) { this.treasury.referencePrice = observation.priceUsd; if (this.stable) this.treasury.usd = this.initialBtc * observation.priceUsd; } return { decision: "WAIT", state: this.treasury.state, price: observation.priceUsd, referencePrice: this.treasury.referencePrice, entryThreshold: 0, recoveryThreshold: 0, reason: "BENCHMARK_HOLD" }; }
  getState(): TreasuryState { return structuredClone(this.treasury); }
}

export class StatefulStrategy implements PriceShieldStrategy {
  constructor(public readonly name: string, private readonly mode: "baseline" | "fixed" | "adaptive" | "observations" | "full") {}
  private config!: SimulationConfig;
  private treasury!: TreasuryState;
  private prices: number[] = [];
  private confirmationStarted: string | null = null;
  private confirmationObservations = 0;
  private conversionCount = 0;

  initialize(context: SimulationContext): void { this.config = context.config; this.treasury = { btc: this.config.initialBtc, usd: this.config.initialUsd, feesPaid: 0, state: "BTC", referencePrice: 0, entryThreshold: 0, recoveryThreshold: 0, cooldownUntil: null }; this.prices = []; this.confirmationStarted = null; this.confirmationObservations = 0; this.conversionCount = 0; }

  private threshold(price: number): number { let value = this.config.threshold.base; if (this.mode === "adaptive" || (this.mode === "full" && this.config.threshold.volatilityAdjustment)) { const window = this.prices.slice(-this.config.threshold.volatilityWindow); value += this.config.threshold.volatilityCoefficient * (standardDeviation(window) / Math.max(price, 1)); } return Math.max(this.config.threshold.minimum, Math.min(this.config.threshold.maximum, value)); }
  private inCooldown(timestamp: string): boolean { return !!this.treasury.cooldownUntil && Date.parse(timestamp) < Date.parse(this.treasury.cooldownUntil); }

  onPriceObservation(observation: PriceObservation): StrategyDecision {
    const price = observation.priceUsd;
    if (!observation.isValid || observation.isStale || !Number.isFinite(price) || price <= 0) return this.result("WAIT", "WAIT", price);
    this.prices.push(price);
    const maxHistory = Math.max(this.config.smoothing.windowSize, this.config.threshold.volatilityWindow, 2);
    if (this.prices.length > maxHistory) this.prices.splice(0, this.prices.length - maxHistory);
    const smoothingEnabled = this.mode !== "baseline" && this.config.smoothing.enabled;
    const decisionPrice = smoothingEnabled ? smooth(this.prices, this.config.smoothing.method, this.config.smoothing.windowSize, this.config.smoothing.emaAlpha) : price;
    if (!this.treasury.referencePrice) { this.treasury.referencePrice = decisionPrice; this.recalculateThresholds(decisionPrice); return this.result("HOLD_BTC", "INITIALIZED", decisionPrice); }
    if (this.treasury.state === "BTC" || this.treasury.state === "CONFIRMING_PROTECTION") {
      if (decisionPrice > this.treasury.referencePrice) { this.treasury.referencePrice = decisionPrice; this.recalculateThresholds(decisionPrice); }
      if (decisionPrice <= this.treasury.entryThreshold) {
        if (!this.confirmationStarted) { this.confirmationStarted = observation.timestamp; this.confirmationObservations = 1; this.treasury.state = "CONFIRMING_PROTECTION"; return this.result("CONFIRMING_PROTECTION", "PROTECTION_CONFIRMATION_STARTED", decisionPrice); }
        this.confirmationObservations++;
        const durationMet = Date.parse(observation.timestamp) - Date.parse(this.confirmationStarted) >= this.config.confirmationDurationSeconds * 1000;
        const countMet = this.mode === "baseline" || this.mode === "fixed" || !this.config.minimumObservations || this.confirmationObservations >= this.config.minimumObservations;
        if (durationMet && countMet) { this.confirmationStarted = null; this.confirmationObservations = 0; return this.result("ENTER_PROTECTION", "PROTECTION_TRIGGERED", decisionPrice); }
        return this.result("CONFIRMING_PROTECTION", "PROTECTION_CONFIRMING", decisionPrice);
      }
      if (this.confirmationStarted) { this.confirmationStarted = null; this.confirmationObservations = 0; this.treasury.state = "BTC"; return this.result("HOLD_BTC", "PROTECTION_CONFIRMATION_CANCELLED", decisionPrice); }
      return this.result("HOLD_BTC", "HOLD_BTC", decisionPrice);
    }
    if (this.inCooldown(observation.timestamp)) { this.treasury.state = "COOLDOWN"; return this.result("HOLD_PROTECTED", "COOLDOWN_ACTIVE", decisionPrice); }
    const recoveryThreshold = this.treasury.recoveryThreshold;
    if (this.treasury.state === "COOLDOWN") this.treasury.state = "PROTECTED";
    if (this.treasury.state === "PROTECTED" || this.treasury.state === "CONFIRMING_RECOVERY") {
      if (decisionPrice >= recoveryThreshold) {
        if (!this.confirmationStarted) { this.confirmationStarted = observation.timestamp; this.confirmationObservations = 1; this.treasury.state = "CONFIRMING_RECOVERY"; return this.result("CONFIRMING_RECOVERY", "RECOVERY_CONFIRMATION_STARTED", decisionPrice); }
        this.confirmationObservations++;
        const durationMet = Date.parse(observation.timestamp) - Date.parse(this.confirmationStarted) >= this.config.confirmationDurationSeconds * 1000;
        const countMet = this.mode === "baseline" || this.mode === "fixed" || !this.config.minimumObservations || this.confirmationObservations >= this.config.minimumObservations;
        if (durationMet && countMet) { this.confirmationStarted = null; this.confirmationObservations = 0; return this.result("RECOVER_TO_BTC", "RECOVERY_TRIGGERED", decisionPrice); }
        return this.result("CONFIRMING_RECOVERY", "RECOVERY_CONFIRMING", decisionPrice);
      }
      if (this.confirmationStarted) { this.confirmationStarted = null; this.confirmationObservations = 0; this.treasury.state = "PROTECTED"; return this.result("HOLD_PROTECTED", "RECOVERY_CONFIRMATION_CANCELLED", decisionPrice); }
      return this.result("HOLD_PROTECTED", "HOLD_PROTECTED", decisionPrice);
    }
    return this.result("WAIT", "WAIT", decisionPrice);
  }

  applyExecution(direction: "SELL_BTC" | "BUY_BTC", result: "SUCCESS" | "FAILED" | "UNKNOWN" | "PARTIAL", timestamp: string, amountBtc: number, amountUsd: number, fee: number): void { this.treasury.feesPaid += fee; if (result === "FAILED" || result === "UNKNOWN") { this.treasury.state = direction === "SELL_BTC" ? "BTC" : "PROTECTED"; return; } if (direction === "SELL_BTC") { this.treasury.btc -= amountBtc; this.treasury.usd += amountUsd; this.treasury.state = this.config.cooldown.enabled && this.config.cooldown.durationSeconds > 0 ? "COOLDOWN" : "PROTECTED"; this.treasury.cooldownUntil = this.config.cooldown.enabled ? new Date(Date.parse(timestamp) + this.config.cooldown.durationSeconds * 1000).toISOString() : null; } else { this.treasury.usd -= amountUsd; this.treasury.btc += amountBtc; this.treasury.state = "BTC"; this.treasury.cooldownUntil = null; if (this.config.referencePolicy === "recovery_reset") { this.treasury.referencePrice = this.prices.at(-1) ?? this.treasury.referencePrice; this.recalculateThresholds(this.treasury.referencePrice); } } this.conversionCount++; }

  private recalculateThresholds(reference: number): void { const entry = this.threshold(reference); this.treasury.entryThreshold = reference * (1 - entry); const hysteresis = this.mode === "baseline" || !this.config.hysteresis.enabled ? 0 : this.config.hysteresis.pct; this.treasury.recoveryThreshold = this.treasury.entryThreshold * (1 + hysteresis); }
  private result(decision: Decision, reason: string, price: number): StrategyDecision { return { decision, state: this.treasury.state, price, referencePrice: this.treasury.referencePrice, entryThreshold: this.treasury.entryThreshold, recoveryThreshold: this.treasury.recoveryThreshold, reason }; }
  getState(): TreasuryState { return structuredClone(this.treasury); }
}

export function createStrategy(name: string, config: SimulationConfig): PriceShieldStrategy {
  if (name === "BUY_AND_HOLD") { const strategy = new StaticStrategy(name, false); strategy.initialize({ config }); return strategy; }
  if (name === "ALWAYS_STABLE") { const strategy = new StaticStrategy(name, true); strategy.initialize({ config }); return strategy; }
  const mode = name === "CURRENT_BASELINE" ? "baseline" : name === "V2_SMOOTHED_FIXED" ? "fixed" : name === "V2_VOLATILITY_ADAPTIVE" ? "adaptive" : name === "V2_OBSERVATION_CONFIRMATION" ? "observations" : "full";
  const candidate = structuredClone(config);
  if (name === "V2_SMOOTHED_FIXED") { candidate.smoothing.enabled = true; candidate.smoothing.method = "median"; candidate.hysteresis.enabled = true; candidate.hysteresis.pct = candidate.hysteresis.pct || 0.01; }
  if (name === "V2_VOLATILITY_ADAPTIVE") { candidate.threshold.volatilityAdjustment = true; }
  if (name === "V2_OBSERVATION_CONFIRMATION") { candidate.minimumObservations = Math.max(2, candidate.minimumObservations); }
  if (name === "SIMPLE_DEFENSIVE") { candidate.threshold.base = 0.03; candidate.confirmationDurationSeconds = 900; candidate.hysteresis.enabled = true; candidate.hysteresis.pct = 0.01; }
  if (name === "V2_FULL") { candidate.smoothing.enabled = true; candidate.smoothing.method = candidate.smoothing.method === "none" ? "median" : candidate.smoothing.method; candidate.threshold.volatilityAdjustment = true; candidate.hysteresis.enabled = true; candidate.hysteresis.pct = candidate.hysteresis.pct || 0.01; candidate.minimumObservations = Math.max(2, candidate.minimumObservations); candidate.cooldown.enabled = true; candidate.cooldown.durationSeconds = candidate.cooldown.durationSeconds || 1800; }
  const strategy = new StatefulStrategy(name, mode); strategy.initialize({ config: candidate }); return strategy;
}
