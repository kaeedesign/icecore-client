// Java doctor: finds every Java on the computer that Minecraft could use, checks the one the launcher is set to, and
// says in plain words what is wrong (too old, 32-bit, missing, broken) and what to do about it.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { hostingHelpers } from './game';
import { MojangAPI } from './mojang-api';
import { getSettings, updateSettings } from './state';

export type JavaFound = { path: string; major?: number; version?: string; bits?: 32 | 64; vendor?: string; source: 'launcher' | 'custom' | 'system'; works: boolean };
export type JavaProblem = { level: 'ok' | 'warn' | 'bad'; title: string; text: string; fix?: 'automatic' | 'repair' };
export type JavaReport = { needed: number; version: string; using: string; javas: JavaFound[]; problems: JavaProblem[] };

const exe = process.platform === 'win32' ? 'java.exe' : 'java';

/** Runs "java -version" and reads what it says (Java prints it on stderr). */
function probe(path: string, source: JavaFound['source']): Promise<JavaFound> {
  return new Promise((done) => {
    execFile(path, ['-version'], { timeout: 8000, windowsHide: true }, (error, stdout, stderr) => {
      const text = `${stderr}\n${stdout}`;
      const quoted = /version "([^"]+)"/.exec(text)?.[1];
      if (!quoted) { done({ path, source, works: false }); return; }
      const major = quoted.startsWith('1.') ? Number(quoted.split('.')[1]) : Number(quoted.split(/[.+-]/)[0]);
      const bits = /64-Bit/i.test(text) ? 64 : 32;
      const vendor = /Temurin|Adoptium/i.test(text) ? 'Eclipse Temurin' : /Zulu/i.test(text) ? 'Azul Zulu' : /Microsoft/i.test(text) ? 'Microsoft' : /GraalVM/i.test(text) ? 'GraalVM' : /OpenJDK/i.test(text) ? 'OpenJDK' : /HotSpot/i.test(text) ? 'Oracle' : undefined;
      done({ path, source, major: Number.isFinite(major) ? major : undefined, version: quoted, bits, vendor, works: !error || Boolean(quoted) });
    });
  });
}

async function childJavas(folder: string) {
  const names = await readdir(folder).catch(() => [] as string[]);
  return names.map((name) => join(folder, name, 'bin', exe)).filter((path) => existsSync(path));
}

/** Java versions Minecraft needs: from Mojang's version file, or a safe guess from the version number. */
async function neededJava(version: string) {
  const meta = await MojangAPI.getVersionMetadata(version).catch(() => undefined) as { javaVersion?: { majorVersion?: number } } | undefined;
  if (meta?.javaVersion?.majorVersion) return meta.javaVersion.majorVersion;
  const minor = Number(version.split('.')[1]);
  return version.split('.')[0] !== '1' ? 21 : minor >= 21 ? 21 : minor >= 18 ? 17 : minor === 17 ? 16 : 8;
}

export async function javaReport(): Promise<JavaReport> {
  const settings = getSettings();
  const needed = await neededJava(settings.version);
  const runtime = join(hostingHelpers.emlRoot(), 'runtime');
  const managed = await childJavas(runtime);
  const system = new Set<string>();
  if (process.env.JAVA_HOME) system.add(join(process.env.JAVA_HOME, 'bin', exe));
  if (process.platform === 'win32') {
    for (const base of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean) as string[]) {
      for (const vendor of ['Java', 'Eclipse Adoptium', 'Zulu', 'Microsoft', 'Amazon Corretto', 'BellSoft']) {
        for (const path of await childJavas(join(base, vendor))) system.add(path);
      }
    }
  }
  const custom = settings.javaPath.trim();
  const paths: Array<[string, JavaFound['source']]> = [
    ...managed.map((path) => [path, 'launcher'] as [string, JavaFound['source']]),
    ...(custom ? [[custom, 'custom'] as [string, JavaFound['source']]] : []),
    ...[...system].filter((path) => existsSync(path) && path !== custom && !managed.includes(path)).map((path) => [path, 'system'] as [string, JavaFound['source']]),
  ];
  const javas = await Promise.all(paths.slice(0, 16).map(([path, source]) => probe(path, source)));
  // Launcher runtimes whose folder is there but whose java.exe is gone or does not start.
  const runtimeFolders = await readdir(runtime).catch(() => [] as string[]);
  const broken = runtimeFolders.filter((name) => /^jre-\d+$/.test(name) && !existsSync(join(runtime, name, 'bin', exe)));
  const problems: JavaProblem[] = [];
  if (custom) {
    const chosen = javas.find((java) => java.source === 'custom');
    if (!existsSync(custom)) problems.push({ level: 'bad', title: 'The Java you picked is gone', text: `${custom} does not exist anymore. Switch to Automatic and the launcher brings the right Java itself.`, fix: 'automatic' });
    else if (!chosen?.works) problems.push({ level: 'bad', title: 'The Java you picked does not start', text: 'It may be broken or blocked by an antivirus. Switch to Automatic to use the launcher\'s own Java.', fix: 'automatic' });
    else if (chosen.major && chosen.major < needed) problems.push({ level: 'bad', title: `Java ${chosen.major} is too old for Minecraft ${settings.version}`, text: `This version needs Java ${needed} or newer. Switch to Automatic and the launcher downloads it.`, fix: 'automatic' });
    else if (chosen.bits === 32) problems.push({ level: 'warn', title: 'This Java is 32-bit', text: '32-bit Java can only use about 1.5 GB of memory, so bigger modpacks crash. Switch to Automatic for a 64-bit Java.', fix: 'automatic' });
    else if (chosen.major && needed <= 8 && chosen.major > 8) problems.push({ level: 'warn', title: `Old Minecraft prefers Java 8`, text: `Minecraft ${settings.version} and its mods were made for Java 8; Java ${chosen.major} can break some of them. Automatic picks Java 8.`, fix: 'automatic' });
    else problems.push({ level: 'ok', title: 'Your Java is fine', text: `Java ${chosen.version} works with Minecraft ${settings.version}.` });
  } else {
    problems.push({ level: 'ok', title: 'Java is on Automatic', text: `The launcher brings Java ${needed} for Minecraft ${settings.version} itself. That is the best setting.` });
  }
  if (broken.length) problems.push({ level: 'warn', title: 'A downloaded Java is damaged', text: `${broken.join(', ')} is missing files (often an antivirus removed them). Repair deletes it, and it is downloaded again on the next Play.`, fix: 'repair' });
  const brokenManaged = javas.filter((java) => java.source === 'launcher' && !java.works);
  if (brokenManaged.length && !broken.length) problems.push({ level: 'warn', title: 'A downloaded Java does not start', text: 'Repair deletes it, and the launcher downloads a fresh copy on the next Play.', fix: 'repair' });
  return { needed, version: settings.version, using: custom || 'Automatic', javas, problems };
}

/** The fixes the report offers. */
export async function javaFix(fix: JavaProblem['fix']) {
  if (fix === 'automatic') await updateSettings({ javaPath: '' });
  if (fix === 'repair') {
    const runtime = join(hostingHelpers.emlRoot(), 'runtime');
    for (const name of await readdir(runtime).catch(() => [] as string[])) {
      if (!/^jre-\d+$/.test(name)) continue;
      const java = join(runtime, name, 'bin', exe);
      const works = existsSync(java) && (await probe(java, 'launcher')).works;
      if (!works) await rm(join(runtime, name), { recursive: true, force: true });
    }
  }
  return javaReport();
}
