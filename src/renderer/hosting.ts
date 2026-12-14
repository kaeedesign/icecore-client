// "Host your world!": runs one of the player's worlds as a real server (same loader and mods), with a live console,
// Start / Stop / Reload, an invite code and a Join button for friends. Friends connect straight to this computer.
import { Check, Copy, Cpu, Download, Eye, EyeOff, FolderOpen, Gauge, Globe, Play, Plus, Puzzle, RotateCw, Router, Search, Send, Server, Square, Terminal, Trash2, UserX, Users, createElement, type IconNode } from 'lucide';
import type { EngineChoice, HostState, HostPlayer, PluginFile, ServerEngine } from '../shared/types';

type Instance = { id: string; name: string; version: string; loader: 'fabric' | 'forge' | 'neoforge' };
type Account = { uuid?: string; minecraftName?: string; displayName: string };
export type HostTools = {
  instances(): Instance[];
  selectedId(): string | undefined;
  account(): Account | undefined;
  launch(instance: Instance, address: string): Promise<void>;
  install(code: string, name: string): Promise<Instance | undefined>;
  toast(text: string): void;
  errorText(error: unknown): string;
};
type JoinInfo = { host: { uuid: string; name: string }; hostname: string | null; address: string; port: number; version: string; loader: Instance['loader']; world: string; packCode: string | null };

const SETTINGS_KEY = 'hostSettings';
type Saved = { instance?: string; world?: string; engines?: Record<string, ServerEngine>; memoryGb: number; view: number; players: number; port: number; boost: boolean; upnp: boolean; share: boolean; eula: boolean };
const defaults: Saved = { memoryGb: 4, view: 10, players: 10, port: 25565, boost: true, upnp: true, share: true, eula: false };
const loadSaved = (): Saved => { try { return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<Saved> }; } catch { return { ...defaults }; } };
const save = (value: Saved) => localStorage.setItem(SETTINGS_KEY, JSON.stringify(value));

