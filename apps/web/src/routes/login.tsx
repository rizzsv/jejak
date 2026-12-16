import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { MagicLinkForm } from "@/components/magic-link-form";
import { Button } from "@/components/ui/button";
import { sendMagicLink, signInWithGitHub } from "@/lib/auth-actions";
import { sessionQuery } from "@/lib/queries";
import { safeNextPath } from "@/lib/safe-next-path";
import { strings } from "@/strings";

const searchSchema = z.object({
  next: z.string().max(500).optional().catch(undefined),
  error: z.string().max(100).optional().catch(undefined),
  via: z.literal("github").optional().catch(undefined),
});

export const Route = createFileRoute("/login")({
  validateSearch: searchSchema,
  beforeLoad: async ({ context, search }) => {
    const session = await context.queryClient.query({ ...sessionQuery, staleTime: "static" });
    if (session) throw redirect({ href: safeNextPath(search.next) ?? "/" });
  },
  component: LoginPage,
});

function LoginPage() {
  const search = Route.useSearch();
  const next = safeNextPath(search.next);
  const navigate = useNavigate({ from: "/login" });
  const [githubPending, setGithubPending] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);

  const callbackError = search.error
    ? search.via === "github"
      ? strings.login.oauthFailed
      : strings.login.linkInvalid
    : null;

  const onGitHub = async () => {
    setGithubPending(true);
    setGithubError(null);
    const result = await signInWithGitHub(next);
    if (!result.ok) {
      setGithubPending(false);
      setGithubError(result.message);
    }
  };

  return (
    <main className="flex min-h-dvh items-start justify-center px-4 py-12 sm:items-center">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold">{strings.login.title}</h1>
          <p className="text-base text-muted-foreground">{strings.login.subtitle}</p>
        </div>

        {callbackError ? (
          <p
            role="alert"
            className="rounded-md border border-destructive px-3 py-2 text-sm text-destructive"
          >
            {callbackError}
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          <Button
            variant="secondary"
            className="coarse:h-touch"
            loading={githubPending}
            onClick={() => void onGitHub()}
          >
            {strings.login.github}
          </Button>
          {githubError ? (
            <p role="alert" className="text-sm text-destructive">
              {githubError}
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
          <span className="h-px flex-1 bg-border" />
          {strings.login.divider}
          <span className="h-px flex-1 bg-border" />
        </div>

        <MagicLinkForm
          onSend={async (email) => {
            const result = await sendMagicLink(email, next);
            // A fresh link supersedes the "expired link" banner from the previous attempt.
            if (result.ok && search.error) {
              void navigate({ search: { next: search.next }, replace: true });
            }
            return result;
          }}
        />
      </div>
    </main>
  );
}
