import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ComponentProps } from "react";
import { DayPicker } from "react-day-picker";
import { id } from "react-day-picker/locale";
import { cn } from "@/lib/cn";

const navButton =
  "inline-flex size-control cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-fast hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Month calendar (RIZ-76), react-day-picker styled with tokens only: Indonesian month and day
 * names, Monday first. Arrow keys, Home/End and PageUp/PageDown move between days (built into
 * react-day-picker). The card due date still uses the native date input (DECISIONS #63).
 */
export function Calendar({ className, classNames, ...props }: ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      locale={id}
      weekStartsOn={1}
      showOutsideDays
      className={cn("relative p-3", className)}
      classNames={{
        months: "flex flex-col gap-4",
        month: "flex flex-col gap-2",
        month_caption: "flex h-control items-center justify-center",
        caption_label: "text-base font-medium",
        nav: "absolute inset-x-3 top-3 flex items-center justify-between",
        button_previous: navButton,
        button_next: navButton,
        month_grid: "border-collapse",
        weekdays: "flex",
        weekday:
          "flex size-control items-center justify-center text-xs font-normal text-muted-foreground",
        week: "flex",
        day: "size-control p-0 text-center",
        day_button:
          "inline-flex size-control cursor-pointer items-center justify-center rounded-md text-base transition-fast hover:bg-muted",
        selected:
          "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary",
        today: "[&>button]:font-semibold [&>button]:underline [&>button]:underline-offset-4",
        outside: "text-muted-foreground",
        disabled: "[&>button]:cursor-not-allowed [&>button]:opacity-50",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? (
            <ChevronLeft className="size-4" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-4" aria-hidden="true" />
          ),
      }}
      {...props}
    />
  );
}
