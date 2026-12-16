/**
 * Checks that an R2 bucket can only be reached through the Worker binding (RIZ-66):
 * the bucket exists, its r2.dev URL is off, no custom domain serves it, and an unsigned
 * request to the S3 endpoint is refused.
 *
 * Read-only: it never creates, changes or deletes anything.
 *
 * Run it with `pnpm -C apps/api r2:verify <bucket>` (see ops/r2-verify.ts).
 */

const API = "https://api.cloudflare.com/client/v4";

export interface R2CheckInput {
  accountId: string;
  bucket: string;
  token: string;
  fetch: typeof globalThis.fetch;
}

export interface R2CheckResult {
  private: boolean;
  /** One line per check, safe to print (no token, no object data). */
  lines: string[];
}

interface Envelope<T> {
  success: boolean;
  result: T;
  errors?: { code: number; message: string }[];
}

const BUCKET_NAME = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const ACCOUNT_ID = /^[0-9a-f]{32}$/;

export async function checkR2BucketPrivate(input: R2CheckInput): Promise<R2CheckResult> {
  const { accountId, bucket, token, fetch } = input;
  if (!ACCOUNT_ID.test(accountId))
    throw new Error("CLOUDFLARE_ACCOUNT_ID must be a 32-character hex id.");
  if (!BUCKET_NAME.test(bucket)) throw new Error("Bucket name is not a valid R2 bucket name.");

  const base = `${API}/accounts/${accountId}/r2/buckets/${bucket}`;
  const headers = { Authorization: `Bearer ${token}` };
  const lines: string[] = [];
  let isPrivate = true;

  const bucketResponse = await fetch(base, { headers });
  if (bucketResponse.status === 404) {
    return { private: false, lines: [`FAIL bucket ${bucket} does not exist`] };
  }
  if (!bucketResponse.ok) {
    throw new Error(`Cloudflare API answered ${String(bucketResponse.status)} for the bucket.`);
  }
  lines.push(`ok   bucket ${bucket} exists`);

  const managed = (await (await fetch(`${base}/domains/managed`, { headers })).json()) as Envelope<{
    enabled?: boolean;
    domain?: string;
  }>;
  if (!managed.success) throw new Error("Could not read the r2.dev setting.");
  if (managed.result.enabled === true) {
    isPrivate = false;
    lines.push(`FAIL r2.dev public URL is enabled (${managed.result.domain ?? "unknown domain"})`);
  } else {
    lines.push("ok   r2.dev public URL is disabled");
  }

  const custom = (await (await fetch(`${base}/domains/custom`, { headers })).json()) as Envelope<{
    domains?: { domain: string; enabled?: boolean }[];
  }>;
  if (!custom.success) throw new Error("Could not read the custom domains.");
  const domains = custom.result.domains ?? [];
  if (domains.length > 0) {
    isPrivate = false;
    lines.push(`FAIL custom domains serve the bucket: ${domains.map((d) => d.domain).join(", ")}`);
  } else {
    lines.push("ok   no custom domain serves the bucket");
  }

  // Without credentials the S3 API must refuse to list the bucket.
  const anonymous = await fetch(
    `https://${accountId}.r2.cloudflarestorage.com/${bucket}?list-type=2`,
  );
  if (anonymous.ok) {
    isPrivate = false;
    lines.push(`FAIL unsigned S3 request was answered with ${String(anonymous.status)}`);
  } else {
    lines.push(`ok   unsigned S3 request refused (${String(anonymous.status)})`);
  }

  return { private: isPrivate, lines };
}
