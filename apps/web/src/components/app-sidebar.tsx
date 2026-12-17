import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { LayoutList, LogOut, PanelLeft, Search, Settings } from "lucide-react";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import { healthQuery, projectsQuery, sessionQuery } from "@/lib/queries";
import { strings } from "@/strings";
import { THEMES, useTheme } from "@/theme";
import { THEME_ICONS } from "./command-menu";
import { ErrorState, errorMessage } from "./error-state";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { ariaKeyShortcuts } from "@/lib/shortcuts";
import { ShortcutKeys } from "./command-menu";
import { ProjectActions } from "./project-actions";
import { Avatar, ColorDot, Skeleton, Tooltip } from "./ui/misc";
import { Icon } from "@/components/ui/icon";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapsed?: () => void;
  onOpenPalette: () => void;
  /** Called after a navigation inside the mobile drawer so it can close. */
  onNavigate?: (() => void) | undefined;
}

export function AppSidebar({
  collapsed,
  onToggleCollapsed,
  onOpenPalette,
  onNavigate,
}: SidebarProps) {
  return (
    <div className="flex h-full flex-col gap-2 p-2">
      <div
        className={cn("flex h-control items-center gap-2", collapsed ? "justify-center" : "px-2")}
      >
        {collapsed ? null : <span className="text-lg font-semibold">{strings.app.name}</span>}
        {onToggleCollapsed ? (
          <Tooltip
            content={
              <span className="flex items-center gap-2">
                {collapsed ? strings.nav.expandSidebar : strings.nav.collapseSidebar}
                <ShortcutKeys id="sidebar" className="flex items-center gap-1 text-background" />
              </span>
            }
          >
            <Button
              variant="ghost"
              size="icon"
              className={collapsed ? undefined : "ml-auto"}
              onClick={onToggleCollapsed}
              aria-label={collapsed ? strings.nav.expandSidebar : strings.nav.collapseSidebar}
              aria-keyshortcuts={ariaKeyShortcuts("sidebar")}
            >
              <Icon icon={PanelLeft} />
            </Button>
          </Tooltip>
        ) : null}
      </div>

      <Button
        variant="secondary"
        size={collapsed ? "icon" : "sm"}
        className={cn("text-muted-foreground", collapsed ? "self-center" : "justify-start")}
        onClick={onOpenPalette}
        aria-label={strings.nav.searchLabel}
        aria-keyshortcuts={ariaKeyShortcuts("palette")}
      >
        <Icon icon={Search} />
        {collapsed ? null : (
          <>
            <span className="truncate">{strings.nav.search}</span>
            <ShortcutKeys id="palette" className="ml-auto flex items-center gap-1 coarse:hidden" />
          </>
        )}
      </Button>

      <nav aria-label={strings.nav.mainNav} className="min-h-0 flex-1 overflow-y-auto">
        <AllProjectsLink collapsed={collapsed} onNavigate={onNavigate} />
        <ProjectList collapsed={collapsed} onNavigate={onNavigate} />
      </nav>

      <SettingsLink collapsed={collapsed} onNavigate={onNavigate} />

      <UserMenu collapsed={collapsed} />
    </div>
  );
}

const navLinkClass =
  "flex h-control-sm tap-target items-center gap-2 rounded-md px-2 text-base text-muted-foreground transition-fast hover:bg-muted hover:text-foreground data-[status=active]:bg-muted data-[status=active]:font-medium data-[status=active]:text-foreground";

/** The dashboard (RIZ-95), the list of every project. */
function AllProjectsLink({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}) {
  const link = (
    <Link
      to="/"
      onClick={onNavigate}
      activeOptions={{ exact: true }}
      aria-label={collapsed ? strings.nav.allProjects : undefined}
      className={cn(navLinkClass, collapsed && "justify-center")}
    >
      <Icon icon={LayoutList} />
      {collapsed ? null : <span className="truncate">{strings.nav.allProjects}</span>}
    </Link>
  );
  return collapsed ? <Tooltip content={strings.nav.allProjects}>{link}</Tooltip> : link;
}

