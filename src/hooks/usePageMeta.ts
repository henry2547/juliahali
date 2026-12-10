import { useEffect } from "react";

/** Keep the document title and meta description in sync with the current screen. */
export const usePageMeta = (title: string, description?: string) => {
  useEffect(() => {
    document.title = title;
    if (!description) return;
    const tag = document.querySelector('meta[name="description"]');
    if (tag) tag.setAttribute("content", description);
  }, [title, description]);
};
