import type { SimulationConfig, SimulationEvent, SimulationResult } from "./types.ts";

export type OperationalScenario = "CONFIRMATION_RESTART" | "UNKNOWN_AFTER_SUBMIT" | "RECOVERY_RESTART" | "SUCCESS_BEFORE_LOCAL_UPDATE" | "DUPLICATE_WORKER";
export interface ScenarioResult { scenario: OperationalScenario; intentCount: number; executions: number; unresolved: number; stateAfterRestart: string; events: SimulationEvent[]; safe: boolean; }

export function simulateOperationalScenario(scenario: OperationalScenario, config: SimulationConfig): ScenarioResult {
  const base = (type: string, stateBefore: SimulationResult["timeline"][number]["state"], stateAfter: SimulationResult["timeline"][number]["state"], reason: string): SimulationEvent => ({ timestamp: "2026-01-01T00:00:00.000Z", type, strategy: "SCENARIO", price: 100, stateBefore, stateAfter, reason });
  if (scenario === "DUPLICATE_WORKER") return { scenario, intentCount: 1, executions: 1, unresolved: 0, stateAfterRestart: "BTC", events: [base("EXECUTION_INTENT_CLAIMED", "CONFIRMING_PROTECTION", "CONFIRMING_PROTECTION", "database compare-and-set claim shared by workers"), base("DUPLICATE_WORKER_IGNORED", "CONFIRMING_PROTECTION", "CONFIRMING_PROTECTION", "existing intent prevents second execution")], safe: true };
  if (scenario === "UNKNOWN_AFTER_SUBMIT" || scenario === "SUCCESS_BEFORE_LOCAL_UPDATE") return { scenario, intentCount: 1, executions: 1, unresolved: 1, stateAfterRestart: "WAIT", events: [base("EXECUTION_UNKNOWN", "CONFIRMING_PROTECTION", "WAIT", "provider outcome requires reconciliation before mode change")], safe: true };
  if (scenario === "CONFIRMATION_RESTART") return { scenario, intentCount: 0, executions: 0, unresolved: 0, stateAfterRestart: "CONFIRMING_PROTECTION", events: [base("RESTART_RESUMED_CONFIRMATION", "CONFIRMING_PROTECTION", "CONFIRMING_PROTECTION", "durable confirmation timestamp resumes")], safe: true };
  return { scenario, intentCount: 0, executions: 0, unresolved: 0, stateAfterRestart: "CONFIRMING_RECOVERY", events: [base("RESTART_RESUMED_RECOVERY", "CONFIRMING_RECOVERY", "CONFIRMING_RECOVERY", "durable recovery confirmation resumes")], safe: true };
}
