export type VersionListener = (version: string) => void;

const listeners = new Set<VersionListener>();

/** Every app answer reports the version it came from, so a newer server is noticed at once. */
export function noteServerVersion(version: string): void {
  for (const listener of [...listeners]) listener(version);
}

export function onServerVersion(listener: VersionListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
