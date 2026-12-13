// IceCoins, weekly quests and the shop. The quest scroll and the shop bag sit next to the account in the top bar;
// the shop is a page where accessories can be tried on the player's own 3D skin before buying.
import { Check, Crown, Flame, Gem, Ghost, Glasses, Lock, PawPrint, Plus, ScrollText, ShoppingBag, Sparkles, Upload, Wind, X, createElement, type IconNode } from 'lucide';
import { giftButton } from './social-extras';
import { addThought, showIsland } from './island';
import type { SkinViewer } from 'skinview3d';
import { loadCosmetic, previewFile, wear, type Cosmetic } from './cosmetics3d';
import { isDoNotDisturb } from './friends';
import { CARD_BACKGROUNDS, backgroundTiles } from './backgrounds';
import { Image as ImageIcon } from 'lucide';

type Quest = { id: string; title: string; detail: string; goal: number; unit: string; reward: number; progress: number; claimed: boolean };
type Quests = { week: number; endsAt: number; quests: Quest[]; balance: number };
type Item = Cosmetic & { name: string; price: number; about: string; active: boolean; owned: boolean; equipped: boolean };
type Shop = { balance: number; admin: boolean; currency: string; buyable: boolean; packs: Array<{ id: string; coins: number; cents: number }>; items: Item[]; backgrounds?: Array<{ id: string; price: number; owned: boolean }> };
export type EconomyTools = {
  toast(text: string): void;
  errorText(error: unknown): string;
  openShop(): void;
  /** A fresh skinview3d viewer with the player's skin, for trying things on. */
  viewer(canvas: HTMLCanvasElement, width: number, height: number): Promise<SkinViewer | undefined>;
};

const request = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => window.launcher.communityRequest(method, path, body) as Promise<T>;
function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
const icon = (node: IconNode, size = 16) => createElement(node, { width: size, height: size, strokeWidth: 2, 'aria-hidden': 'true' });

/**
 * The IceCoin: the IceCore + mark with a dollar sign where the plus is. Made once on a canvas from the plus picture:
 * the green plus is taken out and a "$" in the same glossy green is drawn in its place.
 */
let coinPicture: Promise<string> | undefined;
function makeCoinPicture() {
  coinPicture ??= new Promise<string>((resolve) => {
    const image = new Image();
    image.onload = () => {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0, size, size);
      // Out with the plus: its pixels are the green ones (the bars are orange).
      const pixels = context.getImageData(0, 0, size, size);
      for (let at = 0; at < pixels.data.length; at += 4) {
        const [r, g, b] = [pixels.data[at], pixels.data[at + 1], pixels.data[at + 2]];
        if (g > r + 25 && g > b + 10) pixels.data[at + 3] = 0;
      }
      context.putImageData(pixels, 0, 0);
      // In with the dollar, where the plus was (top right), with a dark edge so it reads on the bars.
      const x = 92, y = 33;
      context.font = '900 74px "Space Grotesk", "DM Sans", Arial, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.lineJoin = 'round';
      context.lineWidth = 9;
      context.strokeStyle = '#0b2a17';
      context.strokeText('$', x, y + 2);
      const fill = context.createLinearGradient(x, y - 34, x, y + 34);
      fill.addColorStop(0, '#9dfab8');
      fill.addColorStop(0.45, '#3fd16f');
      fill.addColorStop(1, '#1a9a46');
      context.fillStyle = fill;
      context.fillText('$', x, y + 2);
      // A soft shine on the top half, like the plus has.
      context.save();
      context.globalCompositeOperation = 'source-atop';
      const shine = context.createLinearGradient(x, y - 34, x, y);
      shine.addColorStop(0, '#ffffff55');
      shine.addColorStop(1, '#ffffff00');
      context.fillStyle = shine;
      context.fillRect(x - 30, y - 36, 60, 36);
      context.restore();
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => resolve('./plus/icecore-plus-0.png');
    image.src = './plus/icecore-plus-0.png';
  });
  return coinPicture;
}

export function coin(size = 16) {
  const image = document.createElement('img');
  image.className = 'icecoin';
  image.width = size;
  image.height = size;
  image.alt = '';
  image.setAttribute('aria-hidden', 'true');
  void makeCoinPicture().then((url) => { image.src = url; });
  return image;
}
const coins = (amount: number) => amount.toLocaleString('en-US');

