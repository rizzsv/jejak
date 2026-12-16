import type { CardPriority, Label } from "@vaaleant/shared";
import { CalendarDays, OctagonAlert, SignalHigh, SignalLow, SignalMedium } from "lucide-react";
import { cn } from "@/lib/cn";
import { strings } from "@/strings";
import { ColorDot } from "../ui/misc";

const priorityIcons = {
  low: SignalLow,
  medium: SignalMedium,
  high: SignalHigh,
  urgent: OctagonAlert,
} as const;

/** Priority as an icon with its name for screen readers; "none" shows nothing. */
export function PriorityIcon({
  priority,
  className,
}: {
  priority: CardPriority;
  className?: string;
}) {
  if (priority === "none") return null;
  const Icon = priorityIcons[priority];
  return (
    <span className={cn("inline-flex items-center", className)} title={strings.priority[priority]}>
      <Icon
        className={cn(
          "size-4",
          priority === "urgent" ? "text-destructive" : "text-muted-foreground",
        )}
        aria-hidden="true"
      />
      <span className="sr-only">
        {strings.priority.label} {strings.priority[priority]}
      </span>
    </span>
  );
}

export function LabelChip({ label }: { label: Label }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-md border border-border px-1 text-xs text-foreground">
      <ColorDot color={label.color} />
      <span className="truncate">{label.name}</span>
    </span>
  );
}

const dueFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });

/** Local "today" as YYYY-MM-DD; due dates have no time zone (RIZ-101). */
export function todayIso(now: Date = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${String(now.getFullYear())}-${month}-${day}`;
}

export function formatDueDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return dueFormat.format(new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1));
}

export function DueDate({ date }: { date: string }) {
  const overdue = date < todayIso();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs",
        overdue ? "text-destructive" : "text-muted-foreground",
      )}
    >
      <CalendarDays className="size-3" aria-hidden="true" />
      <time dateTime={date}>{strings.board.dueDate(formatDueDate(date))}</time>
      {overdue ? <span className="sr-only">, {strings.board.overdue}</span> : null}
    </span>
  );
}
