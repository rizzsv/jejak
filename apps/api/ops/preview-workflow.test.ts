import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/*
 * The preview workflow's contract with the config (RIZ-69), read as text: offline, no credentials.
 * wrangler.jsonc leaves BETTER_AUTH_URL out of env.preview on purpose (ops/env-separation.ts), so
 * the deploy step must set it to the Preview's own URL, which the read-only preflight works out.
 */
const workflow = readFileSync(
  new URL("../../../.github/workflows/preview.yml", import.meta.url),
  "utf8",
);

function step(name: string): string {
  const start = workflow.indexOf(`- name: ${name}`);
  if (start === -1) throw new Error(`no step "${name}"`);
  const next = workflow.indexOf("\n      - ", start + 1);
  return workflow.slice(start, next === -1 ? undefined : next);
}

describe("preview workflow (RIZ-69)", () => {
  it("deploys a Worker Preview per pull request with BETTER_AUTH_URL set to its own URL", () => {
    const deploy = step("Deploy Worker Preview");
    expect(deploy).toContain('wrangler preview --env preview --name "pr-${PR_NUMBER}"');
    expect(deploy).toContain('--var "BETTER_AUTH_URL:${PREVIEW_URL}"');
    expect(deploy).toContain("PREVIEW_URL: ${{ steps.preflight.outputs.url }}");
  });

  it("runs the read-only preflight before anything is built or deployed", () => {
    const order = ["Preflight", "Build web app", "Apply migrations", "Deploy Worker Preview"].map(
      (name) => workflow.indexOf(`- name: ${name}`),
    );
    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("stays off until the owner enables it, and never runs for forks or Dependabot", () => {
    for (const job of ["deploy:", "cleanup:"]) {
      const condition = workflow.slice(workflow.indexOf(`  ${job}`)).split("runs-on:")[0] ?? "";
      expect(condition).toContain("vars.PREVIEWS_ENABLED == 'true'");
      expect(condition).toContain(
        "github.event.pull_request.head.repo.full_name == github.repository",
      );
      expect(condition).toContain("github.event.pull_request.user.login != 'dependabot[bot]'");
    }
  });

  it("never targets production", () => {
    expect(workflow).not.toMatch(/--env[ =]production|jejak-production|jejak-files-production/);
  });
});
