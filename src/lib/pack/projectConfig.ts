export interface PackProjectIds {
  modrinth: string;
  curseforge: number;
}

export interface PackProjectConfig {
  name: string;
  ids: PackProjectIds | undefined;
  discordColor: string | undefined;
}

function isUnset(value: unknown, emptyValue: string | number): boolean {
  return value === undefined || value === null || value === emptyValue;
}

export function parseProjectConfig(json: unknown): PackProjectConfig {
  const raw = json as Record<string, unknown>;
  const name = raw.name;
  const modrinthId = raw["modrinth-id"];
  const curseforgeId = raw["curseforge-id"];
  const discordColor = raw["discord-color"];

  if (typeof name !== "string" || name.length === 0) {
    throw new Error('project.json is missing "name"');
  }
  const modrinthUnset = isUnset(modrinthId, "");
  const curseforgeUnset = isUnset(curseforgeId, 0);
  if (!modrinthUnset && typeof modrinthId !== "string") {
    throw new Error('project.json "modrinth-id" must be a string');
  }
  if (!curseforgeUnset && (typeof curseforgeId !== "number" || !Number.isInteger(curseforgeId))) {
    throw new Error('project.json "curseforge-id" must be a number');
  }
  if (modrinthUnset !== curseforgeUnset) {
    throw new Error('project.json must have both "modrinth-id" and "curseforge-id", or neither');
  }
  if (discordColor !== undefined && (typeof discordColor !== "string" || !/^#[0-9a-fA-F]{6}$/.test(discordColor))) {
    throw new Error('project.json "discord-color" must be a "#RRGGBB" string');
  }

  const ids = modrinthUnset ? undefined : { modrinth: modrinthId as string, curseforge: curseforgeId as number };
  return { name, ids, discordColor };
}
