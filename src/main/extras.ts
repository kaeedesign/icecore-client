// Small helpers that no other launcher has:
// - Shader doctor: finds why shaders do not start in an instance and fixes most causes in one click.
// - Space cleaner: finds files the game leaves behind (old logs, crash dumps, mixin output) and removes them.
// - Wallpaper: puts a screenshot on the Windows desktop.
import { execFile } from 'node:child_process';
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

// ---- Shader doctor

export type ShaderFix = { kind: 'install'; project: string; label: string } | { kind: 'fancy' } | { kind: 'enable'; pack: string };
export type ShaderCheck = { level: 'ok' | 'warn' | 'bad'; text: string; fix?: ShaderFix };
export type ShaderReport = { checks: ShaderCheck[]; packs: string[]; active?: string; enabled: boolean; errors: string[] };

const has = (files: string[], pattern: RegExp) => files.find((name) => pattern.test(name));

async function readText(path: string) {
  return readFile(path, 'utf8').catch(() => '');
}

const propertiesOf = (text: string) => new Map(text.split(/\r?\n/).filter((line) => line && !line.startsWith('#') && line.includes('=')).map((line) => [line.slice(0, line.indexOf('=')).trim(), line.slice(line.indexOf('=') + 1).trim().replace(/\\(.)/g, (_match, char: string) => char)] as const));

/** The lines of the last game log about shaders going wrong; never lines that could hold sign-in data. */
async function shaderErrors(folder: string) {
  const text = await readText(join(folder, 'logs', 'latest.log'));
  const lines = text.split(/\r?\n/).slice(-20000);
  const found = lines.filter((line) => /token|session|auth/i.test(line) === false
    && (/(iris|oculus).*(error|fail|exception|could not|unable)/i.test(line) || /(failed to (compile|link|load)|compile error|shader.*(error|exception))/i.test(line)));
  return found.slice(-6).map((line) => line.replace(/^\[[^\]]*\]\s*/, '').slice(0, 300));
}

