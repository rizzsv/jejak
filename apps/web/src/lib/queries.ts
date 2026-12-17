import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import type { ProjectSort, ProjectStatus } from "@vaaleant/shared";
import { api, unwrap } from "./api";
import { authClient } from "./auth-client";

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: async () => {
    const { data, error } = await authClient.getSession();
    if (error) throw new Error(error.message ?? "Session check failed.");
    return data;
  },
  staleTime: 5 * 60 * 1000,
});

export const projectsQuery = queryOptions({
  queryKey: ["projects", "active"],
  // The sidebar and palette show the first 50; the dashboard pages through all of them.
  queryFn: () => unwrap(api.api.v1.projects.$get({ query: { status: "active", limit: "50" } })),
  staleTime: 60 * 1000,
});

/**
 * Dashboard list (RIZ-95): 20 per page in the chosen order, "Muat lagi" for the next page. Keyed
 * under ["projects", status] so project mutations find and update every cached page.
 */
export function projectPagesQuery(status: ProjectStatus, sort: ProjectSort) {
  return infiniteQueryOptions({
    queryKey: ["projects", status, "pages", sort],
    queryFn: ({ pageParam }) =>
      unwrap(
        api.api.v1.projects.$get({
          query: { status, sort, limit: "20", ...(pageParam ? { cursor: pageParam } : {}) },
        }),
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    staleTime: 60 * 1000,
  });
}

export function projectQuery(key: string) {
  return queryOptions({
    queryKey: ["project", key],
    queryFn: () => unwrap(api.api.v1.projects[":key"].$get({ param: { key } })),
    staleTime: 60 * 1000,
  });
}

export const healthQuery = queryOptions({
  queryKey: ["health"],
  queryFn: () => unwrap(api.api.v1.health.$get()),
  staleTime: Infinity,
});

const projectApi = api.api.v1.projects[":key"];

/** Progress timeline (RIZ-123): newest first, 30 per page. */
export function commitPagesQuery(key: string) {
  return infiniteQueryOptions({
    queryKey: ["project", key, "commits"],
    queryFn: ({ pageParam }) =>
      unwrap(
        projectApi.commits.$get({
          param: { key },
          query: pageParam ? { cursor: pageParam } : {},
        }),
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    staleTime: 30 * 1000,
  });
}

/** Newest commit, for the "Terakhir kamu di sini" banner (RIZ-124). */
export function latestCommitQuery(key: string) {
  return queryOptions({
    queryKey: ["project", key, "commits", "latest"],
    queryFn: () => unwrap(projectApi.commits.latest.$get({ param: { key } })),
    staleTime: 30 * 1000,
  });
}

/** Columns, cards, labels in one read (RIZ-99). */
export function boardQuery(key: string) {
  return queryOptions({
    queryKey: ["project", key, "board"],
    queryFn: () => unwrap(projectApi.board.$get({ param: { key } })),
    staleTime: 30 * 1000,
  });
}

export function cardQuery(key: string, number: number) {
  return queryOptions({
    queryKey: ["project", key, "card", number],
    queryFn: () =>
      unwrap(projectApi.cards[":number"].$get({ param: { key, number: String(number) } })),
    staleTime: 30 * 1000,
  });
}

export function documentsQuery(key: string) {
  return queryOptions({
    queryKey: ["project", key, "documents"],
    queryFn: () => unwrap(projectApi.documents.$get({ param: { key }, query: {} })),
    staleTime: 30 * 1000,
  });
}

export function documentQuery(key: string, id: string) {
  return queryOptions({
    queryKey: ["project", key, "document", id],
    queryFn: () => unwrap(projectApi.documents[":id"].$get({ param: { key, id } })),
    // The editor owns the text while it is open; refetch only on explicit invalidation.
    staleTime: Infinity,
  });
}

export function versionsQuery(key: string, id: string) {
  return queryOptions({
    queryKey: ["project", key, "document", id, "versions"],
    queryFn: () => unwrap(projectApi.documents[":id"].versions.$get({ param: { key, id } })),
    staleTime: 0,
  });
}

export function versionQuery(key: string, id: string, versionId: string) {
  return queryOptions({
    queryKey: ["project", key, "document", id, "version", versionId],
    queryFn: () =>
      unwrap(
        projectApi.documents[":id"].versions[":versionId"].$get({
          param: { key, id, versionId },
        }),
      ),
    staleTime: Infinity,
  });
}

/** The signed-in user's account, including which first-run hints they closed (RIZ-98). */
export const accountQuery = queryOptions({
  queryKey: ["account"],
  queryFn: () => unwrap(api.api.v1.account.$get()),
  staleTime: 5 * 60 * 1000,
});
