import { createHash } from 'node:crypto';
import { access, mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(process.env.APPDATA, 'IceCore Client', 'instances');
const projects = [
  ['konkrete', /^konkrete[_.-]/i],
  ['melody', /^melody[_.-]/i],
  ['fabric-api', /^fabric-api[_.-]/i],
  ['fancymenu', /^fancymenu[_.-]/i],
  ['drippy-loading-screen', /^drippyloadingscreen[_.-]/i],
];
const headers = { 'User-Agent': 'ICECORE-Launcher/1.0' };

async function json(url) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Modrinth request failed: ${response.status}`);
  return response.json();
}

for (const version of process.argv.slice(2)) {
  if (!['1.21.1', '1.21.11', '26.2', '26.3'].includes(version)) throw new Error(`Unsupported Fabric version: ${version}`);
  const instance = join(root, version);
  try { await access(instance, constants.F_OK); } catch { console.log(`${version}: no existing Fabric instance, skipped`); continue; }
  const mods = join(instance, 'mods');
  await mkdir(mods, { recursive: true });
  const installed = await readdir(mods);
  for (const [slug, pattern] of projects) {
    const existing = installed.find((name) => pattern.test(name) && name.endsWith('.jar'));
    if (existing) { console.log(`${version}: keeping ${existing}`); continue; }
    const query = new URLSearchParams({ loaders: JSON.stringify(['fabric']), game_versions: JSON.stringify([version]) });
    const versions = await json(`https://api.modrinth.com/v2/project/${slug}/version?${query}`);
    const release = versions.find((item) => item.version_type === 'release') ?? versions[0];
    const file = release?.files.find((item) => item.primary) ?? release?.files[0];
    if (!file || !/^[a-zA-Z0-9._+\-]+\.jar$/.test(file.filename) || !file.hashes?.sha512) {
      throw new Error(`No verified Fabric ${version} release for ${slug}`);
    }
    const url = new URL(file.url);
    if (url.protocol !== 'https:' || url.hostname !== 'cdn.modrinth.com') throw new Error(`Unexpected download URL for ${slug}`);
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw new Error(`Could not download ${slug}: ${response.status}`);
    const data = Buffer.from(await response.arrayBuffer());
    if (createHash('sha512').update(data).digest('hex') !== file.hashes.sha512) throw new Error(`Hash mismatch for ${file.filename}`);
    await writeFile(join(mods, file.filename), data, { flag: 'wx' });
    installed.push(file.filename);
    console.log(`${version}: installed ${file.filename}`);
  }
}