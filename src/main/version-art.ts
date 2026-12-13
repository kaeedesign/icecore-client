/** Mojang publishes a picture with the notes of every version since 1.13. They are shown from Mojang's server and not shipped with ICECORE. */
const NOTES = 'https://launchercontent.mojang.com/v2/javaPatchNotes.json';
/** Older versions have no picture, so they borrow a scene that also exists in them. */
const borrowed: Record<string, string> = { '1.12.2': '1.16.4', '1.8.9': '1.15.2', '1.7.10': '1.18.1' };

let loading: Promise<Record<string, string>> | undefined;

async function load(versions: string[]) {
  const response = await fetch(NOTES, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Version pictures could not be loaded (${response.status}).`);
  const { entries } = await response.json() as { entries?: Array<{ version?: unknown; image?: { url?: unknown } }> };
  const pictures = new Map<unknown, string>();
  for (const entry of entries ?? []) {
    const path = entry.image?.url;
    if (typeof path === 'string' && /^\/v2\/images\/[\w.-]{1,160}$/.test(path) && !pictures.has(entry.version)) pictures.set(entry.version, new URL(path, NOTES).href);
  }
  return Object.fromEntries(versions.flatMap((version) => {
    const url = pictures.get(version) ?? pictures.get(borrowed[version]);
    return url ? [[version, url]] : [];
  }));
}

/** The address of a picture for every version. Nothing when Mojang cannot be reached; it is tried again next time. */
export async function getVersionArt(versions: string[]): Promise<Record<string, string>> {
  loading ??= load(versions);
  try {
    return await loading;
  } catch {
    loading = undefined;
    return {};
  }
}
