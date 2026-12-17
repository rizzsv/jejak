import { describe, expect, it } from "vitest";
import headers from "../public/_headers?raw";

const imgSrc = /img-src ([^;]+);/.exec(headers)?.[1]?.split(" ") ?? [];

describe("static asset CSP (public/_headers)", () => {
  it("lets the profile pictures of both sign-in providers load, and nothing else remote", () => {
    // GitHub and Google avatars (RIZ-85); any other remote host would widen the policy.
    expect(imgSrc.sort()).toEqual(
      [
        "'self'",
        "data:",
        "https://avatars.githubusercontent.com",
        "https://lh3.googleusercontent.com",
      ].sort(),
    );
  });

  it("keeps scripts and framing locked down", () => {
    expect(headers).toContain("script-src 'self';");
    expect(headers).toContain("frame-ancestors 'none'");
  });
});