let tools: EconomyTools;
let balance: number | undefined;
const balanceTargets = new Set<HTMLElement>();
/** A new IceCoin balance (also from outside the shop, like buying a card background). */
export function setBalance(value: number) {
  balance = value;
  for (const target of balanceTargets) target.textContent = coins(value);
}

// ---- Weekly quests (the scroll in the top bar).

const questButton = make('button', 'topbar-icon quest-button');
const questDot = make('span', 'topbar-dot');
const questPanel = make('div', 'quest-panel');
const questList = make('div', 'quest-list');
let coinTarget: HTMLElement | undefined;
const questReset = make('span', 'quest-timer');
let questData: Quests | undefined;

/** Quests change on Monday 00:00 UTC, like on the server. */
function nextWeek() {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return today + (7 - ((now.getUTCDay() + 6) % 7)) * 86_400_000;
}
function untilText(time: number) {
  const left = Math.max(0, time - Date.now());
  const days = Math.floor(left / 86_400_000);
  const two = (value: number) => String(value).padStart(2, '0');
  const clock = `${two(Math.floor((left % 86_400_000) / 3_600_000))}:${two(Math.floor((left % 3_600_000) / 60_000))}:${two(Math.floor((left % 60_000) / 1000))}`;
  return days ? `${days}d ${clock}` : clock;
}
/** The countdown in the corner; at zero the next three quests come in. */
let renewing = false;
function tickTimer() {
  const ends = questData?.endsAt ?? nextWeek();
  questReset.textContent = untilText(ends);
  questReset.title = `New quests on ${new Date(ends).toLocaleString()}`;
  if (Date.now() >= ends && !renewing) {
    renewing = true;
    void loadQuests().finally(() => {
      renewing = false;
      if (questPanel.classList.contains('open')) { questPanel.classList.remove('play'); void questPanel.offsetWidth; questPanel.classList.add('play'); }
    });
  }
}
const amount = (quest: Quest, value: number) => (quest.unit === 'min' ? `${Math.floor(value / 60)} h ${value % 60 ? `${value % 60} min` : ''}`.trim() : String(value));

function drawQuests() {
  if (!questData) return;
  const ready = questData.quests.filter((quest) => quest.progress >= quest.goal && !quest.claimed).length;
  questDot.hidden = !ready;
  questButton.title = ready ? `Weekly quests · ${ready} reward${ready > 1 ? 's' : ''} to collect` : 'Weekly quests';
  tickTimer();
  const earned = questData.quests.filter((quest) => quest.claimed).reduce((sum, quest) => sum + quest.reward, 0);
  const total = questData.quests.reduce((sum, quest) => sum + quest.reward, 0);
  const summary = make('div', 'quest-summary');
  const bar = make('span', 'quest-summary-bar');
  bar.style.setProperty('--done', `${(earned / total) * 100}%`);
  const label = make('small');
  label.textContent = `${coins(earned)} of ${coins(total)} IceCoins collected this week`;
  summary.append(bar, label);
  questList.replaceChildren(summary, ...questData.quests.map((quest, index) => {
    const done = quest.progress >= quest.goal;
    const row = make('div', `quest${quest.claimed ? ' claimed' : done ? ' done' : ''}`);
    row.style.setProperty('--i', String(index));
    const text = make('div', 'quest-text');
    text.append(make('b', '', quest.title), make('small', '', quest.detail));
    const progress = make('div', 'quest-progress');
    const fill = make('span');
    fill.style.setProperty('--p', `${Math.min(100, (quest.progress / quest.goal) * 100)}%`);
    progress.append(fill);
    const count = make('small', 'quest-count', `${amount(quest, quest.progress)} / ${amount(quest, quest.goal)}`);
    text.append(progress);
    const foot = make('div', 'quest-foot');
    const reward = make('button', 'quest-reward');
    reward.type = 'button';
    reward.append(coin(15), make('span', '', coins(quest.reward)));
    if (quest.claimed) { reward.disabled = true; reward.prepend(icon(Check, 13)); reward.title = 'Collected'; }
    else if (!done) { reward.disabled = true; reward.title = 'Finish the quest to collect'; }
    else {
      reward.classList.add('ready');
      reward.title = 'Collect: the IceCoins go to your shop balance';
      reward.addEventListener('click', () => void claim(quest, reward));
    }
    foot.append(count, reward);
    row.append(text, foot);
    return row;
  }));
}

