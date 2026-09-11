// UStack brand palette — kept in hex for React Native compatibility.

export const Colors = {
  // Backgrounds
  background:    '#FFFFFF',
  card:          '#F0F0F0',
  cardElevated:  '#FFFFFF',
  muted:         '#F0F0F0',

  // Text
  foreground:       '#102040',
  mutedForeground:  '#5A6878',

  // Primary brand action color
  primary:            '#F36C00',
  primaryForeground:  '#FFFFFF',

  // Accent — lime / teal green
  accent:  '#F36C00',

  // Teal — used for badge icons
  teal:  '#102040',

  // Semantic
  destructive:  '#C83B32',
  success:      '#21804A',

  // Vault accent palette
  btc:    '#F36C00',
  gold:   '#F59E0B',
  purple: '#102040',
  rose:   '#C83B32',
  blue:   '#315A86',

  // Borders / overlays
  border:  '#F0F0F0',
  overlay: 'rgba(16, 32, 64, 0.6)',

  // Shared radius
  radius: 16,
} as const;

export type ColorKey = keyof typeof Colors;

/** Return the hex color for a vault accent string */
export function vaultAccentColor(accent: string): string {
  const map: Record<string, string> = {
    btc: Colors.btc, gold: Colors.gold, purple: Colors.purple,
    rose: Colors.rose, blue: Colors.blue, teal: Colors.teal,
  };
  return map[accent] ?? Colors.primary;
}
