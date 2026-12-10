import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parsePropertyAssignments, readGradleProperty, setGradleProperties } from "./gradleProperties.js";

const fixture = fileURLToPath(new URL("../../test/fixtures/gradle.properties", import.meta.url));

describe("readGradleProperty", () => {
  it("reads a known key", () => {
    expect(readGradleProperty(fixture, "minecraft_version")).toBe("1.21.4");
    expect(readGradleProperty(fixture, "minecraft_version_range")).toBe("[1.21,1.22)");
    expect(readGradleProperty(fixture, "java_version")).toBe("21");
  });

  it("returns undefined for a missing key", () => {
    expect(readGradleProperty(fixture, "does_not_exist")).toBeUndefined();
  });
});

describe("setGradleProperties", () => {
  it("replaces existing keys and leaves everything else alone", () => {
    const input = "# comment=keep\nminecraft_version=1.21.4\nother=1\njava_version = 21\n";
    const result = setGradleProperties(input, { minecraft_version: "26.4", java_version: "25" });

    expect(result.contents).toBe("# comment=keep\nminecraft_version=26.4\nother=1\njava_version=25\n");
    expect(result.updated).toEqual(["minecraft_version", "java_version"]);
    expect(result.missing).toEqual([]);
  });

  it("reports keys that are not present instead of appending them", () => {
    const result = setGradleProperties("a=1\n", { a: "2", modmenu_version: "1.0" });

    expect(result.contents).toBe("a=2\n");
    expect(result.missing).toEqual(["modmenu_version"]);
  });

  it("preserves CRLF line endings", () => {
    expect(setGradleProperties("a=1\r\nb=2\r\n", { a: "3" }).contents).toBe("a=3\r\nb=2\r\n");
  });
});

describe("parsePropertyAssignments", () => {
  it("parses lines, ignoring blanks and comments", () => {
    expect(parsePropertyAssignments("\nmodmenu_version = modmenu\n# skip=me\nfoo=bar\n")).toEqual([
      { property: "modmenu_version", value: "modmenu" },
      { property: "foo", value: "bar" },
    ]);
  });

  it("rejects malformed lines", () => {
    expect(() => parsePropertyAssignments("modmenu")).toThrow(/property=value/);
    expect(() => parsePropertyAssignments("=modmenu")).toThrow(/property=value/);
  });
});
