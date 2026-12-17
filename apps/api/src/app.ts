import type { HealthResponse } from "@vaaleant/shared";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import type { AppEnv } from "./app-env";
import { AUTH_BASE_PATH } from "./auth";
import { codeForStatus, jsonError } from "./errors";
import { describeError, log } from "./log";
import { requestContext } from "./middleware";
import type { AppDependencies } from "./middleware";
import { accountRoutes } from "./routes/account";
import { cardLookupRoutes } from "./routes/board";
import { projectRoutes } from "./routes/projects";

const API_BODY_LIMIT_BYTES = 1024 * 1024;

/** Better Auth answers 429 with X-Retry-After only; clients and RIZ-89 expect Retry-After too. */
function withRetryAfter(response: Response): Response {
  const retryAfter = response.headers.get("X-Retry-After");
  if (response.status !== 429 || retryAfter === null || response.headers.has("Retry-After")) {
    return response;
  }
  const headers = new Headers(response.headers);
  headers.set("Retry-After", retryAfter);
  return new Response(response.body, { status: response.status, headers });
}

export function createApp(deps: AppDependencies) {
  const app = new Hono<AppEnv>();

  app.use(
    "/api/*",
    secureHeaders({
      contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      referrerPolicy: "strict-origin-when-cross-origin",
      crossOriginResourcePolicy: "same-origin",
    }),
  );
  app.use("/api/*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });
  app.use("/api/*", requestContext(deps));

  app.on(["GET", "POST"], `${AUTH_BASE_PATH}/*`, async (c) =>
    withRetryAfter(await c.var.getAuth().handler(c.req.raw)),
  );

  const v1 = new Hono<AppEnv>()
    .use(bodyLimit({ maxSize: API_BODY_LIMIT_BYTES }))
    .use(async (c, next) => csrf({ origin: new URL(c.var.config.BETTER_AUTH_URL).origin })(c, next))
    .get("/health", (c) =>
      c.json({ status: "ok", version: c.var.config.BUILD_VERSION } satisfies HealthResponse, 200),
    )
    .route("/account", accountRoutes)
    .route("/projects", projectRoutes)
    .route("/cards", cardLookupRoutes);

  const routes = app.route("/api/v1", v1);

  app.notFound((c) => jsonError(c, 404, "not_found", "Route not found."));

  app.onError((error, c) => {
    if (error instanceof HTTPException) {
      const status = error.status;
      return jsonError(c, status, codeForStatus(status), error.message || "Request failed.");
    }
    log("error", "request.unhandled_error", {
      requestId: c.var.requestId,
      method: c.req.method,
      path: c.req.path,
      ...describeError(error),
    });
    return jsonError(c, 500, "internal", "Something went wrong on the server.");
  });

  return routes;
}

export type AppType = ReturnType<typeof createApp>;