async function claim(quest: Quest, from: HTMLElement) {
  try {
    const result = await request<{ reward: number; balance: number }>('POST', '/v1/quests/claim', { quest: quest.id });
    burst(from, result.reward);
    setBalance(result.balance);
    await loadQuests();
  } catch (error) {
    tools.toast(tools.errorText(error));
  }
}

/** Coins fly from the reward to the balance. */
function burst(from: HTMLElement, reward: number) {
  const start = from.getBoundingClientRect();
  const end = (coinTarget ?? questButton).getBoundingClientRect();
  for (let index = 0; index < Math.min(12, 4 + Math.round(reward / 30)); index++) {
    const flying = make('span', 'coin-fly');
    flying.append(coin(18));
    flying.style.left = `${start.left + start.width / 2 - 9}px`;
    flying.style.top = `${start.top + start.height / 2 - 9}px`;
    flying.style.setProperty('--dx', `${end.left - start.left - start.width / 2 + (Math.random() * 20 - 10)}px`);
    flying.style.setProperty('--dy', `${end.top - start.top - start.height / 2}px`);
    flying.style.animationDelay = `${index * 45}ms`;
    document.body.append(flying);
    setTimeout(() => flying.remove(), 1200 + index * 45);
  }
  coinTarget?.classList.remove('bump');
  void coinTarget?.offsetWidth;
  coinTarget?.classList.add('bump');
}

async function loadQuests() {
  try {
    if (!await window.launcher.isCommunityConfigured()) return;
    questData = await request<Quests>('GET', '/v1/quests');
    setBalance(questData.balance);
    drawQuests();
  } catch {
    questList.replaceChildren(make('p', 'quest-empty', 'Quests are not online yet. The timer shows when the next ones start.'));
  }
}

function toggleQuests(open = !questPanel.classList.contains('open')) {
  questPanel.classList.toggle('open', open);
  questButton.setAttribute('aria-expanded', String(open));
  if (open) {
    if (questData) { questPanel.classList.remove('play'); void questPanel.offsetWidth; questPanel.classList.add('play'); }
    void loadQuests().then(() => { questPanel.classList.remove('play'); void questPanel.offsetWidth; questPanel.classList.add('play'); });
  }
}

// ---- The top bar: scroll (quests), bag (shop) and the balance.

