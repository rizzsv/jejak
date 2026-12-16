import { ScrollArea as ScrollAreaPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * Scroll container with a thin token-colored scrollbar (RIZ-76). Use it only where the native
 * scrollbar looks wrong; native scrolling stays the default. The viewport is focusable so the
 * content can be scrolled with the keyboard even when it has no focusable children.
 */
export function ScrollArea({
  className,
  children,
  label,
  ...props
}: ComponentProps<typeof ScrollAreaPrimitive.Root> & { label: string }) {
  return (
    <ScrollAreaPrimitive.Root className={cn("relative overflow-hidden", className)} {...props}>
      <ScrollAreaPrimitive.Viewport
        tabIndex={0}
        role="region"
        aria-label={label}
        className="size-full rounded-md"
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar orientation="vertical" />
      <ScrollBar orientation="horizontal" />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  );
}

function ScrollBar({
  orientation,
}: {
  orientation: ComponentProps<typeof ScrollAreaPrimitive.Scrollbar>["orientation"];
}) {
  return (
    <ScrollAreaPrimitive.Scrollbar
      orientation={orientation}
      className="flex touch-none p-px transition-fast select-none data-[orientation=horizontal]:h-2 data-[orientation=horizontal]:flex-col data-[orientation=vertical]:w-2"
    >
      <ScrollAreaPrimitive.Thumb className="relative flex-1 rounded-full bg-border hover:bg-muted-foreground" />
    </ScrollAreaPrimitive.Scrollbar>
  );
}
