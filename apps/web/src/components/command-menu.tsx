import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import {
  FileText,
  GitCommitHorizontal,
  History,
  Kanban,
  LayoutList,
  Monitor,
  Moon,
  Sun,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { projectsQuery } from "@/lib/queries";
import { strings } from "@/strings";
import { THEMES, useTheme } from "@/theme";
import type { Theme } from "@/theme";
import { requestCommitDialog } from "./commit-dialog";
import { ColorDot } from "./ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./ui/command";
import { Icon } from "@/components/ui/icon";

export const PROJECT_TABS = [
  { to: "/p/$projectKey/board", label: strings.tabs.board, icon: Kanban },
  { to: "/p/$projectKey/docs", label: strings.tabs.docs, icon: FileText },
  { to: "/p/$projectKey/progress", label: strings.tabs.progress, icon: History },
] as const;

export const THEME_ICONS: Record<Theme, LucideIcon> = { light: Sun, dark: Moon, system: Monitor };

/** Opens on Ctrl+K / Cmd+K: projects, tabs and actions of the current project, theme (RIZ-96). */
export function CommandMenu({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const { projectKey } = useParams({ strict: false });
  const { setTheme } = useTheme();
  const projects = useQuery(projectsQuery);
  const [search, setSearch] = useState("");

  const changeOpen = (next: boolean) => {
    if (!next) setSearch(""); // every opening starts from an empty query
    onOpenChange(next);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        if (open) setSearch("");
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onOpenChange]);

  const run = (action: () => void) => {
    changeOpen(false);
    action();
  };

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
            <CommandEmpty>{strings.command.empty}</CommandEmpty>
            <CommandGroup heading={strings.command.groupProjects}>
              <CommandItem
                value={strings.nav.allProjects}
                onSelect={() => {
                  run(() => {
                    void navigate({ to: "/" });
                  });
                }}
              >
                <Icon icon={LayoutList} />
                {strings.nav.allProjects}
              </CommandItem>
              {projects.data?.items.map((project) => (
                <CommandItem
                  key={project.id}
                  value={`${project.key} ${project.name}`}
                  onSelect={() => {
                    run(() => {
                      void navigate({
                        to: "/p/$projectKey/board",
                        params: { projectKey: project.key },
                      });
                    });
                  }}
                >
                  <ColorDot color={project.color} />
                  <span className="truncate">{project.name}</span>
                  <span className="ml-auto font-mono text-xs text-muted-foreground">
                    {project.key}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
            {projectKey ? (
              <CommandGroup heading={strings.command.groupTabs}>
                <CommandItem
                  value={`action ${strings.progress.open}`}
                  onSelect={() => {
                    run(requestCommitDialog);
                  }}
                >
                  <Icon icon={GitCommitHorizontal} />
                  {strings.progress.open}
                  <span className="ml-auto font-mono text-xs text-muted-foreground">
                    {strings.progress.shortcut}
                  </span>
                </CommandItem>
                {PROJECT_TABS.map((tab) => (
                  <CommandItem
                    key={tab.to}
                    value={`tab ${tab.label}`}
                    onSelect={() => {
                      run(() => {
                        void navigate({ to: tab.to, params: { projectKey } });
                      });
                    }}
                  >
                    <tab.icon aria-hidden="true" />
                    {tab.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            <CommandGroup heading={strings.command.groupTheme}>
              {THEMES.map((theme) => {
                const glyph = THEME_ICONS[theme];
                return (
                  <CommandItem
                    key={theme}
                    value={`theme ${strings.theme[theme]}`}
                    onSelect={() => {
                      run(() => {
                        setTheme(theme);
                      });
                    }}
                  >
                    <Icon icon={glyph} />
                    {strings.command.themeTo(strings.theme[theme])}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
