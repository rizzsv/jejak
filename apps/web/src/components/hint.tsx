import { Lightbulb, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { strings } from "@/strings";
import { Button } from "./ui/button";
import { Icon } from "./ui/icon";

/** One line of first-run help (RIZ-98): quiet text, no illustration, optional close button. */
export function Hint({
  children,
  onDismiss,
  className,
}: {
  children: ReactNode;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-md border border-border px-3 py-2 text-sm text-muted-foreground",
        className,
      )}
    >
      <Icon icon={Lightbulb} className="mt-0.5 shrink-0" />
      <span className="min-w-0 flex-1">{children}</span>
      {onDismiss ? (
        <Button
          variant="ghost"
          size="icon"
          className="-my-1 -mr-2 size-control-sm shrink-0"
          aria-label={strings.hints.dismiss}
          onClick={onDismiss}
        >
          <Icon icon={X} />
        </Button>
      ) : null}
    </p>
  );
}
