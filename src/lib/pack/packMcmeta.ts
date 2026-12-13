type PackFormat = number | [number, number];

function isPackFormat(value: unknown): value is PackFormat {
  if (Number.isInteger(value)) {
    return true;
  }
  return Array.isArray(value) && value.length === 2 && value.every((part) => Number.isInteger(part));
}

function compareFormats(a: PackFormat, b: PackFormat): number {
  const [aMajor, aMinor] = Array.isArray(a) ? a : [a, 0];
  const [bMajor, bMinor] = Array.isArray(b) ? b : [b, 0];
  return aMajor - bMajor || aMinor - bMinor;
}

export function validatePackMcmeta(mcmeta: unknown): string[] {
  const pack = (mcmeta as { pack?: Record<string, unknown> } | null)?.pack;
  if (typeof pack !== "object" || pack === null) {
    return ["Missing \"pack\" object"];
  }

  const errors: string[] = [];
  if (pack.description === undefined) {
    errors.push("Missing pack.description");
  }

  const hasRange = pack.min_format !== undefined || pack.max_format !== undefined;
  if (hasRange) {
    if (!isPackFormat(pack.min_format)) {
      errors.push("pack.min_format must be a number or a [major, minor] pair");
    }
    if (!isPackFormat(pack.max_format)) {
      errors.push("pack.max_format must be a number or a [major, minor] pair");
    }
    if (isPackFormat(pack.min_format) && isPackFormat(pack.max_format) && compareFormats(pack.min_format, pack.max_format) > 0) {
      errors.push("pack.min_format is greater than pack.max_format");
    }
  } else if (!Number.isInteger(pack.pack_format)) {
    errors.push("Missing pack.min_format and pack.max_format (or pack.pack_format for older versions)");
  }

  return errors;
}
