import { act, cleanup, render } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommandProvider, useCommands, useRegisterCommands } from "./commands";
import type { AppCommand } from "./commands";

afterEach(() => {
  cleanup();
});

let seen: AppCommand[] = [];
function Reader() {
  seen = useCommands();
  return null;
}

function command(id: string, run: () => void, label = id): AppCommand {
  return { id, label, group: "navigation", icon: null, run };
}

function Source({ name, commands }: { name: string; commands: AppCommand[] }) {
  useRegisterCommands(name, commands);
  return null;
}

describe("command registry", () => {
  it("lists commands from every mounted source and drops them on unmount", () => {
    const { rerender } = render(
      <CommandProvider>
        <Source name="global" commands={[command("a", vi.fn())]} />
        <Source name="project" commands={[command("b", vi.fn())]} />
        <Reader />
      </CommandProvider>,
    );
    expect(seen.map((item) => item.id)).toEqual(["a", "b"]);

    rerender(
      <CommandProvider>
        <Source name="global" commands={[command("a", vi.fn())]} />
        <Reader />
      </CommandProvider>,
    );
    expect(seen.map((item) => item.id)).toEqual(["a"]);
  });

  it("updates a label and always runs the latest closure", () => {
    const first = vi.fn();
    const second = vi.fn();
    let rename: (label: string) => void = () => undefined;
    let swap: () => void = () => undefined;

    function Changing() {
      const [label, setLabel] = useState("Old");
      const [run, setRun] = useState(() => first);
      rename = setLabel;
      swap = () => {
        setRun(() => second);
      };
      useRegisterCommands("changing", [command("x", run, label)]);
      return null;
    }

    render(
      <CommandProvider>
        <Changing />
        <Reader />
      </CommandProvider>,
    );
    expect(seen[0]?.label).toBe("Old");

    act(() => {
      rename("New");
    });
    expect(seen[0]?.label).toBe("New");

    // A new closure with the same id and label does not re-register, but still runs.
    const registered = seen[0];
    act(() => {
      swap();
    });
    expect(seen[0]).toBe(registered);
    seen[0]?.run();
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
