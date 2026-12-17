import { cleanup, render } from "@testing-library/react";
import { Plus } from "lucide-react";
import { afterEach, describe, expect, it } from "vitest";
import { Icon } from "./icon";

describe("Icon (RIZ-76)", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders a hidden 16px glyph with the shared 2px stroke", () => {
    const { container } = render(<Icon icon={Plus} />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("stroke-width")).toBe("2");
    expect(svg?.getAttribute("class")?.split(" ")).toContain("size-4");
  });

  it("lets a size class replace the default instead of adding to it", () => {
    const { container } = render(<Icon icon={Plus} className="size-3 text-muted-foreground" />);
    const classes = container.querySelector("svg")?.getAttribute("class")?.split(" ") ?? [];
    expect(classes).toContain("size-3");
    expect(classes).not.toContain("size-4");
    expect(classes).toContain("text-muted-foreground");
  });
});
