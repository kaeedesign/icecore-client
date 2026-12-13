// The launcher's own data folder in %APPDATA%. It used to be called "minecraft-launcher"; it is "IceCore Client" now (the app itself is written ICECORE Client; the folder keeps its name).
// On the first start after the rename the old folder is moved over once, and every path written down inside it
// (saved settings, backups, folder links) is pointed at the new place. If the move can't happen (a file is in use, for
// example while a game still runs from it), the launcher simply keeps using the old folder and tries again next time.
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, renameSync, rmdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OLD_NAME = 'minecraft-launcher';
const NEW_NAME = 'IceCore Client';

/** Picks the data folder, moving the old one over first when needed. Call before anything uses userData. */
export function launcherDataFolder(appData: string) {
  const oldPath = join(appData, OLD_NAME);
  const newPath = join(appData, NEW_NAME);
  if (existsSync(newPath) || !existsSync(oldPath)) return newPath;
  try {
    renameSync(oldPath, newPath);
  } catch (error) {
    console.warn('Could not rename the data folder yet:', error);
    return oldPath;
  }
  try {
    repointLinks([join(appData, '.icecore'), ...linksIn(join(newPath, 'game'))], oldPath, newPath);
    const files = [
      ...filesIn(newPath).filter((file) => file.includes('.json')),
      ...filesIn(join(appData, 'ICECORE', 'backups')).filter((file) => file.endsWith('.json')),
    ];
    for (const file of files) rewritePaths(file, oldPath, newPath);
  } catch (error) {
    console.warn('Moved the data folder, but some paths were not updated:', error);
  }
  return newPath;
}

function filesIn(folder: string) {
  try {
    return readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(folder, entry.name));
  } catch {
    return [];
  }
}

function linksIn(folder: string) {
  try {
    return readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isSymbolicLink()).map((entry) => join(folder, entry.name));
  } catch {
    return [];
  }
}

const startsWithPath = (path: string, folder: string) => path.toLowerCase() === folder.toLowerCase()
  || path.toLowerCase().startsWith(`${folder.toLowerCase()}\\`) || path.toLowerCase().startsWith(`${folder.toLowerCase()}/`);

/** A folder link (junction) that points into the old folder is made again, pointing at the same place in the new one. */
function repointLinks(links: string[], oldPath: string, newPath: string) {
  for (const link of links) {
    try {
      if (!lstatSync(link).isSymbolicLink()) continue;
      const target = readlinkSync(link).replace(/^\\\\\?\\/, '');
      if (!startsWithPath(target, oldPath)) continue;
      const moved = newPath + target.slice(oldPath.length);
      rmdirSync(link);
      symlinkSync(moved, link, 'junction');
    } catch (error) {
      console.warn(`Could not update the link ${link}:`, error);
    }
  }
}

/** Paths are stored in JSON, where each backslash is written twice; both spellings are replaced. */
function rewritePaths(file: string, oldPath: string, newPath: string) {
  const text = readFileSync(file, 'utf8');
  const pairs: [string, string][] = [
    [oldPath.replaceAll('\\', '\\\\'), newPath.replaceAll('\\', '\\\\')],
    [oldPath.replaceAll('\\', '/'), newPath.replaceAll('\\', '/')],
    [oldPath, newPath],
  ];
  let changed = text;
  for (const [from, to] of pairs) changed = replaceIgnoringCase(changed, from, to);
  if (changed !== text) writeFileSync(file, changed);
}

function replaceIgnoringCase(text: string, from: string, to: string) {
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(escaped, 'gi'), () => to);
}
