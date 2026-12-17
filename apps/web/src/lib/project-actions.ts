import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { Project, ProjectListResponse, UpdateProjectInput } from "@vaaleant/shared";
import { toast } from "sonner";
import { strings } from "@/strings";
import { api, send, unwrap } from "./api";

/*
 * Project mutations for the UI (RIZ-94). Rename, recolor, archive and restore update every cached
 * copy at once (sidebar, dashboard pages, project header) and roll back with a toast if the server
 * refuses. Deleting is not optimistic: it cannot be undone, so the UI waits for the server.
 */

type ProjectPages = InfiniteData<ProjectListResponse, string | null>;
type Snapshot = [QueryKey, unknown][];

const projectApi = api.api.v1.projects[":key"];

function isPages(data: unknown): data is ProjectPages {
  return typeof data === "object" && data !== null && "pages" in data;
}

function isList(data: unknown): data is ProjectListResponse {
  return typeof data === "object" && data !== null && "items" in data;
}

/** The list status a cached query holds: ["projects", "active" | "archived", …]. */
function listStatus(queryKey: QueryKey): unknown {
  return queryKey[1];
}

/**
 * Applies `change` to the project in every cached list and in its own query. `change` returning
 * null removes it from lists of `removeFrom` status. Returns what was there, for rollback.
 */
async function patchProject(
  queryClient: QueryClient,
  key: string,
  change: (project: Project) => Project,
  removeFrom?: Project["status"],
): Promise<Snapshot> {
  await queryClient.cancelQueries({ queryKey: ["projects"] });
  await queryClient.cancelQueries({ queryKey: ["project", key], exact: true });
  const snapshot: Snapshot = [
    ...queryClient.getQueriesData({ queryKey: ["projects"] }),
    [["project", key], queryClient.getQueryData(["project", key])],
  ];

  const mapItems = (items: Project[], status: unknown) =>
    items.flatMap((item) => {
      if (item.key !== key) return [item];
      return removeFrom !== undefined && status === removeFrom ? [] : [change(item)];
    });

  for (const [queryKey, data] of queryClient.getQueriesData({ queryKey: ["projects"] })) {
    const status = listStatus(queryKey);
    if (isPages(data)) {
      queryClient.setQueryData<ProjectPages>(queryKey, {
        ...data,
        pages: data.pages.map((page) => ({ ...page, items: mapItems(page.items, status) })),
      });
    } else if (isList(data)) {
      queryClient.setQueryData<ProjectListResponse>(queryKey, {
        ...data,
        items: mapItems(data.items, status),
      });
    }
  }
  queryClient.setQueryData<Project>(["project", key], (current) =>
    current === undefined ? current : change(current),
  );
  return snapshot;
}

function rollback(queryClient: QueryClient, snapshot: Snapshot | undefined) {
  for (const [queryKey, data] of snapshot ?? []) queryClient.setQueryData(queryKey, data);
}

async function refresh(queryClient: QueryClient, key: string) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["projects"] }),
    queryClient.invalidateQueries({ queryKey: ["project", key] }),
  ]);
}

/** Rename, describe or recolor. Resolves with the saved project; rejects with the API error. */
export function useUpdateProject(key: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: UpdateProjectInput) =>
      unwrap(projectApi.$patch({ param: { key }, json: changes })),
    onMutate: async (changes) => ({
      snapshot: await patchProject(queryClient, key, (project) => ({
        ...project,
        ...(changes.name === undefined ? {} : { name: changes.name.trim() }),
        ...(changes.description === undefined
          ? {}
          : { description: changes.description?.trim() || null }),
        ...(changes.color === undefined ? {} : { color: changes.color }),
      })),
    }),
    onError: (_error, _changes, context) => {
      rollback(queryClient, context?.snapshot);
    },
    onSettled: () => refresh(queryClient, key),
  });
}

/** Archive or restore, with an undo action on the success toast. */
export function useSetProjectStatus() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ project, status }: { project: Project; status: Project["status"] }) =>
      status === "archived"
        ? unwrap(projectApi.archive.$post({ param: { key: project.key } }))
        : unwrap(projectApi.restore.$post({ param: { key: project.key } })),
    onMutate: async ({ project, status }) => ({
      snapshot: await patchProject(
        queryClient,
        project.key,
        (item) => ({ ...item, status }),
        status === "archived" ? "active" : "archived",
      ),
    }),
    onError: (_error, { status }, context) => {
      rollback(queryClient, context?.snapshot);
      toast.error(
        status === "archived"
          ? strings.projectActions.archiveFailed
          : strings.projectActions.restoreFailed,
      );
    },
    onSuccess: (_saved, { project, status }) => {
      const undo = status === "archived" ? "active" : "archived";
      toast.success(
        status === "archived"
          ? strings.projectActions.archived(project.name)
          : strings.projectActions.restored(project.name),
        {
          action: {
            label: strings.projectActions.undo,
            onClick: () => {
              mutation.mutate({ project: { ...project, status }, status: undo });
            },
          },
        },
      );
    },
    onSettled: (_saved, _error, { project }) => refresh(queryClient, project.key),
  });
  return mutation;
}

/** Permanent delete of an archived project. Waits for the server; removes it from caches after. */
export function useDeleteProject() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: (project: Project) => send(projectApi.$delete({ param: { key: project.key } })),
    onSuccess: async (_result, project) => {
      // Deleted from its own page: leave it before its data goes, so no "not found" flashes.
      const path = router.state.location.pathname;
      if (path === `/p/${project.key}` || path.startsWith(`/p/${project.key}/`)) {
        await router.navigate({ to: "/", search: { view: "archived" } });
      }
      queryClient.removeQueries({ queryKey: ["project", project.key] });
      toast.success(strings.projectActions.deleted(project.name));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
}
