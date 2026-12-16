import { createFileRoute } from "@tanstack/react-router";
import { Kanban } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { strings } from "@/strings";

export const Route = createFileRoute("/_app/p/$projectKey/board")({
  component: () => (
    <EmptyState icon={Kanban} title={strings.empty.boardTitle} body={strings.empty.boardBody} />
  ),
});
