// Prints a Markdown table of line/statement/branch/function coverage per package from the
// istanbul json-summary files written by `pnpm test:coverage`. Used for the CI job summary.
import { existsSync, readFileSync } from "node:fs";

const packages = ["apps/api", "apps/web", "packages/shared", "packages/db"];
const metrics = ["lines", "statements", "branches", "functions"];

const rows = packages.map((dir) => {
  const file = `${dir}/coverage/coverage-summary.json`;
  if (!existsSync(file)) return `| ${dir} | ${metrics.map(() => "no report").join(" | ")} |`;
  const { total } = JSON.parse(readFileSync(file, "utf8"));
  return `| ${dir} | ${metrics.map((m) => `${total[m].pct}% (${total[m].covered}/${total[m].total})`).join(" | ")} |`;
});

process.stdout.write(
  [
    "## Coverage",
    "",
    `| Package | ${metrics.join(" | ")} |`,
    `| --- |${" --- |".repeat(metrics.length)}`,
    ...rows,
  ].join("\n") + "\n",
);
