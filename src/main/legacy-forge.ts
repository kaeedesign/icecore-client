import { existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import emlLoader from 'eml-lib/lib/utils/loader.js';

const currentDirectory = dirname(fileURLToPath(import.meta.url));

function findForgeRuntimeJar(gameRoot: string) {
  const forgeRoot = join(gameRoot, 'libraries', 'net', 'minecraftforge', 'forge');
  if (!existsSync(forgeRoot)) return undefined;
  for (const version of readdirSync(forgeRoot, { withFileTypes: true })) {
    if (!version.isDirectory()) continue;
    const versionRoot = join(forgeRoot, version.name);
    const jar = readdirSync(versionRoot).find((name) => name.endsWith('.jar'));
    if (jar) return join(versionRoot, jar);
  }
  return undefined;
}

export function configureLegacyForgeSplash(profileRoot: string, gameRoot: string) {
  const assetRoot = join(currentDirectory, '../renderer');
  const crown = join(assetRoot, 'icecore-forge-loading.gif');
  const logo = join(assetRoot, 'icecore-transparent.png');

  for (const root of [profileRoot, gameRoot]) {
    const configDirectory = join(root, 'config');
    mkdirSync(configDirectory, { recursive: true });
    writeFileSync(join(configDirectory, 'splash.properties'), [
      'enabled=true',
      'rotate=false',
      'logoOffset=0',
      'background=0x242424',
      'font=0x242424',
      'barBorder=0xFFFFFF',
      'bar=0x38E7F2',
      'barBackground=0xFFFFFF',
      'logoTexture=textures/gui/title/mojang.png',
      'forgeTexture=fml:textures/gui/icecore.gif',
      'resourcePackPath=resources',
      '',
    ].join('\n'), 'utf8');
  }

  if (!existsSync(crown) || !existsSync(logo)) return;
  const jarPath = findForgeRuntimeJar(gameRoot);
  if (!jarPath) return;
  const jarTool = join(gameRoot, 'runtime', 'jre-21', 'bin', 'jar.exe');
  if (!existsSync(jarTool)) return;

  const listing = spawnSync(jarTool, ['tf', jarPath], { encoding: 'utf8' });
  if (!listing.status && listing.stdout?.includes('assets/fml/textures/gui/icecore.gif')) return;

  const temp = mkdtempSync(join(tmpdir(), 'icecore-forge-native-splash-'));
  try {
    const extract = spawnSync(jarTool, ['xf', jarPath], { cwd: temp, encoding: 'utf8' });
    if (extract.status) throw new Error(extract.stderr || 'Could not unpack the Forge jar.');
    const crownDirectory = join(temp, 'assets', 'fml', 'textures', 'gui');
    mkdirSync(crownDirectory, { recursive: true });
    cpSync(crown, join(crownDirectory, 'icecore.gif'));
    const update = spawnSync(jarTool, ['uf', jarPath, '-C', temp, 'assets/fml/textures/gui/icecore.gif'], { encoding: 'utf8' });
    if (update.status) throw new Error(update.stderr || 'Could not patch the Forge splash jar.');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

const getInstaller = emlLoader.getInstaller.bind(emlLoader);
emlLoader.getInstaller = async (config) => {
  const loader = config.minecraft?.loader;
  if (config.minecraft?.version !== '1.8.9' || loader?.loader !== 'forge') return getInstaller(config);

  const artifactVersion = `${loader.version}-1.8.9`;
  const fileName = `forge-${artifactVersion}-installer.jar`;
  const path = `net/minecraftforge/forge/${artifactVersion}/`;
  const url = `https://maven.minecraftforge.net/${path}${fileName}`;
  const [artifact, checksum] = await Promise.all([
    fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(15000) }),
    fetch(`${url}.sha1`, { signal: AbortSignal.timeout(15000) }),
  ]);
  if (!artifact.ok) throw new Error(`Could not download Forge 1.8.9 installer (${artifact.status}).`);
  if (!checksum.ok) throw new Error(`Could not verify Forge 1.8.9 installer (${checksum.status}).`);

  const sha1 = (await checksum.text()).trim();
  const size = Number(artifact.headers.get('content-length'));
  if (!/^[\da-f]{40}$/i.test(sha1) || !Number.isSafeInteger(size) || size <= 0) {
    throw new Error('Forge 1.8.9 installer metadata is invalid.');
  }

  return {
    name: fileName,
    path: 'versions/',
    url,
    sha1,
    size,
    type: 'OTHER',
    format: 'INSTALLER',
  };
};