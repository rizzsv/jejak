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

export const OAUTH_PROVIDERS = ["github", "google"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export const PROVIDER_NAMES: Record<OAuthProvider, string> = { github: "GitHub", google: "Google" };

export async function signInWithProvider(
  provider: OAuthProvider,
  next: string | null,
): Promise<ActionResult> {
  const name = PROVIDER_NAMES[provider];
  try {
    const { error } = await authClient.signIn.social({
      provider,
      callbackURL: next ?? "/",
      // Better Auth appends &error=<code> when the user cancels or the sign-in is refused.
      errorCallbackURL: `/login?via=${provider}`,
    });
    if (!error) return { ok: true }; // the client is already redirecting to the provider
    if (error.status === 404)
      return { ok: false, message: strings.login.providerUnavailable(name) };
    if (error.status === 429) return { ok: false, message: strings.login.rateLimited(null) };
    return { ok: false, message: strings.login.oauthFailed(name) };
  } catch {
    return { ok: false, message: strings.login.oauthFailed(name) };
  }
}

/** Copy for the ?error= that comes back from a provider or a magic link. */
export function callbackErrorMessage(error: string, via: OAuthProvider | undefined): string {
  if (via === undefined) return strings.login.linkInvalid;
  const name = PROVIDER_NAMES[via];
  if (error === "access_denied") return strings.login.oauthCancelled(name);
  if (error === "account_not_linked") return strings.login.accountNotLinked(name);
  return strings.login.oauthFailed(name);
}