export async function shaderReport(folder: string, version: string, loader: 'fabric' | 'forge' | 'neoforge', boostIds: Set<string>): Promise<ShaderReport> {
  const files = (await readdir(join(folder, 'mods')).catch(() => [] as string[])).filter((name) => name.toLowerCase().endsWith('.jar'));
  const packs = (await readdir(join(folder, 'shaderpacks'), { withFileTypes: true }).catch(() => []))
    .filter((entry) => entry.isDirectory() || entry.name.toLowerCase().endsWith('.zip')).map((entry) => entry.name);
  const checks: ShaderCheck[] = [];
  const old = /^1\.([0-9]|1[0-5])(\.|$)/.test(version);
  const iris = has(files, /^(iris|neoculus|oculus)[-_+]/i);
  const usesOculus = Boolean(has(files, /^(neoculus|oculus)[-_+]/i));
  const optifine = has(files, /optifine|optifabric/i);

  if (old) {
    checks.push({ level: 'bad', text: `Minecraft ${version} is too old for Iris and Oculus. Shaders there need OptiFine, which cannot be downloaded automatically. A 1.20 or 1.21 instance runs shaders much better.` });
  } else if (!iris) {
    const project = loader === 'fabric' ? 'iris' : 'oculus';
    checks.push({ level: 'bad', text: `No shader mod is installed. Shader packs need ${loader === 'fabric' ? 'Iris' : 'Oculus'} to run.`, fix: { kind: 'install', project, label: `Install ${loader === 'fabric' ? 'Iris' : 'Oculus'}` } });
  } else {
    checks.push({ level: 'ok', text: `Shader mod installed: ${iris}` });
  }
  if (optifine && iris) checks.push({ level: 'bad', text: `OptiFine (${optifine}) and ${usesOculus ? 'Oculus' : 'Iris'} cannot run together. Switch one of them off in Mods.` });

  // Iris on Fabric runs on Sodium; Oculus on Forge on Embeddium. The launcher's own speed-up mods count too.
  if (iris && !old) {
    const renderer = usesOculus ? 'embeddium' : 'sodium';
    const name = usesOculus ? 'Embeddium' : 'Sodium';
    const present = has(files, usesOculus ? /^(embeddium|rubidium)[-_+]/i : /^sodium[-_+]/i) || boostIds.has(renderer);
    if (!present) checks.push({ level: 'warn', text: `${name} is not installed. ${usesOculus ? 'Oculus' : 'Iris'} needs it.`, fix: { kind: 'install', project: renderer, label: `Install ${name}` } });
  }

  const options = await readText(join(folder, 'options.txt'));
  if (/^graphicsMode:(2|"?fabulous"?)\s*$/m.test(options) || /^fabulous:true/m.test(options)) {
    checks.push({ level: 'bad', text: 'Graphics are set to Fabulous. Shaders do not run with Fabulous graphics.', fix: { kind: 'fancy' } });
  }

  if (!packs.length) {
    checks.push({ level: 'warn', text: 'No shader packs in this instance yet. Download one in Browse → Shaders, or drop a .zip here.' });
  }

  const config = propertiesOf(await readText(join(folder, 'config', usesOculus ? 'oculus.properties' : 'iris.properties')));
  const active = config.get('shaderPack');
  const enabled = config.get('enableShaders') !== 'false' && Boolean(active);
  if (iris && packs.length) {
    if (!active) checks.push({ level: 'warn', text: 'No shader pack is chosen yet.', fix: { kind: 'enable', pack: packs[0] } });
    else if (!packs.includes(active)) checks.push({ level: 'bad', text: `The chosen pack "${active}" is no longer in the shaderpacks folder.`, fix: { kind: 'enable', pack: packs[0] } });
    else if (config.get('enableShaders') === 'false') checks.push({ level: 'warn', text: `Shaders are switched off in the game (pack: ${active}).`, fix: { kind: 'enable', pack: active } });
    else checks.push({ level: 'ok', text: `Active pack: ${active}` });
  }

  const errors = await shaderErrors(folder);
  // The shader mod could not build this pack (it says so and turns shaders off): another pack usually works.
  const log = errors.length ? await readText(join(folder, 'logs', 'latest.log')) : '';
  const lastPack = [...log.matchAll(/Using shaderpack: (.+?)\s*$/gm)].pop()?.[1];
  const failedPack = lastPack && log.lastIndexOf('Failed to create shader rendering pipeline') > log.lastIndexOf(`Using shaderpack: ${lastPack}`) ? lastPack : undefined;
  const other = packs.find((pack) => pack !== failedPack);
  if (failedPack) {
    checks.push({ level: 'bad', text: `"${failedPack.replace(/\.zip$/i, '')}" does not load with ${usesOculus ? 'Oculus' : 'Iris'}: the game turned shaders off. Use another pack${usesOculus ? ', or a version of this pack made for Oculus' : ''}.`, ...(other ? { fix: { kind: 'enable' as const, pack: other } } : {}) });
  } else if (errors.length) checks.push({ level: 'bad', text: 'The last game log shows shader errors. The pack may not support this Minecraft or GPU; try another pack or a newer version of it.' });
  return { checks, packs, ...(active ? { active } : {}), enabled, errors };
}

/** Writes the shader mod's settings so the game starts with this pack on. Other settings stay as they are. */
export async function enableShaderPack(folder: string, pack: string) {
  const packs = await readdir(join(folder, 'shaderpacks')).catch(() => [] as string[]);
  if (!packs.includes(pack)) throw new Error('That shader pack is not in this instance.');
  const files = await readdir(join(folder, 'mods')).catch(() => [] as string[]);
  const name = has(files, /^(neoculus|oculus)[-_+].*\.jar$/i) ? 'oculus.properties' : 'iris.properties';
  const path = join(folder, 'config', name);
  const lines = (await readText(path)).split(/\r?\n/).filter((line) => line && !/^(enableShaders|shaderPack)\s*=/.test(line));
  // Properties files escape ':' '=' and '\'.
  const escaped = pack.replace(/\\/g, '\\\\').replace(/([:=])/g, '\\$1');
  await mkdir(join(folder, 'config'), { recursive: true });
  await writeFile(path, [...lines, 'enableShaders=true', `shaderPack=${escaped}`, ''].join('\n'));
}

export async function useFancyGraphics(folder: string) {
  const path = join(folder, 'options.txt');
  const text = await readText(path);
  if (!text) return;
  await writeFile(path, text.replace(/^graphicsMode:.*$/m, 'graphicsMode:1').replace(/^fabulous:true$/m, 'fabulous:false'));
}

// ---- Space cleaner

export type SpaceGroup = { id: 'logs' | 'crashes' | 'dumps' | 'mixin'; label: string; detail: string; bytes: number; files: number };

