import { createFileRoute } from "@tanstack/react-router";
import { History } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { strings } from "@/strings";

export const Route = createFileRoute("/_app/p/$projectKey/progress")({
  component: () => (
    <EmptyState
      icon={History}
      title={strings.empty.progressTitle}
      body={strings.empty.progressBody}
    />
  ),
});
