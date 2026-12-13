type SoundEntry = string | { name: string; type?: string };

interface SoundsJson {
  [event: string]: { sounds?: SoundEntry[] };
}

export interface SoundReference {
  event: string;
  name: string;
  path: string;
}

// Sound names are parsed as resource locations, so a name without a namespace is in minecraft, not the sounds.json file's namespace.
export function soundFilePath(name: string): string {
  const [namespace, path] = name.includes(":") ? name.split(":", 2) : ["minecraft", name];
  return `assets/${namespace}/sounds/${path}.ogg`;
}

// Sounds in the minecraft namespace come from the game, so only other namespaces need files in the pack.
export function listPackSoundReferences(sounds: SoundsJson): SoundReference[] {
  const references: SoundReference[] = [];
  for (const [event, definition] of Object.entries(sounds)) {
    for (const entry of definition.sounds ?? []) {
      const sound = typeof entry === "string" ? { name: entry } : entry;
      if (sound.type === "event") {
        continue;
      }
      const path = soundFilePath(sound.name);
      if (!path.startsWith("assets/minecraft/")) {
        references.push({ event, name: sound.name, path });
      }
    }
  }
  return references;
}
