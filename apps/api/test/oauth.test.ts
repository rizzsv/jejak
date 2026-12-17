import * as schema from "@vaaleant/db";
import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestApp, db, unique } from "./helpers";

/*
 * GitHub and Google sign-in through Better Auth's real OAuth code (state, callback, account
 * linking), with only the providers' HTTP answers stubbed. Real OAuth apps are an owner step
 * (docs/ops/CLOUDFLARE.md); these tests cover what Jejak decides: who gets linked, who does not,
 * and where a cancelled sign-in lands.
 */

const { request, signIn } = createTestApp();

const oauthEnv: Env = {
  ...env,
  GITHUB_CLIENT_ID: "test-github-client",
  GITHUB_CLIENT_SECRET: "test-github-secret",
  GOOGLE_CLIENT_ID: "test-google-client.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "test-google-secret",
};

type Provider = "github" | "google";

interface ProviderUser {
  id: string;
  email: string;
  emailVerified: boolean;
  name: string;
  image: string;
}

function base64url(value: unknown): string {
  return btoa(JSON.stringify(value)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

/** Answers GitHub's and Google's endpoints as that provider would for `who`. */
function stubProvider(provider: Provider, who: ProviderUser) {
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
  const realFetch = globalThis.fetch;
  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (provider === "github") {
      if (url.startsWith("https://github.com/login/oauth/access_token")) {
        return Promise.resolve(
          json({ access_token: "gho_test", token_type: "bearer", scope: "user:email" }),
        );
      }
      if (url === "https://api.github.com/user") {
        return Promise.resolve(
          json({
            id: Number(who.id),
            login: "octo",
            name: who.name,
            email: who.email,
            avatar_url: who.image,
          }),
        );
      }
      if (url === "https://api.github.com/user/emails") {
        return Promise.resolve(
          json([{ email: who.email, primary: true, verified: who.emailVerified }]),
        );
      }
    }
    if (provider === "google" && url.startsWith("https://oauth2.googleapis.com/token")) {
      const now = Math.floor(Date.now() / 1000);
      const idToken = [
        base64url({ alg: "RS256", kid: "test", typ: "JWT" }),
        base64url({
          iss: "https://accounts.google.com",
          aud: oauthEnv.GOOGLE_CLIENT_ID,
          sub: who.id,
          email: who.email,
          email_verified: who.emailVerified,
          name: who.name,
          picture: who.image,
          iat: now,
          exp: now + 3600,
        }),
        "signature-not-checked-in-the-code-flow",
      ].join(".");
      return Promise.resolve(
        json({
          access_token: "ya29.test",
          id_token: idToken,
          expires_in: 3600,
          token_type: "Bearer",
        }),
      );
    }
    return realFetch(input, init);
  });
}

function cookiesFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0] ?? "")
    .filter((value) => value !== "" && !value.endsWith("="))
    .join("; ");
}

/** Starts sign-in like the login page does and returns the provider redirect and state cookie. */
async function startSignIn(provider: Provider) {
  const response = await request(
    "/api/auth/sign-in/social",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider,
        callbackURL: "/p/JJK",
        errorCallbackURL: `/login?via=${provider}`,
      }),
    },
    oauthEnv,
  );
  expect(response.status).toBe(200);
  const body = await response.json<{ url: string; redirect: boolean }>();
  const authorize = new URL(body.url);
  const state = authorize.searchParams.get("state");
  expect(state).toBeTruthy();
  return { authorize, state: state ?? "", cookie: cookiesFrom(response) };
}

