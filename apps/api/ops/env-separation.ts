/**
 * Environment separation for D1 and R2 (RIZ-66, RIZ-69), checked on the resolved Wrangler config:
 * local, preview, every pull request Preview and production each bind their own resources, and
 * nothing outside production can reach production data. Runs offline; no credentials.
 */

export interface ResolvedEnv {
  name: string | undefined;
  d1: string[];
  r2: string[];
  /** Names of the plain-text vars set in wrangler.jsonc (values are not needed). */
  vars: string[];
  /** Bindings of Worker Previews (the `previews` block), when the environment has one. */
  previews?: { d1: string[]; r2: string[]; vars: string[] } | undefined;
}

/**
 * Set per deploy with `--var`, never in wrangler.jsonc for preview: every pull request Preview has
 * its own host, so one value in the file would point every Preview's auth at the wrong origin.
 * Wrangler warns that the top-level (local) value is missing from `env.preview.vars`; that warning
 * is expected. Without the var the Worker fails closed (config validation, src/config.ts).
 */
export const PER_DEPLOY_VARS = ["BETTER_AUTH_URL"] as const;

export interface ResolvedConfig {
  local: ResolvedEnv;
  preview: ResolvedEnv;
  production: ResolvedEnv;
}

export function separationProblems(config: ResolvedConfig): string[] {
  const problems: string[] = [];
  const { local, preview, production } = config;

  for (const [label, env] of Object.entries({ local, preview, production })) {
    if (env.d1.length !== 1) problems.push(`${label}: expected exactly one D1 binding`);
    if (env.r2.length !== 1) problems.push(`${label}: expected exactly one R2 binding`);
  }

  const productionData = new Set([...production.d1, ...production.r2]);
  const outsideProduction = {
    local: [...local.d1, ...local.r2],
    preview: [...preview.d1, ...preview.r2],
    "preview previews": [...(preview.previews?.d1 ?? []), ...(preview.previews?.r2 ?? [])],
  };
  for (const [label, names] of Object.entries(outsideProduction)) {
    for (const name of names) {
      if (productionData.has(name)) problems.push(`${label} binds production resource ${name}`);
    }
  }

  const localData = new Set([...local.d1, ...local.r2]);
  for (const name of [...preview.d1, ...preview.r2]) {
    if (localData.has(name)) problems.push(`preview binds local resource ${name}`);
  }

  if (preview.previews === undefined) {
    problems.push(
      "preview: missing `previews` block, so pull request Previews would get no D1 or R2",
    );
  } else {
    if (preview.previews.d1.join() !== preview.d1.join()) {
      problems.push("preview previews: D1 must be the preview database");
    }
    if (preview.previews.r2.join() !== preview.r2.join()) {
      problems.push("preview previews: R2 must be the preview bucket");
    }
  }
  for (const name of PER_DEPLOY_VARS) {
    if (preview.vars.includes(name) || preview.previews?.vars.includes(name)) {
      problems.push(`preview: ${name} must come from --var on each deploy, not wrangler.jsonc`);
    }
  }
  if (production.previews !== undefined) {
    problems.push("production: no `previews` block; pull request Previews belong to jejak-preview");
  }

  const names = [local.name, preview.name, production.name];
  if (new Set(names).size !== names.length)
    problems.push("each environment needs its own Worker name");

  return problems;
}
