import type { LucideIcon, LucideProps } from "lucide-react";
import { cn } from "@/lib/cn";

interface IconProps extends Omit<LucideProps, "ref"> {
  /** A Lucide icon component; Lucide is the only icon set (ESLint no-restricted-imports). */
  icon: LucideIcon;
}

/**
 * Every icon goes through here (RIZ-76): 16px by default, the same 2px stroke everywhere, and
 * hidden from assistive technology because the text next to it (or the control's label) says
 * what it means. Pass a size class such as `size-3` only where the layout needs a smaller glyph.
 */
export function Icon({ icon: Glyph, className, ...props }: IconProps) {
  return (
    <Glyph
      aria-hidden="true"
      strokeWidth={2}
      className={cn("size-4 shrink-0", className)}
      {...props}
    />
  );
}
