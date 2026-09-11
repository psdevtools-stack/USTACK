export const APP_NAME = "UStack";
export const SUPPORT_EMAIL = "support@ustack.site";
export const WHATSAPP_SUPPORT = "https://wa.me/260777693802";

/** Public website (privacy/terms). Override with EXPO_PUBLIC_SITE_URL. */
export function getSiteUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const api = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:5000";
  return api.replace(/\/$/, "");
}
