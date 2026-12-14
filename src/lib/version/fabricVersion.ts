const WILDCARD = -1;
const JAVA_INT_MAX = 2147483647;

export interface SemanticFabricVersion {
  kind: "semantic";
  components: number[];
  prerelease: string | undefined;
  friendly: string;
}

export interface StringFabricVersion {
  kind: "string";
  friendly: string;
}

export type FabricVersion = SemanticFabricVersion | StringFabricVersion;

const DOT_SEPARATED_ID = /^(|[-0-9A-Za-z]+(\.[-0-9A-Za-z]+)*)$/;
const UNSIGNED_INTEGER = /^(0|[1-9][0-9]*)$/;

function semantic(components: number[], prerelease: string | undefined, build: string | undefined): SemanticFabricVersion {
  const core = components.map((c) => (c === WILDCARD ? "x" : String(c))).join(".");
  const friendly = core + (prerelease !== undefined ? `-${prerelease}` : "") + (build !== undefined ? `+${build}` : "");
  return { kind: "semantic", components, prerelease, friendly };
}

function parseSemantic(input: string, storeX: boolean): SemanticFabricVersion | undefined {
  let rest = input;
  let build: string | undefined;
  const plus = rest.indexOf("+");
  if (plus >= 0) {
    build = rest.slice(plus + 1);
    rest = rest.slice(0, plus);
  }
  let prerelease: string | undefined;
  const dash = rest.indexOf("-");
  if (dash >= 0) {
    prerelease = rest.slice(dash + 1);
    rest = rest.slice(0, dash);
  }
  if (prerelease !== undefined && !DOT_SEPARATED_ID.test(prerelease)) {
    return undefined;
  }
  if (rest.startsWith(".") || rest.endsWith(".")) {
    return undefined;
  }

  let components: number[] = [];
  let firstWildcard = -1;
  for (const part of rest.split(".")) {
    if (storeX && (part === "x" || part === "X" || part === "*")) {
      if (prerelease !== undefined) {
        return undefined;
      }
      if (firstWildcard < 0) {
        firstWildcard = components.length;
      }
      components.push(WILDCARD);
      continue;
    }
    if (components.at(-1) === WILDCARD || !/^\+?\d+$/.test(part) || Number(part) > JAVA_INT_MAX) {
      return undefined;
    }
    components.push(Number(part));
  }
  if (components.length === 1 && components[0] === WILDCARD) {
    return undefined;
  }
  if (firstWildcard > 0) {
    components = components.slice(0, firstWildcard + 1);
  }
  return semantic(components, prerelease, build);
}

export function parseFabricVersion(input: string, storeX = false): FabricVersion {
  return parseSemantic(input, storeX) ?? { kind: "string", friendly: input };
}

function component(version: SemanticFabricVersion, index: number): number {
  if (index < version.components.length) {
    return version.components[index];
  }
  return version.components.at(-1) === WILDCARD ? WILDCARD : 0;
}

function hasWildcard(version: SemanticFabricVersion): boolean {
  return version.components.includes(WILDCARD);
}

function comparePrerelease(a: string, b: string): number {
  const partsA = a.split(".").filter((p) => p !== "");
  const partsB = b.split(".").filter((p) => p !== "");
  for (let i = 0; i < partsA.length; i++) {
    if (i >= partsB.length) {
      return 1;
    }
    const partA = partsA[i];
    const partB = partsB[i];
    const numericA = UNSIGNED_INTEGER.test(partA);
    const numericB = UNSIGNED_INTEGER.test(partB);
    if (numericA && numericB) {
      if (partA.length !== partB.length) {
        return partA.length < partB.length ? -1 : 1;
      }
    } else if (numericA) {
      return -1;
    } else if (numericB) {
      return 1;
    }
    if (partA !== partB) {
      return partA < partB ? -1 : 1;
    }
  }
  return partsB.length > partsA.length ? -1 : 0;
}

function compareSemantic(a: SemanticFabricVersion, b: SemanticFabricVersion): number {
  const length = Math.max(a.components.length, b.components.length);
  for (let i = 0; i < length; i++) {
    const first = component(a, i);
    const second = component(b, i);
    if (first === WILDCARD || second === WILDCARD) {
      continue;
    }
    if (first !== second) {
      return first < second ? -1 : 1;
    }
  }
  if (a.prerelease !== undefined && b.prerelease !== undefined) {
    return comparePrerelease(a.prerelease, b.prerelease);
  }
  if (a.prerelease !== undefined) {
    return hasWildcard(b) ? 0 : -1;
  }
  if (b.prerelease !== undefined) {
    return hasWildcard(a) ? 0 : 1;
  }
  return 0;
}

