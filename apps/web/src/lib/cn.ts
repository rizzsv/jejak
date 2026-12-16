import { clsx } from "clsx";
import type { ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge must know the custom scales, otherwise it treats `text-sm` and `text-foreground`
// as conflicting (both start with `text-`) and silently drops one.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["xs", "sm", "base", "lg", "xl", "2xl", "3xl"],
      spacing: [
        "0",
        "px",
        "1",
        "2",
        "3",
        "4",
        "6",
        "8",
        "12",
        "control-sm",
        "control",
        "touch",
        "header",
        "sidebar",
        "sidebar-collapsed",
        "drawer",
        "command-list",
        "textarea",
        "panel",
        "column",
        "column-mobile",
        "dialog",
        "editor",
      ],
      radius: ["sm", "md", "lg"],
      shadow: ["sm", "md"],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
