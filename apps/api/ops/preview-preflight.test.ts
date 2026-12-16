import { describe, expect, it, vi } from "vitest";
import { previewPreflight, previewUrl } from "./preview-preflight";

const accountId = "0123456789abcdef0123456789abcdef";
const token = "test-token-not-real";
const base = {
  accountId,
  token,
  worker: "jejak-preview",
  d1: "jejak-preview",
  bucket: "jejak-files-preview",
  previewName: "pr-12",
};

/** Canned Cloudflare responses; shapes follow the API spec. */
function fakeFetch(answers: {
  subdomain?: string | null;
  worker?: boolean;
  d1Names?: string[];
  bucket?: boolean;
}) {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  return vi.fn<typeof fetch>((input) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url.endsWith("/workers/subdomain")) {
      return Promise.resolve(
        answers.subdomain === null
          ? json({ success: false, errors: [{ code: 10007, message: "not found" }] }, 404)
          : json({ success: true, result: { subdomain: answers.subdomain ?? "vaaleant" } }),
      );
    }
    if (url.endsWith("/workers/scripts/jejak-preview/settings")) {
      return Promise.resolve(
        answers.worker === false
          ? json({ success: false, errors: [{ code: 10007, message: "not found" }] }, 404)
          : json({ success: true, result: {} }),
      );
    }
    if (url.includes("/d1/database?name=")) {
      const names = answers.d1Names ?? ["jejak-preview"];
      return Promise.resolve(json({ success: true, result: names.map((name) => ({ name })) }));
    }
    if (url.endsWith("/r2/buckets/jejak-files-preview")) {
      return Promise.resolve(
        answers.bucket === false
          ? json({ success: false, errors: [{ code: 10006, message: "not found" }] }, 404)
          : json({ success: true, result: { name: "jejak-files-preview" } }),
      );
    }
    if (url.endsWith("/domains/managed")) {
      return Promise.resolve(json({ success: true, result: { enabled: false } }));
    }
    if (url.endsWith("/domains/custom")) {
      return Promise.resolve(json({ success: true, result: { domains: [] } }));
    }
    if (url.includes(".r2.cloudflarestorage.com/")) {
      return Promise.resolve(new Response("", { status: 401 }));
    }
    return Promise.reject(new Error(`unexpected request ${url}`));
  });
}

describe("previewUrl", () => {
  it("follows Cloudflare's <preview>-<worker>.<subdomain>.workers.dev pattern", () => {
    expect(previewUrl("pr-12", "jejak-preview", "vaaleant")).toBe(
      "https://pr-12-jejak-preview.vaaleant.workers.dev",
    );
  });

  it("refuses a host label longer than DNS allows", () => {
    expect(() => previewUrl("pr-1", "w".repeat(60), "x")).toThrow(/63/);
  });
});

describe("previewPreflight", () => {
  it("is ready when every resource exists and the bucket is private", async () => {
    const result = await previewPreflight({ ...base, fetch: fakeFetch({}) });
    expect(result.ok).toBe(true);
    expect(result.url).toBe("https://pr-12-jejak-preview.vaaleant.workers.dev");
    expect(result.lines.every((line) => line.startsWith("ok"))).toBe(true);
  });

  it("only reads: every request is a GET", async () => {
    const fetch = fakeFetch({});
    await previewPreflight({ ...base, fetch });
    for (const [, init] of fetch.mock.calls) expect(init?.method ?? "GET").toBe("GET");
  });

  it("fails without a workers.dev subdomain and gives no URL", async () => {
    const result = await previewPreflight({ ...base, fetch: fakeFetch({ subdomain: null }) });
    expect(result.ok).toBe(false);
    expect(result.url).toBeUndefined();
    expect(result.lines).toContain("FAIL no workers.dev subdomain for the account (API 404)");
  });

  it("fails when the Worker was never deployed", async () => {
    const result = await previewPreflight({ ...base, fetch: fakeFetch({ worker: false }) });
    expect(result.ok).toBe(false);
    expect(result.lines).toContain("FAIL Worker jejak-preview does not exist");
  });

  it("needs the exact D1 name, not a partial match", async () => {
    const fetch = fakeFetch({ d1Names: ["jejak-preview-old"] });
    const result = await previewPreflight({ ...base, fetch });
    expect(result.ok).toBe(false);
    expect(result.lines).toContain("FAIL D1 jejak-preview does not exist");
  });

  it("fails when the bucket is missing", async () => {
    const result = await previewPreflight({ ...base, fetch: fakeFetch({ bucket: false }) });
    expect(result.ok).toBe(false);
    expect(result.lines).toContain("FAIL bucket jejak-files-preview does not exist");
  });

  it("rejects a preview name that is not pr-<number> before any request", async () => {
    const fetch = fakeFetch({});
    await expect(previewPreflight({ ...base, previewName: "main", fetch })).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });
});
