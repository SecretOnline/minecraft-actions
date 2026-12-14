import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { FabricModInfo } from "./fabric.js";
import { FabricModInfoCache } from "./fabricModInfoCache.js";

const sodium: FabricModInfo = { id: "sodium", version: "0.7.0", depends: {}, breaks: {}, provides: [] };

function cachePath(): string {
  return join(mkdtempSync(join(tmpdir(), "mod-info-cache-")), "mod-info.json");
}

describe("FabricModInfoCache", () => {
  it("reads each URL once and remembers jars that aren't Fabric mods", async () => {
    const cache = new FabricModInfoCache(cachePath());
    const reads: string[] = [];
    const read = async (url: string) => {
      reads.push(url);
      return url.endsWith("sodium.jar") ? sodium : undefined;
    };

    expect(await cache.get("https://cdn/sodium.jar", read)).toEqual(sodium);
    expect(await cache.get("https://cdn/sodium.jar", read)).toEqual(sodium);
    expect(await cache.get("https://cdn/forge.jar", read)).toBeUndefined();
    expect(await cache.get("https://cdn/forge.jar", read)).toBeUndefined();
    expect(reads).toEqual(["https://cdn/sodium.jar", "https://cdn/forge.jar"]);
  });

  it("serves entries from a previous run without reading", async () => {
    const path = cachePath();
    writeFileSync(path, JSON.stringify({ "https://cdn/sodium.jar": sodium }));
    const cache = new FabricModInfoCache(path);

    expect(await cache.get("https://cdn/sodium.jar", async () => Promise.reject(new Error("unexpected read")))).toEqual(sodium);
    expect(cache.changed()).toBe(false);
  });

  it("writes only the entries this run used", async () => {
    const path = cachePath();
    writeFileSync(path, JSON.stringify({ "https://cdn/old.jar": sodium, "https://cdn/sodium.jar": sodium }));
    const cache = new FabricModInfoCache(path);
    await cache.get("https://cdn/sodium.jar", async () => undefined);

    expect(cache.changed()).toBe(true);
    cache.write();
    expect(Object.keys(JSON.parse(readFileSync(path, "utf8")))).toEqual(["https://cdn/sodium.jar"]);
  });

  it("gives the same key for the same set of URLs", async () => {
    const a = new FabricModInfoCache(cachePath());
    const b = new FabricModInfoCache(cachePath());
    await a.get("https://cdn/1.jar", async () => undefined);
    await a.get("https://cdn/2.jar", async () => undefined);
    await b.get("https://cdn/2.jar", async () => undefined);
    await b.get("https://cdn/1.jar", async () => undefined);

    expect(a.contentKey()).toBe(b.contentKey());
  });

  it("serves cached non-Fabric entries from a previous run", async () => {
    const path = cachePath();
    writeFileSync(path, JSON.stringify({ "https://cdn/forge.jar": null }));
    const cache = new FabricModInfoCache(path);

    expect(await cache.get("https://cdn/forge.jar", async () => Promise.reject(new Error("unexpected read")))).toBeUndefined();
  });

  it("treats a corrupt cache file as empty", async () => {
    const path = cachePath();
    writeFileSync(path, "{not json");
    const cache = new FabricModInfoCache(path);

    expect(await cache.get("https://cdn/sodium.jar", async () => sodium)).toEqual(sodium);
  });

  it("re-reads entries that don't match the current shape", async () => {
    const path = cachePath();
    writeFileSync(
      path,
      JSON.stringify({
        "https://cdn/sodium.jar": { id: "sodium", version: "0.7.0", depends: { fabricloader: ">=0.16" }, provides: [] },
      }),
    );
    const cache = new FabricModInfoCache(path);

    expect(await cache.get("https://cdn/sodium.jar", async () => sodium)).toEqual(sodium);
  });
});