export function compareFabricVersions(a: FabricVersion, b: FabricVersion): number {
  if (a.kind === "semantic" && b.kind === "semantic") {
    return compareSemantic(a, b);
  }
  return a.friendly < b.friendly ? -1 : a.friendly > b.friendly ? 1 : 0;
}

interface Operator {
  symbol: string;
  minInclusive: boolean;
  maxInclusive: boolean;
  test(a: SemanticFabricVersion, b: SemanticFabricVersion): boolean;
}

const OPERATORS: Operator[] = [
  { symbol: ">=", minInclusive: true, maxInclusive: false, test: (a, b) => compareSemantic(a, b) >= 0 },
  { symbol: "<=", minInclusive: false, maxInclusive: true, test: (a, b) => compareSemantic(a, b) <= 0 },
  { symbol: ">", minInclusive: false, maxInclusive: false, test: (a, b) => compareSemantic(a, b) > 0 },
  { symbol: "<", minInclusive: false, maxInclusive: false, test: (a, b) => compareSemantic(a, b) < 0 },
  { symbol: "=", minInclusive: true, maxInclusive: true, test: (a, b) => compareSemantic(a, b) === 0 },
  {
    symbol: "~",
    minInclusive: true,
    maxInclusive: false,
    test: (a, b) => compareSemantic(a, b) >= 0 && component(a, 0) === component(b, 0) && component(a, 1) === component(b, 1),
  },
  {
    symbol: "^",
    minInclusive: true,
    maxInclusive: false,
    test: (a, b) => compareSemantic(a, b) >= 0 && component(a, 0) === component(b, 0),
  },
];

const [GREATER_EQUAL, , , LESS, EQUAL, SAME_TO_NEXT_MINOR, SAME_TO_NEXT_MAJOR] = OPERATORS;

interface Term {
  operator: Operator;
  version: FabricVersion;
}

function testTerm({ operator, version }: Term, candidate: FabricVersion): boolean {
  if (candidate.kind === "semantic" && version.kind === "semantic") {
    return operator.test(candidate, version);
  }
  if (operator.minInclusive || operator.maxInclusive) {
    return candidate.friendly === version.friendly;
  }
  return false;
}

function parseTerms(predicate: string): Term[] | undefined {
  const terms: Term[] = [];
  for (const raw of predicate.split(" ")) {
    let text = raw.trim();
    if (text === "" || text === "*") {
      continue;
    }
    let operator = EQUAL;
    for (const op of OPERATORS) {
      if (text.startsWith(op.symbol)) {
        operator = op;
        text = text.slice(op.symbol.length);
        break;
      }
    }
    if (text === "") {
      return undefined;
    }
    let version = parseFabricVersion(text, true);
    if (version.kind === "semantic" && hasWildcard(version)) {
      if (operator !== EQUAL) {
        return undefined;
      }
      const count = version.components.length;
      const bounded = version.components.slice(0, count - 1);
      version = semantic(bounded, "", undefined);
      if (count <= 3) {
        operator = count === 2 ? SAME_TO_NEXT_MAJOR : SAME_TO_NEXT_MINOR;
      } else {
        terms.push({ operator: GREATER_EQUAL, version });
        const upper = [...bounded];
        upper[upper.length - 1]++;
        version = semantic(upper, "", undefined);
        operator = LESS;
      }
    } else if (version.kind === "string") {
      if (!operator.minInclusive && !operator.maxInclusive) {
        return undefined;
      }
      operator = EQUAL;
    }
    terms.push({ operator, version });
  }
  return terms;
}

/**
 * Tests a fabric.mod.json depends entry the way Fabric Loader does: it passes if any of its
 * predicates passes. Returns undefined if Fabric would reject any of them as invalid.
 */
export function fabricVersionSatisfies(version: string, predicates: string[]): boolean | undefined {
  const parsed: Term[][] = [];
  for (const predicate of predicates) {
    const terms = parseTerms(predicate);
    if (!terms) {
      return undefined;
    }
    parsed.push(terms);
  }
  const candidate = parseFabricVersion(version);
  return parsed.some((terms) => terms.every((term) => testTerm(term, candidate)));
}
