import { createContext, useContext, useEffect, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { isTypingTarget } from "./typing-target";

/*
 * Keyboard shortcuts (RIZ-97). SHORTCUTS is the single list: the global listener matches against
 * it, the "?" dialog, the command palette and the tooltips read from it. A screen only supplies a
 * handler with useShortcut; a shortcut with no handler on the current screen does nothing and
 * leaves the key to the browser.
 */

export type ShortcutGroup = "general" | "navigation" | "project" | "board";

interface ShortcutBase {
  label: string;
  group: ShortcutGroup;
}

/** One key, optionally with Shift or with Ctrl (Cmd on Apple). */
interface KeyShortcut extends ShortcutBase {
  kind: "key";
  key: string;
  shift?: boolean;
  mod?: boolean;
  /** Also fires while typing in a field (only for Ctrl/Cmd combinations). */
  inFields?: boolean;
  /** Also fires while a dialog is open. */
  inDialogs?: boolean;
}

/** Two keys pressed one after the other, like G then B. */
interface SequenceShortcut extends ShortcutBase {
  kind: "sequence";
  keys: readonly [string, string];
}

/** Listed in the "?" dialog but handled elsewhere (Esc is handled by every dialog itself). */
interface InfoShortcut extends ShortcutBase {
  kind: "info";
  display: readonly string[];
}

export type Shortcut = KeyShortcut | SequenceShortcut | InfoShortcut;

export const SHORTCUTS = {
  palette: {
    kind: "key",
    key: "k",
    mod: true,
    inFields: true,
    inDialogs: true,
    label: "Buka palet perintah",
    group: "general",
  },
  help: { kind: "key", key: "?", label: "Daftar shortcut", group: "general" },
  sidebar: { kind: "key", key: "[", label: "Ciutkan atau lebarkan sidebar", group: "general" },
  close: { kind: "info", display: ["Esc"], label: "Tutup panel atau dialog", group: "general" },
  goBoard: { kind: "sequence", keys: ["g", "b"], label: "Ke Board", group: "navigation" },
  goDocs: { kind: "sequence", keys: ["g", "d"], label: "Ke Dokumen", group: "navigation" },
  goProgress: { kind: "sequence", keys: ["g", "p"], label: "Ke Progress", group: "navigation" },
  commit: {
    kind: "key",
    key: "C",
    shift: true,
    label: "Commit progress",
    group: "project",
  },
  newCard: {
    kind: "key",
    key: "c",
    label: "Card baru di kolom yang dipilih, atau kolom pertama",
    group: "board",
  },
  filter: { kind: "key", key: "/", label: "Cari card di board", group: "board" },
  moveCard: {
    kind: "info",
    display: ["Shift", "←", "→"],
    label: "Pindahkan card yang dipilih ke kolom sebelah",
    group: "board",
  },
  // J and K work inside the card panel, which is a dialog; never while typing in a field.
  nextCard: {
    kind: "key",
    key: "j",
    inDialogs: true,
    label: "Card berikutnya di kolom yang sama",
    group: "board",
  },
  previousCard: {
    kind: "key",
    key: "k",
    inDialogs: true,
    label: "Card sebelumnya di kolom yang sama",
    group: "board",
  },
  copyCardId: {
    kind: "key",
    key: ".",
    mod: true,
    inDialogs: true,
    label: "Salin ID card yang dibuka atau dipilih",
    group: "board",
  },
} as const satisfies Record<string, Shortcut>;

export type ShortcutId = keyof typeof SHORTCUTS;

export const SHORTCUT_GROUP_ORDER: ShortcutGroup[] = ["general", "navigation", "project", "board"];

const isApple = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);

/** Keys as shown to the user, e.g. ["G", "B"], ["Shift", "C"], ["Ctrl", "K"] or ["⌘", "K"]. */
export function shortcutKeys(id: ShortcutId): string[] {
  const shortcut: Shortcut = SHORTCUTS[id];
  if (shortcut.kind === "info") return [...shortcut.display];
  if (shortcut.kind === "sequence") return shortcut.keys.map((key) => key.toUpperCase());
  const keys: string[] = [];
  if (shortcut.mod === true) keys.push(isApple ? "⌘" : "Ctrl");
  if (shortcut.shift === true) keys.push("Shift");
  keys.push(shortcut.key.length === 1 ? shortcut.key.toUpperCase() : shortcut.key);
  return keys;
}

