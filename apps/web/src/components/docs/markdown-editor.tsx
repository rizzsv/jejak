import {
  CheckSquare,
  Code,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Minus,
  Quote,
  Table,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { caretPosition } from "@/lib/caret-position";
import { cn } from "@/lib/cn";
import { applyBlock, filterBlocks, slashQueryAt } from "@/lib/slash-blocks";
import type { SlashBlock, SlashBlockId } from "@/lib/slash-blocks";
import { strings } from "@/strings";
import { Icon } from "@/components/ui/icon";

const icons: Record<SlashBlockId, LucideIcon> = {
  h1: Heading1,
  h2: Heading2,
  h3: Heading3,
  bullet: List,
  numbered: ListOrdered,
  todo: CheckSquare,
  quote: Quote,
  code: Code,
  table: Table,
  divider: Minus,
};

const label = (id: SlashBlockId) => strings.documents.blocks[id];

interface SlashState {
  start: number;
  query: string;
  top: number;
  left: number;
}

/**
 * Markdown source editor with a "/" block menu (RIZ-113, RIZ-114). The textarea stays the single
 * focus target; the menu is a listbox it controls through aria-activedescendant.
 */
export function MarkdownEditor({
  value,
  onChange,
  readOnly,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  readOnly: boolean;
  className?: string;
}) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [slash, setSlash] = useState<SlashState | null>(null);
  const [active, setActive] = useState(0);
  const listId = useId();
  const blocks = slash ? filterBlocks(slash.query, label) : [];
  const open = slash !== null && blocks.length > 0;

  const updateSlash = (text: string, caret: number) => {
    const found = slashQueryAt(text, caret);
    if (!found || !area.current) {
      setSlash(null);
      return;
    }
    const { top, left } = caretPosition(area.current, found.start);
    setSlash((current) => {
      if (current?.query !== found.query) setActive(0);
      return { ...found, top, left };
    });
  };

  const insert = (block: SlashBlock) => {
    const element = area.current;
    if (!element || !slash) return;
    const result = applyBlock(value, slash.start, element.selectionStart, block);
    // Write the text and caret into the textarea now, inside this key or mouse event. Moving the
    // caret later (next frame) raced with fast typing: a key pressed in between landed at the end
    // and the late caret move put the following keys before it ("# rutan cardU" on WebKit). When
    // React then renders the same value it leaves the DOM, and the caret, alone.
    element.value = result.text;
    element.setSelectionRange(result.caret, result.caret);
    element.focus();
    onChange(result.text);
    setSlash(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!open) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current + step + blocks.length) % blocks.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      const block = blocks[active];
      if (block) {
        event.preventDefault();
        insert(block);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setSlash(null);
    }
  };

  return (
    <div className={cn("relative flex min-h-0 flex-col", className)}>
      <textarea
        ref={area}
        value={value}
        readOnly={readOnly}
        spellCheck
        aria-label={strings.documents.editorLabel}
        aria-describedby={`${listId}-hint`}
        role={open ? "combobox" : undefined}
        aria-autocomplete={open ? "list" : undefined}
        aria-expanded={open ? true : undefined}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${String(active)}` : undefined}
        className="min-h-editor w-full flex-1 resize-none rounded-md border border-input bg-background p-4 font-mono text-sm leading-6 text-foreground transition-fast placeholder:text-muted-foreground"
        onChange={(event) => {
          onChange(event.target.value);
          updateSlash(event.target.value, event.target.selectionStart);
        }}
        onKeyDown={onKeyDown}
        onClick={(event) => {
          updateSlash(event.currentTarget.value, event.currentTarget.selectionStart);
        }}
        onBlur={() => {
          setSlash(null);
        }}
      />
      <p id={`${listId}-hint`} className="sr-only">
        {strings.documents.slashHint}
      </p>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={strings.documents.slashLabel}
          className="absolute z-30 max-h-command-list w-sidebar overflow-y-auto rounded-lg border border-border bg-background p-1 shadow-md"
          style={{ top: slash.top + 4, left: Math.max(0, slash.left) }}
        >
          {blocks.map((block, index) => {
            const glyph = icons[block.id];
            return (
              <li
                key={block.id}
                id={`${listId}-${String(index)}`}
                role="option"
                aria-selected={index === active}
                className="flex h-control-sm cursor-pointer items-center gap-2 rounded-md px-2 text-base aria-selected:bg-muted"
                // Keep focus in the textarea while choosing with the mouse.
                onMouseDown={(event) => {
                  event.preventDefault();
                  insert(block);
                }}
                onMouseEnter={() => {
                  setActive(index);
                }}
              >
                <Icon icon={glyph} className="text-muted-foreground" />
                {label(block.id)}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
