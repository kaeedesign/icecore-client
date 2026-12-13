/** The skin a player wears right now, from Mojang's public profile. */
export type PlayerSkin = { url: string; variant: 'classic' | 'slim' };

const KEEP_MS = 30 * 60_000;
const skins = new Map<string, { skin: Promise<PlayerSkin | undefined>; expires: number }>();

async function load(uuid: string): Promise<PlayerSkin | undefined> {
  const response = await fetch(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Mojang profile lookup failed (HTTP ${response.status}).`);
  if (response.status === 204) return undefined;
  const profile = await response.json() as { properties?: Array<{ name?: string; value?: string }> };
  const encoded = profile.properties?.find((property) => property.name === 'textures')?.value;
  if (!encoded) return undefined;
  const skin = (JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')) as { textures?: { SKIN?: { url?: string; metadata?: { model?: string } } } }).textures?.SKIN;
  if (!skin?.url) return undefined;
  const url = new URL(skin.url);
  if (url.hostname !== 'textures.minecraft.net') return undefined;
  url.protocol = 'https:';
  return { url: url.href, variant: skin.metadata?.model === 'slim' ? 'slim' : 'classic' };
}

export function getPlayerSkin(value: unknown, fresh = false): Promise<PlayerSkin | undefined> {
  const uuid = String(value).replaceAll('-', '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(uuid)) return Promise.resolve(undefined);
  const now = Date.now();
  const known = skins.get(uuid);
  if (!fresh && known && known.expires > now) return known.skin;
  const entry = { skin: load(uuid), expires: now + KEEP_MS };
  // A failed lookup is tried again after a minute, not on every draw.
  entry.skin = entry.skin.catch(() => { entry.expires = Date.now() + 60_000; return undefined; });
  if (skins.size > 2000) skins.clear();
  skins.set(uuid, entry);
  return entry.skin;
}
