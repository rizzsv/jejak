import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect, useNavigate, useParams } from "@tanstack/react-router";
import { Keyboard, LayoutList, Menu, PanelLeft, Plus, Settings, SquarePlus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { CommandMenu, THEME_ICONS } from "@/components/command-menu";
import { CreateProjectDialog } from "@/components/create-project-dialog";
import { NewCardDialog } from "@/components/new-card-dialog";
import { ShortcutsDialog } from "@/components/shortcuts-dialog";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ColorDot } from "@/components/ui/misc";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { AppActionsContext } from "@/lib/app-actions";
import { cn } from "@/lib/cn";
import { CommandProvider, useRegisterCommands } from "@/lib/commands";
import type { AppCommand } from "@/lib/commands";
import { projectsQuery, sessionQuery } from "@/lib/queries";
import { ShortcutProvider, useShortcut } from "@/lib/shortcuts";
import { usePersistedBoolean } from "@/lib/use-persisted-boolean";
import { strings } from "@/strings";
import { THEMES, useTheme } from "@/theme";

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    const session = await context.queryClient.query({ ...sessionQuery, staleTime: "static" });
    if (!session) {
      throw redirect({ to: "/login", search: { next: location.href } });
    }
    return { session };
  },
  component: AppLayout,
});

function AppLayout() {
  return (
    <ShortcutProvider>
      <CommandProvider>
        <AppShell />
      </CommandProvider>
    </ShortcutProvider>
  );
}

function AppShell() {
  const [collapsed, setCollapsed] = usePersistedBoolean("jejak-sidebar-collapsed", false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [creatingCard, setCreatingCard] = useState(false);
  const { projectKey } = useParams({ strict: false });

  const openPalette = useCallback(() => {
    setDrawerOpen(false);
    setPaletteOpen(true);
  }, []);
  const toggleSidebar = useCallback(() => {
    setCollapsed((value) => !value);
  }, [setCollapsed]);
  const actions = useMemo(
    () => ({
      openPalette,
      openCreateProject: () => {
        setDrawerOpen(false);
        setCreatingProject(true);
      },
      openShortcuts: () => {
        setShortcutsOpen(true);
      },
      openNewCard: () => {
        setDrawerOpen(false);
        setCreatingCard(true);
      },
    }),
    [openPalette],
  );

  useShortcut("palette", () => {
    setDrawerOpen(false);
    setPaletteOpen((open) => !open);
  });
  useShortcut("sidebar", toggleSidebar);
  useShortcut("help", actions.openShortcuts);
  useGlobalCommands({ ...actions, toggleSidebar });

  return (
    <AppActionsContext.Provider value={actions}>
      <div className="flex min-h-dvh">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow-md"
        >
          {strings.app.skipToContent}
        </a>

        <aside
          className={cn(
            "sticky top-0 hidden h-dvh shrink-0 border-r border-border bg-surface md:block",
            collapsed ? "w-sidebar-collapsed" : "w-sidebar",
          )}
        >
          <AppSidebar
            collapsed={collapsed}
            onToggleCollapsed={toggleSidebar}
            onOpenPalette={openPalette}
          />
        </aside>

        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent>
            <SheetTitle className="sr-only">{strings.nav.mainNav}</SheetTitle>
            <SheetDescription className="sr-only">{strings.command.description}</SheetDescription>
            <AppSidebar
              collapsed={false}
              onOpenPalette={openPalette}
              onNavigate={() => {
                setDrawerOpen(false);
              }}
            />
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="sticky top-0 z-30 flex h-header items-center gap-2 border-b border-border bg-background px-2 md:hidden">
            <Button
              variant="ghost"
              size="icon"
              aria-label={strings.nav.openMenu}
              onClick={() => {
                setDrawerOpen(true);
              }}
            >
              <Icon icon={Menu} />
            </Button>
            <span className="text-lg font-semibold">{strings.app.name}</span>
          </div>
          <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
            <Outlet />
          </main>
        </div>

        <CommandMenu open={paletteOpen} onOpenChange={setPaletteOpen} />
        <CreateProjectDialog open={creatingProject} onOpenChange={setCreatingProject} />
        <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
        {creatingCard ? (
          <NewCardDialog
            defaultProjectKey={projectKey}
            onClose={() => {
              setCreatingCard(false);
            }}
          />
        ) : null}
      </div>
    </AppActionsContext.Provider>
  );
}

/** Commands available everywhere: go to a project, dashboard or settings, create, theme (RIZ-96). */
function useGlobalCommands({
  openCreateProject,
  openNewCard,
  openShortcuts,
  toggleSidebar,
}: {
  openCreateProject: () => void;
  openNewCard: () => void;
  openShortcuts: () => void;
  toggleSidebar: () => void;
}) {
  const navigate = useNavigate();
  const { setTheme } = useTheme();
  const projects = useQuery(projectsQuery);

  const commands: AppCommand[] = [
    {
      id: "go-dashboard",
      label: strings.command.goDashboard,
      group: "navigation",
      icon: <Icon icon={LayoutList} />,
      run: () => void navigate({ to: "/" }),
    },
    ...(projects.data?.items ?? []).map((project): AppCommand => ({
      id: `go-project-${project.key}`,
      label: project.name,
      detail: project.key,
      group: "navigation",
      icon: <ColorDot color={project.color} />,
      run: () => void navigate({ to: "/p/$projectKey/board", params: { projectKey: project.key } }),
    })),
    {
      id: "go-settings",
      label: strings.command.goSettings,
      group: "navigation",
      icon: <Icon icon={Settings} />,
      run: () => void navigate({ to: "/settings" }),
    },
    {
      id: "new-project",
      label: strings.command.newProject,
      group: "create",
      icon: <Icon icon={Plus} />,
      run: openCreateProject,
    },
    // Card baru (RIZ-106): pick the project and column in the dialog; works from any screen.
    {
      id: "new-card",
      label: strings.command.newCard,
      group: "create",
      icon: <Icon icon={SquarePlus} />,
      run: openNewCard,
    },
    ...THEMES.map((theme): AppCommand => ({
      id: `theme-${theme}`,
      label: strings.command.themeTo(strings.theme[theme]),
      group: "view",
      icon: <Icon icon={THEME_ICONS[theme]} />,
      run: () => {
        setTheme(theme);
      },
    })),
    {
      id: "toggle-sidebar",
      label: strings.command.toggleSidebar,
      group: "view",
      icon: <Icon icon={PanelLeft} />,
      shortcut: "sidebar",
      run: toggleSidebar,
    },
    {
      id: "shortcuts",
      label: strings.command.shortcuts,
      group: "view",
      icon: <Icon icon={Keyboard} />,
      shortcut: "help",
      run: openShortcuts,
    },
  ];
  useRegisterCommands("global", commands);
}
