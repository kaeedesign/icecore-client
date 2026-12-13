// The Profile page: the player card (a picture to save or share) and the launcher achievements.
import { Boxes, Calendar, Camera, Clock, Crown, Film, Gauge, Gift, Globe, Heart, History, Link, Lock, Mountain, Music, Package, Play, Search, Server, Settings, Share2, Sparkles, Trophy, createElement } from 'lucide';
import { showIsland } from './island';
import type { IconNode } from 'lucide';
import type { Achievement, PlayerStats } from '../shared/types';
import { el, errorText } from './extras';
import { isDoNotDisturb } from './friends';
import { chosenBackground, customPicture, loadOwned, openBackgroundPicker, paintBackground, paintBars } from './backgrounds';
import { coin, setBalance } from './economy';
import { Image as ImageIcon } from 'lucide';

const ICONS: Record<string, IconNode> = { play: Play, clock: Clock, crown: Crown, boxes: Boxes, package: Package, mountain: Mountain, globe: Globe, camera: Camera, gauge: Gauge, heart: Heart, search: Search, history: History, share: Share2, server: Server, link: Link, settings: Settings, music: Music, lock: Lock, sparkles: Sparkles, film: Film, gift: Gift };

export type ProfileTools = {
  player(): { name: string; skinUrl?: string };
  plus(): Promise<{ years: number; since?: number } | undefined>;
  /** The player in 3D, as on the Skins page. */
  figure(): Promise<HTMLCanvasElement | undefined>;
  /** A picture for behind the card: the banner of the instance played most. */
  photo(instanceName: string | undefined): string | undefined;
  share(file: File, title: string): Promise<void>;
  toast(message: string): void;
};

const hours = (ms: number) => {
  const total = Math.floor(ms / 3600000);
  return total >= 1 ? `${total} h` : `${Math.max(0, Math.round(ms / 60000))} min`;
};

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image'));
    image.src = url;
  });
}

type Part = [number, number, number, number];
/** Where each body part sits in a 64-pixel-wide skin: front face [x, y, w, h] for the base and the outer layer. */
function skinParts(slim: boolean, modern: boolean) {
  const arm = slim ? 3 : 4;
  const parts: Array<{ base: Part; outer?: Part; at: [number, number]; mirror?: boolean }> = [
    { base: [4, 20, 4, 12], outer: modern ? [4, 36, 4, 12] : undefined, at: [4, 20] },
    { base: modern ? [20, 52, 4, 12] : [4, 20, 4, 12], outer: modern ? [4, 52, 4, 12] : undefined, at: [8, 20], mirror: !modern },
    { base: [20, 20, 8, 12], outer: modern ? [20, 36, 8, 12] : undefined, at: [4, 8] },
    { base: [44, 20, arm, 12], outer: modern ? [44, 36, arm, 12] : undefined, at: [4 - arm, 8] },
    { base: modern ? [36, 52, arm, 12] : [44, 20, arm, 12], outer: modern ? [52, 52, arm, 12] : undefined, at: [12, 8], mirror: !modern },
    { base: [8, 8, 8, 8], outer: [40, 8, 8, 8], at: [4, 0] },
  ];
  return parts;
}

