/**
 * After `wrangler preview` (RIZ-69): checks that Wrangler put the Preview at the URL the Worker
 * was configured with (BETTER_AUTH_URL), then that the Preview answers /api/v1/health with the
 * build version CI passed in. A healthy answer also proves the Worker's config validated, since
 * every /api request validates it first (missing secrets answer 500).
 */

export interface HealthCheckInput {
  url: string;
  version: string;
  fetch: typeof globalThis.fetch;
  attempts?: number;
  delayMs?: number;
}

/** True when the expected URL appears anywhere in `wrangler preview --json` output. */
export function wranglerOutputHasUrl(output: unknown, url: string): boolean {
  if (typeof output === "string") return output.replace(/\/$/, "") === url;
  if (Array.isArray(output)) return output.some((item) => wranglerOutputHasUrl(item, url));
  if (output !== null && typeof output === "object") {
    return Object.values(output).some((value) => wranglerOutputHasUrl(value, url));
  }
  return false;
}

export async function waitForHealthyPreview(input: HealthCheckInput): Promise<string[]> {
  const { url, version, fetch, attempts = 10, delayMs = 3000 } = input;
  const lines: string[] = [];
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(`${url}/api/v1/health`, {
        headers: { accept: "application/json" },
      });
      const body = response.ok
        ? ((await response.json()) as { status?: string; version?: string })
        : {};
      if (body.status === "ok" && body.version === version) {
        lines.push(`ok   ${url}/api/v1/health answered ok, version ${version}`);
        return lines;
      }
      lines.push(
        `try ${String(attempt)}: status ${String(response.status)}, version ${body.version ?? "none"}`,
      );
    } catch (error) {
      lines.push(`try ${String(attempt)}: ${error instanceof Error ? error.message : "error"}`);
    }
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  throw new Error(
    [`Preview at ${url} never answered healthy with version ${version}.`, ...lines].join("\n"),
  );
}
