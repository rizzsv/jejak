/**
 * CLI for the post-deploy checks, used by .github/workflows/preview.yml:
 *   preview:smoke <wrangler-json-file> <expected-url> <build-version>
 * Exit code 0 = Preview is where it should be and healthy, 1 = it is not, 2 = usage error.
 */
import { readFileSync } from "node:fs";
import { waitForHealthyPreview, wranglerOutputHasUrl } from "./preview-verify";

const [file, url, version] = process.argv.slice(2);
if (file === undefined || url === undefined || version === undefined) {
  console.error("Usage: preview:smoke <wrangler-json-file> <expected-url> <build-version>");
  process.exit(2);
}

const output: unknown = JSON.parse(readFileSync(file, "utf8"));
if (!wranglerOutputHasUrl(output, url)) {
  console.error(`FAIL Wrangler did not report ${url}; BETTER_AUTH_URL would not match the host.`);
  process.exit(1);
}
console.log(`ok   Wrangler reported ${url}`);

try {
  for (const line of await waitForHealthyPreview({ url, version, fetch })) console.log(line);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