/** The whole player seen from the front, both layers, as crisp pixels. 16 units wide and 32 tall. */
function drawBody(context: CanvasRenderingContext2D, skin: HTMLImageElement, x: number, y: number, unit: number) {
  const probe = document.createElement('canvas');
  probe.width = skin.width;
  probe.height = skin.height;
  const probeContext = probe.getContext('2d') as CanvasRenderingContext2D;
  probeContext.drawImage(skin, 0, 0);
  const scale = skin.width / 64;
  const modern = skin.height === skin.width;
  // Slim (3-pixel) arms leave the last column of the arm's back empty.
  const slim = modern && probeContext.getImageData(Math.floor(55 * scale), Math.floor(25 * scale), 1, 1).data[3] === 0;
  context.imageSmoothingEnabled = false;
  const draw = (part: Part, at: [number, number], mirror: boolean | undefined, grow: number) => {
    const [sx, sy, sw, sh] = part;
    const dx = x + at[0] * unit - grow;
    const dy = y + at[1] * unit - grow;
    const dw = sw * unit + grow * 2;
    const dh = sh * unit + grow * 2;
    context.save();
    if (mirror) {
      context.translate(dx + dw, dy);
      context.scale(-1, 1);
      context.drawImage(skin, sx * scale, sy * scale, sw * scale, sh * scale, 0, 0, dw, dh);
    } else context.drawImage(skin, sx * scale, sy * scale, sw * scale, sh * scale, dx, dy, dw, dh);
    context.restore();
  };
  const parts = skinParts(slim, modern);
  for (const part of parts) draw(part.base, part.at, part.mirror, 0);
  for (const part of parts) if (part.outer) draw(part.outer, part.at, part.mirror, unit * 0.35);
}

/** The face of a skin, both layers, as crisp pixels. */
function drawHead(context: CanvasRenderingContext2D, skin: HTMLImageElement | undefined, x: number, y: number, size: number) {
  context.imageSmoothingEnabled = false;
  if (!skin) {
    context.fillStyle = '#2a3446';
    context.fillRect(x, y, size, size);
    return;
  }
  const unit = skin.width / 64;
  context.drawImage(skin, 8 * unit, 8 * unit, 8 * unit, 8 * unit, x, y, size, size);
  context.drawImage(skin, 40 * unit, 8 * unit, 8 * unit, 8 * unit, x - size * 0.06, y - size * 0.06, size * 1.12, size * 1.12);
}

/** A small picture of the player's face, for the world map. */
export async function faceOf(skinUrl: string | undefined) {
  if (!skinUrl) return undefined;
  const skin = await loadImage(skinUrl).catch(() => undefined);
  if (!skin) return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 36;
  drawHead(canvas.getContext('2d') as CanvasRenderingContext2D, skin, 2, 2, 32);
  return canvas.toDataURL('image/png');
}

