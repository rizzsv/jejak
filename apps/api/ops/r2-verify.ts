/**
 * CLI for checkR2BucketPrivate. Read-only. Needs an API token that can read R2 (never printed):
 *   CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… pnpm -C apps/api r2:verify jejak-files-production
 * Exit code 0 = private, 1 = reachable without the Worker, 2 = usage error.
 */
import { checkR2BucketPrivate } from "./r2-private";

const bucket = process.argv[2];
const token = process.env.CLOUDFLARE_API_TOKEN;
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;

if (bucket === undefined || token === undefined || accountId === undefined) {
  console.error("Usage: CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… r2:verify <bucket-name>");
  process.exit(2);
}

const result = await checkR2BucketPrivate({ accountId, bucket, token, fetch });
for (const line of result.lines) console.log(line);
console.log(result.private ? `PRIVATE ${bucket}` : `NOT PRIVATE ${bucket}`);
process.exit(result.private ? 0 : 1);
