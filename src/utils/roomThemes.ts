export interface RoomTheme {
  accent: string;
  accentMuted: string;
  headerBg: string;
  badge: string;
  badgeText: string;
}

const themes: Record<string, RoomTheme> = {
  default: {
    accent: "text-primary",
    accentMuted: "bg-primary/5",
    headerBg: "bg-card",
    badge: "bg-primary/10",
    badgeText: "text-primary",
  },
  green: {
    accent: "text-emerald-600 dark:text-emerald-400",
    accentMuted: "bg-emerald-50 dark:bg-emerald-950/30",
    headerBg: "bg-emerald-50/50 dark:bg-emerald-950/20",
    badge: "bg-emerald-100 dark:bg-emerald-900/40",
    badgeText: "text-emerald-700 dark:text-emerald-300",
  },
  blue: {
    accent: "text-sky-600 dark:text-sky-400",
    accentMuted: "bg-sky-50 dark:bg-sky-950/30",
    headerBg: "bg-sky-50/50 dark:bg-sky-950/20",
    badge: "bg-sky-100 dark:bg-sky-900/40",
    badgeText: "text-sky-700 dark:text-sky-300",
  },
  purple: {
    accent: "text-violet-600 dark:text-violet-400",
    accentMuted: "bg-violet-50 dark:bg-violet-950/30",
    headerBg: "bg-violet-50/50 dark:bg-violet-950/20",
    badge: "bg-violet-100 dark:bg-violet-900/40",
    badgeText: "text-violet-700 dark:text-violet-300",
  },
  pink: {
    accent: "text-rose-600 dark:text-rose-400",
    accentMuted: "bg-rose-50 dark:bg-rose-950/30",
    headerBg: "bg-rose-50/50 dark:bg-rose-950/20",
    badge: "bg-rose-100 dark:bg-rose-900/40",
    badgeText: "text-rose-700 dark:text-rose-300",
  },
  amber: {
    accent: "text-amber-600 dark:text-amber-400",
    accentMuted: "bg-amber-50 dark:bg-amber-950/30",
    headerBg: "bg-amber-50/50 dark:bg-amber-950/20",
    badge: "bg-amber-100 dark:bg-amber-900/40",
    badgeText: "text-amber-700 dark:text-amber-300",
  },
  yellow: {
    accent: "text-yellow-600 dark:text-yellow-400",
    accentMuted: "bg-yellow-50 dark:bg-yellow-950/30",
    headerBg: "bg-yellow-50/50 dark:bg-yellow-950/20",
    badge: "bg-yellow-100 dark:bg-yellow-900/40",
    badgeText: "text-yellow-700 dark:text-yellow-300",
  },
};

export const getRoomTheme = (theme?: string | null): RoomTheme => {
  return themes[theme || "default"] || themes.default;
};

export type HeatLevel = "quiet" | "active" | "busy";

export const getHeatLevel = (recentMessageCount: number): HeatLevel => {
  if (recentMessageCount >= 20) return "busy";
  if (recentMessageCount >= 5) return "active";
  return "quiet";
};

export const heatConfig: Record<HeatLevel, { label: string; emoji: string; color: string }> = {
  quiet: { label: "Quiet", emoji: "🌙", color: "text-muted-foreground" },
  active: { label: "Active", emoji: "💬", color: "text-primary" },
  busy: { label: "Busy", emoji: "🔥", color: "text-destructive" },
};