export function startEconomy(next: EconomyTools) {
  tools = next;
  const wrap = document.querySelector('.profile-wrap');
  const crown = document.getElementById('adminCrown');
  if (!wrap || !crown) return;
  const bar = make('div', 'topbar-extras');
  const shopButton = make('button', 'topbar-icon shop-button');
  shopButton.type = 'button';
  shopButton.title = 'Shop';
  shopButton.setAttribute('aria-label', 'Shop');
  shopButton.append(icon(ShoppingBag, 18));
  shopButton.addEventListener('click', () => tools.openShop());
  questButton.type = 'button';
  questButton.setAttribute('aria-label', 'Weekly quests');
  questButton.setAttribute('aria-expanded', 'false');
  questButton.append(icon(ScrollText, 18), questDot);
  questDot.hidden = true;
  questButton.addEventListener('click', (event) => { event.stopPropagation(); toggleQuests(); });
  bar.append(questButton, shopButton);
  coinTarget = shopButton;
  crown.before(bar);

  // The scroll opens: the paper unrolls downwards, then the quests come in one by one.
  questPanel.setAttribute('role', 'dialog');
  questPanel.setAttribute('aria-label', 'Weekly quests');
  const head = make('div', 'quest-head');
  const title = make('div');
  const mark = make('span', 'quest-mark');
  mark.append(icon(ScrollText, 18));
  title.className = 'quest-title';
  title.append(make('h3', '', 'Weekly quests'), make('small', 'quest-reset', '3 new quests every week'));
  const timer = make('div', 'quest-timer-box');
  timer.append(make('small', '', 'New in'), questReset);
  head.append(mark, title, timer);
  tickTimer();
  setInterval(tickTimer, 1000);
  questPanel.append(make('span', 'quest-roll top'), head, questList, make('span', 'quest-roll bottom'));
  questList.replaceChildren(make('p', 'quest-empty', 'Loading quests…'));
  wrap.append(questPanel);
  document.addEventListener('click', (event) => { if (questPanel.classList.contains('open') && !questPanel.contains(event.target as Node)) toggleQuests(false); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && questPanel.classList.contains('open')) toggleQuests(false); });

  addThought(() => {
    if (!questData) return undefined;
    const ready = questData.quests.filter((quest) => quest.progress >= quest.goal && !quest.claimed);
    if (ready.length) return { kind: 'ai', title: `${ready.length} quest reward${ready.length > 1 ? 's' : ''} waiting`, text: 'Open the scroll at the top to collect your IceCoins.', action: () => toggleQuests(true) };
    const open = questData.quests.filter((quest) => !quest.claimed);
    if (!open.length) return { kind: 'ai', title: 'All weekly quests done', text: `New ones in ${untilText(questData.endsAt)}. Nice work.` };
    const closest = [...open].sort((left, right) => right.progress / right.goal - left.progress / left.goal)[0];
    const percent = Math.floor(closest.progress / closest.goal * 100);
    return percent >= 20 ? { kind: 'ai', title: `${percent}% of "${closest.title}"`, text: 'Keep going, the reward is close.', action: () => toggleQuests(true) } : undefined;
  });
  void loadQuests();
  // A finished quest shows a dot; checked every few minutes (quietly in "Do not disturb").
  let announced = new Set<string>();
  setInterval(async () => {
    await loadQuests();
    const ready = questData?.quests.filter((quest) => quest.progress >= quest.goal && !quest.claimed) ?? [];
    const fresh = ready.filter((quest) => !announced.has(quest.id));
    for (const quest of fresh) showIsland({ kind: 'quest', title: quest.title, text: 'Collect your IceCoins in the scroll', badge: `+${quest.reward}`, action: () => toggleQuests(true) });
    announced = new Set(ready.map((quest) => quest.id));
  }, 5 * 60_000);
}

// ---- The shop page.

const SLOTS: Array<{ id: string; label: string; node: IconNode }> = [
  { id: 'all', label: 'All', node: Sparkles }, { id: 'cape', label: 'Capes', node: Flame }, { id: 'hat', label: 'Hats', node: Crown },
  { id: 'wings', label: 'Wings', node: Wind }, { id: 'back', label: 'Back', node: Gem }, { id: 'face', label: 'Face', node: Glasses },
  { id: 'aura', label: 'Auras', node: Sparkles }, { id: 'pet', label: 'Pets', node: PawPrint },
];
const slotIcon = (slot: string) => SLOTS.find((entry) => entry.id === slot)?.node ?? Ghost;

let shopViewer: SkinViewer | undefined;
let takeOff: Array<() => void> = [];
let trying: string | undefined;

async function tryOn(items: Cosmetic[]) {
  const viewer = shopViewer;
  if (!viewer) return;
  for (const off of takeOff) off();
  takeOff = [];
  for (const item of items) {
    try {
      const object = await loadCosmetic(item);
      if (viewer !== shopViewer) return;
      takeOff.push(wear(viewer.playerObject, item.slot, object));
    } catch (error) {
      tools.toast(tools.errorText(error));
    }
  }
}

/** The balance in the top right corner of the shop; it stays there even when the shop cannot load. */
function showBalance(shop?: Shop) {
  const stageBalance = make('div', 'shop-balance');
  const balanceValue = make('b', '', coins(shop?.balance ?? balance ?? 0));
  balanceTargets.add(balanceValue);
  stageBalance.append(coin(22), balanceValue, make('small', '', 'IceCoins'));
  const getCoins = make('button', 'shop-get-coins');
  getCoins.type = 'button';
  getCoins.append(icon(Plus, 15), make('span', '', 'Get IceCoins'));
  getCoins.addEventListener('click', () => (shop ? openPacks(shop) : tools.toast('IceCoins can be bought when the shop is online.')));
  const balanceRow = make('div', 'shop-balance-row');
  balanceRow.append(stageBalance, getCoins);
  document.querySelector('#page-shop .page-heading .shop-balance-row')?.remove();
  document.querySelector('#page-shop .page-heading')?.append(balanceRow);
}

