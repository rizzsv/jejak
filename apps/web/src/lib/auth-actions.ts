import { strings } from "@/strings";
import { authClient } from "./auth-client";

export type ActionResult = { ok: true } | { ok: false; message: string };

function retryAfterSeconds(response: Response): number | null {
  const value = Number(response.headers.get("Retry-After"));
  return Number.isFinite(value) && value > 0 ? Math.ceil(value) : null;
}

export async function sendMagicLink(email: string, next: string | null): Promise<ActionResult> {
  let retryAfter: number | null = null;
  try {
    const { error } = await authClient.signIn.magicLink({
      email,
      callbackURL: next ?? "/",
      // Better Auth appends ?error=<CODE> when the link is expired or already used.
      errorCallbackURL: "/login",
      fetchOptions: {
        onError: ({ response }) => {
          retryAfter = retryAfterSeconds(response);
        },
      },
    });
    if (!error) return { ok: true };
    if (error.status === 429) return { ok: false, message: strings.login.rateLimited(retryAfter) };
    return { ok: false, message: strings.login.sendFailed };
  } catch {
    return { ok: false, message: strings.login.sendFailed };
  }
}

export async function signInWithGitHub(next: string | null): Promise<ActionResult> {
  try {
    const { error } = await authClient.signIn.social({
      provider: "github",
      callbackURL: next ?? "/",
      errorCallbackURL: "/login?via=github",
    });
    if (!error) return { ok: true }; // the client is already redirecting to GitHub
    if (error.status === 404) return { ok: false, message: strings.login.githubUnavailable };
    if (error.status === 429) return { ok: false, message: strings.login.rateLimited(null) };
    return { ok: false, message: strings.login.oauthFailed };
  } catch {
    return { ok: false, message: strings.login.oauthFailed };
  }
}
