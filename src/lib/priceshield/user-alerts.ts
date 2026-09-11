export type UserProtectionStatus =
  | "DISABLED"
  | "ARMED"
  | "TRIGGERED"
  | "ACTION_PENDING"
  | "ACTION_COMPLETED"
  | "DISMISSED";

export interface ProtectionConfig {
  enabled: boolean;
  thresholdPercent: number;
  referencePriceUsd: number;
  status: UserProtectionStatus;
}

export interface ProtectionAlert {
  triggerPriceUsd: number;
  dropPercent: number;
}

export function getTriggerPrice(referencePriceUsd: number, thresholdPercent: number): number {
  return referencePriceUsd * (1 - thresholdPercent / 100);
}

export function evaluateUserProtection(
  config: ProtectionConfig,
  currentPriceUsd: number,
): ProtectionAlert | null {
  if (!config.enabled || config.status !== "ARMED") return null;
  if (!Number.isFinite(currentPriceUsd) || currentPriceUsd <= 0) return null;

  const triggerPriceUsd = getTriggerPrice(config.referencePriceUsd, config.thresholdPercent);
  if (currentPriceUsd > triggerPriceUsd) return null;

  return { triggerPriceUsd, dropPercent: config.thresholdPercent };
}