import { describe, expect, it } from "vitest";
import { validatePackMcmeta } from "./packMcmeta.js";

describe("validatePackMcmeta", () => {
  it("accepts a min/max format range", () => {
    expect(validatePackMcmeta({ pack: { description: "x", min_format: 88, max_format: 999 } })).toEqual([]);
  });

  it("accepts [major, minor] formats", () => {
    expect(validatePackMcmeta({ pack: { description: "x", min_format: [88, 1], max_format: 999 } })).toEqual([]);
  });

  it("accepts an old-style pack_format", () => {
    expect(validatePackMcmeta({ pack: { description: "x", pack_format: 34 } })).toEqual([]);
  });

  it("accepts a text component description", () => {
    expect(validatePackMcmeta({ pack: { description: { text: "x" }, pack_format: 34 } })).toEqual([]);
  });

  it("rejects a missing pack object", () => {
    expect(validatePackMcmeta({})).toEqual(['Missing "pack" object']);
  });

  it("rejects a missing description and format", () => {
    expect(validatePackMcmeta({ pack: {} })).toHaveLength(2);
  });

  it("rejects a range with only one end", () => {
    expect(validatePackMcmeta({ pack: { description: "x", min_format: 88 } })).toEqual([
      "pack.max_format must be a number or a [major, minor] pair",
    ]);
  });

  it("rejects a range where min is above max", () => {
    expect(validatePackMcmeta({ pack: { description: "x", min_format: [90, 1], max_format: 90 } })).toEqual([
      "pack.min_format is greater than pack.max_format",
    ]);
  });
});
