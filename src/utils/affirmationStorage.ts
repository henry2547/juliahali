// Storage helpers for saved affirmations with backward-compatible migration.
// Older versions stored a string[]; newer schema stores SavedAffirmation[].

export interface SavedAffirmation {
  text: string;
  /** ISO date "YYYY-MM-DD" — the day the affirmation was for */
  date: string;
  /** ms epoch when the user saved it */
  savedAt: number;
}

const FAVORITES_KEY = "julia-hali-affirmation-favorites";

const todayIso = () => new Date().toISOString().slice(0, 10);

const isLegacyArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

export const loadSavedAffirmations = (): SavedAffirmation[] => {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (isLegacyArray(parsed)) {
      // Migrate: assume legacy ones were saved today
      const migrated: SavedAffirmation[] = parsed.map((text) => ({
        text,
        date: todayIso(),
        savedAt: Date.now(),
      }));
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(migrated));
      return migrated;
    }
    if (Array.isArray(parsed)) return parsed as SavedAffirmation[];
    return [];
  } catch {
    return [];
  }
};

export const saveAffirmation = (text: string, date?: string): SavedAffirmation[] => {
  const list = loadSavedAffirmations();
  const d = date || todayIso();
  if (!list.some((a) => a.text === text && a.date === d)) {
    list.push({ text, date: d, savedAt: Date.now() });
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(list));
  }
  return list;
};

export const removeSavedAffirmation = (text: string, date: string): SavedAffirmation[] => {
  const list = loadSavedAffirmations().filter(
    (a) => !(a.text === text && a.date === date)
  );
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(list));
  return list;
};

export const formatDateLong = (iso: string): string => {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
};
