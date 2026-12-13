// After Minecraft crashes: reads the crash report, the game log and the Java crash file, and says in plain words what
// went wrong and, when it can tell, which mod did it, so the player can switch that mod off with one click.
import { open as openZip, readAllEntries } from '@xmcl/unzip';
import { open, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

export type CrashMod = { file: string; title: string };
export type CrashDiagnosis = {
  /** Short and plain, for the dialog title. */
  title: string;
  /** What happened and what to do, a few sentences. */
  text: string;
  /** The mod that most likely caused it, if it could be told. */
  mod?: CrashMod;
  /** Lines from the report that show it, for players who want to look. */
  evidence: string[];
  reportPath?: string;
};
export type InstalledMod = { file: string; title: string; ids: string[]; path: string; enabled: boolean; builtIn: boolean };

/** The end of a file, at most this many bytes: crash reports and logs can be huge. */
async function tail(path: string, bytes: number) {
  const handle = await open(path, 'r');
  try {
    const { size } = await handle.stat();
    const length = Math.min(size, bytes);
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, size - length);
    return buffer.toString('utf8');
  } finally {
    await handle.close();
  }
}

/** The newest file in a folder that matches and was written after the game started. */
async function newest(folder: string, pattern: RegExp, since: number) {
  let best: { path: string; time: number } | undefined;
  for (const name of await readdir(folder).catch(() => [] as string[])) {
    if (!pattern.test(name)) continue;
    const info = await stat(join(folder, name)).catch(() => undefined);
    if (info && info.mtimeMs >= since - 5000 && (!best || info.mtimeMs > best.time)) best = { path: join(folder, name), time: info.mtimeMs };
  }
  return best?.path;
}

/** Packages of the game, Java and the loaders: a crash passing through them says nothing about a mod. */
const commonPackages = /^(?:java|javax|jdk|sun|com\.sun|net\.minecraft|com\.mojang|org\.spongepowered|org\.lwjgl|net\.fabricmc|net\.minecraftforge|net\.neoforged|cpw\.mods|org\.objectweb|io\.netty|com\.google|org\.apache|it\.unimi|org\.slf4j|kotlin|scala|com\.llamalad7|org\.quiltmc|dev\.icecore|oshi|ca\.weblite|joptsimple|com\.electronwill|org\.openjdk|net\.jodah|org\.jline|cpw)\./;

/** The classes in the stack traces, most telling first: the frames of the deepest "Caused by" come before the rest. */
function stackClasses(text: string) {
  const blocks = text.split(/\n(?=Caused by: )/);
  const ordered = [...blocks.slice(1).reverse(), blocks[0]];
  const classes: string[] = [];
  for (const block of ordered) {
    for (const match of block.matchAll(/^\s+at (?:[\w$.]+\/)*([\w$]+(?:\.[\w$]+)+)\.[\w$<>]+\(/gm)) {
      const name = match[1].replace(/\$.*$/, '');
      if (!commonPackages.test(name) && !classes.includes(name)) classes.push(name);
      if (classes.length >= 12) return classes;
    }
  }
  return classes;
}

/** Which jar holds a class; every jar is opened at most once. */
async function ownerOfClasses(classes: string[], mods: InstalledMod[]) {
  const wanted = new Set(classes.map((name) => `${name.replace(/\./g, '/')}.class`));
  const found = new Map<string, InstalledMod>();
  // Jars whose name shares a word with the packages are opened first; with hundreds of mods this saves most of the time.
  const words = new Set(classes.flatMap((name) => name.toLowerCase().split('.').slice(0, -1)).filter((word) => word.length >= 4 && !['common', 'client', 'mixin', 'mixins', 'core', 'impl', 'util', 'utils', 'world', 'entity', 'render'].includes(word)));
  const looksLike = (mod: InstalledMod) => [...words].some((word) => mod.file.toLowerCase().replace(/[^a-z0-9]/g, '').includes(word));
  const queue = mods.filter((mod) => mod.enabled).sort((left, right) => Number(looksLike(right)) - Number(looksLike(left)));
  const first = classes[0] ? `${classes[0].replace(/\./g, '/')}.class` : '';
  let next = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    // Stops once the most telling class is found; the others only matter when it is not in any jar.
    while (next < queue.length && !found.has(first)) {
      const mod = queue[next++];
      let zip: Awaited<ReturnType<typeof openZip>> | undefined;
      try {
        zip = await openZip(mod.path, { lazyEntries: true, autoClose: false });
        for (const entry of await readAllEntries(zip)) if (wanted.has(entry.fileName) && !found.has(entry.fileName)) found.set(entry.fileName, mod);
      } catch {
        // A jar that cannot be read is skipped.
      } finally {
        zip?.close();
      }
    }
  }));
  for (const name of classes) {
    const mod = found.get(`${name.replace(/\./g, '/')}.class`);
    if (mod) return { mod, name };
  }
  return undefined;
}

const byId = (mods: InstalledMod[], id: string) => mods.find((mod) => mod.enabled && mod.ids.includes(id));

function blamed(mod: InstalledMod, why: string, evidence: string[], reportPath?: string): CrashDiagnosis {
  if (mod.builtIn) {
    return {
      title: 'Minecraft crashed',
      text: `${why} It was in a part ICECORE adds by itself. If it happens again, send the crash report to the ICECORE team.`,
      evidence, ...(reportPath ? { reportPath } : {}),
    };
  }
  return {
    title: `${mod.title} crashed Minecraft`,
    text: `${why} Switch ${mod.title} off and play again; if the game then starts, update ${mod.title} or look for another version of it.`,
    mod: { file: mod.file, title: mod.title },
    evidence, ...(reportPath ? { reportPath } : {}),
  };
}

