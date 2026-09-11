import process from "node:process";

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/** Mocks never run in production, even if API keys are missing. */
function paymentMocksAllowed(): boolean {
  if (isProduction()) return false;
  return process.env.ALLOW_PAYMENT_MOCKS !== "0";
}

export function getServerConfig() {
  const blinkApiKey = process.env.MAIN_BLINK_API_KEY || process.env.BLINK_API_KEY;
  const blinkWalletId = process.env.MAIN_BLINK_WALLET_ID || process.env.BLINK_WALLET_ID;
  const reserveBlinkApiKey = process.env.RESERVE_BLINK_API_KEY;
  const lipilaApiKey = process.env.LIPILA_API_KEY;
  const allowMocks = paymentMocksAllowed();

  return {
    nodeEnv: process.env.NODE_ENV,
    isProduction: isProduction(),
    allowPaymentMocks: allowMocks,
    databaseUrl: process.env.DATABASE_URL,
    jwtSecret: process.env.JWT_SECRET || process.env.SESSION_SECRET,
    // Blink — Main wallet (customer funds, Lightning/on-chain withdrawals)
    blinkApiKey,
    blinkApiUrl: "https://api.blink.sv/graphql",
    blinkWalletId,
    blinkWebhookSecret: process.env.BLINK_WEBHOOK_SECRET,
    mockBlink: allowMocks && !blinkApiKey,
    // Blink — Reserve wallet (MoMo liquidity)
    reserveBlinkApiKey,
    reserveBlinkWalletId: process.env.RESERVE_BLINK_WALLET_ID,
    reserveMinimumBalance: Number(process.env.RESERVE_MINIMUM_BALANCE ?? "1000000"),
    mockReserveBlink: allowMocks && !reserveBlinkApiKey,
    // Lipila (Mobile Money)
    lipilaApiKey,
    lipilaBaseUrl: process.env.LIPILA_BASE_URL || "https://blz.lipila.io",
    mockLipila: allowMocks && !lipilaApiKey,
    lipilaWebhookSecret: process.env.LIPILA_WEBHOOK_SECRET,
    // CoinGecko
    coingeckoUrl: "https://api.coingecko.com/api/v3",
    // Admin dashboard. Password hash is preferred; plain password is for local development only.
    adminToken: process.env.ADMIN_TOKEN,
    adminPasswordHash: process.env.ADMIN_PASSWORD_HASH,
    adminPassword: process.env.ADMIN_PASSWORD,
  };
}

export type LaunchMode = "development" | "pilot" | "public" | "maintenance";

export function getLaunchConfig() {
  const mode = ((process.env.USTACK_LAUNCH_MODE ?? "development") as string).toLowerCase() as LaunchMode;
  const supportedModes: LaunchMode[] = ["development", "pilot", "public", "maintenance"];
  const resolvedMode = supportedModes.includes(mode) ? mode : "development";

  const publicSignupsAllowed = resolvedMode === "public" && process.env.ALLOW_PUBLIC_SIGNUPS !== "0";
  const publicWithdrawalsAllowed = resolvedMode === "public" && process.env.ALLOW_PUBLIC_WITHDRAWALS === "1";
  const publicDepositsAllowed = resolvedMode === "public" && process.env.ALLOW_PUBLIC_DEPOSITS === "1";

  return {
    mode: resolvedMode,
    isDevelopment: resolvedMode === "development",
    isPilot: resolvedMode === "pilot",
    isPublic: resolvedMode === "public",
    isMaintenance: resolvedMode === "maintenance",
    publicSignupsAllowed,
    publicWithdrawalsAllowed,
    publicDepositsAllowed,
    manualReviewRequired: resolvedMode === "pilot" || resolvedMode === "maintenance",
    featureFreezeEnabled: resolvedMode === "pilot" || resolvedMode === "maintenance",
  };
}

export function isPilotEmailAllowed(email: string): boolean {
  const configured = (process.env.USTACK_PILOT_ALLOWLIST ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return configured.length > 0 && configured.includes(email.trim().toLowerCase());
}

export function assertLaunchFeature(feature: "public_signups" | "public_withdrawals" | "public_deposits") {
  const config = getLaunchConfig();

  // Keep current dev/pilot behavior unchanged while making public launch gates explicit.
  if (config.isDevelopment || config.isPilot || config.isMaintenance) return;

  const allowedMap = {
    public_signups: config.publicSignupsAllowed,
    public_withdrawals: config.publicWithdrawalsAllowed,
    public_deposits: config.publicDepositsAllowed,
  } as const;

  if (allowedMap[feature]) return;

  throw new Error(
    `${feature.replace(/_/g, " ")} is disabled in the current launch mode (${config.mode}). ` +
    "Set the explicit public-launch flags before enabling public access, or keep the pilot-safe defaults in place."
  );
}

/**
 * Production must have live auth + Lightning. Missing Lipila/reserve disables
 * those rails instead of silently crediting mock sats.
 */
export function assertProductionConfig(): void {
  if (!isProduction()) return;

  const missing: string[] = [];
  if (!process.env.DATABASE_URL) missing.push("DATABASE_URL");
  if (!process.env.JWT_SECRET && !process.env.SESSION_SECRET) missing.push("JWT_SECRET");
  if (!process.env.RESEND_API_KEY) missing.push("RESEND_API_KEY");
  if (!process.env.MAIN_BLINK_API_KEY && !process.env.BLINK_API_KEY) missing.push("BLINK_API_KEY");
  if (!process.env.MAIN_BLINK_WALLET_ID && !process.env.BLINK_WALLET_ID) missing.push("BLINK_WALLET_ID");
  if (!process.env.BLINK_WEBHOOK_SECRET) missing.push("BLINK_WEBHOOK_SECRET");

  if (missing.length > 0) {
    throw new Error(
      `Refusing to start in production with missing secrets: ${missing.join(", ")}. Payment mocks are disabled in production.`
    );
  }
}
