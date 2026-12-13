// Shader doctor, the session recap and the space cleaner (see src/main/extras.ts).
import { Camera, Gauge, CircleCheck, CircleX, Clock, Globe, HardDrive, TriangleAlert, WandSparkles, createElement } from 'lucide';
import type { IconNode } from 'lucide';
import type { SessionRecap, ShaderReport, SpaceGroup } from '../shared/types';

export type Place = { version: string; loader: 'fabric' | 'forge' | 'neoforge'; instanceId: string };

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export const icon = (node: IconNode, size = 18) => {
  const svg = createElement(node);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.classList.add('ui-icon');
  return svg;
};

export const errorText = (error: unknown) => String(error instanceof Error ? error.message : error).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

const sizeText = (bytes: number) => (bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : bytes >= 1024 ** 2 ? `${Math.round(bytes / 1024 ** 2)} MB` : `${Math.max(bytes ? 1 : 0, Math.round(bytes / 1024))} KB`);

// ---- Shader doctor

type DoctorTools = {
  toast(message: string): void;
  installMod(project: string): Promise<void>;
  reload(): Promise<void>;
  stillShowing(): boolean;
};

/** A box above the shader packs: what stops shaders here, and a button for each fix. */
export async function showShaderDoctor(content: HTMLElement, place: Place, tools: DoctorTools) {
  let report: ShaderReport;
  try {
    report = await window.launcher.shaderDoctor(place);
  } catch {
    return;
  }
  if (!content.isConnected || !tools.stillShowing()) return;
  const problems = report.checks.filter((check) => check.level !== 'ok');
  const box = el('section', `shader-doctor${problems.length ? '' : ' healthy'}`);
  const head = el('div', 'shader-doctor-head');
  const title = el('div');
  title.append(el('strong', '', 'Shader doctor'), el('small', '', problems.length ? `${problems.length} thing${problems.length === 1 ? '' : 's'} to fix before shaders can run` : 'Everything is ready for shaders'));
  head.append(icon(WandSparkles, 20), title);
  box.append(head);
  const list = el('ul', 'shader-checks');
  for (const check of report.checks) {
    const row = el('li', `shader-check ${check.level}`);
    row.append(icon(check.level === 'ok' ? CircleCheck : check.level === 'warn' ? TriangleAlert : CircleX, 15), el('span', '', check.text));
    const fix = check.fix;
    if (fix) {
      const button = el('button', 'tiny-action', fix.kind === 'install' ? fix.label : fix.kind === 'fancy' ? 'Use Fancy graphics' : `Turn on ${fix.pack.replace(/\.zip$/i, '')}`);
      button.type = 'button';
      button.addEventListener('click', async () => {
        button.disabled = true;
        button.textContent = 'Fixing…';
        try {
          if (fix.kind === 'install') await tools.installMod(fix.project);
          else await window.launcher.fixShaders(place, fix);
          tools.toast('Fixed. Start the game to see the shaders.');
          await tools.reload();
        } catch (error) {
          tools.toast(errorText(error));
          button.disabled = false;
          button.textContent = 'Try again';
        }
      });
      row.append(button);
    }
    list.append(row);
  }
  box.append(list);
  if (report.errors.length) {
    const details = el('details', 'shader-errors');
    details.append(el('summary', '', 'What the game log says'), el('pre', '', report.errors.join('\n')));
    box.append(details);
  }
  if (report.packs.length > 1 && report.active) {
    const switcher = el('div', 'shader-switch');
    const picker = document.createElement('select');
    picker.className = 'text-input';
    picker.setAttribute('aria-label', 'Shader pack to start with');
    for (const pack of report.packs) picker.append(new Option(pack.replace(/\.zip$/i, ''), pack, pack === report.active, pack === report.active));
    const use = el('button', 'tiny-action', 'Start with this pack');
    use.type = 'button';
    use.addEventListener('click', async () => {
      try {
        await window.launcher.fixShaders(place, { kind: 'enable', pack: picker.value });
        tools.toast(`The game starts with ${picker.value.replace(/\.zip$/i, '')}.`);
        await tools.reload();
      } catch (error) {
        tools.toast(errorText(error));
      }
    });
    switcher.append(el('span', '', 'Pack at start:'), picker, use);
    box.append(switcher);
  }
  content.prepend(box);
}

