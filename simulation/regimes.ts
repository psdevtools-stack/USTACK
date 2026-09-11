import type { PriceObservation } from "./types.ts";

export type MarketRegime = "NORMAL_TREND" | "SLOW_DECLINE" | "SHARP_DECLINE" | "CRASH" | "FLASH_CRASH" | "RECOVERY" | "SIDEWAYS" | "HIGH_VOLATILITY" | "LOW_VOLATILITY" | "THRESHOLD_CHOP" | "FEED_GAP";
export interface RegimePeriod { regime: MarketRegime; start: string; end: string; observations: number; startPrice: number; endPrice: number; changePct: number; }

export function classifyRegimes(observations: PriceObservation[]): RegimePeriod[] {
  if (observations.length < 2) return [];
  const periods: RegimePeriod[] = [];
  for (let index = 1; index < observations.length; index++) {
    const previous = observations[index - 1];
    const current = observations[index];
    const gapMinutes = (Date.parse(current.timestamp) - Date.parse(previous.timestamp)) / 60000;
    const changePct = (current.priceUsd / previous.priceUsd - 1) * 100;
    const absolute = Math.abs(changePct);
    const regime: MarketRegime = gapMinutes > 10 ? "FEED_GAP" : changePct <= -15 ? "CRASH" : changePct <= -7 ? "SHARP_DECLINE" : changePct <= -2 ? "SLOW_DECLINE" : changePct >= 7 ? "RECOVERY" : absolute >= 5 ? "HIGH_VOLATILITY" : absolute <= 0.25 ? "LOW_VOLATILITY" : "NORMAL_TREND";
    periods.push({ regime, start: previous.timestamp, end: current.timestamp, observations: 2, startPrice: previous.priceUsd, endPrice: current.priceUsd, changePct });
  }
  return periods;
}
