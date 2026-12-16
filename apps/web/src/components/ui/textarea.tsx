import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/**
 * Same border, focus and invalid rules as Input. Grows with its content up to 8 lines
 * (`field-sizing: content`); browsers without it keep the `rows` height and scroll.
 */
export function Textarea({ className, rows = 3, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      rows={rows}
      className={cn(
        "field-sizing-content max-h-textarea min-h-control w-full min-w-0 resize-y rounded-md border border-input bg-background px-3 py-2 text-base text-foreground transition-fast placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}
