import { createFileRoute, redirect } from "@tanstack/react-router";
import { FolderOpen } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { projectsQuery } from "@/lib/queries";
import { strings } from "@/strings";

// Until the dashboard exists (RIZ-91), "/" opens the most recently active project.
export const Route = createFileRoute("/_app/")({
  loader: async ({ context }) => {
    const { items } = await context.queryClient.query({ ...projectsQuery, staleTime: "static" });
    const first = items[0];
    if (first) {
      throw redirect({
        to: "/p/$projectKey/board",
        params: { projectKey: first.key },
        replace: true,
      });
    }
  },
  component: () => (
    <EmptyState
      icon={FolderOpen}
      title={strings.empty.noProjectsTitle}
      body={strings.empty.noProjectsBody}
    />
  ),
});
