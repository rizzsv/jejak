import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ariaKeyShortcuts,
  matchShortcut,
  SEQUENCE_TIMEOUT,
  SHORTCUTS,
  ShortcutProvider,
  shortcutKeys,
  useShortcut,
} from "./shortcuts";
import type { ShortcutId } from "./shortcuts";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const idle = { typing: false, dialogOpen: false, pending: null };
const all = () => true;

function press(
  key: string,
  modifiers: Partial<Record<"shiftKey" | "ctrlKey" | "metaKey" | "altKey", boolean>> = {},
) {
  return { key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...modifiers };
}

describe("matchShortcut", () => {
  it("tells c (new card) from Shift+C (commit)", () => {
    expect(matchShortcut(press("c"), idle, all)).toEqual({ run: "newCard" });
    expect(matchShortcut(press("C", { shiftKey: true }), idle, all)).toEqual({ run: "commit" });
  });

  it("does nothing while typing in a field, except Ctrl/Cmd+K", () => {
    const typing = { ...idle, typing: true };
    for (const key of ["c", "/", "?", "[", "g"]) {
      expect(matchShortcut(press(key), typing, all)).toBeNull();
    }
    expect(matchShortcut(press("C", { shiftKey: true }), typing, all)).toBeNull();
    expect(matchShortcut(press("k", { ctrlKey: true }), typing, all)).toEqual({ run: "palette" });
    expect(matchShortcut(press("k", { metaKey: true }), typing, all)).toEqual({ run: "palette" });
  });

  it("does nothing while a dialog is open, except Ctrl/Cmd+K", () => {
    const dialog = { ...idle, dialogOpen: true };
    expect(matchShortcut(press("c"), dialog, all)).toBeNull();
    expect(matchShortcut(press("g"), dialog, all)).toBeNull();
    expect(matchShortcut(press("K", { ctrlKey: true }), dialog, all)).toEqual({ run: "palette" });
  });

  it("leaves browser combinations alone", () => {
    // Ctrl+C copies, Alt+C and Ctrl+[ belong to the browser or the screen reader.
    expect(matchShortcut(press("c", { ctrlKey: true }), idle, all)).toBeNull();
    expect(matchShortcut(press("c", { altKey: true }), idle, all)).toBeNull();
    expect(matchShortcut(press("[", { ctrlKey: true }), idle, all)).toBeNull();
    // K alone is never the palette.
    expect(matchShortcut(press("k"), idle, (id) => id === "palette")).toBeNull();
  });

  it("runs J, K and Ctrl/Cmd+. in the card panel, never while typing (RIZ-105, RIZ-108)", () => {
    const panel = { ...idle, dialogOpen: true };
    expect(matchShortcut(press("j"), panel, all)).toEqual({ run: "nextCard" });
    expect(matchShortcut(press("k"), panel, all)).toEqual({ run: "previousCard" });
    expect(matchShortcut(press(".", { ctrlKey: true }), panel, all)).toEqual({
      run: "copyCardId",
    });
    expect(matchShortcut(press(".", { metaKey: true }), idle, all)).toEqual({ run: "copyCardId" });
    const typing = { ...panel, typing: true };
    expect(matchShortcut(press("j"), typing, all)).toBeNull();
    expect(matchShortcut(press("k"), typing, all)).toBeNull();
    expect(matchShortcut(press(".", { ctrlKey: true }), typing, all)).toBeNull();
    // Ctrl+K stays the palette, also inside the panel.
    expect(matchShortcut(press("k", { ctrlKey: true }), panel, all)).toEqual({ run: "palette" });
  });

  it("accepts ? and / with or without Shift, since keyboard layouts differ", () => {
    expect(matchShortcut(press("?", { shiftKey: true }), idle, all)).toEqual({ run: "help" });
    expect(matchShortcut(press("?"), idle, all)).toEqual({ run: "help" });
    expect(matchShortcut(press("/"), idle, all)).toEqual({ run: "filter" });
  });

  it("runs a sequence only when its second key follows the first", () => {
    expect(matchShortcut(press("g"), idle, all)).toEqual({ pending: "g" });
    const afterG = { ...idle, pending: "g" };
    expect(matchShortcut(press("b"), afterG, all)).toEqual({ run: "goBoard" });
    expect(matchShortcut(press("d"), afterG, all)).toEqual({ run: "goDocs" });
    expect(matchShortcut(press("p"), afterG, all)).toEqual({ run: "goProgress" });
    // Caps Lock still works; Shift+P is a different shortcut.
    expect(matchShortcut(press("P"), afterG, all)).toEqual({ run: "goProgress" });
    expect(matchShortcut(press("P", { shiftKey: true }), afterG, all)).toBeNull();
    expect(matchShortcut(press("x"), afterG, all)).toBeNull();
    expect(matchShortcut(press("b"), idle, all)).toBeNull();
  });

  it("ignores shortcuts that have no handler on the current screen", () => {
    const only = (id: ShortcutId) => (candidate: ShortcutId) => candidate === id;
    expect(matchShortcut(press("c"), idle, only("commit"))).toBeNull();
    expect(matchShortcut(press("/"), idle, only("newCard"))).toBeNull();
    // G starts nothing outside a project.
    expect(matchShortcut(press("g"), idle, only("palette"))).toBeNull();
    expect(matchShortcut(press("g"), idle, only("goDocs"))).toEqual({ pending: "g" });
  });

  it("lets every key shortcut be reached, so none is shadowed by another", () => {
    for (const [id, shortcut] of Object.entries(SHORTCUTS)) {
      if (shortcut.kind !== "key") continue;
      const event = press(shortcut.key, {
        shiftKey: "shift" in shortcut,
        ctrlKey: "mod" in shortcut,
      });
      expect(matchShortcut(event, idle, all)).toEqual({ run: id });
    }
  });
});

