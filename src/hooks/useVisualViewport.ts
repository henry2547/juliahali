import { useEffect, useState } from "react";

/** A viewport shrink larger than this is treated as the on-screen keyboard. */
const KEYBOARD_THRESHOLD = 140;

export interface ViewportState {
  /** Height of the currently visible area, in px. */
  height: number;
  /** True while the on-screen keyboard is covering the page. */
  keyboardOpen: boolean;
}

const readViewport = (): ViewportState => {
  if (typeof window === "undefined") return { height: 0, keyboardOpen: false };
  const height = window.visualViewport?.height ?? window.innerHeight;
  return { height, keyboardOpen: window.innerHeight - height > KEYBOARD_THRESHOLD };
};

/**
 * Tracks the visual viewport so full-height layouts can follow the visible
 * area when the on-screen keyboard opens, instead of pushing content behind it.
 */
export const useVisualViewport = (): ViewportState => {
  const [state, setState] = useState<ViewportState>(readViewport);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => setState(readViewport());
    sync();
    viewport.addEventListener("resize", sync);
    return () => viewport.removeEventListener("resize", sync);
  }, []);

  return state;
};
