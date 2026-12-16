import { describe, expect, it } from "vitest";
import { ConfigError, parseConfig } from "../src/config";

const valid = {
  ENVIRONMENT: "development",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:5173",
  GITHUB_CLIENT_ID: "",
  GITHUB_CLIENT_SECRET: "",
  RESEND_API_KEY: "",
  MAIL_FROM: "Jejak <login@jejak.test>",
  BUILD_VERSION: "dev",
};

function issuesOf(env: Record<string, unknown>): string[] {
  try {
    parseConfig(env);
    return [];
  } catch (error) {
    if (error instanceof ConfigError) return error.issues;
    throw error;
  }
}

describe("parseConfig", () => {
  it("accepts a development config without GitHub or Resend and treats empty strings as unset", () => {
    const config = parseConfig(valid);
    expect(config.GITHUB_CLIENT_ID).toBeUndefined();
    expect(config.RESEND_API_KEY).toBeUndefined();
  });

  it("rejects a short secret without echoing it", () => {
    const issues = issuesOf({ ...valid, BETTER_AUTH_SECRET: "short-secret" });
    expect(issues).toEqual(["BETTER_AUTH_SECRET: must be at least 32 characters"]);
    expect(issues.join(" ")).not.toContain("short-secret");
  });

  it("requires GitHub, Google, Resend and https in production", () => {
    const issues = issuesOf({ ...valid, ENVIRONMENT: "production" });
    expect(issues).toEqual(
      expect.arrayContaining([
        "GITHUB_CLIENT_ID: required in production",
        "GITHUB_CLIENT_SECRET: required in production",
        "GOOGLE_CLIENT_ID: required in production",
        "GOOGLE_CLIENT_SECRET: required in production",
        "RESEND_API_KEY: required in production",
        "BETTER_AUTH_URL: must use https",
      ]),
    );
  });

  it("lets a preview sign in by magic link alone: Resend and https required, GitHub optional", () => {
    // A GitHub OAuth app has one callback host; pull request Previews each get their own host
    // (RIZ-69), so GitHub sign-in is a production requirement only. The login page already says
    // "Login GitHub belum diatur di lingkungan ini." when the provider is not configured.
    const preview = { ...valid, ENVIRONMENT: "preview" };
    expect(issuesOf(preview)).toEqual(
      expect.arrayContaining([
        "RESEND_API_KEY: required in preview",
        "BETTER_AUTH_URL: must use https",
      ]),
    );
    expect(issuesOf(preview).join(" ")).not.toMatch(/GITHUB|GOOGLE/);
    expect(
      issuesOf({
        ...preview,
        RESEND_API_KEY: "re_test_only",
        BETTER_AUTH_URL: "https://pr-12-jejak-preview.example.workers.dev",
      }),
    ).toEqual([]);
  });

  it.each(["GITHUB", "GOOGLE"])("requires both %s values or neither", (provider) => {
    const issues = issuesOf({ ...valid, [`${provider}_CLIENT_ID`]: "abc" });
    expect(issues).toContain(
      `${provider}_CLIENT_SECRET: set both ${provider}_CLIENT_ID and ${provider}_CLIENT_SECRET, or neither`,
    );
  });

  it.each(["login@jejak.test", "Jejak <login@jejak.test>"])("accepts MAIL_FROM %s", (from) => {
    expect(issuesOf({ ...valid, MAIL_FROM: from })).toEqual([]);
  });

  it.each(["Jejak", "<login@jejak.test>", "a b@c.d"])("rejects MAIL_FROM %j", (from) => {
    expect(issuesOf({ ...valid, MAIL_FROM: from })[0]).toMatch(/^MAIL_FROM/);
  });

  it("reports a missing variable by name", () => {
    const rest: Record<string, unknown> = { ...valid };
    delete rest.BETTER_AUTH_URL;
    expect(issuesOf(rest)[0]).toMatch(/^BETTER_AUTH_URL:/);
  });
});