// ---- Session recap

const played = (ms: number) => {
  const minutes = Math.max(1, Math.round(ms / 60000));
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
};

/** A card in the corner after a normal session: time played, worlds saved by the time machine, screenshots taken. */
export function showRecap(recap: SessionRecap, open: { gallery(): void; worlds(recap: SessionRecap): void; fps(recap: SessionRecap): void }) {
  document.querySelector('.session-recap')?.remove();
  const card = el('aside', 'session-recap');
  card.setAttribute('role', 'status');
  const close = el('button', 'session-recap-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.addEventListener('click', () => card.remove());
  card.append(el('div', 'session-recap-kicker', 'SESSION RECAP'), el('strong', '', `Good game! You played ${played(recap.playedMs)}.`), close);
  const stats = el('div', 'session-recap-stats');
  const stat = (node: IconNode, text: string, action?: () => void) => {
    const item = el(action ? 'button' : 'div', 'session-recap-stat');
    if (item instanceof HTMLButtonElement) {
      item.type = 'button';
      item.addEventListener('click', () => {
        card.remove();
        action?.();
      });
    }
    item.append(icon(node, 16), el('span', '', text));
    stats.append(item);
  };
  stat(Clock, played(recap.playedMs));
  if (recap.fps) stat(Gauge, `${recap.fps} FPS average`, () => open.fps(recap));
  stat(Globe, recap.worlds.length ? `${recap.worlds.length} world${recap.worlds.length === 1 ? '' : 's'} backed up` : 'No worlds changed', recap.worlds.length ? () => open.worlds(recap) : undefined);
  stat(Camera, `${recap.screenshots} screenshot${recap.screenshots === 1 ? '' : 's'}`, recap.screenshots ? () => open.gallery() : undefined);
  card.append(stats);
  document.body.append(card);
  window.setTimeout(() => card.remove(), 20000);
}

// ---- Space cleaner

export async function renderSpaceCleaner(panel: HTMLElement, toast: (message: string) => void) {
  const list = el('div', 'space-list', 'Looking for files you do not need…');
  panel.replaceChildren(el('div', 'panel-title', 'Free up space'), el('p', 'panel-description', 'Minecraft leaves old logs, crash dumps and debug files behind. Worlds, mods, settings and screenshots are never touched.'), list);
  let groups: SpaceGroup[];
  try {
    groups = await window.launcher.scanSpace();
  } catch (error) {
    list.textContent = errorText(error);
    return;
  }
  const found = groups.filter((group) => group.files);
  const total = found.reduce((sum, group) => sum + group.bytes, 0);
  if (!found.length) {
    list.replaceChildren(el('div', 'space-empty', 'All clean: nothing to remove.'));
    return;
  }
  const checks = new Map<SpaceGroup['id'], HTMLInputElement>();
  list.replaceChildren(...found.map((group) => {
    const row = el('label', 'space-row');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = true;
    checks.set(group.id, check);
    const text = el('div', 'space-text');
    text.append(el('b', '', group.label), el('small', '', `${group.detail} ${group.files} file${group.files === 1 ? '' : 's'}.`));
    row.append(check, icon(HardDrive, 16), text, el('span', 'space-size', sizeText(group.bytes)));
    return row;
  }));
  const clean = el('button', 'primary-small', `Free ${sizeText(total)}`);
  clean.type = 'button';
  const update = () => {
    const chosen = found.filter((group) => checks.get(group.id)?.checked);
    clean.textContent = `Free ${sizeText(chosen.reduce((sum, group) => sum + group.bytes, 0))}`;
    clean.disabled = !chosen.length;
  };
  checks.forEach((check) => check.addEventListener('change', update));
  clean.addEventListener('click', async () => {
    clean.disabled = true;
    clean.textContent = 'Cleaning…';
    try {
      const freed = await window.launcher.cleanSpace(found.filter((group) => checks.get(group.id)?.checked).map((group) => group.id));
      toast(`Freed ${sizeText(freed)}.`);
      await renderSpaceCleaner(panel, toast);
    } catch (error) {
      toast(errorText(error));
      update();
    }
  });
  const actions = el('div', 'space-actions');
  actions.append(clean);
  list.append(actions);
}

