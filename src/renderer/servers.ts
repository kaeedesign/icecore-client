// The Servers page: the servers saved in an instance, with live ping and players, and a button that joins right away.
import { openTeamMap } from './social-extras';
import { Eye, EyeOff, MapPin, Plus, RefreshCw, Server, Trash, Users, Wifi, WifiOff, createElement, type IconNode } from 'lucide';
import { askConfirm } from './dialog';
import type { LauncherInstance, SavedServer, ServerStatus } from '../shared/types';

type Hooks = {
  instances: () => LauncherInstance[];
  selectedId: () => string | undefined;
  join: (instance: LauncherInstance, address: string) => Promise<void>;
  toast: (text: string) => void;
  errorText: (error: unknown) => string;
};

let chosenId: string | undefined;
const loaderNames: Record<LauncherInstance['loader'], string> = { fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge' };
let turn = 0;
// Hidden addresses stay hidden, for streams and screenshots.
const HIDE_KEY = 'hideServerAddresses';
const addressesHidden = () => localStorage.getItem(HIDE_KEY) === '1';

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

const icon = (node: IconNode, size = 15) => createElement(node, { width: size, height: size, strokeWidth: 2.1, 'aria-hidden': 'true' });

function button(label: string, className: string, sign?: IconNode) {
  const element = make('button', className);
  element.type = 'button';
  if (sign) element.append(icon(sign));
  element.append(document.createTextNode(label));
  return element;
}

/** Four bars like the game shows, coloured by how quick the server answers. */
function pingBars(status: ServerStatus | undefined) {
  const bars = make('span', 'server-bars');
  const level = !status ? 0 : !status.online ? -1 : status.latency < 80 ? 4 : status.latency < 150 ? 3 : status.latency < 300 ? 2 : 1;
  bars.dataset.level = String(level);
  for (let index = 0; index < 4; index++) bars.append(make('i'));
  bars.title = !status ? 'Checking…' : status.online ? `${status.latency} ms` : status.error;
  return bars;
}

export async function showServers(root: HTMLElement, hooks: Hooks) {
  const mine = ++turn;
  const instances = hooks.instances();
  if (!instances.length) {
    root.replaceChildren(make('p', 'servers-empty', 'Create an instance first, then its servers show up here.'));
    return;
  }
  const instance = instances.find((entry) => entry.id === chosenId) ?? instances.find((entry) => entry.id === hooks.selectedId()) ?? instances[0];
  chosenId = instance.id;
  const place = { version: instance.version, loader: instance.loader, instanceId: instance.id };

  const bar = make('div', 'servers-bar');
  const picker = make('select', 'text-input servers-instance');
  picker.setAttribute('aria-label', 'Instance');
  for (const entry of instances) {
    const option = make('option', '', `${entry.name} · ${entry.version} ${loaderNames[entry.loader]}`);
    option.value = entry.id;
    picker.append(option);
  }
  picker.value = instance.id;
  picker.addEventListener('change', () => { chosenId = picker.value; void showServers(root, hooks); });
  const refresh = button('Refresh', 'tiny-action', RefreshCw);
  refresh.addEventListener('click', () => void showServers(root, hooks));
  bar.append(picker, refresh);

  const form = make('form', 'servers-add');
  const name = make('input', 'text-input');
  name.placeholder = 'Name (optional)';
  name.maxLength = 64;
  const address = make('input', 'text-input');
  address.placeholder = 'play.example.net';
  address.maxLength = 260;
  address.required = true;
  address.spellcheck = false;
  const add = button('Add server', 'primary-small', Plus);
  add.type = 'submit';
  form.append(name, address, add);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    add.disabled = true;
    try {
      await window.launcher.addServer(place, name.value, address.value);
      await showServers(root, hooks);
    } catch (error) {
      hooks.toast(hooks.errorText(error));
      add.disabled = false;
    }
  });

  const list = make('div', 'servers-list');
  list.append(make('p', 'servers-empty', 'Loading…'));
  root.replaceChildren(bar, form, list);

  let saved: SavedServer[];
  try {
    saved = await window.launcher.listServers(place);
  } catch (error) {
    if (mine === turn) list.replaceChildren(make('p', 'servers-empty', hooks.errorText(error)));
    return;
  }
  if (mine !== turn) return;
  if (!saved.length) {
    list.replaceChildren(make('p', 'servers-empty', 'No servers saved in this instance yet. Add one above, or add it in the game: both share the same list.'));
    return;
  }
  list.replaceChildren(...saved.map((server) => serverCard(server, instance, place, root, hooks)));
}