const request = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => window.launcher.communityRequest(method, path, body) as Promise<T>;
function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
const icon = (node: IconNode, size = 16) => createElement(node, { width: size, height: size, strokeWidth: 2.1, 'aria-hidden': 'true' });
function button(label: string, node: IconNode, className: string) {
  const element = make('button', className);
  element.type = 'button';
  element.append(icon(node), make('span', '', label));
  return element;
}
const LOADERS: Record<string, string> = { fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge' };
const STATUS_TEXT: Record<HostState['status'], string> = { stopped: 'Offline', preparing: 'Preparing', starting: 'Starting', running: 'Online', stopping: 'Stopping', crashed: 'Stopped with a problem' };

let tools: HostTools;
let state: HostState = { status: 'stopped', players: [] };
let inviteCode = '';
let publicAddress = '';
let hostname = '';
let addressName: { name: string; domain: string | null } | undefined;
let packCode: string | null = null;
let heartbeat: ReturnType<typeof setInterval> | undefined;
let joinsTimer: ReturnType<typeof setInterval> | undefined;
let allowed = new Set<string>();
let mounted: { draw(): void; log(lines: string[], reset?: boolean): void } | undefined;
let listening = false;

const live = () => ['preparing', 'starting', 'running', 'stopping'].includes(state.status);
// With a name (name.icecore.gg) the port is in the DNS too, so the name alone is the whole address.
const hostAddress = () => hostname || (state.port && state.port !== 25565 ? `${publicAddress}:${state.port}` : publicAddress);

// ---- Telling Community the world is open, and letting in who asked.

async function announce(fresh = false) {
  if (!state.version || !state.loader || !state.world || !state.port) return;
  try {
    const opened = await request<{ code: string; address: string; hostname: string | null; name: string }>('POST', '/v1/hosting/open', {
      port: state.port, address: state.router?.external, version: state.version, loader: state.loader, world: state.world, packCode, fresh,
    });
    inviteCode = opened.code;
    publicAddress = opened.address;
    hostname = opened.hostname ?? '';
  } catch (error) {
    if (fresh) tools.toast(`Friends cannot see your world yet: ${tools.errorText(error)}`);
  }
  mounted?.draw();
}

async function letIn() {
  try {
    const { players } = await request<{ players: Array<{ uuid: string; name: string }> }>('GET', '/v1/hosting/joins');
    const fresh = players.filter((player) => !allowed.has(player.uuid));
    if (!fresh.length) return;
    for (const player of fresh) allowed.add(player.uuid);
    await window.launcher.allowHostPlayers(fresh);
  } catch {
    // Next round.
  }
}

function startAnnouncing() {
  stopAnnouncing();
  void announce(true);
  heartbeat = setInterval(() => void announce(), 60_000);
  joinsTimer = setInterval(() => void letIn(), 4000);
}
function stopAnnouncing() {
  clearInterval(heartbeat);
  clearInterval(joinsTimer);
  heartbeat = joinsTimer = undefined;
}

function onState(next: HostState) {
  const was = state.status;
  state = next;
  if (next.status === 'running' && was !== 'running') {
    startAnnouncing();
    tools.toast(`${next.world} is online. Friends can join from their Friends panel.`);
  }
  if (['stopped', 'crashed'].includes(next.status) && live() === false && heartbeat) {
    stopAnnouncing();
    inviteCode = '';
    void request('POST', '/v1/hosting/close').catch(() => undefined);
  }
  mounted?.draw();
}

// ---- Joining someone's world (from the Friends panel or a code).

const PACKS_KEY = 'hostPacks';
export async function joinHostedWorld(target: { host?: string; code?: string }, joinTools: Pick<HostTools, 'instances' | 'selectedId' | 'launch' | 'install' | 'toast' | 'errorText'>) {
  try {
    const info = await request<JoinInfo>('POST', '/v1/hosting/join', target);
    const address = info.hostname ?? (info.port === 25565 ? info.address : `${info.address}:${info.port}`);
    const instances = joinTools.instances();
    let instance: Instance | undefined;
    if (info.packCode) {
      // The host's mods come as an install code; installed once, then used again.
      const packs = JSON.parse(localStorage.getItem(PACKS_KEY) ?? '{}') as Record<string, string>;
      instance = instances.find((entry) => entry.id === packs[info.packCode!]);
      if (!instance) {
        joinTools.toast(`Installing ${info.host.name}'s mods…`);
        instance = await joinTools.install(info.packCode, `${info.host.name}'s world`);
        if (instance) localStorage.setItem(PACKS_KEY, JSON.stringify({ ...packs, [info.packCode]: instance.id }));
      }
    }
    instance ??= instances.find((entry) => entry.id === joinTools.selectedId() && entry.version === info.version && entry.loader === info.loader)
      ?? instances.find((entry) => entry.version === info.version && entry.loader === info.loader)
      // Plugin servers take any client of the right version.
      ?? (info.packCode ? undefined : instances.find((entry) => entry.version === info.version));
    if (!instance) {
      joinTools.toast(`${info.host.name} plays ${LOADERS[info.loader]} ${info.version}. Make an instance with that version first.`);
      return;
    }
    joinTools.toast(`Joining ${info.host.name}'s world "${info.world}"…`);
    await joinTools.launch(instance, address);
  } catch (error) {
    joinTools.toast(joinTools.errorText(error));
  }
}

// ---- The page.

function field(label: string, control: HTMLElement, hint = '') {
  const box = make('label', 'host-field');
  box.append(make('span', 'host-field-label', label), control);
  if (hint) box.append(make('small', '', hint));
  return box;
}
function toggle(label: string, hint: string, checked: boolean, change: (on: boolean) => void) {
  const box = make('label', 'host-toggle');
  const input = make('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.addEventListener('change', () => change(input.checked));
  const text = make('span', 'host-toggle-text');
  text.append(make('b', '', label), make('small', '', hint));
  box.append(input, text);
  return { box, input };
}

export async function renderHostPage(root: HTMLElement, next: HostTools) {
  tools = next;
  if (!listening) {
    listening = true;
    window.launcher.onHostingState(onState);
    window.launcher.onHostingLog((lines) => mounted?.log(lines));
  }
  const current = await window.launcher.hostingState();
  state = current.state;
  // The launcher window was reloaded while a world runs: keep telling friends.
  if (state.status === 'running' && !heartbeat) startAnnouncing();
  if (mounted) {
    mounted.draw();
    return;
  }
  const saved = loadSaved();

  // Left: what to host and how.
  const setup = make('section', 'content-panel host-setup');
  setup.append(make('h2', 'host-panel-title', 'Your world'));
  const instanceSelect = make('select', 'host-select');
  const worldSelect = make('select', 'host-select');
  const memory = make('input');
  memory.type = 'range'; memory.min = '1'; memory.max = '16'; memory.step = '1'; memory.value = String(saved.memoryGb);
  const memoryValue = make('b', 'host-range-value');
  const memoryBox = make('div', 'host-range');
  memoryBox.append(memory, memoryValue);
  const view = make('input');
  view.type = 'range'; view.min = '4'; view.max = '24'; view.value = String(saved.view);
  const viewValue = make('b', 'host-range-value');
  const viewBox = make('div', 'host-range');
  viewBox.append(view, viewValue);
  const players = make('input', 'host-input');
  players.type = 'number'; players.min = '2'; players.max = '50'; players.value = String(saved.players);
  const port = make('input', 'host-input');
  port.type = 'number'; port.min = '1024'; port.max = '65535'; port.value = String(saved.port);
  const small = make('div', 'host-row');
  small.append(field('Max players', players), field('Port', port));
  const boost = toggle('Performance boost', 'Adds Lithium, FerriteCore or ModernFix to the server only.', saved.boost, (on) => { saved.boost = on; save(saved); });
  const upnp = toggle('Open the port automatically', 'Asks your router (UPnP). Nothing goes through other servers.', saved.upnp, (on) => { saved.upnp = on; save(saved); });
  const share = toggle('Share my mods with friends', 'Friends get your modpack with one click when they join.', saved.share, (on) => { saved.share = on; save(saved); });
  const eula = toggle('I accept the Minecraft EULA', 'Needed to run a Minecraft server (aka.ms/MinecraftEULA).', saved.eula, (on) => { saved.eula = on; save(saved); });
  const engineSelect = make('select', 'host-select');
  const engineHint = make('small', '', '');
  const engineField = field('Server software', engineSelect);
  engineField.append(engineHint);
  const nameBox = make('div', 'host-name');
  const nameInput = make('input', 'host-input host-name-input');
  nameInput.maxLength = 24;
  nameInput.spellcheck = false;
  nameInput.placeholder = 'your-name';
  const nameDomain = make('span', 'host-name-domain', '.icecore.gg');
  const nameSave = make('button', 'host-icon-button');
  nameSave.type = 'button';
  nameSave.title = 'Save the name';
  nameSave.append(icon(Check));
  nameBox.append(nameInput, nameDomain, nameSave);
  const nameField = field('Address', nameBox, 'Friends type this in Multiplayer. Leave the made-up one or pick your own.');
  setup.append(field('Instance', instanceSelect, 'The server uses its version, and its mods when the software runs mods.'), field('World', worldSelect), engineField, nameField, field('Memory', memoryBox, 'More for big modpacks; leave some for your own game.'), field('View distance', viewBox), small, boost.box, upnp.box, share.box, eula.box);

  // Right: the server itself.
  const panel = make('section', 'content-panel host-main');
  const head = make('div', 'host-head');
  const statusPill = make('span', 'host-status');
  const title = make('div', 'host-title');
  const titleName = make('h2');
  const titleMeta = make('small');
  title.append(titleName, titleMeta);
  const actions = make('div', 'host-actions');
  const start = button('Start', Play, 'host-button start');
  const stop = button('Stop', Square, 'host-button stop');
  const reload = button('Reload', RotateCw, 'host-button');
  reload.title = 'Restart the server (the world is saved first)';
  const playOwn = button('Play', Play, 'host-button play');
  playOwn.title = 'Open Minecraft and join your own world';
  const folder = make('button', 'host-icon-button');
  folder.type = 'button'; folder.title = 'Open the server folder'; folder.append(icon(FolderOpen));
  actions.append(start, stop, reload, playOwn, folder);
  head.append(statusPill, title, actions);

  const tiles = make('div', 'host-tiles');
  const tile = (node: IconNode, label: string) => {
    const box = make('div', 'host-tile');
    const value = make('b');
    const caption = make('small', '', label);
    const text = make('div');
    text.append(value, caption);
    box.append(icon(node, 18), text);
    return { box, value };
  };
  const playersTile = tile(Users, 'Players');
  const uptimeTile = tile(Gauge, 'Uptime');
  const memoryTile = tile(Cpu, 'Memory');
  const routerTile = tile(Router, 'Router');
  tiles.append(playersTile.box, uptimeTile.box, memoryTile.box, routerTile.box);

  const invite = make('div', 'host-invite');
  const codeBox = make('div', 'host-code');
  const codeValue = make('b');
  const codeCopy = make('button', 'host-icon-button');
  codeCopy.type = 'button'; codeCopy.title = 'Copy the invite code'; codeCopy.append(icon(Copy));
  codeBox.append(make('small', '', 'Invite code'), codeValue, codeCopy);
  const addressBox = make('div', 'host-code');
  const addressValue = make('b');
  const addressEye = make('button', 'host-icon-button');
  addressEye.type = 'button';
  const addressCopy = make('button', 'host-icon-button');
  addressCopy.type = 'button'; addressCopy.title = 'Copy the address'; addressCopy.append(icon(Copy));
  addressBox.append(make('small', '', 'Address'), addressValue, addressEye, addressCopy);
  const note = make('p', 'host-note');
  invite.append(codeBox, addressBox, note);

  const playerList = make('div', 'host-players');

  const consoleBox = make('div', 'host-console');
  const consoleHead = make('div', 'host-console-head');
  consoleHead.append(icon(Terminal, 15), make('span', '', 'Console'));
  const autoscroll = make('label', 'host-autoscroll');
  const autoscrollInput = make('input');
  autoscrollInput.type = 'checkbox'; autoscrollInput.checked = true;
  autoscroll.append(autoscrollInput, make('span', '', 'Follow'));
  consoleHead.append(autoscroll);
  const output = make('div', 'host-console-output');
  output.setAttribute('role', 'log');
  const commandForm = make('form', 'host-command');
  const commandInput = make('input');
  commandInput.placeholder = 'Type a command (op, gamemode, time set day…)';
  commandInput.spellcheck = false;
  const commandSend = make('button', 'host-icon-button');
  commandSend.type = 'submit'; commandSend.title = 'Send'; commandSend.append(icon(Send));
  commandForm.append(make('span', 'host-prompt', '>'), commandInput, commandSend);
  consoleBox.append(consoleHead, output, commandForm);

  const joinBox = make('form', 'host-join');
  const joinInput = make('input', 'host-input');
  joinInput.placeholder = 'Invite code';
  joinInput.maxLength = 9;
  const joinButton = button('Join', Globe, 'host-button');
  joinButton.type = 'submit';
  joinBox.append(make('span', 'host-join-label', 'Join a friend\'s world'), joinInput, joinButton);

  const plugins = make('div', 'host-plugins');
  const pluginsHead = make('div', 'host-plugins-head');
  const pluginsTitle = make('span', 'host-plugins-title');
  const pluginAdd = button('Add file', Plus, 'host-button');
  pluginAdd.title = 'Add plugin .jar files from your computer';
  const pluginFolder = make('button', 'host-icon-button');
  pluginFolder.type = 'button'; pluginFolder.title = 'Open the plugins folder'; pluginFolder.append(icon(FolderOpen));
  const pluginRefresh = make('button', 'host-icon-button');
  pluginRefresh.type = 'button'; pluginRefresh.title = 'Refresh the list'; pluginRefresh.append(icon(RotateCw));
  pluginsHead.append(icon(Puzzle, 15), pluginsTitle, pluginAdd, pluginRefresh, pluginFolder);
  const pluginNote = make('p', 'host-note', '');
  const installedList = make('div', 'host-plugin-list');
  const searchForm = make('form', 'host-plugin-search');
  const searchInput = make('input', 'host-input');
  searchInput.placeholder = 'Search plugins on Modrinth (EssentialsX, LuckPerms, WorldEdit…)';
  searchInput.spellcheck = false;
  const searchButton = make('button', 'host-icon-button');
  searchButton.type = 'submit'; searchButton.title = 'Search'; searchButton.append(icon(Search));
  searchForm.append(searchInput, searchButton);
  const results = make('div', 'host-plugin-results');
  plugins.append(pluginsHead, pluginNote, installedList, searchForm, results);

  panel.append(head, tiles, invite, playerList, consoleBox, plugins, joinBox);
  const layout = make('div', 'host-layout');
  layout.append(setup, panel);
  root.replaceChildren(layout);

  // ---- Behaviour.

  let hideAddress = localStorage.getItem('hideServerAddresses') === '1';
  const instanceList = () => tools.instances();
  const chosenInstance = () => instanceList().find((entry) => entry.id === instanceSelect.value);

  const fillInstances = () => {
    const list = instanceList();
    instanceSelect.replaceChildren(...list.map((entry) => {
      const option = make('option', '', `${entry.name} · ${LOADERS[entry.loader]} ${entry.version}`);
      option.value = entry.id;
      return option;
    }));
    instanceSelect.value = list.some((entry) => entry.id === (state.profileId ?? saved.instance)) ? (state.profileId ?? saved.instance)! : (tools.selectedId() ?? list[0]?.id ?? '');
  };
  const fillWorlds = async () => {
    const instance = chosenInstance();
    worldSelect.replaceChildren(make('option', '', 'Loading worlds…'));
    if (!instance) return;
    const worlds = await window.launcher.mapWorlds({ version: instance.version, loader: instance.loader, instanceId: instance.id }).catch(() => []);
    if (!worlds.length) {
      const empty = make('option', '', 'No worlds yet: make one in singleplayer');
      empty.value = '';
      worldSelect.replaceChildren(empty);
      return;
    }
    worldSelect.replaceChildren(...worlds.map((world) => {
      const option = make('option', '', world.name);
      option.value = world.folder;
      return option;
    }));
    const wanted = state.world ?? saved.world;
    if (wanted && worlds.some((world) => world.folder === wanted)) worldSelect.value = wanted;
  };
  let engines: EngineChoice[] = [];
  let installed: PluginFile[] = [];
  const place = () => { const instance = chosenInstance(); return instance ? { version: instance.version, loader: instance.loader, instanceId: instance.id } : undefined; };
  const chosenEngine = (): ServerEngine => (engineSelect.value || 'mods') as ServerEngine;
  const engineOf = (id: ServerEngine) => engines.find((entry) => entry.id === id);
  const fillEngines = async () => {
    const where = place();
    engineSelect.replaceChildren(make('option', '', 'Checking what can run…'));
    engines = [];
    if (!where) return;
    const list = await window.launcher.hostEngines(where).catch(() => [] as EngineChoice[]);
    if (place()?.instanceId !== where.instanceId) return;
    engines = list.length ? list : [{ id: 'mods', label: 'Same as the instance', plugins: false, mods: true, available: true, about: '' }];
    const loader = LOADERS[where.loader];
    const groups: Array<[string, (entry: EngineChoice) => boolean]> = [['Mods', (entry) => entry.mods && !entry.plugins], ['Plugins', (entry) => entry.plugins && !entry.mods], ['Mods and plugins', (entry) => entry.mods && entry.plugins], ['Plain', (entry) => !entry.mods && !entry.plugins]];
    engineSelect.replaceChildren(...groups.map(([name, test]) => {
      const group = make('optgroup');
      group.label = name;
      group.append(...engines.filter(test).map((entry) => {
        const option = make('option', '', entry.id === 'mods' ? `${loader} (same as the instance)` : entry.available ? entry.label : `${entry.label} · not available`);
        option.value = entry.id;
        option.disabled = !entry.available;
        return option;
      }));
      return group;
    }).filter((group) => group.childElementCount));
    const wanted = (state.profileId === where.instanceId && state.engine) || saved.engines?.[where.instanceId] || 'mods';
    engineSelect.value = engineOf(wanted)?.available ? wanted : 'mods';
    await loadPlugins();
    draw();
  };
  const loadPlugins = async () => {
    const where = place();
    installed = where && engineOf(chosenEngine())?.plugins ? await window.launcher.hostPlugins(where).catch(() => []) : [];
    drawPlugins();
  };
  const fmtSize = (bytes: number) => (bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
  const fmtCount = (count: number) => (count >= 1e6 ? `${(count / 1e6).toFixed(1)}M` : count >= 1e3 ? `${Math.round(count / 1e3)}k` : String(count));
  function drawPlugins() {
    const choice = engineOf(chosenEngine());
    plugins.hidden = !choice?.plugins;
    if (plugins.hidden) return;
    pluginsTitle.textContent = `Plugins · ${installed.filter((item) => item.enabled).length}`;
    pluginNote.textContent = live() ? 'Changes to plugins start working after Reload.' : `Plugins for ${choice?.label ?? ''} ${chosenInstance()?.version ?? ''}. Players do not need them.`;
    if (!installed.length) { installedList.replaceChildren(make('div', 'host-plugin-empty', 'No plugins yet. Search below or add a .jar file.')); return; }
    installedList.replaceChildren(...installed.map((item) => {
      const row = make('div', `host-plugin${item.enabled ? '' : ' off'}`);
      const toggleBox = make('input');
      toggleBox.type = 'checkbox'; toggleBox.checked = item.enabled; toggleBox.title = item.enabled ? 'Turn off' : 'Turn on';
      toggleBox.addEventListener('change', async () => { const where = place(); if (!where) return; installed = await window.launcher.toggleHostPlugin(where, item.file, toggleBox.checked).catch((error) => { tools.toast(tools.errorText(error)); return installed; }); drawPlugins(); });
      const text = make('div', 'host-plugin-text');
      text.append(make('b', '', item.name), make('small', '', fmtSize(item.size)));
      const remove = make('button', 'host-icon-button');
      remove.type = 'button'; remove.title = `Remove ${item.name}`; remove.append(icon(Trash2, 14));
      remove.addEventListener('click', async () => { const where = place(); if (!where) return; installed = await window.launcher.removeHostPlugin(where, item.file).catch((error) => { tools.toast(tools.errorText(error)); return installed; }); drawPlugins(); });
      row.append(toggleBox, text, remove);
      return row;
    }));
  }
  const runSearch = async () => {
    const instance = chosenInstance();
    if (!instance) return;
    results.replaceChildren(make('div', 'host-plugin-empty', 'Searching…'));
    try {
      const hits = await window.launcher.searchHostPlugins(searchInput.value, instance.version, chosenEngine());
      if (!hits.length) { results.replaceChildren(make('div', 'host-plugin-empty', `Nothing for ${engineOf(chosenEngine())?.label} ${instance.version}.`)); return; }
      results.replaceChildren(...hits.map((hit) => {
        const row = make('div', 'host-plugin hit');
        const picture = make('img', 'host-plugin-icon');
        picture.alt = ''; picture.loading = 'lazy';
        if (hit.icon) picture.src = hit.icon; else picture.style.visibility = 'hidden';
        const text = make('div', 'host-plugin-text');
        text.append(make('b', '', hit.title), make('small', '', `${hit.author} · ${fmtCount(hit.downloads)} downloads · ${hit.description}`));
        const have = installed.some((item) => item.name.toLowerCase().startsWith(hit.title.toLowerCase().replace(/\s+/g, '').slice(0, 6)));
        const get = button(have ? 'Again' : 'Install', Download, 'host-button');
        get.addEventListener('click', async () => {
          const where = place();
          if (!where) return;
          get.disabled = true;
          try {
            const done = await window.launcher.installHostPlugin(where, hit.id, chosenEngine());
            installed = done.plugins;
            drawPlugins();
            tools.toast(`${hit.title} installed.${live() ? ' Press Reload to start it.' : ''}`);
          } catch (error) { tools.toast(tools.errorText(error)); } finally { get.disabled = false; }
        });
        row.append(picture, text, get);
        return row;
      }));
    } catch (error) {
      results.replaceChildren(make('div', 'host-plugin-empty', tools.errorText(error)));
    }
  };
  searchForm.addEventListener('submit', (event) => { event.preventDefault(); void runSearch(); });
  pluginAdd.addEventListener('click', async () => { const where = place(); if (!where) return; installed = await window.launcher.addHostPlugins(where).catch((error) => { tools.toast(tools.errorText(error)); return installed; }); drawPlugins(); });
  pluginRefresh.addEventListener('click', async () => {
    pluginRefresh.disabled = true;
    pluginRefresh.classList.add('spinning');
    await loadPlugins();
    setTimeout(() => { pluginRefresh.disabled = false; pluginRefresh.classList.remove('spinning'); }, 400);
  });
  // Files copied into the folder by hand show up when you come back to the launcher.
  window.addEventListener('focus', () => { if (root.isConnected && !plugins.hidden) void loadPlugins(); });
  pluginFolder.addEventListener('click', () => { const where = place(); if (where) void window.launcher.openHostPluginsFolder(where); });
  engineSelect.addEventListener('change', () => {
    const instance = chosenInstance();
    if (instance) { saved.engines = { ...saved.engines, [instance.id]: chosenEngine() }; save(saved); }
    results.replaceChildren();
    void loadPlugins();
    draw();
  });
  instanceSelect.addEventListener('change', () => { saved.instance = instanceSelect.value; save(saved); results.replaceChildren(); void fillWorlds(); void fillEngines(); });
  worldSelect.addEventListener('change', () => { saved.world = worldSelect.value; save(saved); });
  memory.addEventListener('input', () => { saved.memoryGb = Number(memory.value); save(saved); draw(); });
  view.addEventListener('input', () => { saved.view = Number(view.value); save(saved); draw(); });
  players.addEventListener('change', () => { saved.players = Number(players.value) || 10; save(saved); });
  port.addEventListener('change', () => { saved.port = Number(port.value) || 25565; save(saved); });

  const loadName = async () => {
    try {
      const answer = await request<{ name: string; domain: string | null; dns?: boolean }>('GET', '/v1/hosting/name');
      // Without working DNS the name would lead nowhere: friends use the address shown when the world is online.
      if (!answer.domain || answer.dns === false) { nameField.hidden = true; return; }
      addressName = answer;
      nameInput.value = addressName.name;
      nameDomain.textContent = `.${addressName.domain ?? 'icecore.gg'}`;
    } catch {
      nameField.hidden = true;
    }
  };
  const saveName = async () => {
    const wanted = nameInput.value.trim().toLowerCase().replace(/[\s_]+/g, '-');
    if (!wanted || wanted === addressName?.name) return;
    try {
      addressName = await request<{ name: string; domain: string | null }>('POST', '/v1/hosting/name', { name: wanted });
      nameInput.value = addressName.name;
      tools.toast(`Your address is ${addressName.name}.${addressName.domain ?? 'icecore.gg'}`);
      if (live()) void announce();
    } catch (error) {
      tools.toast(tools.errorText(error));
      nameInput.value = addressName?.name ?? '';
    }
  };
  nameSave.addEventListener('click', () => void saveName());
  nameInput.addEventListener('keydown', (event) => { if (event.key === 'Enter') void saveName(); });
  void loadName();

  start.addEventListener('click', async () => {
    const instance = chosenInstance();
    const account = tools.account();
    if (!instance || !worldSelect.value) { tools.toast('Pick an instance and a world first.'); return; }
    if (!saved.eula) { tools.toast('Accept the Minecraft EULA first (the last switch on the left).'); return; }
    if (!account?.uuid) { tools.toast('Sign in with a Minecraft account to host a world.'); return; }
    start.disabled = true;
    try {
      // Friends may join at once; others ask with the code and are let in while the server runs.
      const friends = await request<{ friends: Array<{ uuid: string; name: string }> }>('GET', '/v1/friends').then((data) => data.friends).catch(() => []);
      allowed = new Set(friends.map((friend) => friend.uuid));
      packCode = null;
      hostname = '';
      if (saved.share && engineOf(chosenEngine())?.mods !== false) {
        try {
          packCode = (await window.launcher.shareIcepackCode(instance.version, instance.loader, instance.id)).code;
        } catch {
          // Without a code friends need the same mods themselves.
        }
      }
      output.replaceChildren();
      const host: HostPlayer = { uuid: account.uuid, name: account.minecraftName || account.displayName };
      await window.launcher.startHosting({
        version: instance.version, loader: instance.loader, profileId: instance.id, world: worldSelect.value,
        port: saved.port, memoryMb: saved.memoryGb * 1024, viewDistance: saved.view, maxPlayers: saved.players,
        boost: saved.boost, upnp: saved.upnp, host, allowed: friends, eulaAccepted: true, engine: chosenEngine(),
      });
    } catch (error) {
      tools.toast(tools.errorText(error));
    } finally {
      start.disabled = false;
      draw();
    }
  });
  stop.addEventListener('click', () => void window.launcher.stopHosting().catch((error) => tools.toast(tools.errorText(error))));
  reload.addEventListener('click', () => {
    output.append(make('div', 'host-line note', '[ICECORE] Reloading: saving the world and starting again…'));
    void window.launcher.restartHosting().catch((error) => tools.toast(tools.errorText(error)));
  });
  playOwn.addEventListener('click', async () => {
    const instance = instanceList().find((entry) => entry.id === state.profileId);
    if (!instance || !state.port) return;
    await tools.launch(instance, state.port === 25565 ? 'localhost' : `localhost:${state.port}`).catch((error) => tools.toast(tools.errorText(error)));
  });
  folder.addEventListener('click', () => void window.launcher.openHostingFolder());
  codeCopy.addEventListener('click', () => { if (inviteCode) { void navigator.clipboard.writeText(inviteCode); tools.toast('Invite code copied.'); } });
  addressCopy.addEventListener('click', () => { if (publicAddress) { void navigator.clipboard.writeText(hostAddress()); tools.toast('Address copied.'); } });
  addressEye.addEventListener('click', () => {
    hideAddress = !hideAddress;
    localStorage.setItem('hideServerAddresses', hideAddress ? '1' : '0');
    draw();
  });
  commandForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = commandInput.value.trim();
    if (!text) return;
    commandInput.value = '';
    void window.launcher.hostingCommand(text).catch((error) => tools.toast(tools.errorText(error)));
  });
  joinBox.addEventListener('submit', (event) => {
    event.preventDefault();
    const code = joinInput.value.trim();
    if (code) void joinHostedWorld({ code }, tools);
  });

  const lineClass = (line: string) => (line.startsWith('[ICECORE]') ? 'note' : line.startsWith('> ') ? 'command' : /\b(ERROR|FATAL|Exception)\b/.test(line) ? 'error' : /\bWARN\b/.test(line) ? 'warn' : /joined the game|left the game/.test(line) ? 'join' : '');
  const appendLines = (lines: string[], reset = false) => {
    if (reset) output.replaceChildren();
    const fragment = document.createDocumentFragment();
    for (const line of lines) fragment.append(make('div', `host-line ${lineClass(line)}`, line));
    output.append(fragment);
    while (output.childElementCount > 3000) output.firstElementChild?.remove();
    if (autoscrollInput.checked) output.scrollTop = output.scrollHeight;
  };

  const fmtUptime = (since?: number) => {
    if (!since) return '—';
    const minutes = Math.floor((Date.now() - since) / 60000);
    return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  };

  function draw() {
    const running = state.status === 'running';
    const busy = live();
    memoryValue.textContent = `${memory.value} GB`;
    viewValue.textContent = `${view.value} chunks`;
    for (const control of [instanceSelect, worldSelect, engineSelect, memory, view, players, port, boost.input, upnp.input, share.input]) control.disabled = busy;
    statusPill.className = `host-status ${state.status}`;
    statusPill.replaceChildren(make('span', 'host-status-dot'), make('span', '', state.step && state.status !== 'running' ? `${state.step}…` : STATUS_TEXT[state.status]));
    const instance = instanceList().find((entry) => entry.id === (state.profileId ?? instanceSelect.value));
    titleName.textContent = state.world ?? (worldSelect.selectedOptions[0]?.textContent || 'No world picked');
    const engineNow = engineOf((busy && state.engine) || chosenEngine());
    titleMeta.textContent = instance ? `${engineNow && engineNow.id !== 'mods' ? engineNow.label : LOADERS[instance.loader]} ${instance.version} · ${instance.name}` : '';
    const about = engineOf(chosenEngine());
    engineHint.textContent = about ? (about.id === 'mods' ? 'Fabric, Forge or NeoForge with this instance\'s mods.' : about.about) : '';
    boost.box.hidden = chosenEngine() !== 'mods';
    share.box.hidden = !(about?.mods ?? true);
    drawPlugins();
    start.hidden = busy;
    stop.hidden = !busy;
    stop.disabled = state.status === 'stopping';
    reload.disabled = !running;
    playOwn.disabled = !running;
    playersTile.value.textContent = running ? `${state.players.length} / ${saved.players}` : '—';
    uptimeTile.value.textContent = running ? fmtUptime(state.readyAt) : '—';
    memoryTile.value.textContent = state.memoryMb && busy ? `${Math.round(state.memoryMb / 1024)} GB` : `${memory.value} GB`;
    routerTile.value.textContent = !busy ? '—' : !state.router ? 'Checking…' : state.router.ok ? 'Port open' : state.router.cgnat ? 'Blocked (CGNAT)' : 'Not opened';
    routerTile.box.classList.toggle('bad', Boolean(busy && state.router && !state.router.ok));
    invite.hidden = !busy;
    codeValue.textContent = inviteCode || '…';
    // A name is fine to show; a bare IP only when the player wants to see it.
    addressValue.textContent = hostname || (!publicAddress ? '…' : hideAddress ? '•••.•••.•••.•••' : hostAddress());
    addressEye.hidden = Boolean(hostname);
    addressEye.replaceChildren(icon(hideAddress ? Eye : EyeOff));
    addressEye.title = hideAddress ? 'Show the address' : 'Hide the address';
    note.textContent = state.error
      ?? (state.router && !state.router.ok ? `${state.router.problem ?? ''} Friends on the same network can join ${state.router.local ?? 'this computer'}${state.port !== 25565 ? `:${state.port}` : ''}.`
        : 'Friends join from their Friends panel. Others need the invite code: they type it under "Join a friend\'s world".');
    note.classList.toggle('bad', Boolean(state.error || (state.router && !state.router.ok)));
    playerList.hidden = !running || !state.players.length;
    playerList.replaceChildren(...state.players.map((name) => {
      const chip = make('span', 'host-player');
      const face = make('span', 'host-player-face', name.slice(0, 1).toUpperCase());
      const kick = make('button', 'host-kick');
      kick.type = 'button'; kick.title = `Kick ${name}`; kick.append(icon(UserX, 13));
      kick.addEventListener('click', () => void window.launcher.kickHostPlayer(name).catch((error) => tools.toast(tools.errorText(error))));
      chip.append(face, make('span', '', name), kick);
      return chip;
    }));
  }

  mounted = { draw, log: appendLines };
  fillInstances();
  void fillEngines();
  await fillWorlds();
  appendLines(current.log, true);
  if (!current.log.length) output.append(make('div', 'host-line muted', 'The server console shows up here when you press Start.'));
  draw();
  setInterval(() => { if (state.status === 'running' && root.isConnected) draw(); }, 30_000);
}

export const hostIcon = () => icon(Server, 16);
export const checkIcon = () => icon(Check, 14);
