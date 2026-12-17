import { cardPrioritySchema } from "@vaaleant/shared";
import type { CardSummary, Label } from "@vaaleant/shared";
import { Search, X } from "lucide-react";
import type { BoardSearch } from "@/lib/board-search";
import { strings } from "@/strings";
import { Button } from "../ui/button";
import { ariaKeyShortcuts } from "@/lib/shortcuts";
import { Input } from "../ui/input";
import { ColorDot } from "../ui/misc";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Icon } from "@/components/ui/icon";

const ALL = "all";

/** The card search box, focused by the "/" shortcut (RIZ-97). */
export const BOARD_SEARCH_ID = "board-search";

export type BoardFilters = Pick<BoardSearch, "q" | "label" | "priority">;

export function hasFilters(filters: BoardFilters) {
  return Boolean(filters.q?.trim() || filters.label || filters.priority);
}

/** Text matches the title, the number ("12" or "KEY-12") or the start of the description. */
export function matchesFilters(card: CardSummary, filters: BoardFilters, projectKey: string) {
  if (filters.label && !card.labelIds.includes(filters.label)) return false;
  if (filters.priority && card.priority !== filters.priority) return false;
  const query = filters.q?.trim().toLowerCase();
  if (!query) return true;
  const number = String(card.number);
  return (
    card.title.toLowerCase().includes(query) ||
    `${projectKey}-${number}`.toLowerCase() === query ||
    number === query ||
    card.excerpt.toLowerCase().includes(query)
  );
}

/** Filters live in the URL (RIZ-106), so a filtered board can be reloaded or shared. */
export function FilterBar({
  filters,
  labels,
  onChange,
}: {
  filters: BoardFilters;
  labels: Label[];
  onChange: (next: BoardFilters) => void;
}) {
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
      <Select
        value={filters.label ?? ALL}
        onValueChange={(value) => {
          onChange({ ...filters, label: value === ALL ? undefined : value });
        }}
      >
        <SelectTrigger className="w-auto" aria-label={strings.card.labels}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{strings.board.allLabels}</SelectItem>
          {labels.map((label) => (
            <SelectItem key={label.id} value={label.id}>
              <span className="inline-flex items-center gap-2">
                <ColorDot color={label.color} />
                {label.name}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={filters.priority ?? ALL}
        onValueChange={(value) => {
          const parsed = cardPrioritySchema.safeParse(value);
          onChange({ ...filters, priority: parsed.success ? parsed.data : undefined });
        }}
      >
        <SelectTrigger className="w-auto" aria-label={strings.priority.label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{strings.board.allPriorities}</SelectItem>
          {cardPrioritySchema.options.map((priority) => (
            <SelectItem key={priority} value={priority}>
              {strings.priority[priority]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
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
