import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { CommandMenu } from "@/components/command-menu";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { sessionQuery } from "@/lib/queries";
import { usePersistedBoolean } from "@/lib/use-persisted-boolean";
import { strings } from "@/strings";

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

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

function AppLayout() {
  const [collapsed, setCollapsed] = usePersistedBoolean("jejak-sidebar-collapsed", false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const openPalette = useCallback(() => {
    setDrawerOpen(false);
    setPaletteOpen(true);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "[" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      event.preventDefault();
      setCollapsed((value) => !value);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [setCollapsed]);

  return (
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
          onToggleCollapsed={() => {
            setCollapsed((value) => !value);
          }}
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
            <Menu aria-hidden="true" />
          </Button>
          <span className="text-lg font-semibold">{strings.app.name}</span>
        </div>
        <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
          <Outlet />
        </main>
      </div>

      <CommandMenu open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}