/** Settings (RIZ-91, RIZ-93), also in the user menu. */
function SettingsLink({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}) {
  const link = (
    <Link
      to="/settings"
      onClick={onNavigate}
      aria-label={collapsed ? strings.nav.settings : undefined}
      className={cn(navLinkClass, collapsed && "justify-center")}
    >
      <Icon icon={Settings} />
      {collapsed ? null : <span className="truncate">{strings.nav.settings}</span>}
    </Link>
  );
  return collapsed ? <Tooltip content={strings.nav.settings}>{link}</Tooltip> : link;
}

function ProjectList({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}) {
  const projects = useQuery(projectsQuery);

  if (projects.isPending) {
    return (
      <div className="flex flex-col gap-2 p-2" aria-busy="true" aria-label={strings.common.loading}>
        <Skeleton className="h-6" />
        <Skeleton className="h-6" />
        <Skeleton className="h-6" />
      </div>
    );
  }
  if (projects.isError) {
    return collapsed ? null : (
      <ErrorState
        message={errorMessage(projects.error, strings.nav.projectsError)}
        onRetry={() => void projects.refetch()}
        retrying={projects.isFetching}
      />
    );
  }

  return (
    <div className="flex flex-col gap-1">
      {collapsed ? null : (
        <h2 className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">
          {strings.nav.projects}
        </h2>
      )}
      {projects.data.items.length === 0 && !collapsed ? (
        <p className="px-2 text-sm text-muted-foreground">{strings.nav.noProjects}</p>
      ) : null}
      <ul className="flex flex-col gap-px">
        {projects.data.items.map((project) => {
          const link = (
            <Link
              to="/p/$projectKey"
              params={{ projectKey: project.key }}
              onClick={onNavigate}
              aria-label={collapsed ? `${project.name} (${project.key})` : undefined}
              className={cn(
                navLinkClass,
                collapsed ? "justify-center" : "min-w-0 flex-1 pr-8 coarse:pr-12",
              )}
              activeOptions={{ exact: false }}
            >
              <ColorDot color={project.color} />
              {collapsed ? null : (
                <>
                  <span className="truncate">{project.name}</span>
                  <span className="ml-auto font-mono text-xs">{project.key}</span>
                </>
              )}
            </Link>
          );
          if (collapsed) {
            return (
              <li key={project.id}>
                <Tooltip content={project.name}>{link}</Tooltip>
              </li>
            );
          }
          // The "…" menu sits over the row's right edge: shown on hover or keyboard focus with a
          // fine pointer, always on touch screens (RIZ-94).
          return (
            <li key={project.id} className="group relative flex items-center">
              {link}
              <ProjectActions
                project={project}
                className="absolute right-0 size-control-sm opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 coarse:opacity-100"
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function UserMenu({ collapsed }: { collapsed: boolean }) {
  const session = useQuery(sessionQuery);
  const health = useQuery(healthQuery);
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  const user = session.data?.user;
  if (!user) return null;
  const displayName = user.name || user.email;

  const signOut = async () => {
    setSigningOut(true);
    await authClient.signOut();
    queryClient.clear();
    await navigate({ to: "/login" });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={collapsed ? "icon" : "md"}
          className={cn(collapsed ? "self-center" : "justify-start px-2")}
          aria-label={strings.user.menu}
        >
          <Avatar src={user.image} name={displayName} />
          {collapsed ? null : <span className="truncate">{displayName}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start">
        <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{strings.user.theme}</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => {
            const next = THEMES.find((item) => item === value);
            if (next) setTheme(next);
          }}
        >
          {THEMES.map((item) => {
            const glyph = THEME_ICONS[item];
            return (
              <DropdownMenuRadioItem key={item} value={item}>
                <Icon icon={glyph} />
                {strings.theme[item]}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/settings">
            <Icon icon={Settings} />
            {strings.user.settings}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={signingOut}
          onSelect={(event) => {
            event.preventDefault();
            void signOut();
          }}
        >
          <Icon icon={LogOut} />
          {signingOut ? strings.user.signingOut : strings.user.signOut}
        </DropdownMenuItem>
        {health.data ? (
          <p className="px-2 py-1 text-xs text-muted-foreground">
            {strings.user.version(health.data.version)}
          </p>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
