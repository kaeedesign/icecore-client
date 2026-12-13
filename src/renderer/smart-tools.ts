// Small helpers that make the launcher look after the player: the FPS tuner, the island explaining crashes, the Java
// doctor and comparing two modpacks.
import { Bug, Gauge } from 'lucide';
import type { CrashNotice, JavaReport, LauncherInstance, ModFile, PerformanceProfile, SessionRecap } from '../shared/types';
import { showIsland } from './island';

type Tools = { toast: (message: string) => void; instances: () => LauncherInstance[] };
let tools: Tools;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** A dialog in the launcher's look with any content and a Close button. */
function panel(title: string, body: HTMLElement, wide = true) {
  const dialog = element('dialog', `ask ask-wide smart-panel${wide ? ' smart-wide' : ''}`);
  const heading = element('p', '', title);
  const close = element('button', 'ask-cancel', 'Close');
  close.type = 'button';
  close.addEventListener('click', () => dialog.close());
  const actions = element('div');
  actions.append(close);
  dialog.append(heading, body, actions);
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

// ---- FPS tuner ---------------------------------------------------------------------------------------------------
const autoTune = () => localStorage.getItem('fpsAutoTune') === '1';
const LOWER: Record<PerformanceProfile, PerformanceProfile | undefined> = { cinematic: 'balanced', balanced: 'competitive', competitive: undefined };
const NAMES: Record<PerformanceProfile, string> = { competitive: 'Competitive', balanced: 'Balanced', cinematic: 'Cinematic' };

/** After a session: low FPS gets a lighter profile, lots of spare FPS gets a prettier one. Asks, or does it when auto. */
export async function tuneAfterSession(recap: SessionRecap) {
  if (!recap.fps || recap.playedMs < 3 * 60_000) return;
  const place = { version: recap.version, loader: recap.loader, instanceId: recap.instanceId };
  const key = `fpsTuned:${recap.version}:${recap.loader}:${recap.instanceId ?? ''}`;
  if (Date.now() - Number(localStorage.getItem(key) || 0) < 2 * 86_400_000) return;
  const current = await window.launcher.getPerformanceProfile(place).catch(() => null);
  let next: PerformanceProfile | undefined;
  let why = '';
  if (recap.fps < 45) {
    next = current ? LOWER[current] : 'competitive';
    why = `Your game ran at about ${Math.round(recap.fps)} FPS.`;
  } else if (recap.fps > 170 && current === 'competitive') {
    next = 'balanced';
    why = `You had ${Math.round(recap.fps)} FPS, plenty of room for nicer graphics.`;
  }
  if (!next || next === current) return;
  localStorage.setItem(key, String(Date.now()));
  const apply = async () => {
    try {
      await window.launcher.setPerformanceProfile(place, next!);
      showIsland({ kind: 'info', title: `Switched to ${NAMES[next!]}`, text: 'It is used the next time you play. You can change it in the instance.', icon: Gauge });
    } catch (error) {
      tools.toast(error instanceof Error ? error.message : 'Could not change the settings.');
    }
  };
  if (autoTune()) { await apply(); return; }
  showIsland({ kind: 'ai', title: `Try ${NAMES[next]}?`, text: `${why} Click me and I'll switch the video settings.`, icon: Gauge, duration: 9000, action: () => void apply() });
}

// ---- Crash, told by the island ------------------------------------------------------------------------------------
export function crashOnIsland(notice: CrashNotice) {
  const first = notice.text.split(/(?<=[.!?])\s/)[0] ?? notice.text;
  showIsland({ kind: 'ai', title: notice.title, text: notice.mod ? `I think ${notice.mod.title} did it. ${first}` : first, icon: Bug, duration: 8000 });
}

// ---- Java doctor -------------------------------------------------------------------------------------------------
function renderJava(body: HTMLElement, report: JavaReport) {
  body.replaceChildren();
  body.className = 'java-doctor';
  const summary = element('div', 'java-summary');
  summary.append(element('b', '', `Minecraft ${report.version} needs Java ${report.needed}`), element('small', '', `In use: ${report.using}`));
  body.append(summary);
  for (const problem of report.problems) {
    const row = element('div', `java-problem java-${problem.level}`);
    const words = element('div');
    words.append(element('b', '', problem.title), element('small', '', problem.text));
    row.append(element('span', 'java-dot'), words);
    if (problem.fix) {
      const fix = element('button', 'tiny-action', problem.fix === 'automatic' ? 'Use Automatic' : 'Repair');
      fix.type = 'button';
      fix.addEventListener('click', async () => {
        fix.disabled = true;
        fix.textContent = 'Fixing…';
        try { renderJava(body, await window.launcher.javaFix(problem.fix!)); tools.toast('Fixed.'); } catch (error) { tools.toast(error instanceof Error ? error.message : 'Could not fix it.'); fix.disabled = false; }
      });
      row.append(fix);
    }
    body.append(row);
  }
  body.append(element('h4', '', `Java found on this computer (${report.javas.length})`));
  const list = element('div', 'java-list');
  for (const java of report.javas) {
    const row = element('div', 'java-row');
    const label = java.works ? `Java ${java.version ?? '?'}${java.bits === 32 ? ' (32-bit)' : ''}${java.vendor ? ` · ${java.vendor}` : ''}` : 'Does not start';
    row.append(element('b', '', label), element('small', '', `${java.source === 'launcher' ? 'Launcher' : java.source === 'custom' ? 'Your pick' : 'Installed'} · ${java.path}`));
    row.title = java.path;
    list.append(row);
  }
  if (!report.javas.length) list.append(element('small', '', 'None yet. The launcher downloads Java the first time you play.'));
  body.append(list);
}

export async function openJavaDoctor() {
  const body = element('div', 'java-doctor', 'Checking Java…');
  panel('Java doctor', body);
  try { renderJava(body, await window.launcher.javaReport()); } catch (error) { body.textContent = error instanceof Error ? error.message : 'Could not check Java.'; }
}

// ---- Compare two modpacks ------------------------------------------------------------------------------------------
const modKey = (mod: ModFile) => (mod.projectId || mod.modId || mod.name.replace(/\.jar(\.disabled)?$/i, '').replace(/[-_+ ]?(v?\d[\w.+-]*)$/i, '')).toLowerCase();
const modName = (mod: ModFile) => mod.projectTitle || mod.title || mod.name.replace(/\.jar(\.disabled)?$/i, '');
const modVersion = (mod: ModFile) => mod.modVersion || mod.versionId || mod.name;

export function comparePacks(a: ModFile[], b: ModFile[]) {
  const left = new Map(a.map((mod) => [modKey(mod), mod]));
  const right = new Map(b.map((mod) => [modKey(mod), mod]));
  const onlyA = [...left].filter(([key]) => !right.has(key)).map(([, mod]) => mod);
  const onlyB = [...right].filter(([key]) => !left.has(key)).map(([, mod]) => mod);
  const changed = [...left].filter(([key, mod]) => right.has(key) && modVersion(mod) !== modVersion(right.get(key)!)).map(([key, mod]) => [mod, right.get(key)!] as const);
  const same = [...left].filter(([key, mod]) => right.has(key) && modVersion(mod) === modVersion(right.get(key)!)).length;
  return { onlyA, onlyB, changed, same };
}

export function openPackCompare() {
  const instances = tools.instances();
  if (instances.length < 2) { tools.toast('You need two instances to compare.'); return; }
  const body = element('div', 'pack-compare');
  const pick = (index: number) => {
    const select = element('select', 'text-input');
    instances.forEach((instance, at) => select.append(new Option(`${instance.name} · ${instance.version} ${instance.loader}`, String(at), false, at === index)));
    return select;
  };
  const first = pick(0);
  const second = pick(1);
  const pickers = element('div', 'pack-pickers');
  pickers.append(first, element('span', '', 'vs'), second);
  const result = element('div', 'pack-result');
  body.append(pickers, result);
  const column = (title: string, rows: string[], tone: string) => {
    const box = element('div', `pack-column ${tone}`);
    box.append(element('h4', '', `${title} (${rows.length})`));
    const list = element('ul');
    for (const row of rows.slice(0, 200)) list.append(element('li', '', row));
    if (!rows.length) list.append(element('li', 'pack-none', 'Nothing'));
    box.append(list);
    return box;
  };
  const paint = () => {
    const a = instances[Number(first.value)];
    const b = instances[Number(second.value)];
    const diff = comparePacks(a.mods, b.mods);
    const notes: string[] = [];
    if (a.version !== b.version) notes.push(`Different Minecraft: ${a.version} vs ${b.version}.`);
    if (a.loader !== b.loader) notes.push(`Different loader: ${a.loader} vs ${b.loader}.`);
    notes.push(`${diff.same} mod(s) are the same in both.`);
    result.replaceChildren(
      element('small', 'pack-notes', notes.join(' ')),
      column(`Only in ${a.name}`, diff.onlyA.map(modName), 'pack-a'),
      column(`Only in ${b.name}`, diff.onlyB.map(modName), 'pack-b'),
      column('Different versions', diff.changed.map(([x, y]) => `${modName(x)}: ${modVersion(x)} → ${modVersion(y)}`), 'pack-c'),
    );
  };
  first.addEventListener('change', paint);
  second.addEventListener('change', paint);
  paint();
  panel('Compare modpacks', body);
}

// ---- The animated avatar -------------------------------------------------------------------------------------------
let avatarStop: (() => void) | undefined;
export const avatarAnimated = () => localStorage.getItem('animatedAvatar') === '1';
/** The face in the account button blinks now and then and turns a little toward the mouse. */
export function animateAvatar(element: HTMLElement, canvas: HTMLCanvasElement, skin: HTMLImageElement) {
  avatarStop?.();
  avatarStop = undefined;
  if (!avatarAnimated() || document.documentElement.hasAttribute('data-still')) return;
  const context = canvas.getContext('2d');
  if (!context) return;
  element.classList.add('avatar-alive');
  const draw = (blink: boolean) => {
    context.imageSmoothingEnabled = false;
    context.clearRect(0, 0, 32, 32);
    context.drawImage(skin, 8, 8, 8, 8, 0, 0, 32, 32);
    // Closed eyes: the row above the eyes (forehead) drawn over the eye row.
    if (blink) context.drawImage(skin, 8, 11, 8, 1, 0, 16, 32, 4);
    context.drawImage(skin, 40, 8, 8, 8, 0, 0, 32, 32);
  };
  let timer: ReturnType<typeof setTimeout>;
  const blink = () => {
    draw(true);
    setTimeout(() => draw(false), 130);
    // Sometimes a double blink.
    if (Math.random() < .2) setTimeout(() => { draw(true); setTimeout(() => draw(false), 110); }, 260);
    timer = setTimeout(blink, 2600 + Math.random() * 4200);
  };
  timer = setTimeout(blink, 1500);
  let frame = 0;
  const look = (event: MouseEvent) => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const box = element.getBoundingClientRect();
      const dx = Math.max(-1, Math.min(1, (event.clientX - (box.left + box.width / 2)) / 500));
      const dy = Math.max(-1, Math.min(1, (event.clientY - (box.top + box.height / 2)) / 400));
      canvas.style.transform = `perspective(70px) rotateY(${(dx * 18).toFixed(1)}deg) rotateX(${(-dy * 14).toFixed(1)}deg)`;
    });
  };
  document.addEventListener('mousemove', look, { passive: true });
  avatarStop = () => { clearTimeout(timer); cancelAnimationFrame(frame); document.removeEventListener('mousemove', look); element.classList.remove('avatar-alive'); };
}

