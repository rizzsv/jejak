import { queryOptions } from "@tanstack/react-query";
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
  // The sidebar shows the first page; pagination UI arrives with the dashboard (RIZ-91).
  queryFn: () => unwrap(api.api.v1.projects.$get({ query: { status: "active", limit: "50" } })),
  staleTime: 60 * 1000,
});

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
