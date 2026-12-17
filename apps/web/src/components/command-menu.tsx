import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { formatCardRef, parseCardRef } from "@vaaleant/shared";
import { FileText, History, Kanban, Monitor, Moon, SquareKanban, Sun } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { COMMAND_GROUP_ORDER, SEARCH_GROUP_ORDER, useCommands } from "@/lib/commands";
import type { CommandGroup } from "@/lib/commands";
import { api, unwrap } from "@/lib/api";
import { projectQuery } from "@/lib/queries";
import { shortcutKeys } from "@/lib/shortcuts";
import type { ShortcutId } from "@/lib/shortcuts";
import { strings } from "@/strings";
import type { Theme } from "@/theme";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup as CommandGroupList,
  CommandInput,
  CommandItem,
  CommandList,
} from "./ui/command";
import { Icon } from "./ui/icon";
import { Kbd } from "./ui/misc";

export const PROJECT_TABS = [
  {
    to: "/p/$projectKey/board",
    label: strings.tabs.board,
    icon: Kanban,
    shortcut: "goBoard",
  },
  { to: "/p/$projectKey/docs", label: strings.tabs.docs, icon: FileText, shortcut: "goDocs" },
  {
    to: "/p/$projectKey/progress",
    label: strings.tabs.progress,
    icon: History,
    shortcut: "goProgress",
  },
] as const satisfies readonly {
  to: string;
  label: string;
  icon: LucideIcon;
  shortcut: ShortcutId;
}[];

export const THEME_ICONS: Record<Theme, LucideIcon> = { light: Sun, dark: Moon, system: Monitor };

export function ShortcutKeys({ id, className }: { id: ShortcutId; className?: string }) {
  return (
    <span className={className ?? "ml-auto flex items-center gap-1"}>
      {shortcutKeys(id).map((key) => (
        <Kbd key={key}>{key}</Kbd>
      ))}
    </span>
  );
}

/**
 * The palette (RIZ-96): whatever the mounted screens registered, the active project's commands
 * first. Opened with Ctrl+K / Cmd+K (the "palette" shortcut) or the search button.
 */
export function CommandMenu({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const commands = useCommands();
  const { projectKey } = useParams({ strict: false });
  const project = useQuery({
    ...projectQuery(projectKey ?? ""),
    enabled: projectKey !== undefined,
  });
  const [search, setSearch] = useState("");
  const navigate = useNavigate();

  // A card ID typed in the palette (RIZ-108): "JJK-12" (any case) finds that card among the
  // user's projects and Enter opens its panel.
  const ref = parseCardRef(search);
  const cardRef = ref === null ? null : formatCardRef(ref.projectKey, ref.number);
  const lookup = useQuery({
    queryKey: ["card-ref", cardRef],
    queryFn: () =>
      unwrap(api.api.v1.cards["by-number"][":ref"].$get({ param: { ref: cardRef ?? "" } })),
    enabled: open && cardRef !== null,
    retry: false,
    staleTime: 30 * 1000,
  });
  const found = cardRef !== null && lookup.data ? lookup.data : null;

  const changeOpen = (next: boolean) => {
    if (!next) setSearch(""); // every opening starts from an empty query
    onOpenChange(next);
  };

  // The open project's commands come first while browsing (RIZ-96). Once the user types, projects
  // come first instead, so Ctrl+K, a letter of the name or key, Enter switches project even when
  // a project command's label also contains that letter.
  const groupOrder = search.trim() === "" ? COMMAND_GROUP_ORDER : SEARCH_GROUP_ORDER;

  const heading = (group: CommandGroup) =>
    group === "project"
      ? strings.command.groups.project(project.data?.name ?? projectKey ?? "")
      : strings.command.groups[group];

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="overflow-hidden p-0" showClose={false}>
        <DialogTitle className="sr-only">{strings.command.title}</DialogTitle>
        <DialogDescription className="sr-only">{strings.command.description}</DialogDescription>
        <Command loop>
          <CommandInput
            placeholder={strings.command.placeholder}
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>
              {cardRef !== null && lookup.isFetching
                ? strings.command.findingCard(cardRef)
                : strings.command.empty}
            </CommandEmpty>
            {found ? (
              <CommandGroupList heading={strings.command.cardGroup}>
                <CommandItem
                  value={`${formatCardRef(found.projectKey, found.number)} ${found.title}`}
                  onSelect={() => {
                    changeOpen(false);
                    void navigate({
                      to: "/p/$projectKey/board",
                      params: { projectKey: found.projectKey },
                      search: { card: formatCardRef(found.projectKey, found.number) },
                    });
                  }}
                >
                  <Icon icon={SquareKanban} />
                  <span className="truncate">{found.title}</span>
                  <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                    {formatCardRef(found.projectKey, found.number)}
                  </span>
                </CommandItem>
              </CommandGroupList>
            ) : null}
            {groupOrder.map((group) => {
              const items = commands.filter((command) => command.group === group);
              if (items.length === 0) return null;
              return (
                <CommandGroupList key={group} heading={heading(group)}>
                  {items.map((command) => (
                    <CommandItem
                      key={command.id}
                      // The label (plus key) is what cmdk matches; labels and keys are unique.
                      value={[command.label, command.detail].filter(Boolean).join(" ")}
                      keywords={command.keywords ? [command.keywords] : []}
                      onSelect={() => {
                        changeOpen(false);
                        command.run();
                      }}
                    >
                      {command.icon}
                      <span className="truncate">{command.label}</span>
                      {command.detail ? (
                        <span className="ml-auto font-mono text-xs text-muted-foreground">
                          {command.detail}
                        </span>
                      ) : command.shortcut ? (
                        <ShortcutKeys id={command.shortcut} />
                      ) : null}
                    </CommandItem>
                  ))}
                </CommandGroupList>
              );
            })}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
