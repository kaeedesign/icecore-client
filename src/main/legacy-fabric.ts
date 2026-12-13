import EmlArgumentManager from 'eml-lib/lib/launcher/argumentmanager.js';
import EmlFileManager from 'eml-lib/lib/launcher/filemanager.js';
import emlLoader from 'eml-lib/lib/utils/loader.js';
import { dirname } from 'node:path';

const isLegacy = (version?: string) => version === '1.12.2' || version === '1.8.9' || version === '1.7.10';

const updateMinecraftConfig = emlLoader.updateMinecraftConfig.bind(emlLoader);
emlLoader.updateMinecraftConfig = async (config) => {
  const updated = await updateMinecraftConfig(config);
  if (config.minecraft.loader?.loader === 'fabric' && isLegacy(config.minecraft.version) && config.minecraft.loader.manifestUrl && updated.loader) {
    updated.loader.manifestUrl = config.minecraft.loader.manifestUrl;
  }
  return updated;
};

const getArgs = EmlArgumentManager.prototype.getArgs;
EmlArgumentManager.prototype.getArgs = function (libraries, customAuth) {
  const manager = this as unknown as { config: { minecraft: { version?: string; loader?: { loader: string } } } };
  if (isLegacy(manager.config.minecraft.version) && manager.config.minecraft.loader?.loader === 'fabric') {
    const artifactPath = (path: string) => dirname(path.replace(/[\\/]+$/, ''));
    const replacements = new Set(libraries
      .filter((file) => file.extra === 'LOADER' && /^lwjgl(?:_util)?-/.test(file.name))
      .map((file) => artifactPath(file.path)));
    libraries = libraries.filter((file) => file.extra !== 'MINECRAFT' || !replacements.has(artifactPath(file.path)));
  }
  return getArgs.call(this, libraries, customAuth);
};

type LegacyFileManager = {
  config: { minecraft: { version?: string; loader?: { loader: string } } };
  loaderManifest: { libraries?: Array<{ name: string; natives?: Record<string, string> }> } | null;
};

const nativeFiles = new WeakMap<EmlFileManager, Awaited<ReturnType<EmlFileManager['getLoaderLibraries']>>['libraries']>();
const getLoaderLibraries = EmlFileManager.prototype.getLoaderLibraries;
EmlFileManager.prototype.getLoaderLibraries = async function () {
  const manager = this as unknown as LegacyFileManager;
  const names = new Set<string>();
  if (isLegacy(manager.config.minecraft.version) && manager.config.minecraft.loader?.loader === 'fabric') {
    const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'osx' : process.platform === 'linux' ? 'linux' : '';
    for (const library of manager.loaderManifest?.libraries ?? []) {
      if (!library.name.startsWith('org.lwjgl.lwjgl:lwjgl-platform:') || !library.natives) continue;
      const classifier = library.natives[os]?.replace('${arch}', process.arch === 'ia32' ? '32' : '64');
      if (!classifier) throw new Error(`Legacy Fabric does not provide natives for ${process.platform}.`);
      const [, artifact, version] = library.name.split(':');
      names.add(`${artifact}-${version}-${classifier}.jar`);
      library.name = `${library.name}:${classifier}`;
    }
  }
  const result = await getLoaderLibraries.call(this);
  const natives = result.libraries.filter((file) => names.has(file.name));
  for (const file of natives) file.type = 'NATIVE';
  if (natives.length) nativeFiles.set(this, natives);
  return result;
};

const extractNatives = EmlFileManager.prototype.extractNatives;
EmlFileManager.prototype.extractNatives = async function (libraries) {
  const natives = nativeFiles.get(this);
  if (!natives) return extractNatives.call(this, libraries);
  nativeFiles.delete(this);
  return extractNatives.call(this, [
    ...libraries.filter((file) => !(file.type === 'NATIVE' && file.name.startsWith('lwjgl-platform-'))),
    ...natives,
  ]);
};