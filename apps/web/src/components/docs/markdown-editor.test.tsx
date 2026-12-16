import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MarkdownEditor } from "./markdown-editor";

function Harness({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <MarkdownEditor value={value} onChange={setValue} readOnly={false} />;
}

/** Types one character at the caret, the way a key press does, then fires React's change event. */
function typeAtCaret(element: HTMLTextAreaElement, text: string) {
  for (const char of text) {
    const at = element.selectionStart;
    const next = element.value.slice(0, at) + char + element.value.slice(element.selectionEnd);
    fireEvent.change(element, {
      target: { value: next, selectionStart: at + 1, selectionEnd: at + 1 },
    });
    element.setSelectionRange(at + 1, at + 1);
  }
}

describe("MarkdownEditor slash menu (RIZ-114)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("puts the caret after the inserted block before the next key press", () => {
    // Freeze animation frames: nothing may depend on a frame arriving before the user types on.
    vi.useFakeTimers({ toFake: ["requestAnimationFrame"] });
    render(<Harness />);
    const editor = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Isi dokumen" });
    editor.focus();

    typeAtCaret(editor, "/jud");
    expect(screen.getByRole("listbox").childElementCount).toBeGreaterThan(0);
    act(() => {
      fireEvent.keyDown(editor, { key: "Enter" });
    });

    expect(editor.value).toBe("# ");
    expect(editor.selectionStart).toBe(2);
    typeAtCaret(editor, "Urutan card");
    act(() => {
      vi.runAllTimers();
    });
    expect(editor.value).toBe("# Urutan card");
    expect(editor.selectionStart).toBe("# Urutan card".length);
  });

  it("places the caret inside the first body cell of a table", () => {
    render(<Harness initial={"Intro\n"} />);
    const editor = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Isi dokumen" });
    editor.focus();
    editor.setSelectionRange(6, 6);

    typeAtCaret(editor, "/tab");
    act(() => {
      fireEvent.keyDown(editor, { key: "Enter" });
    });
    typeAtCaret(editor, "X");

    const firstBodyCell = editor.value.split("\n")[3];
    expect(firstBodyCell?.startsWith("| X")).toBe(true);
  });
});
