import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Dialog, DialogContent, DialogTitle } from "./dialog";
import { Sheet, SheetContent, SheetTitle } from "./sheet";

/**
 * Most dialogs here open from state (a button handler, Ctrl+K, a route), not from a Radix Trigger.
 * Radix then has no trigger to return focus to, so closing must bring focus back to where it was.
 */
function Controlled({ kind }: { kind: "dialog" | "sheet" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Buka
      </button>
      {kind === "dialog" ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Dialog</DialogTitle>
            <input aria-label="Isi" />
          </DialogContent>
        </Dialog>
      ) : (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent aria-describedby={undefined}>
            <SheetTitle>Sheet</SheetTitle>
            <input aria-label="Isi" />
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}

function pressEscape() {
  act(() => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  });
}

describe("focus return without a Radix trigger", () => {
  afterEach(() => {
    cleanup();
  });

  it.each(["dialog", "sheet"] as const)(
    "%s gives focus back to the opener on Escape",
    async (kind) => {
      render(<Controlled kind={kind} />);
      const opener = screen.getByRole("button", { name: "Buka" });
      opener.focus();
      fireEvent.click(opener);
      expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(true);

      pressEscape();

      expect(screen.queryByRole("dialog")).toBeNull();
      // Radix moves focus on close in a timeout after the content unmounts.
      await waitFor(() => {
        expect(document.activeElement).toBe(opener);
      });
    },
  );

  it("leaves a handler that moves focus itself alone", async () => {
    function Custom() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button">Opener</button>
          <a id="card-link" href="#card">
            Card
          </a>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent
              aria-describedby={undefined}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                document.getElementById("card-link")?.focus();
              }}
            >
              <DialogTitle>Dialog</DialogTitle>
            </DialogContent>
          </Dialog>
        </>
      );
    }
    render(<Custom />);
    pressEscape();
    const link = screen.getByRole("link", { name: "Card" });
    await waitFor(() => {
      expect(document.activeElement).toBe(link);
    });
  });
});
