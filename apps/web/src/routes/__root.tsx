import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Link, Outlet } from "@tanstack/react-router";
import { Compass, TriangleAlert } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { strings } from "@/strings";

export interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: () => <Outlet />,
  notFoundComponent: () => (
    <main className="flex min-h-dvh items-center justify-center">
      <EmptyState
        icon={Compass}
        title={strings.errors.notFoundTitle}
        body={strings.errors.notFoundBody}
        action={
          <Button asChild variant="secondary">
            <Link to="/">{strings.errors.home}</Link>
          </Button>
        }
      />
    </main>
  ),
  errorComponent: ({ reset }) => (
    <main className="flex min-h-dvh items-center justify-center">
      <EmptyState
        icon={TriangleAlert}
        title={strings.errors.unexpectedTitle}
        body={strings.errors.unexpectedBody}
        action={
          <Button variant="secondary" onClick={reset}>
            {strings.common.retry}
          </Button>
        }
      />
    </main>
  ),
});