async function callback(provider: Provider, cookie: string, query: Record<string, string>) {
  const response = await request(
    `/api/auth/callback/${provider}?${new URLSearchParams(query).toString()}`,
    { headers: { Cookie: cookie }, redirect: "manual" },
    oauthEnv,
  );
  expect(response.status).toBe(302);
  return response;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("OAuth sign-in (RIZ-85)", () => {
  it.each<Provider>(["github", "google"])(
    "%s: sends the user to the provider with this app's callback and a state",
    async (provider) => {
      const { authorize } = await startSignIn(provider);
      expect(authorize.searchParams.get("redirect_uri")).toBe(
        `http://localhost:5173/api/auth/callback/${provider}`,
      );
      expect(authorize.searchParams.get("client_id")).toBe(
        provider === "github" ? oauthEnv.GITHUB_CLIENT_ID : oauthEnv.GOOGLE_CLIENT_ID,
      );
    },
  );

  it.each<Provider>(["github", "google"])(
    "%s: first sign-in creates the user with name and avatar from the provider",
    async (provider) => {
      const who = {
        id: String(Date.now()),
        email: `${unique(`new-${provider}`)}@example.com`,
        emailVerified: true,
        name: "Rina Pratama",
        image: "https://avatars.example/rina.png",
      };
      const { state, cookie } = await startSignIn(provider);
      stubProvider(provider, who);
      const response = await callback(provider, cookie, { code: "test-code", state });

      expect(response.headers.get("Location")).toBe("/p/JJK");
      const session = cookiesFrom(response);
      expect(session).toContain("session_token");
      const me = await request("/api/auth/get-session", { headers: { Cookie: session } }, oauthEnv);
      expect(await me.json()).toMatchObject({
        user: { email: who.email, name: who.name, image: who.image, emailVerified: true },
      });
    },
  );

  it("links a second provider to the same user when both sides verified the email", async () => {
    const email = `${unique("linked")}@example.com`;
    const magic = await signIn(email); // magic link: email verified by Jejak
    const who = {
      id: "4242",
      email,
      emailVerified: true,
      name: "Rina",
      image: "https://a.example/r",
    };

    for (const provider of ["github", "google"] as const) {
      const { state, cookie } = await startSignIn(provider);
      stubProvider(provider, who);
      const response = await callback(provider, cookie, { code: "test-code", state });
      expect(response.headers.get("Location")).toBe("/p/JJK");
      vi.restoreAllMocks();
    }

    const users = await db.select().from(schema.user).where(eq(schema.user.email, email));
    expect(users.map((u) => u.id)).toEqual([magic.userId]);
    const providers = await db
      .select({ providerId: schema.account.providerId })
      .from(schema.account)
      .where(eq(schema.account.userId, magic.userId));
    expect(providers.map((p) => p.providerId).sort()).toEqual(["github", "google"]);
  });

  it.each<Provider>(["github", "google"])(
    "%s: does not link an unverified provider email to an existing user (no takeover)",
    async (provider) => {
      const email = `${unique(`victim-${provider}`)}@example.com`;
      const victim = await signIn(email);
      const { state, cookie } = await startSignIn(provider);
      stubProvider(provider, {
        id: "9001",
        email,
        emailVerified: false,
        name: "Bukan pemilik",
        image: "https://a.example/x",
      });
      const response = await callback(provider, cookie, { code: "test-code", state });

      const location = new URL(response.headers.get("Location") ?? "", "http://localhost:5173");
      expect(location.pathname).toBe("/login");
      expect(location.searchParams.get("via")).toBe(provider);
      expect(location.searchParams.get("error")).toBe("account_not_linked");
      expect(cookiesFrom(response)).not.toContain("session_token");
      const linked = await db
        .select()
        .from(schema.account)
        .where(
          and(eq(schema.account.userId, victim.userId), eq(schema.account.providerId, provider)),
        );
      expect(linked).toEqual([]);
    },
  );

  it.each<Provider>(["github", "google"])(
    "%s: cancelling on the provider page returns to /login with the reason",
    async (provider) => {
      const { state, cookie } = await startSignIn(provider);
      const response = await callback(provider, cookie, { error: "access_denied", state });
      const location = new URL(response.headers.get("Location") ?? "", "http://localhost:5173");
      expect(location.pathname).toBe("/login");
      expect(location.searchParams.get("via")).toBe(provider);
      expect(location.searchParams.get("error")).toBe("access_denied");
      expect(cookiesFrom(response)).not.toContain("session_token");
    },
  );

  it("refuses a callback whose state was not issued to this browser", async () => {
    const { state } = await startSignIn("github");
    const response = await callback("github", "", { code: "test-code", state });
    expect(cookiesFrom(response)).not.toContain("session_token");
    expect(response.headers.get("Location")).toMatch(/error=/);
  });

  it("answers 404 for a provider that is not configured", async () => {
    const response = await request("/api/auth/sign-in/social", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "google", callbackURL: "/" }),
    });
    expect(response.status).toBe(404);
  });
});
