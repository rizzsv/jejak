import type { AppType } from "@vaaleant/api/app-type";
import { apiErrorSchema } from "@vaaleant/shared";
import type { ApiErrorCode } from "@vaaleant/shared";
import { hc } from "hono/client";
import type { ClientResponse } from "hono/client";
import type { SuccessStatusCode } from "hono/utils/http-status";

/** Typed RPC client. Same origin as the SPA, so cookies travel without CORS. */
export const api = hc<AppType>("/", { init: { credentials: "same-origin" } });

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode | "network",
    message: string,
    readonly fields: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

/** The JSON body of the 2xx members of an RPC response union. */
type SuccessBody<R> =
  R extends ClientResponse<infer T, infer S, "json">
    ? S extends SuccessStatusCode
      ? T
      : never
    : never;

/**
 * Turns an RPC response into its success body, or throws ApiRequestError carrying the server's
 * `{ error: { code, message, fields } }` payload.
 */
export async function unwrap<R extends ClientResponse<unknown, number, "json">>(
  request: Promise<R>,
): Promise<SuccessBody<R>> {
  let response: R;
  try {
    response = await request;
  } catch {
    throw new ApiRequestError(0, "network", "Network request failed.");
  }
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return body as SuccessBody<R>;

  const parsed = apiErrorSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiRequestError(
      response.status,
      "internal",
      `Unexpected ${String(response.status)}.`,
    );
  }
  const { code, message, fields } = parsed.data.error;
  throw new ApiRequestError(response.status, code, message, fields);
}
