import { describe, expect, it } from "vitest";
import { strings } from "@/strings";
import { callbackErrorMessage } from "./auth-actions";

describe("callbackErrorMessage", () => {
  it("explains a cancelled provider sign-in with the provider's name", () => {
    expect(callbackErrorMessage("access_denied", "google")).toBe(
      strings.login.oauthCancelled("Google"),
    );
    expect(callbackErrorMessage("access_denied", "github")).toContain("GitHub dibatalkan");
  });

  it("explains why an existing email was not linked", () => {
    expect(callbackErrorMessage("account_not_linked", "github")).toBe(
      strings.login.accountNotLinked("GitHub"),
    );
  });

  it("falls back to a generic provider failure for any other code", () => {
    expect(callbackErrorMessage("invalid_code", "google")).toBe(
      strings.login.oauthFailed("Google"),
    );
  });

  it("treats an error without a provider as a bad magic link", () => {
    expect(callbackErrorMessage("INVALID_TOKEN", undefined)).toBe(strings.login.linkInvalid);
  });
});
