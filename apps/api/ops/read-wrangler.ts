import { fileURLToPath } from "node:url";
import { unstable_readConfig } from "wrangler";
import type { ResolvedConfig, ResolvedEnv } from "./env-separation";

export const WRANGLER_CONFIG = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));

function resolve(env: string | undefined): ResolvedEnv {
  const config = unstable_readConfig(
    env === undefined ? { config: WRANGLER_CONFIG } : { config: WRANGLER_CONFIG, env },
    { hideWarnings: true },
  );
  const previews = config.previews;
  return {
    name: config.name,
    d1: config.d1_databases.map((db) => db.database_name ?? db.binding),
    r2: config.r2_buckets.map((bucket) => bucket.bucket_name ?? bucket.binding),
    vars: Object.keys(config.vars),
    previews:
      previews === undefined
        ? undefined
        : {
            d1: (previews.d1_databases ?? []).map((db) => db.database_name ?? db.binding),
            r2: (previews.r2_buckets ?? []).map((bucket) => bucket.bucket_name ?? bucket.binding),
            vars: Object.keys(previews.vars ?? {}),
          },
  };
}

/** The repository's Wrangler config, resolved per environment the way Wrangler resolves it. */
export function readWranglerEnvironments(): ResolvedConfig {
  return {
    local: resolve(undefined),
    preview: resolve("preview"),
    production: resolve("production"),
  };
}