const DAY = 24 * 60 * 60 * 1000;

async function walkFiles(folder: string, depth: number, out: Array<{ path: string; size: number; time: number }>) {
  for (const entry of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
    const path = join(folder, entry.name);
    if (entry.isDirectory() && depth > 0) await walkFiles(path, depth - 1, out);
    else if (entry.isFile()) {
      const info = await stat(path).catch(() => undefined);
      if (info) out.push({ path, size: info.size, time: info.mtimeMs });
    }
  }
}

/** The files each group would remove. Folders are the game root and every instance folder in it. Saves, mods, configs and screenshots are never touched. */
async function spaceFiles(roots: string[]) {
  const groups: Record<SpaceGroup['id'], Array<{ path: string; size: number }>> = { logs: [], crashes: [], dumps: [], mixin: [] };
  const now = Date.now();
  for (const root of roots) {
    const logs: Array<{ path: string; size: number; time: number }> = [];
    await walkFiles(join(root, 'logs'), 0, logs);
    groups.logs.push(...logs.filter((file) => /\.log\.gz$/i.test(file.path) || (/\d{4}-\d{2}-\d{2}.*\.log$/i.test(file.path) && now - file.time > 7 * DAY)));
    const crashes: Array<{ path: string; size: number; time: number }> = [];
    await walkFiles(join(root, 'crash-reports'), 0, crashes);
    groups.crashes.push(...crashes.filter((file) => now - file.time > 7 * DAY));
    const top: Array<{ path: string; size: number; time: number }> = [];
    await walkFiles(root, 0, top);
    groups.dumps.push(...top.filter((file) => /(^|[\\/])(hs_err_pid\d+\.log|java_pid\d+\.hprof|.*\.heapdump)$/i.test(file.path) && now - file.time > DAY));
    const mixin: Array<{ path: string; size: number; time: number }> = [];
    await walkFiles(join(root, '.mixin.out'), 6, mixin);
    groups.mixin.push(...mixin);
  }
  return groups;
}

const labels: Record<SpaceGroup['id'], [string, string]> = {
  logs: ['Old game logs', 'Packed logs of past sessions. The newest log always stays.'],
  crashes: ['Old crash reports', 'Crash reports older than a week.'],
  dumps: ['Java crash dumps', 'Memory dumps Java writes when it crashes. These can be gigabytes.'],
  mixin: ['Mixin debug output', 'Class files some mods write for debugging. The game does not need them.'],
};

export async function scanSpace(roots: string[]): Promise<SpaceGroup[]> {
  const groups = await spaceFiles(roots);
  return (Object.keys(groups) as SpaceGroup['id'][]).map((id) => ({ id, label: labels[id][0], detail: labels[id][1], bytes: groups[id].reduce((sum, file) => sum + file.size, 0), files: groups[id].length }));
}

export async function cleanSpace(roots: string[], ids: unknown) {
  const wanted = new Set((Array.isArray(ids) ? ids : []).filter((id): id is SpaceGroup['id'] => typeof id === 'string' && id in labels));
  const groups = await spaceFiles(roots);
  let freed = 0;
  for (const id of wanted) {
    for (const file of groups[id]) {
      try {
        await rm(file.path, { force: true });
        freed += file.size;
      } catch {
        // A file still in use stays; the rest is removed.
      }
    }
  }
  return freed;
}

// ---- Wallpaper

/** Copies the screenshot next to the launcher's data (the original may be deleted later) and makes it the desktop picture. */
export async function setWallpaper(screenshot: string, dataFolder: string) {
  if (process.platform !== 'win32') throw new Error('Setting the wallpaper works on Windows only.');
  await mkdir(dataFolder, { recursive: true });
  const target = join(dataFolder, `wallpaper${extname(screenshot).toLowerCase() || '.png'}`);
  await copyFile(screenshot, target);
  const script = `Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public static class IcecoreWall { [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern bool SystemParametersInfo(int a, int b, string c, int d); }'; if (-not [IcecoreWall]::SystemParametersInfo(20, 0, $env:ICECORE_WALLPAPER, 3)) { exit 1 }`;
  await new Promise<void>((done, fail) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env: { ...process.env, ICECORE_WALLPAPER: target }, windowsHide: true, timeout: 30000 }, (error) => (error ? fail(new Error('Windows did not accept the wallpaper.')) : done()));
  });
}
