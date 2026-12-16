import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/p/$projectKey/")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/p/$projectKey/board", params, replace: true });
  },
});
