export interface PackProjectConfig {
  name: string;
  modrinthId: string;
  curseforgeId: number;
  discordColor: string | undefined;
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
  if (typeof modrinthId !== "string" || modrinthId.length === 0) {
    throw new Error('project.json is missing "modrinth-id"');
  }
  if (typeof curseforgeId !== "number" || !Number.isInteger(curseforgeId)) {
    throw new Error('project.json "curseforge-id" must be a number');
  }
  if (discordColor !== undefined && (typeof discordColor !== "string" || !/^#[0-9a-fA-F]{6}$/.test(discordColor))) {
    throw new Error('project.json "discord-color" must be a "#RRGGBB" string');
  }

  return { name, modrinthId, curseforgeId, discordColor };
}
