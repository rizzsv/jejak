import { describe, expect, it, vi } from "vitest";
import { waitForHealthyPreview, wranglerOutputHasUrl } from "./preview-verify";

const url = "https://pr-12-jejak-preview.vaaleant.workers.dev";

describe("wranglerOutputHasUrl", () => {
  it("finds the URL wherever Wrangler nests it", () => {
    expect(wranglerOutputHasUrl({ preview: { urls: [`${url}/`] } }, url)).toBe(true);
  });

  it("does not accept a different host", () => {
    const other = { preview: { urls: ["https://pr-13-jejak-preview.vaaleant.workers.dev"] } };
    expect(wranglerOutputHasUrl(other, url)).toBe(false);
    expect(wranglerOutputHasUrl({ preview: { urls: [`${url}.evil.example`] } }, url)).toBe(false);
  });
});

describe("waitForHealthyPreview", () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it("passes once health reports this build's version", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(json({ status: "ok", version: "pr-12-old" }))
      .mockResolvedValueOnce(json({ status: "ok", version: "pr-12-abc1234" }));
    const lines = await waitForHealthyPreview({
      url,
      version: "pr-12-abc1234",
      fetch,
      delayMs: 0,
    });
    expect(fetch).toHaveBeenCalledWith(`${url}/api/v1/health`, expect.anything());
    expect(lines.at(-1)).toContain("answered ok, version pr-12-abc1234");
  });

  it("fails when the Worker keeps refusing (for example missing secrets)", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockImplementation(() => Promise.resolve(json({ error: { code: "internal" } }, 500)));
    await expect(
      waitForHealthyPreview({ url, version: "v", fetch, attempts: 3, delayMs: 0 }),
    ).rejects.toThrow(/never answered healthy/);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