// ---- Settings and buttons --------------------------------------------------------------------------------------------
export function startSmartTools(next: Tools) {
  tools = next;
  const javaRow = document.getElementById('chooseJava')?.closest('.setting-row');
  if (javaRow && !document.getElementById('javaDoctorButton')) {
    const doctor = element('button', 'tiny-action', 'Java doctor');
    doctor.id = 'javaDoctorButton';
    doctor.type = 'button';
    doctor.addEventListener('click', () => void openJavaDoctor());
    javaRow.querySelector('.setting-control')?.append(doctor);
    const row = element('div', 'setting-row');
    const words = element('div');
    words.append(element('div', 'setting-label', 'FPS tuner'), element('div', 'setting-help', 'After you play, the launcher looks at your FPS and switches the video profile when the game was choppy (or when there is room for nicer graphics). Off: the island only suggests it.'));
    const holder = element('label', 'skin-username-toggle');
    const input = element('input');
    input.type = 'checkbox';
    input.checked = autoTune();
    input.addEventListener('change', () => localStorage.setItem('fpsAutoTune', input.checked ? '1' : '0'));
    holder.append(input, element('span', '', 'Tune automatically'));
    const control = element('div', 'setting-control');
    control.append(holder);
    row.append(words, control);
    javaRow.after(row);
    const avatarRow = element('div', 'setting-row');
    const avatarWords = element('div');
    avatarWords.append(element('div', 'setting-label', 'Animated avatar'), element('div', 'setting-help', 'Your face in the top right blinks and follows the mouse.'));
    const avatarHolder = element('label', 'skin-username-toggle');
    const avatarInput = element('input');
    avatarInput.type = 'checkbox';
    avatarInput.checked = avatarAnimated();
    avatarInput.addEventListener('change', () => {
      localStorage.setItem('animatedAvatar', avatarInput.checked ? '1' : '0');
      if (!avatarInput.checked) { avatarStop?.(); document.querySelector<HTMLElement>('#profileAvatar canvas')?.style.removeProperty('transform'); }
      else tools.toast('It comes alive the next time the launcher starts.');
    });
    avatarHolder.append(avatarInput, element('span', '', 'Animate'));
    const avatarControl = element('div', 'setting-control');
    avatarControl.append(avatarHolder);
    avatarRow.append(avatarWords, avatarControl);
    row.after(avatarRow);
  }
  const toolbar = document.querySelector('#page-instances .instance-toolbar');
  if (toolbar && !document.getElementById('comparePacksButton')) {
    const compare = element('button', 'tiny-action', 'Compare');
    compare.id = 'comparePacksButton';
    compare.type = 'button';
    compare.title = 'Compare the mods of two instances';
    compare.addEventListener('click', openPackCompare);
    toolbar.querySelector('#addInstanceButton')?.before(compare);
  }
}