describe("shortcut labels", () => {
  it("shows keys the way the user presses them", () => {
    expect(shortcutKeys("commit")).toEqual(["Shift", "C"]);
    expect(shortcutKeys("goBoard")).toEqual(["G", "B"]);
    expect(shortcutKeys("close")).toEqual(["Esc"]);
    expect(shortcutKeys("palette").at(-1)).toBe("K");
  });

  it("writes aria-keyshortcuts in the ARIA format", () => {
    expect(ariaKeyShortcuts("commit")).toBe("Shift+C");
    expect(ariaKeyShortcuts("palette")).toBe("Control+K Meta+K");
    expect(ariaKeyShortcuts("goDocs")).toBe("G D");
    expect(ariaKeyShortcuts("filter")).toBe("/");
  });
});

function Probe({ id, onRun, enabled }: { id: ShortcutId; onRun: () => void; enabled?: boolean }) {
  useShortcut(id, onRun, enabled);
  return <input aria-label="field" />;
}

describe("ShortcutProvider", () => {
  it("runs the handler and prevents the browser default only when one exists", () => {
    const onRun = vi.fn();
    render(
      <ShortcutProvider>
        <Probe id="newCard" onRun={onRun} />
      </ShortcutProvider>,
    );
    const handled = fireEvent.keyDown(window, { key: "c" });
    expect(onRun).toHaveBeenCalledTimes(1);
    expect(handled).toBe(false);

    const unhandled = fireEvent.keyDown(window, { key: "/" });
    expect(unhandled).toBe(true);
  });

  it("does not fire from inside a text field", () => {
    const onRun = vi.fn();
    const { getByLabelText } = render(
      <ShortcutProvider>
        <Probe id="newCard" onRun={onRun} />
      </ShortcutProvider>,
    );
    fireEvent.keyDown(getByLabelText("field"), { key: "c" });
    expect(onRun).not.toHaveBeenCalled();
  });

  it("does not fire while disabled", () => {
    const onRun = vi.fn();
    render(
      <ShortcutProvider>
        <Probe id="newCard" onRun={onRun} enabled={false} />
      </ShortcutProvider>,
    );
    fireEvent.keyDown(window, { key: "c" });
    expect(onRun).not.toHaveBeenCalled();
  });

  it("gives the screen mounted last the key", () => {
    const outer = vi.fn();
    const inner = vi.fn();
    render(
      <ShortcutProvider>
        <Probe id="help" onRun={outer} />
        <Probe id="help" onRun={inner} />
      </ShortcutProvider>,
    );
    fireEvent.keyDown(window, { key: "?" });
    expect(inner).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });

  it("forgets the first key of a sequence after the timeout", () => {
    vi.useFakeTimers();
    const onRun = vi.fn();
    render(
      <ShortcutProvider>
        <Probe id="goBoard" onRun={onRun} />
      </ShortcutProvider>,
    );
    fireEvent.keyDown(window, { key: "g" });
    fireEvent.keyDown(window, { key: "b" });
    expect(onRun).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "g" });
    act(() => {
      vi.advanceTimersByTime(SEQUENCE_TIMEOUT + 1);
    });
    fireEvent.keyDown(window, { key: "b" });
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it("ignores held-down keys", () => {
    const onRun = vi.fn();
    render(
      <ShortcutProvider>
        <Probe id="newCard" onRun={onRun} />
      </ShortcutProvider>,
    );
    fireEvent.keyDown(window, { key: "c", repeat: true });
    expect(onRun).not.toHaveBeenCalled();
  });
});