export async function renderShop(root: HTMLElement) {
  let shop: Shop;
  try {
    if (!await window.launcher.isCommunityConfigured()) throw new Error('The shop needs ICECORE Community.');
    shop = await request<Shop>('GET', '/v1/shop');
  } catch (error) {
    const box = make('div', 'content-panel shop-empty');
    const text = tools.errorText(error);
    box.append(icon(Lock, 28), make('p', '', /not found/i.test(text) ? 'The shop is not online yet. Come back soon.' : `${text} Sign in with a Minecraft account and open Community once.`));
    root.replaceChildren(box);
    showBalance();
    return;
  }
  setBalance(shop.balance);
  // Opened from somewhere that asked for a section (Profile → More backgrounds).
  let filter = sessionStorage.getItem('shopFilter') ?? 'all';
  sessionStorage.removeItem('shopFilter');

  // Left: the player, wearing what is equipped or being tried on.
  const stage = make('section', 'content-panel shop-stage');
  const canvas = make('canvas', 'shop-canvas');
  const stageNote = make('p', 'shop-stage-note', 'Click an item to try it on. Drag to turn.');
  showBalance(shop);
  stage.append(canvas, stageNote);

  // Right: filters and items.
  const side = make('section', 'shop-side');
  const filters = make('div', 'shop-filters');
  const grid = make('div', 'shop-grid');
  const tools_ = make('div', 'shop-tools');
  tools_.append(filters);
  if (shop.admin) {
    const add = make('button', 'tiny-action shop-add');
    add.type = 'button';
    add.append(icon(Plus, 15), make('span', '', 'Add item'));
    add.addEventListener('click', () => openUpload(() => void renderShop(root)));
    tools_.append(add);
  }
  side.append(tools_, grid);
  const layout = make('div', 'shop-layout');
  layout.append(stage, side);
  root.replaceChildren(layout);

  const equipped = () => shop.items.filter((item) => item.equipped);
  // Card backgrounds are sold here too, under their own chip.
  const chips = [...SLOTS.filter((slot) => slot.id === 'all' || shop.items.some((item) => item.slot === slot.id)), { id: 'backgrounds', label: 'Card backgrounds', node: ImageIcon }];
  const drawFilters = () => filters.replaceChildren(...chips.map((slot) => {
    const chip = make('button', `shop-filter${filter === slot.id ? ' active' : ''}`);
    chip.type = 'button';
    chip.append(icon(slot.node, 14), make('span', '', slot.label));
    chip.addEventListener('click', () => { filter = slot.id; drawFilters(); drawItems(); });
    return chip;
  }));

  const drawItems = () => {
    if (filter === 'backgrounds') {
      shop.backgrounds ??= CARD_BACKGROUNDS.filter((entry) => entry.price > 0).map((entry) => ({ id: entry.id, price: entry.price, owned: false }));
      const state = { balance: balance ?? shop.balance, backgrounds: shop.backgrounds };
      grid.replaceChildren(backgroundTiles(state, { toast: tools.toast, errorText: tools.errorText, coin, balance: setBalance }, () => undefined, false));
      return;
    }
    const items = shop.items.filter((item) => filter === 'all' || item.slot === filter);
    if (!items.length) {
      const empty = make('div', 'shop-none');
      empty.append(icon(ShoppingBag, 30), make('p', '', shop.items.length ? 'Nothing here yet.' : 'The shop opens soon. Collect IceCoins with weekly quests until then!'));
      grid.replaceChildren(empty);
      return;
    }
    grid.replaceChildren(...items.map((item, index) => {
      const card = make('article', `shop-item${trying === item.id ? ' trying' : ''}${item.equipped ? ' equipped' : ''}${item.active ? '' : ' hidden-item'}`);
      card.style.setProperty('--i', String(index));
      card.tabIndex = 0;
      const art = make('div', 'shop-item-art');
      art.append(icon(slotIcon(item.slot), 34));
      const name = make('b', '', item.name);
      const about = make('small', '', item.about || SLOTS.find((slot) => slot.id === item.slot)?.label || '');
      const foot = make('div', 'shop-item-foot');
      const action = make('button', 'shop-item-action');
      action.type = 'button';
      if (item.owned) {
        action.textContent = item.equipped ? 'Take off' : 'Wear';
        action.classList.toggle('on', item.equipped);
        action.addEventListener('click', async (event) => {
          event.stopPropagation();
          try {
            await request('POST', '/v1/shop/equip', { id: item.id, on: !item.equipped });
            for (const other of shop.items) if (other.slot === item.slot && other !== item && !item.equipped) other.equipped = false;
            item.equipped = !item.equipped;
            trying = undefined;
            void tryOn(equipped());
            drawItems();
          } catch (error) { tools.toast(tools.errorText(error)); }
        });
      } else {
        action.append(coin(15), make('span', '', item.price ? coins(item.price) : 'Free'));
        action.classList.toggle('short', (balance ?? 0) < item.price);
        action.addEventListener('click', async (event) => {
          event.stopPropagation();
          if ((balance ?? 0) < item.price) { tools.toast(`You need ${coins(item.price - (balance ?? 0))} more IceCoins. Weekly quests give them, or press Get IceCoins.`); return; }
          try {
            const result = await request<{ balance: number }>('POST', '/v1/shop/buy', { id: item.id });
            setBalance(result.balance);
            item.owned = true;
            tools.toast(`${item.name} is yours! Press Wear to put it on.`);
            drawItems();
          } catch (error) { tools.toast(tools.errorText(error)); }
        });
      }
      foot.append(action);
      if (item.price > 0 && item.active !== false) foot.append(giftButton(item, setBalance));
      if (shop.admin) {
        const hide = make('button', 'shop-admin-toggle', item.active ? 'Hide' : 'Show');
        hide.type = 'button';
        hide.addEventListener('click', async (event) => {
          event.stopPropagation();
          await request('POST', '/v1/shop/items/change', { id: item.id, active: !item.active }).catch((error) => tools.toast(tools.errorText(error)));
          item.active = !item.active;
          drawItems();
        });
        foot.append(hide);
      }
      card.append(art, name, about, foot);
      const preview = () => {
        trying = trying === item.id ? undefined : item.id;
        // What is worn stays on, except in the slot being tried.
        void tryOn(trying ? [...equipped().filter((other) => other.slot !== item.slot), item] : equipped());
        drawItems();
      };
      card.addEventListener('click', preview);
      card.addEventListener('keydown', (event) => { if (event.key === 'Enter') preview(); });
      return card;
    }));
  };
  drawFilters();
  drawItems();

  shopViewer?.dispose();
  shopViewer = await tools.viewer(canvas, 360, 470);
  if (shopViewer) {
    shopViewer.controls.enableZoom = false;
    void tryOn(equipped());
  } else stageNote.textContent = 'Pick a skin in Skins to see accessories on yourself.';
}

