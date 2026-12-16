import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import { Info, OctagonAlert, TriangleAlert } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./icon";

const alertVariants = cva("flex gap-3 rounded-lg border p-3 text-base", {
  variants: {
    variant: {
      info: "border-info/30 bg-info-subtle text-foreground [&>svg]:text-info",
      warning: "border-warning/30 bg-warning-subtle text-foreground [&>svg]:text-warning",
      destructive:
        "border-destructive/30 bg-destructive-subtle text-foreground [&>svg]:text-destructive",
    },
  },
  defaultVariants: { variant: "info" },
});

const icons = { info: Info, warning: TriangleAlert, destructive: OctagonAlert } as const;

/** Inline banner with an icon. Not a live region by default; pass role="alert" for errors. */
export function Alert({
  className,
  variant = "info",
  children,
  ...props
}: ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  const glyph = icons[variant ?? "info"];
  return (
    <div className={cn(alertVariants({ variant }), className)} {...props}>
      <Icon icon={glyph} className="mt-px" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
    </div>
  );
}
