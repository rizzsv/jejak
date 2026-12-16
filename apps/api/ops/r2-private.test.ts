import { describe, expect, it, vi } from "vitest";
import { checkR2BucketPrivate } from "./r2-private";

const accountId = "0123456789abcdef0123456789abcdef";
const bucket = "jejak-files-production";
const token = "test-token-not-real";

/** Canned Cloudflare responses keyed by URL suffix; shapes follow the API spec. */
function fakeFetch(answers: {
  exists?: boolean;
  r2dev?: boolean;
  domains?: readonly string[];
  s3Status?: number;
}) {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  return vi.fn<typeof fetch>((input) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url.endsWith(`/r2/buckets/${bucket}`)) {
      return Promise.resolve(
        answers.exists === false
          ? json({ success: false, errors: [{ code: 10006, message: "not found" }] }, 404)
          : json({ success: true, result: { name: bucket } }),
      );
    }
    if (url.endsWith("/domains/managed")) {
      return Promise.resolve(
        json({
          success: true,
          result: { enabled: answers.r2dev ?? false, domain: "pub-x.r2.dev" },
        }),
      );
    }
    if (url.endsWith("/domains/custom")) {
      const domains = (answers.domains ?? []).map((domain) => ({ domain, enabled: true }));
      return Promise.resolve(json({ success: true, result: { domains } }));
    }
    if (url.startsWith(`https://${accountId}.r2.cloudflarestorage.com/`)) {
      return Promise.resolve(new Response("", { status: answers.s3Status ?? 401 }));
    }
    return Promise.reject(new Error(`unexpected request ${url}`));
  });
}

describe("checkR2BucketPrivate (RIZ-66)", () => {
  it("reports a bucket with no public route as private", async () => {
    const fetch = fakeFetch({});
    const result = await checkR2BucketPrivate({ accountId, bucket, token, fetch });
    expect(result.private).toBe(true);
    expect(result.lines.every((line) => line.startsWith("ok"))).toBe(true);
  });

  it("sends the token only to the Cloudflare API, never to the S3 endpoint", async () => {
    const fetch = fakeFetch({});
    await checkR2BucketPrivate({ accountId, bucket, token, fetch });
    for (const [input, init] of fetch.mock.calls) {
      const sent = JSON.stringify(init?.headers ?? {});
      if (
        (input instanceof Request ? input.url : input.toString()).startsWith(
          "https://api.cloudflare.com/",
        )
      )
        expect(sent).toContain(token);
      else expect(sent).not.toContain(token);
    }
  });

  it.each([
    [{ r2dev: true }, "r2.dev public URL is enabled"],
    [{ domains: ["files.example.com"] }, "custom domains serve the bucket: files.example.com"],
    [{ s3Status: 200 }, "unsigned S3 request was answered with 200"],
    [{ exists: false }, "does not exist"],
  ] as const)("fails when %o", async (answers, message) => {
    const result = await checkR2BucketPrivate({
      accountId,
      bucket,
      token,
      fetch: fakeFetch(answers),
    });
    expect(result.private).toBe(false);
    expect(result.lines.join("\n")).toContain(message);
  });

  it("rejects malformed ids before any request", async () => {
    const fetch = fakeFetch({});
    await expect(
      checkR2BucketPrivate({ accountId: "not-an-id", bucket, token, fetch }),
    ).rejects.toThrow("32-character");
    await expect(
      checkR2BucketPrivate({ accountId, bucket: "../etc", token, fetch }),
    ).rejects.toThrow("bucket name");
    expect(fetch).not.toHaveBeenCalled();
  });
});
