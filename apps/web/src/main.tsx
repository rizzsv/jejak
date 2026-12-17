import "./styles/app.css";
import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { TooltipProvider } from "./components/ui/misc";
import { Toaster } from "./components/ui/toaster";
import { ApiRequestError } from "./lib/api";
import { routeTree } from "./routeTree.gen";
import { ThemeProvider } from "./theme";

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      // The session expired or was revoked server-side: drop cached data and go to login.
      if (error instanceof ApiRequestError && error.status === 401) {
        const next = `${window.location.pathname}${window.location.search}`;
        queryClient.clear();
        void router.navigate({ to: "/login", search: { next } });
      }
    },
  }),
  defaultOptions: {
    queries: {
      // 4xx answers will not change on retry; only retry network and 5xx failures, once.
      retry: (failureCount, error) =>
        failureCount < 1 &&
        !(error instanceof ApiRequestError && error.status >= 400 && error.status < 500),
      refetchOnWindowFocus: false,
    },
  },
});

const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: "intent",
  // Loaders read from the query cache, so let TanStack Query decide freshness.
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  // Keyed by path, not by history entry: switching back to a tab (Board, Dokumen, Progress) returns
  // to where it was scrolled, and opening a card (a search param) does not move the page (RIZ-93).
  getScrollRestorationKey: (location) => location.pathname,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// Loaded only by the dev server; the production bundle never includes the devtools.
const QueryDevtools = import.meta.env.DEV
  ? lazy(() =>
      import("@tanstack/react-query-devtools").then((module) => ({
        default: module.ReactQueryDevtools,
      })),
    )
  : null;

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Missing #root element in index.html.");

createRoot(rootElement).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={400}>
          <RouterProvider router={router} />
          <Toaster />
        </TooltipProvider>
        {QueryDevtools ? (
          <Suspense fallback={null}>
            <QueryDevtools buttonPosition="bottom-left" />
          </Suspense>
        ) : null}
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
