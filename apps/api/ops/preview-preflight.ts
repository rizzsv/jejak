/**
 * Read-only checks that run before CI deploys a pull request Preview (RIZ-69).
 *
 * CI must never create Cloudflare resources: `wrangler deploy` can provision missing D1 and R2
 * resources, and a missing Worker would be created by the first upload. So before
 * `wrangler preview` runs, this checks that everything the owner set up once exists:
 * the workers.dev subdomain, the `jejak-preview` Worker, its D1 database and its R2 bucket,
 * and that the bucket is private. It also works out the Preview URL, which the Worker needs
 * as BETTER_AUTH_URL before the first request.
 *
 * Nothing here writes. The token goes only to api.cloudflare.com.
 */
import { checkR2BucketPrivate } from "./r2-private";

const API = "https://api.cloudflare.com/client/v4";

export interface PreflightInput {
  accountId: string;
  token: string;
  fetch: typeof globalThis.fetch;
  /** Worker that holds the Previews (`name` of env.preview). */
  worker: string;
  d1: string;
  bucket: string;
  /** `pr-<number>` */
  previewName: string;
}

export interface PreflightResult {
  ok: boolean;
  /** One line per check, safe to print. */
  lines: string[];
  /** The Preview URL, when the subdomain is known. */
  url?: string;
}

interface Envelope<T> {
  success: boolean;
  result: T;
}

const PREVIEW_NAME = /^pr-[1-9][0-9]{0,6}$/;
const WORKER_NAME = /^[a-z0-9][a-z0-9-]{0,62}$/;

/** `<preview>-<worker>.<subdomain>.workers.dev`, as Cloudflare names Preview hosts. */
export function previewUrl(previewName: string, worker: string, subdomain: string): string {
  const label = `${previewName}-${worker}`;
  // A DNS label is at most 63 characters; a longer one would not resolve.
  if (label.length > 63) throw new Error(`Preview host label ${label} is longer than 63 chars.`);
  return `https://${label}.${subdomain}.workers.dev`;
}

export async function previewPreflight(input: PreflightInput): Promise<PreflightResult> {
  const { accountId, token, fetch, worker, d1, bucket, previewName } = input;
  if (!PREVIEW_NAME.test(previewName)) throw new Error("Preview name must look like pr-<number>.");
  if (!WORKER_NAME.test(worker)) throw new Error("Worker name is not valid.");

  const account = `${API}/accounts/${accountId}`;
  const headers = { Authorization: `Bearer ${token}` };
  const lines: string[] = [];
  let ok = true;
  let url: string | undefined;

  const fail = (line: string) => {
    ok = false;
    lines.push(`FAIL ${line}`);
  };

  // workers.dev subdomain: without one there is no Preview URL at all.
  const subResponse = await fetch(`${account}/workers/subdomain`, { headers });
  const sub = subResponse.ok
    ? ((await subResponse.json()) as Envelope<{ subdomain?: string }>)
    : undefined;
  const subdomain = sub?.success === true ? sub.result.subdomain : undefined;
  if (subdomain === undefined || subdomain === "") {
    fail(`no workers.dev subdomain for the account (API ${String(subResponse.status)})`);
  } else {
    url = previewUrl(previewName, worker, subdomain);
    lines.push(`ok   workers.dev subdomain ${subdomain}`);
  }

  // The Worker: Previews belong to an existing Worker; its first deploy is an owner step.
  const script = await fetch(`${account}/workers/scripts/${worker}/settings`, { headers });
  if (script.ok) lines.push(`ok   Worker ${worker} exists`);
  else if (script.status === 404) fail(`Worker ${worker} does not exist`);
  else throw new Error(`Cloudflare API answered ${String(script.status)} for the Worker.`);

  // D1, looked up by exact name (the API filter is not an exact match).
  const d1Response = await fetch(`${account}/d1/database?name=${encodeURIComponent(d1)}`, {
    headers,
  });
  if (!d1Response.ok) {
    throw new Error(`Cloudflare API answered ${String(d1Response.status)} for D1.`);
  }
  const databases = (await d1Response.json()) as Envelope<{ name: string }[]>;
  if (databases.result.some((db) => db.name === d1)) lines.push(`ok   D1 ${d1} exists`);
  else fail(`D1 ${d1} does not exist`);

  // R2: exists and reachable only through the Worker binding.
  const r2 = await checkR2BucketPrivate({ accountId, bucket, token, fetch });
  lines.push(...r2.lines);
  if (!r2.private) ok = false;

  return url === undefined ? { ok, lines } : { ok, lines, url };
}
