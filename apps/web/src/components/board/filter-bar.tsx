import { cardPrioritySchema, formatCardRef } from "@vaaleant/shared";
import type { CardSummary, Label } from "@vaaleant/shared";
import { ChevronDown, Search, X } from "lucide-react";
import type { ReactNode } from "react";
import type { BoardSearch } from "@/lib/board-search";
import { ariaKeyShortcuts } from "@/lib/shortcuts";
import { strings } from "@/strings";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import { Icon } from "../ui/icon";
import { Input } from "../ui/input";
import { ColorDot } from "../ui/misc";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";

/** The card search box, focused by the "/" shortcut (RIZ-97). */
export const BOARD_SEARCH_ID = "board-search";

export type BoardFilters = Pick<BoardSearch, "q" | "label" | "priority">;

export function hasFilters(filters: BoardFilters) {
  return Boolean(filters.q?.trim() || filters.label?.length || filters.priority?.length);
}

/**
 * RIZ-107: AND across filter types, OR inside one. Text matches the title, the start of the
 * description (the board's excerpt) or the card ID: "12", "JJK-12", or the start of it ("JJK-1").
 */
export function matchesFilters(card: CardSummary, filters: BoardFilters, projectKey: string) {
  if (filters.label?.length && !filters.label.some((id) => card.labelIds.includes(id))) {
    return false;
  }
  if (filters.priority?.length && !filters.priority.includes(card.priority)) return false;
  const query = filters.q?.trim().toLowerCase();
  if (!query) return true;
  const number = String(card.number);
  return (
    number === query ||
    formatCardRef(projectKey, card.number).toLowerCase().startsWith(query) ||
    card.title.toLowerCase().includes(query) ||
    card.excerpt.toLowerCase().includes(query)
  );
}

/** Filters live in the URL (RIZ-107), so a filtered board can be reloaded or shared. */
export function FilterBar({
  filters,
  labels,
  onChange,
}: {
  filters: BoardFilters;
  labels: Label[];
  onChange: (next: BoardFilters) => void;
}) {
  const toggle = <T extends string>(current: T[] | undefined, value: T, on: boolean) => {
    const next = on
      ? [...(current ?? []), value]
      : (current ?? []).filter((item) => item !== value);
    return next.length === 0 ? undefined : next;
  };

  return (
    <div
      role="search"
      aria-label={strings.board.filterLabel}
      className="flex flex-wrap items-center gap-2"
    >
      <div className="relative w-full sm:w-sidebar">
        <Icon
          icon={Search}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id={BOARD_SEARCH_ID}
          type="search"
          value={filters.q ?? ""}
          aria-keyshortcuts={ariaKeyShortcuts("filter")}
          aria-label={strings.board.search}
          placeholder={strings.board.search}
          className="pl-8"
          onChange={(event) => {
            onChange({ ...filters, q: event.target.value || undefined });
          }}
        />
      </div>
      <FilterMenu label={strings.board.filterLabels} selected={filters.label?.length ?? 0}>
        {labels.length === 0 ? (
          <p className="px-2 py-1 text-sm text-muted-foreground">{strings.board.filterNoLabels}</p>
        ) : (
          labels.map((label) => (
            <FilterOption
              key={label.id}
              checked={filters.label?.includes(label.id) ?? false}
              onChange={(on) => {
                onChange({ ...filters, label: toggle(filters.label, label.id, on) });
              }}
            >
              <ColorDot color={label.color} />
              <span className="truncate">{label.name}</span>
            </FilterOption>
          ))
        )}
      </FilterMenu>
      <FilterMenu label={strings.board.filterPriorities} selected={filters.priority?.length ?? 0}>
        {cardPrioritySchema.options.map((priority) => (
          <FilterOption
            key={priority}
            checked={filters.priority?.includes(priority) ?? false}
            onChange={(on) => {
              onChange({ ...filters, priority: toggle(filters.priority, priority, on) });
            }}
          >
            {strings.priority[priority]}
          </FilterOption>
        ))}
      </FilterMenu>
      {hasFilters(filters) ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            onChange({});
          }}
        >
          <Icon icon={X} />
          {strings.board.clearFilters}
        </Button>
      ) : null}
    </div>
  );
}

function FilterMenu({
  label,
  selected,
  children,
}: {
  label: string;
  selected: number;
  children: ReactNode;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="secondary" size="sm">
          {label}
          {selected > 0 ? (
            <span className="text-muted-foreground">{strings.board.filterCount(selected)}</span>
          ) : null}
          <Icon icon={ChevronDown} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-sidebar flex-col p-1">
        <div
          role="group"
          aria-label={label}
          className="flex max-h-sidebar flex-col overflow-y-auto"
        >
          {children}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function FilterOption({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex h-control-sm tap-target min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 text-base hover:bg-muted">
      <Checkbox
        checked={checked}
        onCheckedChange={(value) => {
          onChange(value === true);
        }}
      />
      {children}
    </label>
  );
}
