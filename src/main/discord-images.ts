import { getDiscordImageUploadToken, getSettings } from './state';

const maxImageBytes = 5 * 1024 * 1024;
const hostedImagePath = /^\/v1\/images\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.png$/i;

function instanceImageBytes(value: string) {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new Error('Choose a PNG instance picture.');
  const bytes = Buffer.from(match[1], 'base64');
  if (bytes.length < 24 || bytes.length > maxImageBytes || bytes.toString('base64') !== match[1] ||
      !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
      bytes.toString('ascii', 12, 16) !== 'IHDR' || bytes.readUInt32BE(16) !== 520 || bytes.readUInt32BE(20) !== 520) {
    throw new Error('Use a 520 × 520 PNG instance picture smaller than 5 MB.');
  }
  return bytes;
}

function getImageHost() {
  const value = getSettings().discordImageHostUrl;
  if (!value) return undefined;
  const host = new URL(value);
  if (host.protocol !== 'https:' || host.username || host.password || host.search || host.hash) throw new Error('The Discord image host URL is invalid.');
  return host;
}

export async function uploadDiscordInstanceImage(imageDataUrl: string) {
  const host = getImageHost();
  const token = getDiscordImageUploadToken();
  if (!host || !token) return undefined;
  const response = await fetch(new URL('/v1/images', host), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' },
    body: instanceImageBytes(imageDataUrl),
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Discord profile picture upload failed (${response.status}).`);
  const result: unknown = await response.json();
  if (!result || typeof result !== 'object' || !('url' in result) || typeof result.url !== 'string') {
    throw new Error('The image host returned an invalid response.');
  }
  const imageUrl = new URL(result.url);
  if (imageUrl.origin !== host.origin || !hostedImagePath.test(imageUrl.pathname)) throw new Error('The image host returned an unexpected URL.');
  return imageUrl.href;
}

export async function deleteDiscordInstanceImage(imageUrl: string | undefined) {
  if (!imageUrl) return;
  const host = getImageHost();
  const token = getDiscordImageUploadToken();
  if (!host || !token) return;
  const url = new URL(imageUrl);
  if (url.origin !== host.origin || !hostedImagePath.test(url.pathname)) return;
  await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
}