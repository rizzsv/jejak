import { useCallback, useState } from "react";

/** A boolean kept in localStorage; falls back to in-memory state when storage is blocked. */
export function usePersistedBoolean(key: string, initial: boolean) {
  const [value, setValue] = useState<boolean>(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored === null ? initial : stored === "true";
    } catch {
      return initial;
    }
  });

  const update = useCallback(
    (next: boolean | ((previous: boolean) => boolean)) => {
      setValue((previous) => {
        const resolved = typeof next === "function" ? next(previous) : next;
        try {
          window.localStorage.setItem(key, String(resolved));
        } catch {
          // ignore: preference only lasts for this tab
        }
        return resolved;
      });
    },
    [key],
  );

  return [value, update] as const;
}
