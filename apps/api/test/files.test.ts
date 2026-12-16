import { createId } from "@vaaleant/db";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { fileKey, userFilePrefix } from "../src/data/files";

describe("R2 file keys", () => {
  it("builds keys scoped by user and project", () => {
    expect(fileKey({ userId: "U1", projectId: "P1", fileId: "F1", ext: "PNG" })).toBe(
      "u/U1/p/P1/F1.png",
    );
    expect(userFilePrefix("U1")).toBe("u/U1/");
  });

  it.each([
    { userId: "../x", projectId: "P", fileId: "F", ext: "png" },
    { userId: "U", projectId: "P/Q", fileId: "F", ext: "png" },
    { userId: "U", projectId: "P", fileId: "", ext: "png" },
    { userId: "U", projectId: "P", fileId: "F", ext: "p.ng" },
    { userId: "U", projectId: "P", fileId: "F", ext: "" },
  ])("rejects unsafe parts %o", (parts) => {
    expect(() => fileKey(parts)).toThrow();
  });
});

describe("R2 binding (local, Miniflare)", () => {
  it("puts, gets, lists by user prefix and deletes an object", async () => {
    const userId = createId();
    const key = fileKey({ userId, projectId: createId(), fileId: createId(), ext: "txt" });

    await env.FILES.put(key, "isi berkas", { httpMetadata: { contentType: "text/plain" } });

    const object = await env.FILES.get(key);
    expect(object).not.toBeNull();
    expect(await object?.text()).toBe("isi berkas");
    expect(object?.httpMetadata?.contentType).toBe("text/plain");

    const listed = await env.FILES.list({ prefix: userFilePrefix(userId) });
    expect(listed.objects.map((item) => item.key)).toEqual([key]);

    await env.FILES.delete(key);
    expect(await env.FILES.get(key)).toBeNull();
  });
});
