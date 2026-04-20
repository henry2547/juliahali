import { useEffect, useState } from "react";

export interface NotificationPrefs {
  sound: boolean;
  titleFlash: boolean;
  desktop: boolean;
}

const STORAGE_KEY = "julia-hali-notif-prefs";
const EVENT = "notif-prefs-changed";

const DEFAULTS: NotificationPrefs = {
  sound: true,
  titleFlash: true,
  desktop: true,
};

export const readPrefs = (): NotificationPrefs => {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return DEFAULTS;
  }
};

export const writePrefs = (prefs: NotificationPrefs) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  window.dispatchEvent(new CustomEvent(EVENT));
};

export const useNotificationPrefs = () => {
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => readPrefs());

  useEffect(() => {
    const sync = () => setPrefs(readPrefs());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const update = (patch: Partial<NotificationPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    writePrefs(next);
  };

  return { prefs, update };
};
