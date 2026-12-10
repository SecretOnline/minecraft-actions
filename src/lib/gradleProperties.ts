import { readFileSync } from "node:fs";

export function readGradleProperty(propertiesPath: string, key: string): string | undefined {
  const contents = readFileSync(propertiesPath, "utf8");
  const prefix = `${key}=`;
  for (const line of contents.split(/\r?\n/)) {
    if (line.startsWith(prefix)) {
      return line.slice(prefix.length).trim();
    }
  }
  return undefined;
}

export interface GradlePropertiesUpdate {
  contents: string;
  updated: string[];
  missing: string[];
}

export function setGradleProperties(contents: string, values: Record<string, string>): GradlePropertiesUpdate {
  const updated = new Set<string>();
  const lines = contents.split("\n").map((line) => {
    const carriageReturn = line.endsWith("\r") ? "\r" : "";
    const body = carriageReturn ? line.slice(0, -1) : line;
    const separator = body.indexOf("=");
    if (separator === -1 || body.trimStart().startsWith("#")) {
      return line;
    }
    const key = body.slice(0, separator).trim();
    if (!Object.hasOwn(values, key)) {
      return line;
    }
    updated.add(key);
    return `${key}=${values[key]}${carriageReturn}`;
  });

  return {
    contents: lines.join("\n"),
    updated: [...updated],
    missing: Object.keys(values).filter((key) => !updated.has(key)),
  };
}

export interface PropertyAssignment {
  property: string;
  value: string;
}

export function parsePropertyAssignments(input: string): PropertyAssignment[] {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((line) => {
      const separator = line.indexOf("=");
      const property = line.slice(0, separator).trim();
      const value = line.slice(separator + 1).trim();
      if (separator === -1 || !property || !value) {
        throw new Error(`Expected "property=value", got "${line}"`);
      }
      return { property, value };
    });
}