export async function diagnoseCrash(instanceFolder: string, startedAt: number, mods: InstalledMod[], memoryGb: number): Promise<CrashDiagnosis | undefined> {
  const reportPath = await newest(join(instanceFolder, 'crash-reports'), /^crash-.*\.txt$/i, startedAt);
  const nativePath = await newest(instanceFolder, /^hs_err_pid\d+\.log$/i, startedAt);
  const report = reportPath ? await tail(reportPath, 1024 * 1024).catch(() => '') : '';
  const log = await tail(join(instanceFolder, 'logs', 'latest.log'), 512 * 1024).catch(() => '');
  const native = nativePath ? await tail(nativePath, 256 * 1024).catch(() => '') : '';
  const everything = `${report}\n${log}`;
  const line = (pattern: RegExp, text = everything) => text.split(/\r?\n/).filter((entry) => pattern.test(entry)).slice(0, 6).map((entry) => entry.trim().slice(0, 300));

  if (/java\.lang\.OutOfMemoryError/.test(everything) || /Out of Memory Error|insufficient memory for the Java Runtime/i.test(native)) {
    return {
      title: 'Minecraft ran out of memory',
      text: `The game needed more than the ${memoryGb} GB it may use. Set Memory higher in Settings (for big modpacks 8 to 12 GB), or remove a few heavy mods.`,
      evidence: line(/OutOfMemoryError/), ...(reportPath ? { reportPath } : {}),
    };
  }

  // The loaders list missing or wrong mods themselves; their lines are the clearest explanation there is.
  const loaderLines = [
    ...line(/requires (?:any )?version .* of|which is missing|is incompatible with|Incompatible mods found|Mod ID: '.*', Requested by|Missing or unsupported mandatory dependencies|needs .* which is not installed/i),
  ];
  if (loaderLines.length) {
    const missing = /(?:of|mod) '?([a-z0-9_-]{2,64})'?,? which is missing/i.exec(loaderLines.join('\n'))?.[1] ?? /Mod ID: '([^']+)'/.exec(loaderLines.join('\n'))?.[1];
    return {
      title: 'Some mods do not fit together',
      text: missing
        ? `A mod needs "${missing}", which is not installed or is the wrong version. Open the instance's Mods page: the launcher can download what is missing.`
        : 'The mod loader found mods that need other mods, or versions that do not fit. The lines below say which; update or remove those mods.',
      evidence: loaderLines, ...(reportPath ? { reportPath } : {}),
    };
  }

  // Forge and NeoForge write the mods they suspect into the report.
  const suspected = /Suspected Mods?:\s*([^\n]+(?:\n\t[^\n]+)*)/i.exec(report)?.[1] ?? '';
  for (const match of suspected.matchAll(/\(([a-z0-9_.-]{2,64})\)/gi)) {
    const mod = byId(mods, match[1]);
    if (mod) return blamed(mod, `The crash report names ${mod.title} as the cause.`, line(/Suspected Mods?|^Description:/i, report), reportPath);
  }

  // A mixin that failed to apply names its mod.
  const mixin = /Mixin.*?from mod ([a-z0-9_.-]{2,64})/i.exec(everything)?.[1] ?? /mixins? .*?\(([a-z0-9_.-]{2,64})\.mixins\.json/i.exec(everything)?.[1];
  if (mixin) {
    const mod = byId(mods, mixin);
    if (mod) return blamed(mod, `${mod.title} tried to change a part of the game that is not there in this version.`, line(/from mod|mixins\.json/i), reportPath);
  }

  // Otherwise the stack trace: the first frame that belongs to a mod.
  const classes = stackClasses(report || log);
  if (classes.length) {
    const owner = await ownerOfClasses(classes, mods);
    if (owner) return blamed(owner.mod, `The error happened inside ${owner.mod.title} (${owner.name}).`, line(/^Description:|Exception|Error:/i, report || log), reportPath);
  }

  if (native) {
    const driver = /atio6axx|atig6pxx|atiumd|amdxx/i.test(native) ? 'AMD' : /nvoglv|nvwgf|nvd3dum/i.test(native) ? 'NVIDIA' : /ig\d+icd|igxelpicd|igvk/i.test(native) ? 'Intel' : '';
    return {
      title: driver ? `The ${driver} graphics driver crashed` : 'Java crashed',
      text: driver
        ? `The crash happened inside the ${driver} graphics driver, not in Minecraft. Update your graphics driver from ${driver}'s website; if you use shaders, try without them.`
        : 'Java itself stopped. This is usually a graphics driver or a broken Java runtime. Update your graphics driver, and in Settings leave Java on Automatic.',
      evidence: line(/^# Problematic frame:|^# C\s+\[|EXCEPTION_/, native), reportPath: nativePath,
    };
  }

  if (!report) return undefined;
  const description = /^Description: (.*)$/m.exec(report)?.[1]?.trim();
  return {
    title: 'Minecraft crashed',
    text: `${description ? `The game says: "${description}". ` : ''}The launcher could not tell which mod caused it. If you added mods recently, switch the newest ones off and try again.`,
    evidence: line(/^Description:|Exception|Error:/i, report), reportPath,
  };
}
