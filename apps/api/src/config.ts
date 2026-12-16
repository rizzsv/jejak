import { z } from "zod";

const nonEmpty = z.string().trim().min(1);
/** Empty strings in .dev.vars mean "not set". */
const optionalNonEmpty = z
  .string()
  .trim()
  .transform((value) => (value === "" ? undefined : value))
  .optional();

const configSchema = z
  .object({
    ENVIRONMENT: z.enum(["development", "test", "preview", "production"]),
    BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
    BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }),
    GITHUB_CLIENT_ID: optionalNonEmpty,
    GITHUB_CLIENT_SECRET: optionalNonEmpty,
    RESEND_API_KEY: optionalNonEmpty,
    MAIL_FROM: nonEmpty.regex(/^(?:[^<>]+ <[^\s<>@]+@[^\s<>@]+>|[^\s<>@]+@[^\s<>@]+)$/, {
      error: 'must be "Name <address@domain>" or "address@domain"',
    }),
    BUILD_VERSION: nonEmpty,
  })
  .superRefine((config, ctx) => {
    const isLocal = config.ENVIRONMENT === "development" || config.ENVIRONMENT === "test";
    if (!isLocal) {
      // Magic link (Resend) is the sign-in that works everywhere. GitHub OAuth is required only in
      // production: its app has a single callback host, and each pull request Preview gets its own
      // host (RIZ-69), so previews sign in by magic link.
      const required =
        config.ENVIRONMENT === "production"
          ? (["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "RESEND_API_KEY"] as const)
          : (["RESEND_API_KEY"] as const);
      for (const key of required) {
        if (config[key] === undefined) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: `required in ${config.ENVIRONMENT}`,
          });
        }
      }
      if (!config.BETTER_AUTH_URL.startsWith("https://")) {
        ctx.addIssue({ code: "custom", path: ["BETTER_AUTH_URL"], message: "must use https" });
      }
    }
    if ((config.GITHUB_CLIENT_ID === undefined) !== (config.GITHUB_CLIENT_SECRET === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: ["GITHUB_CLIENT_SECRET"],
        message: "set both GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET, or neither",
      });
    }
  });

export type AppConfig = z.infer<typeof configSchema>;

export class ConfigError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid Worker configuration: ${issues.join("; ")}`);
    this.name = "ConfigError";
  }
}

/** Validates vars and secrets. Messages name the variable but never echo its value. */
export function parseConfig(env: Record<string, unknown>): AppConfig {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    throw new ConfigError(
      result.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`),
    );
  }
  return result.data;
}
