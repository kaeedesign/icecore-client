export const MOJANG_MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';

export interface MinecraftVersion {
  id: string;
  type: 'release' | 'snapshot' | string;
  url: string;
  time: string;
  releaseTime: string;
}

export interface MinecraftManifest {
  latest: {
    release: string;
    snapshot: string;
  };
  versions: MinecraftVersion[];
}

export class MojangAPI {
  static async getManifest(): Promise<MinecraftManifest> {
    const response = await fetch(MOJANG_MANIFEST_URL, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Mojang API error: ${response.status}`);
    return await response.json() as MinecraftManifest;
  }

  static async getLatestRelease(): Promise<string> {
    return (await this.getManifest()).latest.release;
  }

  static async getLatestSnapshot(): Promise<string> {
    return (await this.getManifest()).latest.snapshot;
  }

  static async getVersions(): Promise<MinecraftVersion[]> {
    return (await this.getManifest()).versions;
  }

  static async getVersionMetadata(versionId: string): Promise<unknown> {
    const manifest = await this.getManifest();
    const version = manifest.versions.find((item) => item.id === versionId);
    if (!version) throw new Error(`Minecraft version ${versionId} not found`);

    const response = await fetch(version.url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Version metadata error: ${response.status}`);
    return await response.json() as unknown;
  }
}