/** For aria-keyshortcuts, e.g. "Shift+C", "Control+K Meta+K", "G B". */
export function ariaKeyShortcuts(id: ShortcutId): string {
  const shortcut: Shortcut = SHORTCUTS[id];
  if (shortcut.kind === "info") return shortcut.display.join("+");
  if (shortcut.kind === "sequence") return shortcut.keys.map((key) => key.toUpperCase()).join(" ");
  const key = shortcut.key.length === 1 ? shortcut.key.toUpperCase() : shortcut.key;
  if (shortcut.mod === true) return `Control+${key} Meta+${key}`;
  return shortcut.shift === true ? `Shift+${key}` : key;
}

/** How long the second key of a sequence may wait for the first, in ms. */
export const SEQUENCE_TIMEOUT = 1000;

type Handler = () => void;

/**
 * Decides which shortcut a key press means, given what is pending from a sequence. Pure so it can
 * be tested without a DOM. Returns the shortcut to run, a new pending first key, or nothing.
 */
export function matchShortcut(
  event: Pick<KeyboardEvent, "key" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey">,
  context: { typing: boolean; dialogOpen: boolean; pending: string | null },
  hasHandler: (id: ShortcutId) => boolean,
): { run: ShortcutId } | { pending: string } | null {
  const mod = event.ctrlKey || event.metaKey;
  const entries = Object.entries(SHORTCUTS) as [ShortcutId, Shortcut][];

  for (const [id, shortcut] of entries) {
    if (shortcut.kind !== "key" || !hasHandler(id)) continue;
    if (shortcut.mod === true ? !mod : mod || event.altKey) continue;
    if (context.typing && shortcut.inFields !== true) continue;
    if (context.dialogOpen && shortcut.inDialogs !== true) continue;
    // "?" and "/" are typed with or without Shift depending on the layout; letters are exact.
    const letter = /^[a-z]$/i.test(shortcut.key);
    if (letter && event.shiftKey !== (shortcut.shift === true)) continue;
    const pressed = shortcut.mod === true ? event.key.toLowerCase() : event.key;
    if (pressed === shortcut.key) return { run: id };
  }

  if (context.typing || context.dialogOpen || mod || event.altKey || event.shiftKey) return null;
  const key = event.key.toLowerCase();
  if (context.pending !== null) {
    for (const [id, shortcut] of entries) {
      if (shortcut.kind !== "sequence" || !hasHandler(id)) continue;
      if (shortcut.keys[0] === context.pending && shortcut.keys[1] === key) return { run: id };
    }
    return null;
  }
  const starts = entries.some(
    ([id, shortcut]) => shortcut.kind === "sequence" && shortcut.keys[0] === key && hasHandler(id),
  );
  return starts ? { pending: key } : null;
}

interface Registry {
  add: (id: ShortcutId, handler: Handler) => () => void;
}

const ShortcutContext = createContext<Registry | null>(null);

/** One keydown listener for the whole signed-in app. */
export function ShortcutProvider({ children }: { children: ReactNode }) {
  const handlers = useRef(new Map<ShortcutId, Handler[]>());
  const registry = useRef<Registry>({
    add(id, handler) {
      const list = handlers.current.get(id) ?? [];
      handlers.current.set(id, [...list, handler]);
      return () => {
        const current = handlers.current.get(id) ?? [];
        handlers.current.set(
          id,
          current.filter((item) => item !== handler),
        );
      };
    },
  });

  useEffect(() => {
    let pending: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const clearPending = () => {
      pending = null;
      clearTimeout(timer);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.isComposing) return;
      const result = matchShortcut(
        event,
        {
          typing: isTypingTarget(event.target),
          dialogOpen: document.querySelector("[role=dialog],[role=alertdialog]") !== null,
          pending,
        },
        (id) => (handlers.current.get(id)?.length ?? 0) > 0,
      );
      if (result === null) {
        clearPending();
        return;
      }
      if ("pending" in result) {
        clearPending();
        pending = result.pending;
        timer = setTimeout(clearPending, SEQUENCE_TIMEOUT);
        return;
      }
      clearPending();
      event.preventDefault();
      // The screen opened last wins, e.g. the board's handler over a layout's.
      handlers.current.get(result.run)?.at(-1)?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearPending();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return <ShortcutContext.Provider value={registry.current}>{children}</ShortcutContext.Provider>;
}

/** Runs `handler` for shortcut `id` while the calling component is mounted and `enabled`. */
export function useShortcut(id: ShortcutId, handler: Handler, enabled = true) {
  const registry = useContext(ShortcutContext);
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    if (!enabled || registry === null) return undefined;
    return registry.add(id, () => {
      latest.current();
    });
  }, [registry, id, enabled]);
}
