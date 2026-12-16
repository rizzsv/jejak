import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      className={cn(
        "h-control w-full min-w-0 rounded-md border border-input bg-background px-3 text-base text-foreground transition-fast placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive coarse:h-touch",
        className,
      )}
      {...props}
    />
  );
}