function modal(title: string) {
  const backdrop = make('div', 'shop-modal-backdrop');
  const box = make('div', 'shop-modal');
  const head = make('div', 'shop-modal-head');
  const close = make('button', 'friends-icon-button');
  close.type = 'button';
  close.title = 'Close';
  close.append(icon(X));
  head.append(make('h3', '', title), close);
  box.append(head);
  backdrop.append(box);
  const shut = () => backdrop.remove();
  close.addEventListener('click', shut);
  backdrop.addEventListener('mousedown', (event) => { if (event.target === backdrop) shut(); });
  document.addEventListener('keydown', function escape(event) { if (event.key === 'Escape') { shut(); document.removeEventListener('keydown', escape); } });
  document.body.append(backdrop);
  return { box, shut };
}

function openPacks(shop: Shop) {
  const { box } = modal('Get IceCoins');
  if (!shop.buyable) {
    box.append(make('p', 'shop-modal-note', 'Buying IceCoins is not open yet. Weekly quests give them for playing.'));
    return;
  }
  const price = (cents: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: shop.currency.toUpperCase() }).format(cents / 100);
  const list = make('div', 'coin-packs');
  shop.packs.forEach((pack, index) => {
    const card = make('button', `coin-pack${index === 2 ? ' best' : ''}`);
    card.type = 'button';
    const art = make('span', 'coin-pack-art');
    for (let stack = 0; stack < Math.min(4, index + 1); stack++) art.append(coin(30 + stack * 4));
    card.append(art, make('b', '', `${coins(pack.coins)} IceCoins`), make('span', 'coin-pack-price', price(pack.cents)));
    if (index === 2) card.append(make('span', 'coin-pack-tag', 'Best value'));
    card.addEventListener('click', async () => {
      try {
        await window.launcher.buyIceCoins(pack.id);
        tools.toast('Finish the payment in your browser. The IceCoins show up here a moment later.');
      } catch (error) { tools.toast(tools.errorText(error)); }
    });
    list.append(card);
  });
  box.append(list, make('p', 'shop-modal-note', 'Paid by card through Stripe. IceCoins are for cosmetics in ICECORE and cannot be exchanged back for money.'));
}

