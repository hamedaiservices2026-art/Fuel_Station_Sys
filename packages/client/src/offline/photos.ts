import type { PendingPhoto, PhotoData } from "./outbox";

/** Photos picked on this phone and not yet handed to a command, by the path chosen for them. */
const shelf = new Map<string, PhotoData>();

/**
 * Keep a picked photo (meter reading, delivery note) and give it its storage path now, so the
 * form can name it at once, with or without a signal. The photo travels with the first command
 * that names its path and is uploaded just before it (ADR 0013).
 */
export function shelvePhoto(folder: string, file: PhotoData & { name: string }): string {
  const safe = file.name.replace(/[^\w.-]+/g, "_").slice(-60);
  const path = `${folder}/${crypto.randomUUID()}-${safe}`;
  shelf.set(path, file);
  return path;
}

/** The shelved photos a payload names; they leave the shelf with the command. */
export function takePhotos(payload: unknown): PendingPhoto[] {
  const text = JSON.stringify(payload ?? null);
  const out: PendingPhoto[] = [];
  for (const [path, file] of shelf) {
    if (text.includes(JSON.stringify(path))) {
      out.push({ path, file });
      shelf.delete(path);
    }
  }
  return out;
}
