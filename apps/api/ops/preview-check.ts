/**
 * CLI for previewPreflight, used by .github/workflows/preview.yml. Read-only.
 *   CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… pnpm -C apps/api preview:check <pr-number>
 * Resource names come from wrangler.jsonc (env.preview and its `previews` block), never from
 * arguments, so CI cannot point a Preview at another environment's data.
 * Writes `url=<preview url>` to $GITHUB_OUTPUT when it is set.
 * Exit code 0 = ready, 1 = something the owner must set up first, 2 = usage error.
 */
import { appendFileSync } from "node:fs";
import { separationProblems } from "./env-separation";
import { previewPreflight } from "./preview-preflight";
import { readWranglerEnvironments } from "./read-wrangler";

const pr = process.argv[2];
const token = process.env.CLOUDFLARE_API_TOKEN;
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;

if (pr === undefined || !/^[1-9][0-9]*$/.test(pr) || !token || !accountId) {
  console.error("Usage: CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… preview:check <pr-number>");
  process.exit(2);
}

const config = readWranglerEnvironments();
const problems = separationProblems(config);
if (problems.length > 0) {
  for (const problem of problems) console.error(`FAIL ${problem}`);
  process.exit(1);
}

const { preview } = config;
const [d1] = preview.previews?.d1 ?? [];
const [bucket] = preview.previews?.r2 ?? [];
if (preview.name === undefined || d1 === undefined || bucket === undefined) {
  console.error("FAIL env.preview needs a name and a previews block with one D1 and one R2");
  process.exit(1);
}

const result = await previewPreflight({
  accountId,
  token,
  fetch,
  worker: preview.name,
  d1,
  bucket,
  previewName: `pr-${pr}`,
});
for (const line of result.lines) console.log(line);

const output = process.env.GITHUB_OUTPUT;
if (output !== undefined && result.url !== undefined) appendFileSync(output, `url=${result.url}\n`);

console.log(result.ok ? `READY ${result.url ?? ""}` : "NOT READY: see docs/ops/CLOUDFLARE.md");
process.exit(result.ok ? 0 : 1);
