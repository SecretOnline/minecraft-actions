import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { FabricModInfo } from "./fabric.js";

type CacheEntry = FabricModInfo | null;

function isModInfo(value: unknown): value is FabricModInfo {
  const info = value as FabricModInfo;
  return (
    typeof value === "object" &&
    value !== null &&
    typeof info.id === "string" &&
    typeof info.version === "string" &&
    typeof info.depends === "object" &&
    info.depends !== null &&
    Object.values(info.depends).every(Array.isArray) &&
    typeof info.breaks === "object" &&
    info.breaks !== null &&
    Object.values(info.breaks).every(Array.isArray) &&
    Array.isArray(info.provides)
  );
}

export class FabricModInfoCache {
  private readonly stored = new Map<string, CacheEntry>();
  private readonly used = new Map<string, CacheEntry>();

  constructor(private readonly path: string) {
    if (!existsSync(path)) {
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(path, "utf8"));
    } catch {
      return;
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return;
    }
    for (const [url, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (entry === null || isModInfo(entry)) {
        this.stored.set(url, entry);
      }
    }
  }

  async get(url: string, read: (url: string) => Promise<FabricModInfo | undefined>): Promise<FabricModInfo | undefined> {
    const source = this.used.has(url) ? this.used : this.stored.has(url) ? this.stored : undefined;
    if (source) {
      const known = source.get(url) ?? null;
      this.used.set(url, known);
      return known ?? undefined;
    }
    const entry = (await read(url)) ?? null;
    this.used.set(url, entry);
    return entry ?? undefined;
  }

  changed(): boolean {
    return this.used.size !== this.stored.size || [...this.used.keys()].some((url) => !this.stored.has(url));
  }

  contentKey(): string {
    const urls = [...this.used.keys()].sort();
    return createHash("sha256").update(urls.join("\n")).digest("hex").slice(0, 16);
  }

  write(): void {
    mkdirSync(dirname(this.path), { recursive: true });
    const sorted = Object.fromEntries([...this.used.entries()].sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(this.path, JSON.stringify(sorted));
  }
}
