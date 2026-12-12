export const palette = {
  light: {
    bg: "#FBF7EF",
    surface: "#FFFFFF",
    surfaceRaised: "#FFFFFF",
    border: "#D9D4C7",
    text: "#1E2A22",
    textSecondary: "#4A5A50",
    primary: "#2FA463",
    onPrimary: "#0F1712",
    accent: "#FF6B4A",
    onAccent: "#1E2A22",
    tab: { inactive: "#6B7A70", pillBg: "#E3F4EA", pillFg: "#1E7A47" },
  },
  dark: {
    bg: "#0F1712",
    surface: "#17221B",
    surfaceRaised: "#1F2E25",
    border: "#2C4034",
    text: "#EAF2EC",
    textSecondary: "#9DB0A3",
    primary: "#4CC585",
    onPrimary: "#0F1712",
    accent: "#FF8366",
    onAccent: "#0F1712",
    tab: { inactive: "#9DB0A3", pillBg: "#4CC585", pillFg: "#0F1712" },
  },
} as const;

export const expiry = {
  fresh: "#2FA463",
  soon: "#F5A623",
  urgent: "#D64550",
  expired: "#D64550",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;
export const radius = { sm: 12, md: 20, lg: 28, pill: 999 } as const;

export const duration = { fast: 120, base: 220, slow: 400, hero: 700 } as const;
export const springs = {
  snappy: { damping: 18, stiffness: 220 },
  gentle: { damping: 20, stiffness: 120 },
  bouncy: { damping: 10, stiffness: 180 },
} as const;

export const tabBar = {
  height: 64,
  inset: 12,
  radius: 32,
  pillHeight: 42,
  scanSize: 58,
  scanRaise: 30,
  scanRing: 5,
  badge: 18,
} as const;

export const typography = {
  display: { fontFamily: "Fraunces_500Medium", fontSize: 36, lineHeight: 42 },
  title: { fontFamily: "Fraunces_500Medium", fontSize: 28, lineHeight: 34 },
  heading: { fontFamily: "Fraunces_500Medium", fontSize: 20, lineHeight: 26 },
  body: { fontFamily: "DMSans_400Regular", fontSize: 16, lineHeight: 24 },
  label: { fontFamily: "DMSans_500Medium", fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: "DMSans_400Regular", fontSize: 12, lineHeight: 16 },
} as const;

export function expiryState(daysLeft: number) {
  if (daysLeft < 0) return "expired";
  if (daysLeft <= 1) return "urgent";
  if (daysLeft <= 3) return "soon";
  return "fresh";
}
