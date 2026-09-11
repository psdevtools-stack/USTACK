import type { PriceObservation } from "./types.ts";

export type ResearchSplit = "EXPLORATION" | "VALIDATION" | "OUT_OF_SAMPLE";
export interface ResearchPeriod { split: ResearchSplit; start: string; end: string; lastObservation: string; observations: number; interval: "[start,end)"; startIndex: number; endIndex: number; }

export function splitResearchPeriods(observations: PriceObservation[]): ResearchPeriod[] {
  if (!observations.length) return [];
  const first = Date.parse(observations[0].timestamp);
  const last = Date.parse(observations.at(-1)!.timestamp);
  const duration = last - first;
  const boundaries = [first + duration / 2, first + duration * 3 / 4];
  const starts = [first, boundaries[0]!, boundaries[1]!];
  const ends = [boundaries[0]!, boundaries[1]!, last + Math.max(1, Date.parse(observations.at(-1)!.timestamp) - Date.parse(observations.at(-2)?.timestamp ?? observations.at(-1)!.timestamp))];
  const groups: ResearchPeriod[] = [];
  for (const [index, split] of (["EXPLORATION", "VALIDATION", "OUT_OF_SAMPLE"] as const).entries()) {
    const start = starts[index]!;
    const end = ends[index]!;
    const startIndex = observations.findIndex((observation) => Date.parse(observation.timestamp) >= start);
    const endIndex = observations.findIndex((observation) => Date.parse(observation.timestamp) >= end);
    const resolvedEndIndex = endIndex < 0 ? observations.length : endIndex;
    groups.push({ split, start: new Date(start).toISOString(), end: new Date(end).toISOString(), lastObservation: observations[resolvedEndIndex - 1]!.timestamp, observations: resolvedEndIndex - startIndex, interval: "[start,end)", startIndex, endIndex: resolvedEndIndex });
  }
  return groups;
}
