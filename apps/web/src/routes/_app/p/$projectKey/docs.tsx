import { createFileRoute } from "@tanstack/react-router";
import { FileText } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { strings } from "@/strings";

export const Route = createFileRoute("/_app/p/$projectKey/docs")({
  component: () => (
    <EmptyState icon={FileText} title={strings.empty.docsTitle} body={strings.empty.docsBody} />
  ),
});