/** Admins add accessories: a Blockbench or Blender model, an optional texture, a slot and a price. */
function openUpload(done: () => void) {
  const { box, shut } = modal('Add a shop item');
  const form = make('form', 'shop-upload');
  const name = make('input', 'host-input');
  name.placeholder = 'Name (e.g. Frost Crown)';
  name.maxLength = 40;
  const slot = make('select', 'host-select');
  for (const entry of SLOTS.slice(1)) { const option = make('option', '', entry.label.replace(/s$/, '')); option.value = entry.id; slot.append(option); }
  const price = make('input', 'host-input');
  price.type = 'number'; price.min = '0'; price.placeholder = 'Price in IceCoins';
  const about = make('input', 'host-input');
  about.placeholder = 'Short description (optional)';
  about.maxLength = 200;
  const model = make('input');
  model.type = 'file'; model.accept = '.bbmodel,.json,.gltf,.glb';
  const texture = make('input');
  texture.type = 'file'; texture.accept = 'image/png';
  const canvas = make('canvas', 'shop-upload-canvas');
  const help = make('p', 'shop-modal-note', 'Blockbench: build hats around a player head (x −4…4, y 0…8 from the neck). Capes, wings and back items start at the neck too. Blender: export .glb, one block = 1 m.');
  const submit = make('button', 'primary-small', 'Upload and add');
  submit.type = 'submit';
  const row = (label: string, control: HTMLElement) => { const element = make('label', 'host-field'); element.append(make('span', 'host-field-label', label), control); return element; };
  form.append(row('Name', name), row('Slot', slot), row('Price', price), row('About', about), row('Model (.bbmodel, .glb, .gltf)', model), row('Texture (PNG, optional)', texture), canvas, help, submit);
  box.append(form);

  let viewer: SkinViewer | undefined;
  let off: (() => void) | undefined;
  const preview = async () => {
    const file = model.files?.[0];
    if (!file) return;
    viewer ??= await tools.viewer(canvas, 260, 300);
    if (!viewer) return;
    off?.();
    try {
      off = wear(viewer.playerObject, slot.value, await previewFile(file, texture.files?.[0]));
    } catch (error) {
      tools.toast(`Preview: ${tools.errorText(error)}`);
    }
  };
  model.addEventListener('change', () => void preview());
  texture.addEventListener('change', () => void preview());
  slot.addEventListener('change', () => void preview());
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const file = model.files?.[0];
    if (!file || !name.value.trim() || price.value === '') { tools.toast('Fill in the name, the price and pick a model.'); return; }
    submit.disabled = true;
    try {
      const uploadedModel = await window.launcher.uploadShopFile('model', new Uint8Array(await file.arrayBuffer()));
      const uploadedTexture = texture.files?.[0] ? await window.launcher.uploadShopFile('texture', new Uint8Array(await texture.files[0].arrayBuffer())) : undefined;
      await request('POST', '/v1/shop/items', { name: name.value.trim(), slot: slot.value, price: Number(price.value), about: about.value.trim(), model: uploadedModel.file, texture: uploadedTexture?.file });
      tools.toast(`${name.value.trim()} is in the shop.`);
      viewer?.dispose();
      shut();
      done();
    } catch (error) {
      tools.toast(tools.errorText(error));
    } finally {
      submit.disabled = false;
    }
  });
}
