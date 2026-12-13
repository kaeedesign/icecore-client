import emlLoader from 'eml-lib/lib/utils/loader.js';
import emlManifests from 'eml-lib/lib/utils/manifests.js';

/** NeoForge for Minecraft 1.20.1 is still called "forge" on its server, which the launch library does not know. */
export const legacyNeoForgeVersion = '1.20.1';
const base = 'https://maven.neoforged.net/releases/net/neoforged/forge';

export async function getLegacyNeoForgeLoaders(): Promise<string[]> {
  const response = await fetch('https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/forge', { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Could not load NeoForge versions (${response.status}).`);
  const { versions = [] } = await response.json() as { versions?: string[] };
  const build = (version: string) => Number(version.split('.').at(-1));
  return versions.filter((version) => /^1\.20\.1-47\.1\.\d+$/.test(version)).sort((left, right) => build(right) - build(left));
}

const getInstaller = emlLoader.getInstaller.bind(emlLoader);
emlLoader.getInstaller = async (config) => {
  const loader = config.minecraft?.loader;
  if (loader?.loader !== 'neoforge' || !loader.version?.startsWith(`${legacyNeoForgeVersion}-`)) return getInstaller(config);
  const name = `forge-${loader.version}-installer.jar`;
  const url = `${base}/${loader.version}/${name}`;
  const [artifact, checksum] = await Promise.all([
    fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(15000) }),
    fetch(`${url}.sha1`, { signal: AbortSignal.timeout(15000) }),
  ]);
  if (!artifact.ok || !checksum.ok) throw new Error(`Could not download the NeoForge ${legacyNeoForgeVersion} installer.`);
  const sha1 = (await checksum.text()).trim();
  const size = Number(artifact.headers.get('content-length'));
  if (!/^[\da-f]{40}$/i.test(sha1) || !Number.isSafeInteger(size) || size <= 0) throw new Error(`The NeoForge ${legacyNeoForgeVersion} installer data is invalid.`);
  return { name: `neo${name}`, path: 'versions/', url, sha1, size, type: 'OTHER', format: 'INSTALLER' };
};

const getInstallProfile = emlManifests.getInstallProfile.bind(emlManifests);
emlManifests.getInstallProfile = async (config, installer) => {
  const profile = await getInstallProfile(config, installer);
  // The library finds the main jar by its usual name; here it has to be told.
  const main = profile?.libraries?.find((library: { name?: string }) => library.name?.startsWith('net.neoforged:forge:'));
  if (main && !profile.path) profile.path = main.name;
  return profile;
};