function serverCard(server: SavedServer, instance: LauncherInstance, place: { version: string; loader: LauncherInstance['loader']; instanceId: string }, root: HTMLElement, hooks: Hooks) {
  const card = make('article', 'server-card');
  const picture = make('span', 'server-icon');
  const setPicture = (url?: string) => {
    if (!url) { picture.replaceChildren(icon(Server, 22)); return; }
    const image = make('img');
    image.alt = '';
    image.src = url;
    picture.replaceChildren(image);
  };
  setPicture(server.icon);
  const text = make('div', 'server-text');
  const top = make('div', 'server-top');
  const address = make('small', 'server-address');
  const eye = make('button', 'server-eye');
  eye.type = 'button';
  const showAddress = () => {
    const hidden = addressesHidden();
    address.textContent = hidden ? '•••••••••••••' : server.address;
    address.classList.toggle('hidden-address', hidden);
    eye.replaceChildren(icon(hidden ? EyeOff : Eye, 14));
    eye.title = hidden ? 'Show server address' : 'Hide server address';
    eye.setAttribute('aria-label', eye.title);
    eye.setAttribute('aria-pressed', String(hidden));
  };
  showAddress();
  eye.addEventListener('click', () => {
    localStorage.setItem(HIDE_KEY, addressesHidden() ? '0' : '1');
    // Every card follows, so no address is left showing.
    document.querySelectorAll('.server-eye').forEach((node) => node.dispatchEvent(new Event('refresh-address')));
  });
  eye.addEventListener('refresh-address', showAddress);
  top.append(make('b', '', server.name), address, eye);
  const motd = make('p', 'server-motd', 'Checking…');
  const facts = make('div', 'server-facts');
  text.append(top, motd, facts);
  const side = make('div', 'server-side');
  let bars = pingBars(undefined);
  const join = button('Play', 'primary-small server-join');
  join.addEventListener('click', async () => {
    join.disabled = true;
    try {
      await hooks.join(instance, server.address);
    } catch (error) {
      hooks.toast(hooks.errorText(error));
    } finally {
      join.disabled = false;
    }
  });
  const remove = make('button', 'owned-remove');
  remove.type = 'button';
  remove.title = 'Remove from the list';
  remove.setAttribute('aria-label', `Remove ${server.name}`);
  remove.append(icon(Trash, 16));
  remove.addEventListener('click', async () => {
    if (!await askConfirm(`Remove ${server.name} from the server list?`, 'Remove', true)) return;
    try {
      await window.launcher.removeServer(place, server.address);
      await showServers(root, hooks);
    } catch (error) {
      hooks.toast(hooks.errorText(error));
    }
  });
  const pins = button('Team map', 'tiny-action server-pins', MapPin);
  pins.title = 'Pins you and your friends share for this server';
  pins.addEventListener('click', () => void openTeamMap(server.address, server.name));
  side.append(bars, join, pins, remove);
  card.append(picture, text, side);

  void window.launcher.pingServer(server.address).then((status) => {
    const next = pingBars(status);
    bars.replaceWith(next);
    bars = next;
    card.classList.toggle('offline', !status.online);
    if (!status.online) {
      motd.textContent = status.error === 'No answer' ? 'The server does not answer.' : 'Offline or the address is wrong.';
      const off = make('span', 'server-fact off');
      off.append(icon(WifiOff, 13), document.createTextNode(status.error));
      facts.replaceChildren(off);
      return;
    }
    if (status.favicon) setPicture(status.favicon);
    motd.textContent = status.motd || ' ';
    const players = make('span', 'server-fact');
    players.append(icon(Users, 13), document.createTextNode(`${status.players.toLocaleString()} / ${status.max.toLocaleString()}`));
    if (status.sample.length) players.title = status.sample.join('\n');
    const ping = make('span', 'server-fact');
    ping.append(icon(Wifi, 13), document.createTextNode(`${status.latency} ms`));
    facts.replaceChildren(players, ping, ...(status.version ? [make('span', 'server-fact', status.version)] : []));
  }).catch(() => { motd.textContent = 'Could not check the server.'; });
  return card;
}