/** A lucide icon as a picture, to draw on the card. */
function iconImage(node: IconNode, colour: string) {
  const svg = createElement(node);
  svg.setAttribute('stroke', colour);
  svg.setAttribute('width', '48');
  svg.setAttribute('height', '48');
  return loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.outerHTML)}`).catch(() => undefined);
}

function roundRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
}

const SANS = '"DM Sans", Segoe UI, sans-serif';
const DISPLAY = '"Space Grotesk", "DM Sans", sans-serif';

/** The colours of the launcher's look, so the card matches the theme the player picked. */
function themeColours() {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => {
    const value = style.getPropertyValue(name).trim();
    return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  };
  return { accent: read('--accent', '#6fc3ff'), left: read('--glow-left', '#2a7dff'), right: read('--glow-right', '#a02fe8') };
}

function loadPhoto(url: string | undefined) {
  const fallback = () => {
    const pattern = document.createElement('canvas');
    pattern.width = 1200;
    pattern.height = 630;
    paintBars(pattern.getContext('2d')!, 1200, 630);
    return loadImage(pattern.toDataURL()).catch(() => undefined);
  };
  if (!url) return fallback();
  return new Promise<HTMLImageElement | undefined>((resolve) => {
    const image = new Image();
    // Without CORS the card could not be saved, so a photo that does not allow it is replaced by the pattern.
    if (!url.startsWith('data:')) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => void fallback().then(resolve);
    image.src = url;
  });
}

function cover(context: CanvasRenderingContext2D, image: HTMLImageElement, width: number, height: number) {
  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
}

/** The part of a picture that is not see-through. */
function opaqueBox(canvas: HTMLCanvasElement) {
  const data = (canvas.getContext('2d') as CanvasRenderingContext2D).getImageData(0, 0, canvas.width, canvas.height).data;
  let minX = canvas.width, minY = canvas.height, maxX = -1, maxY = -1;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (data[(y * canvas.width + x) * 4 + 3] < 16) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return maxX < 0 ? { x: 0, y: 0, width: canvas.width, height: canvas.height } : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

type CardPlus = { years: number; since?: number } | undefined;
/** How long someone has had IceCore +: days in the first month, then months, then whole years. */
function memberFor(plus: { years: number; since?: number }) {
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
  if (!plus.since) return plural(Math.max(1, Math.floor(plus.years)), 'year');
  const start = new Date(plus.since);
  const now = new Date();
  let months = (now.getFullYear() - start.getFullYear()) * 12 + now.getMonth() - start.getMonth();
  if (now.getDate() < start.getDate()) months--;
  if (months < 1) return plural(Math.max(1, Math.floor((now.getTime() - start.getTime()) / 86_400_000)), 'day');
  if (months < 12) return plural(months, 'month');
  return plural(Math.floor(months / 12), 'year');
}
const longDate = (time: number) => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

async function drawCard(canvas: HTMLCanvasElement, name: string, skinUrl: string | undefined, figure: HTMLCanvasElement | undefined, stats: PlayerStats, achievements: Achievement[], plus: CardPlus, photoUrl: string | undefined) {
  await Promise.all(['700 64px "Space Grotesk"', '600 20px "DM Sans"', '800 14px "DM Sans"'].map((font) => document.fonts.load(font).catch(() => undefined)));
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  // Drawn at twice the size, so the card stays sharp when it fills a wide window.
  const width = 1200;
  const height = 630;
  canvas.width = width * 2;
  canvas.height = height * 2;
  context.setTransform(2, 0, 0, 2, 0, 0);
  const theme = themeColours();
  const background = chosenBackground();
  const [photo, skin, logo] = await Promise.all([
    background === 'world' ? loadPhoto(photoUrl) : background === 'custom' ? loadPhoto(customPicture()) : Promise.resolve(undefined),
    skinUrl ? loadImage(skinUrl).catch(() => undefined) : Promise.resolve(undefined),
    loadImage(document.querySelector<HTMLImageElement>('img.brand-mark')?.src ?? './icemedia-logo.png').catch(() => undefined),
  ]);

  // The photo, darkened like the instance banner, with the theme's two glows.
  context.fillStyle = '#05070a';
  context.fillRect(0, 0, width, height);
  // A painted background (bought in the shop, or the theme glow) is brighter, so it gets a lighter shade.
  const painted = paintBackground(background, context, width, height, theme);
  if (!painted && photo) {
    context.save();
    context.filter = 'blur(2px) saturate(1.1)';
    cover(context, photo, width, height);
    context.restore();
  }
  const shade = context.createLinearGradient(0, 0, width, 0);
  shade.addColorStop(0, painted ? '#05070a10' : '#05070a66');
  shade.addColorStop(0.38, painted ? '#05070a66' : '#05070acc');
  shade.addColorStop(1, painted ? '#05070ac4' : '#05070af2');
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);
  const bottom = context.createLinearGradient(0, height * 0.45, 0, height);
  bottom.addColorStop(0, '#05070a00');
  bottom.addColorStop(1, '#05070ae6');
  context.fillStyle = bottom;
  context.fillRect(0, 0, width, height);
  const glow = (x: number, y: number, radius: number, colour: string) => {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `${colour}55`);
    gradient.addColorStop(1, `${colour}00`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  };
  if (!painted) {
    glow(-40, height + 40, 520, theme.left);
    glow(width + 40, -40, 520, theme.right);
  }

  // The brand, top left, like the launcher's sidebar.
  if (logo) context.drawImage(logo, 44, 40, 38, 38);
  context.fillStyle = '#edf6ff';
  context.font = `700 20px ${DISPLAY}`;
  context.fillText('ICECORE', 92, 58);
  context.fillStyle = '#92a7b9';
  context.font = `700 11px ${SANS}`;
  context.letterSpacing = '3px';
  context.fillText('CLIENT', 93, 76);
  context.letterSpacing = '0px';

  // The player in 3D as on the Skins page, big: head, arms and body; the legs fade into the dark below.
  const centreX = 250;
  const top = 70;
  const tall = 740;
  if (figure) {
    context.save();
    context.shadowColor = '#000000a6';
    context.shadowBlur = 40;
    context.shadowOffsetY = 12;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    // Only the player, without the empty space around it.
    const box = opaqueBox(figure);
    const scale = tall / box.height;
    context.drawImage(figure, box.x, box.y, box.width, box.height, centreX - (box.width * scale) / 2, top, box.width * scale, box.height * scale);
    context.restore();
  } else if (skin) {
    drawBody(context, skin, centreX - 8 * 24, top, 24);
  } else drawHead(context, undefined, centreX - 100, 160, 200);
  const fade = context.createLinearGradient(0, 400, 0, 560);
  fade.addColorStop(0, '#05070a00');
  fade.addColorStop(0.45, '#05070acc');
  fade.addColorStop(1, '#05070a');
  context.fillStyle = fade;
  context.fillRect(0, 400, width, height - 400);

  // Who it is: breadcrumb, name, favourite instance.
  const left = 500;
  const right = 1150;
  context.fillStyle = '#92a7b9';
  context.font = `800 13px ${SANS}`;
  context.letterSpacing = '3px';
  context.fillText('ICECORE / PLAYER CARD', left, 118);
  context.letterSpacing = '0px';
  context.fillStyle = '#ffffff';
  context.font = `700 64px ${DISPLAY}`;
  const nameRoom = right - left - (plus ? 70 : 0);
  const nameWidth = Math.min(nameRoom, context.measureText(name).width);
  context.save();
  context.shadowColor = '#00000099';
  context.shadowBlur = 18;
  context.fillText(name, left - 3, 182, nameRoom);
  context.restore();
  if (plus) {
    const badge = await loadImage(`./plus/icecore-plus-${Math.max(0, Math.min(6, Math.floor(plus.years)))}.png`).catch(() => undefined);
    if (badge) context.drawImage(badge, left + nameWidth + 14, 136, 50, 50);
  }
  context.fillStyle = '#c3d2df';
  context.font = `500 20px ${SANS}`;
  // How long this player has used the launcher, for everyone; IceCore + shows in the tile below.
  context.fillText(`${plus ? 'IceCore+ member' : 'ICECORE player'}${stats.memberSince ? ` · ${memberFor({ years: 0, since: stats.memberSince })}` : ''}`, left, 220, right - left);

  // Four facts on glass, like the launcher's panels.
  const tiles: Array<[string, string, IconNode]> = [
    ['Member since', longDate(stats.memberSince), Calendar],
    ['IceCore+ for', plus ? memberFor(plus) : 'Not yet', Crown],
    ['Time played', hours(stats.playtimeMs), Clock],
    ['Plays most', stats.favorite?.name ?? '—', Heart],
  ];
  const gap = 14;
  const tileWidth = (right - left - gap) / 2;
  const tileHeight = 92;
  const icons = await Promise.all(tiles.map(([, , node]) => iconImage(node, theme.accent)));
  tiles.forEach(([label, value], index) => {
    const x = left + (index % 2) * (tileWidth + gap);
    const y = 254 + Math.floor(index / 2) * (tileHeight + gap);
    roundRect(context, x, y, tileWidth, tileHeight, 16);
    context.fillStyle = '#0c1b2ab3';
    context.fill();
    context.strokeStyle = '#ffffff1f';
    context.lineWidth = 1;
    context.stroke();
    roundRect(context, x + 16, y + 20, 52, 52, 14);
    context.fillStyle = `${theme.accent}1f`;
    context.fill();
    const image = icons[index];
    if (image) context.drawImage(image, x + 29, y + 33, 26, 26);
    context.fillStyle = '#92a7b9';
    context.font = `800 12px ${SANS}`;
    context.letterSpacing = '2px';
    context.fillText(label.toUpperCase(), x + 84, y + 38, tileWidth - 100);
    context.letterSpacing = '0px';
    context.fillStyle = '#edf6ff';
    context.font = `700 26px ${DISPLAY}`;
    context.fillText(value, x + 84, y + 72, tileWidth - 100);
  });

  // Achievements: a bar in the theme's colours and the newest three.
  const unlocked = achievements.filter((entry) => entry.unlocked);
  const barY = 486;
  context.fillStyle = '#edf6ff';
  context.font = `700 17px ${SANS}`;
  context.fillText('Achievements', left, barY);
  context.fillStyle = '#c3d2df';
  context.textAlign = 'right';
  context.fillText(`${unlocked.length} of ${achievements.length}`, right, barY);
  context.textAlign = 'left';
  roundRect(context, left, barY + 12, right - left, 8, 4);
  context.fillStyle = '#ffffff1a';
  context.fill();
  if (unlocked.length) {
    const fill = context.createLinearGradient(left, 0, right, 0);
    fill.addColorStop(0, theme.accent);
    fill.addColorStop(1, theme.right);
    roundRect(context, left, barY + 12, Math.max(8, ((right - left) * unlocked.length) / Math.max(1, achievements.length)), 8, 4);
    context.fillStyle = fill;
    context.fill();
  }
  const newest = [...unlocked].sort((a, b) => (b.unlocked ?? 0) - (a.unlocked ?? 0)).slice(0, 3);
  const trophy = await iconImage(Trophy, theme.accent);
  let chipX = left;
  context.font = `600 15px ${SANS}`;
  for (const entry of newest) {
    const chipWidth = Math.min(context.measureText(entry.title).width + 52, right - chipX);
    if (chipWidth < 90) break;
    roundRect(context, chipX, barY + 36, chipWidth, 36, 18);
    context.fillStyle = '#0c1b2ab3';
    context.fill();
    context.strokeStyle = '#ffffff1f';
    context.stroke();
    if (trophy) context.drawImage(trophy, chipX + 14, barY + 46, 16, 16);
    context.fillStyle = '#edf6ff';
    context.fillText(entry.title, chipX + 38, barY + 59, chipWidth - 52);
    chipX += chipWidth + 10;
  }
}

export async function renderProfile(root: HTMLElement, tools: ProfileTools) {
  root.replaceChildren(el('div', 'file-entry', 'Loading…'));
  let profile: Awaited<ReturnType<typeof window.launcher.playerProfile>>;
  try {
    profile = await window.launcher.playerProfile();
  } catch (error) {
    root.replaceChildren(el('div', 'file-entry', errorText(error)));
    return;
  }
  const player = tools.player();
  const [plus, figure] = await Promise.all([tools.plus().catch(() => undefined), tools.figure().catch(() => undefined)]);
  const cardPanel = el('section', 'content-panel profile-card-panel');
  const canvas = document.createElement('canvas');
  canvas.className = 'profile-card';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Player card of ${player.name}`);
  const photoUrl = tools.photo(profile.stats.favorite?.name);
  const redraw = () => drawCard(canvas, player.name, player.skinUrl, figure, profile.stats, profile.list, plus, photoUrl);
  // Which backgrounds are owned, so a bought one shows (quietly; the free ones work without it).
  await loadOwned().catch(() => undefined);
  await redraw();
  const actions = el('div', 'profile-actions');
  const save = el('button', 'tiny-action', 'Save as picture');
  save.type = 'button';
  save.addEventListener('click', () => {
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${player.name}-icecore-card.png`;
    link.click();
  });
  const share = el('button', 'primary-small', 'Share in Community');
  share.type = 'button';
  share.addEventListener('click', async () => {
    share.disabled = true;
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('The card could not be drawn.');
      await tools.share(new File([blob], 'player-card.png', { type: 'image/png' }), `${player.name}'s player card`);
    } catch (error) {
      tools.toast(errorText(error));
    } finally {
      share.disabled = false;
    }
  });
  const pick = el('button', 'tiny-action profile-bg-button');
  pick.type = 'button';
  pick.append(createElement(ImageIcon, { width: 15, height: 15, 'stroke-width': 2.2, 'aria-hidden': 'true' }), document.createTextNode('Background'));
  pick.addEventListener('click', () => void openBackgroundPicker({ toast: tools.toast, errorText, coin, balance: setBalance, photo: photoUrl, plus: Boolean(plus), openShop: () => { sessionStorage.setItem('shopFilter', 'backgrounds'); document.querySelector<HTMLButtonElement>('.shop-button')?.click(); } }, () => void redraw()));
  actions.append(save, pick, share);
  cardPanel.append(el('div', 'panel-title', 'Player card'), el('p', 'panel-description', 'Your ICECORE story in one picture: save it or show it in Community.'), canvas, actions);

  const list = profile.list;
  const done = list.filter((entry) => entry.unlocked).length;
  const achievementsPanel = el('section', 'content-panel');
  const grid = el('div', 'achievement-grid');
  for (const entry of [...list].sort((left, right) => Number(Boolean(right.unlocked)) - Number(Boolean(left.unlocked)))) {
    const card = el('article', `achievement${entry.unlocked ? ' unlocked' : ''}${entry.secret ? ' secret' : ''}`);
    const badge = el('span', 'achievement-badge');
    const svg = createElement(ICONS[entry.icon] ?? Trophy);
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    badge.append(svg);
    const text = el('div');
    text.append(el('b', '', entry.title), el('small', '', entry.text));
    if (!entry.unlocked && entry.goal > 1) {
      const bar = el('div', 'achievement-progress');
      const fill = el('i');
      fill.style.width = `${Math.round((entry.value / entry.goal) * 100)}%`;
      bar.append(fill);
      text.append(bar, el('small', 'achievement-count', `${entry.value} / ${entry.goal}`));
    }
    if (entry.unlocked) text.append(el('small', 'achievement-date', `Unlocked ${new Date(entry.unlocked).toLocaleDateString()}`));
    card.append(badge, text);
    grid.append(card);
  }
  achievementsPanel.append(el('div', 'panel-title', `Achievements · ${done} of ${list.length}`), el('p', 'panel-description', 'Earned by playing and by using the launcher.'), grid);
  root.replaceChildren(cardPanel, achievementsPanel);
}

/** Shows newly unlocked achievements; many at once (the first time) become one message. */
export function announceAchievements(fresh: Achievement[], toast: (message: string) => void) {
  // "Do not disturb": they still unlock, and Profile shows them, but nothing pops up.
  if (!fresh.length || isDoNotDisturb()) return;
  if (fresh.length > 2) {
    toast(`You unlocked ${fresh.length} achievements! See them in Profile.`);
    return;
  }
  if (document.querySelector('.island')) {
    for (const entry of fresh) showIsland({ kind: 'achievement', title: entry.title, text: entry.text, icon: ICONS[entry.icon] ?? Trophy });
    return;
  }
  for (const entry of fresh) {
    document.querySelector('.achievement-pop')?.remove();
    const pop = el('aside', 'achievement-pop');
    pop.setAttribute('role', 'status');
    const svg = createElement(ICONS[entry.icon] ?? Trophy);
    svg.setAttribute('width', '22');
    svg.setAttribute('height', '22');
    const text = el('div');
    text.append(el('small', '', 'ACHIEVEMENT UNLOCKED'), el('b', '', entry.title), el('span', '', entry.text));
    pop.append(svg, text);
    document.body.append(pop);
    window.setTimeout(() => pop.remove(), 6000);
  }
}
