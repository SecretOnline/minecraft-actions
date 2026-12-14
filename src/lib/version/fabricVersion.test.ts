import { describe, expect, it } from "vitest";
import { compareFabricVersions, fabricVersionSatisfies, parseFabricVersion } from "./fabricVersion.js";

describe("parseFabricVersion", () => {
  it("parses any number of numeric components", () => {
    expect(parseFabricVersion("1.2.3.4")).toMatchObject({ kind: "semantic", components: [1, 2, 3, 4] });
    expect(parseFabricVersion("7.1")).toMatchObject({ kind: "semantic", components: [7, 1] });
  });

  it("splits off prerelease and build metadata", () => {
    expect(parseFabricVersion("0.6.0-beta.2+mc1.21.11")).toMatchObject({
      kind: "semantic",
      components: [0, 6, 0],
      prerelease: "beta.2",
    });
  });

  it("falls back to a string version when the core isn't numeric", () => {
    expect(parseFabricVersion("mc1.21-0.5.0")).toEqual({ kind: "string", friendly: "mc1.21-0.5.0" });
    expect(parseFabricVersion("1.x")).toEqual({ kind: "string", friendly: "1.x" });
  });
});

describe("compareFabricVersions", () => {
  const compare = (a: string, b: string) => compareFabricVersions(parseFabricVersion(a), parseFabricVersion(b));

  it("treats missing components as zero", () => {
    expect(compare("7.1", "7.1.0")).toBe(0);
    expect(compare("7.1", "7.1.1")).toBe(-1);
  });

  it("orders prereleases before the release and numerically within", () => {
    expect(compare("1.0.0-beta", "1.0.0")).toBe(-1);
    expect(compare("1.0.0-beta.2", "1.0.0-beta.10")).toBe(-1);
    expect(compare("1.0.0-1", "1.0.0-alpha")).toBe(-1);
    expect(compare("1.0.0-alpha", "1.0.0-alpha.1")).toBe(-1);
  });

  it("ignores build metadata", () => {
    expect(compare("0.8.12+mc1.21.11", "0.8.12+mc1.21.10")).toBe(0);
  });
});

describe("fabricVersionSatisfies", () => {
  const cases: [string, string, boolean][] = [
    ["0.8.12", "^0.6.0", true],
    ["1.0.0", "^0.6.0", false],
    ["0.5.9", "^0.6.0", false],
    ["7.1.5", ">7.1", true],
    ["7.1.0", ">7.1", false],
    ["7.1.5", "=7.1", false],
    ["7.1.0", "7.1", true],
    ["1.5.0", "~1", false],
    ["1.0.9", "~1", true],
    ["1.2.9", "~1.2.3", true],
    ["1.3.0", "~1.2.3", false],
    ["2.0.0", "<=2", true],
    ["2.0.0-beta", "<2.0.0", true],
    ["0.8.12+mc1.21.11", ">=0.6.0", true],
    ["0.6.0-beta.1", ">=0.6.0-", true],
    ["0.6.0-beta.1", ">=0.6.0", false],
    ["1.2.3.4", ">=1.2.3.4 <1.2.4", true],
    ["1.9.0", "1.x", true],
    ["2.0.0", "1.x", false],
    ["1.2.9", "1.2.x", true],
    ["1.3.0", "1.2.x", false],
    ["1.2.3.9", "1.2.3.x", true],
    ["1.2.4.0", "1.2.3.x", false],
    ["anything", "*", true],
    ["anything", "", true],
    ["mc1.21-0.5.0", "mc1.21-0.5.0", true],
    ["mc1.21-0.5.0", ">=mc1.21-0.5.0", true],
    ["mc1.21-0.5.0", ">=0.5.0", false],
  ];

  it.each(cases)("%s against %s is %s", (version, predicate, expected) => {
    expect(fabricVersionSatisfies(version, [predicate])).toBe(expected);
  });

  it("returns undefined for predicates Fabric rejects", () => {
    expect(fabricVersionSatisfies("1.0.0", [">1.x"])).toBeUndefined();
    expect(fabricVersionSatisfies("1.0.0", [">not-semver"])).toBeUndefined();
    expect(fabricVersionSatisfies("1.0.0", [">="])).toBeUndefined();
  });

  it("passes if any predicate in an array passes", () => {
    expect(fabricVersionSatisfies("0.7.1", ["=0.7.0", "=0.7.1"])).toBe(true);
    expect(fabricVersionSatisfies("0.7.2", ["=0.7.0", "=0.7.1"])).toBe(false);
  });

  it("doesn't treat || inside a single predicate as an alternative", () => {
    expect(fabricVersionSatisfies("0.7.1", ["=0.7.0 || =0.7.1"])).toBe(false);
  });

  it("returns undefined if any predicate in an array is invalid", () => {
    expect(fabricVersionSatisfies("1.0.0", ["*", ">1.x"])).toBeUndefined();
  });

  it("treats components too big for a Java int as a string version", () => {
    expect(parseFabricVersion("202412141530").kind).toBe("string");
    expect(fabricVersionSatisfies("202412141530", [">=202412141529"])).toBe(false);
    expect(fabricVersionSatisfies("202412141530", ["202412141530"])).toBe(true);
  });
});
