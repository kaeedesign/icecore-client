/** Holiday effects behind the whole launcher: snow at Christmas, fireworks at New Year, lanterns and fireworks
 * at Chinese New Year, pumpkins and bats at Halloween, hearts, clovers and Easter eggs. One canvas behind
 * everything, about 30 frames a second, and it rests while the launcher is hidden or "reduce motion" is on. */

export type Backdrop = 'snow' | 'pumpkins' | 'fireworks' | 'lunar' | 'hearts' | 'clovers' | 'spring';

/** Chinese New Year's day, by year (it moves with the moon). */
const LUNAR: Record<number, [number, number]> = {
  2025: [0, 29], 2026: [1, 17], 2027: [1, 6], 2028: [0, 26], 2029: [1, 13], 2030: [1, 3], 2031: [0, 23], 2032: [1, 11], 2033: [0, 31], 2034: [1, 19], 2035: [1, 8],
};
const DAY = 86_400_000;

function easter(year: number) {
  // Anonymous Gregorian algorithm.
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1, day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month, day);
}

/** What the date calls for, if anything. */
export function backdropFor(now = new Date()): Backdrop | undefined {
  const month = now.getMonth(), date = now.getDate(), year = now.getFullYear();
  const today = new Date(year, month, date).getTime();
  const near = (day: Date, before: number, after: number) => today >= day.getTime() - before * DAY && today <= day.getTime() + after * DAY;
  const lunar = LUNAR[year];
  if (lunar && near(new Date(year, lunar[0], lunar[1]), 1, 6)) return 'lunar';
  if ((month === 11 && date === 31) || (month === 0 && date === 1)) return 'fireworks';
  if (month === 10 && date === 11) return 'fireworks';
  if (month === 11 || (month === 0 && date <= 10)) return 'snow';
  if (month === 1 && date >= 13 && date <= 15) return 'hearts';
  if (month === 2 && date >= 16 && date <= 18) return 'clovers';
  if (near(easter(year), 3, 1)) return 'spring';
  if (month === 9) return 'pumpkins';
  return undefined;
}

// ---- Drawing ------------------------------------------------------------------------------------------------------

type Faller = { x: number; y: number; vx: number; vy: number; size: number; rot: number; spin: number; phase: number; sprite?: HTMLCanvasElement; alpha: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
type Rocket = { x: number; y: number; vy: number; top: number; color: string; palette: string[] };
type Floater = { x: number; y: number; vy: number; sway: number; phase: number; size: number; sprite: HTMLCanvasElement };
type Bat = { x: number; y: number; vx: number; phase: number; size: number };

const sprites = new Map<string, HTMLCanvasElement>();
function sprite(glyph: string, size: number) {
  const key = `${glyph}:${size}`;
  let made = sprites.get(key);
  if (!made) {
    made = document.createElement('canvas');
    made.width = made.height = Math.ceil(size * 1.4);
    const context = made.getContext('2d')!;
    context.font = `${size}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(glyph, made.width / 2, made.height / 2 + size * .06);
    sprites.set(key, made);
  }
  return made;
}

/** A soft round flake that glows a little. */
function softFlake(radius: number) {
  const key = `soft:${radius}`;
  let made = sprites.get(key);
  if (!made) {
    made = document.createElement('canvas');
    const size = Math.ceil(radius * 4);
    made.width = made.height = size;
    const context = made.getContext('2d')!;
    const glow = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(.25, '#f4f9ffee');
    glow.addColorStop(.5, '#dceeff55');
    glow.addColorStop(1, '#dceeff00');
    context.fillStyle = glow;
    context.fillRect(0, 0, size, size);
    sprites.set(key, made);
  }
  return made;
}
/** A six-armed snow crystal with little branches. */
function crystal(size: number) {
  const key = `crystal:${size}`;
  let made = sprites.get(key);
  if (!made) {
    made = document.createElement('canvas');
    const box = Math.ceil(size * 2.4);
    made.width = made.height = box;
    const context = made.getContext('2d')!;
    context.translate(box / 2, box / 2);
    context.strokeStyle = '#f5fbff';
    context.lineCap = 'round';
    context.lineWidth = Math.max(1, size / 9);
    context.shadowColor = '#bfe3ffcc';
    context.shadowBlur = size / 3;
    for (let arm = 0; arm < 6; arm++) {
      context.save();
      context.rotate((arm * Math.PI) / 3);
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(0, -size);
      for (const at of [.45, .7]) {
        const branch = size * (at === .45 ? .32 : .22);
        context.moveTo(0, -size * at);
        context.lineTo(-branch * .8, -size * at - branch);
        context.moveTo(0, -size * at);
        context.lineTo(branch * .8, -size * at - branch);
      }
      context.stroke();
      context.restore();
    }
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(0, 0, size / 7, 0, Math.PI * 2);
    context.fill();
    sprites.set(key, made);
  }
  return made;
}

const FALLING: Partial<Record<Backdrop, { glyphs: string[]; count: number; speed: [number, number]; size: [number, number] }>> = {
  pumpkins: { glyphs: ['🎃', '🎃', '🍬', '🍂'], count: 16, speed: [25, 50], size: [16, 26] },
  hearts: { glyphs: ['❤️', '💕', '💖', '🌹'], count: 20, speed: [-30, -15], size: [14, 24] },
  clovers: { glyphs: ['🍀', '☘️', '🌿'], count: 18, speed: [25, 45], size: [14, 22] },
  spring: { glyphs: ['🥚', '🐣', '🌷', '🌸', '🐰'], count: 18, speed: [22, 40], size: [16, 24] },
};
const FIREWORK_COLORS = ['#ff4d6d', '#ffd166', '#4cc9f0', '#80ffdb', '#c77dff', '#ffffff', '#f72585'];
const LUNAR_COLORS = ['#ff2e2e', '#ffcc33', '#ff7b00', '#ffe8a3', '#ff4040'];

const canvas = document.createElement('canvas');
canvas.className = 'holiday-fx';
canvas.setAttribute('aria-hidden', 'true');
const context = canvas.getContext('2d')!;
let kind: Backdrop | undefined;
let width = 0, height = 0;
let fallers: Faller[] = [];
let sparks: Spark[] = [];
let rockets: Rocket[] = [];
let floaters: Floater[] = [];
let bats: Bat[] = [];
let nextRocket = 0, nextBat = 0;
let frame = 0, last = 0, cleared = false;

const rand = (low: number, high: number) => low + Math.random() * (high - low);
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

function resize() {
  width = canvas.width = window.innerWidth;
  height = canvas.height = window.innerHeight;
}

function newFaller(anywhere: boolean): Faller {
  const setup = kind ? FALLING[kind] : undefined;
  const rising = (setup?.speed[0] ?? 1) < 0;
  if (!setup) {
    // Snow: far flakes are small, slow and faint; near ones bigger and brighter; now and then a real crystal.
    const isCrystal = Math.random() < .16;
    const depth = Math.random();
    const size = isCrystal ? Math.round(rand(6, 12)) : Math.round(1 + depth * 3);
    return {
      x: rand(0, width), y: anywhere ? rand(0, height) : -30, vx: rand(-6, 6), vy: isCrystal ? rand(22, 38) : 14 + depth * 34, size,
      rot: rand(0, Math.PI * 2), spin: isCrystal ? rand(-.6, .6) : 0, phase: rand(0, Math.PI * 2),
      sprite: isCrystal ? crystal(size) : softFlake(size), alpha: isCrystal ? rand(.65, .95) : .35 + depth * .6,
    };
  }
  const size = rand(setup.size[0], setup.size[1]);
  const vy = rand(setup.speed[0], setup.speed[1]);
  return {
    x: rand(0, width), y: anywhere ? rand(0, height) : rising ? height + 30 : -30, vx: rand(-8, 8), vy, size,
    rot: rand(0, Math.PI * 2), spin: rand(-1, 1), phase: rand(0, Math.PI * 2),
    sprite: sprite(pick(setup.glyphs), Math.round(size)), alpha: rand(.55, .9),
  };
}

function burst(x: number, y: number, palette: string[], big = false) {
  const count = big ? 90 : 60;
  const color = pick(palette);
  const second = pick(palette);
  for (let index = 0; index < count; index++) {
    const angle = (index / count) * Math.PI * 2 + rand(-.05, .05);
    const speed = rand(80, big ? 290 : 220);
    sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0, max: rand(1.1, 1.8), color: index % 3 ? color : second, size: rand(1.8, 3.2) });
  }
}

function start(next: Backdrop | undefined) {
  kind = next;
  fallers = [];
  sparks = [];
  rockets = [];
  floaters = [];
  bats = [];
  if (!kind) { canvas.remove(); return; }
  if (!canvas.isConnected) document.body.prepend(canvas);
  resize();
  const count = kind === 'snow' ? Math.round(Math.min(140, width * height / 14000)) : FALLING[kind]?.count ?? 0;
  fallers = Array.from({ length: count }, () => newFaller(true));
  if (kind === 'lunar') {
    // Each lantern keeps its own lane and height, so they never bump into each other.
    floaters = Array.from({ length: 8 }, (_, index) => ({ x: (index + .5) / 8 * width, y: ((index * .618) % 1) * height, vy: 16, sway: 10, phase: index * 1.3, size: 28, sprite: sprite('🏮', 26) }));
  }
  nextRocket = performance.now() + 600;
  nextBat = performance.now() + 2000;
  last = performance.now();
  if (!frame) frame = requestAnimationFrame(tick);
}

/** Snow and fireworks stand still while the launcher is hidden, or while you use another window (the game). */
function resting() {
  return document.hidden || !document.hasFocus() || document.body.classList.contains('resting') || document.documentElement.hasAttribute('data-still');
}

/** Everything that counts as "something on screen" (panels, cards, buttons, inputs, pictures, the island, text),
 * with the corner radius to cut it out with. Found again whenever the page changes; their positions are read every
 * frame, so scrolling, sliding panels and opening windows never let an effect slip over them. */
let blockers: Array<{ element: Element; radius: number }> = [];
let blockersDirty = true, blockersAt = 0;
const SOLID_TAGS = new Set(['IMG', 'CANVAS', 'VIDEO', 'SVG', 'svg', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'IFRAME']);

function findBlockers() {
  const found: typeof blockers = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT, {
    // Skip whole hidden subtrees (other pages, closed menus) in one go.
    acceptNode: (node) => node === canvas ? NodeFilter.FILTER_REJECT : (node as HTMLElement).getClientRects().length ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
  });
  for (let node = walker.nextNode() as Element | null; node; node = walker.nextNode() as Element | null) {
    const box = node.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    const style = getComputedStyle(node);
    // Invisible things and pure decoration (glows the mouse passes through) don't count.
    if (style.visibility === 'hidden' || Number(style.opacity) === 0 || (style.pointerEvents === 'none' && !SOLID_TAGS.has(node.tagName))) continue;
    const painted = (style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'transparent') || style.backgroundImage !== 'none'
      || style.backdropFilter !== 'none' || style.boxShadow !== 'none' || (parseFloat(style.borderTopWidth) > 0 && parseFloat(style.borderLeftWidth) > 0) || SOLID_TAGS.has(node.tagName);
    const text = [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent!.trim());
    // Only a wrapper that fills the whole window is skipped (it would cut out everything); big panels still count.
    const wholeWindow = box.width >= innerWidth * .95 && box.height >= innerHeight * .9;
    if ((painted || text) && !wholeWindow) found.push({ element: node, radius: Math.min(18, (parseFloat(style.borderTopLeftRadius) || 2) + 6) });
  }
  blockers = found;
}

// Any change to the page (a new page, a menu or window opening, a class flip) means look again on the next frame.
new MutationObserver(() => { blockersDirty = true; }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] });

function cutOutPanels(now: number) {
  // Look again when something changed (at most ~6 times a second) and every 2 s anyway.
  if ((blockersDirty && now - blockersAt > 150) || now - blockersAt > 2000) { blockersDirty = false; blockersAt = now; findBlockers(); }
  if (!blockers.length) return;
  context.save();
  context.globalCompositeOperation = 'destination-out';
  context.globalAlpha = 1;
  context.fillStyle = '#000';
  // A soft edge so things fade as they slip behind a panel instead of being sliced.
  context.shadowColor = '#000';
  context.shadowBlur = 14;
  context.beginPath();
  for (const { element, radius } of blockers) {
    const box = element.getBoundingClientRect();
    if (box.width < 2 || box.bottom < -20 || box.top > height + 20 || box.right < -20 || box.left > width + 20) continue;
    context.roundRect(box.left - 8, box.top - 8, box.width + 16, box.height + 16, radius);
  }
  context.fill();
  context.restore();
}

function tick(now: number) {
  frame = 0;
  if (!kind) return;
  if (resting()) {
    // Looks again twice a second instead of every frame: nothing is drawn, nothing is used.
    last = now;
    if (!cleared) { context.clearRect(0, 0, width, height); cleared = true; }
    frame = window.setTimeout(() => { frame = requestAnimationFrame(tick); }, 500);
    return;
  }
  cleared = false;
  // About 30 frames a second is plenty for drifting things.
  if (now - last < 32) { frame = requestAnimationFrame(tick); return; }
  const step = Math.min(.1, (now - last) / 1000);
  last = now;
  context.clearRect(0, 0, width, height);

  for (const item of fallers) {
    item.phase += step;
    item.x += (item.vx + Math.sin(item.phase * 1.3) * 12) * step;
    item.y += item.vy * step;
    item.rot += item.spin * step;
    const gone = item.vy > 0 ? item.y > height + 40 : item.y < -40;
    if (gone || item.x < -40 || item.x > width + 40) Object.assign(item, newFaller(false));
    context.globalAlpha = item.alpha;
    if (item.sprite) {
      context.save();
      context.translate(item.x, item.y);
      context.rotate(kind === 'snow' ? item.rot : Math.sin(item.rot) * .5);
      context.drawImage(item.sprite, -item.sprite.width / 2, -item.sprite.height / 2);
      context.restore();
    } else {
      context.fillStyle = '#f8fafc';
      context.beginPath();
      context.arc(item.x, item.y, item.size, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.globalAlpha = 1;

  if (kind === 'lunar') {
    for (const lantern of floaters) {
      lantern.phase += step;
      lantern.y -= lantern.vy * step;
      if (lantern.y < -50) lantern.y = height + 50;
      context.globalAlpha = .85;
      // A warm glow behind each lantern.
      const lx = lantern.x + Math.sin(lantern.phase) * lantern.sway;
      const glow = context.createRadialGradient(lx, lantern.y, 0, lx, lantern.y, 34);
      glow.addColorStop(0, '#ffb34766');
      glow.addColorStop(1, '#ffb34700');
      context.fillStyle = glow;
      context.fillRect(lx - 34, lantern.y - 34, 68, 68);
      context.drawImage(lantern.sprite, lx - lantern.sprite.width / 2, lantern.y - lantern.sprite.height / 2);
    }
    context.globalAlpha = 1;
  }

  if (kind === 'pumpkins') {
    if (now > nextBat && bats.length < 4) {
      const left = Math.random() < .5;
      bats.push({ x: left ? -30 : width + 30, y: rand(40, height * .5), vx: (left ? 1 : -1) * rand(90, 150), phase: rand(0, 6), size: rand(18, 26) });
      nextBat = now + rand(2500, 6000);
    }
    const bat = sprite('🦇', 24);
    bats = bats.filter((item) => {
      item.phase += step * 9;
      item.x += item.vx * step;
      const y = item.y + Math.sin(item.phase * .3) * 18;
      context.save();
      context.translate(item.x, y);
      context.scale(item.vx > 0 ? -1 : 1, .75 + Math.abs(Math.sin(item.phase)) * .35);
      context.globalAlpha = .8;
      context.drawImage(bat, -bat.width / 2, -bat.height / 2);
      context.restore();
      return item.x > -60 && item.x < width + 60;
    });
    context.globalAlpha = 1;
  }

  if (kind === 'fireworks' || kind === 'lunar') {
    const palette = kind === 'lunar' ? LUNAR_COLORS : FIREWORK_COLORS;
    if (now > nextRocket) {
      rockets.push({ x: rand(width * .1, width * .9), y: height + 10, vy: rand(380, 520), top: rand(height * .12, height * .45), color: pick(palette), palette });
      nextRocket = now + rand(kind === 'lunar' ? 1200 : 600, kind === 'lunar' ? 2600 : 1600);
    }
    rockets = rockets.filter((rocket) => {
      rocket.y -= rocket.vy * step;
      context.fillStyle = rocket.color;
      context.globalAlpha = .9;
      context.fillRect(rocket.x - 1, rocket.y, 2, 8);
      if (rocket.y <= rocket.top) { burst(rocket.x, rocket.y, rocket.palette, Math.random() < .25); return false; }
      return true;
    });
    context.globalCompositeOperation = 'lighter';
    sparks = sparks.filter((spark) => {
      spark.life += step;
      spark.vx *= .985;
      spark.vy = spark.vy * .985 + 70 * step;
      spark.x += spark.vx * step;
      spark.y += spark.vy * step;
      const left = 1 - spark.life / spark.max;
      if (left <= 0) return false;
      context.globalAlpha = left;
      context.fillStyle = spark.color;
      context.beginPath();
      context.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
      context.fill();
      return true;
    });
    context.globalCompositeOperation = 'source-over';
    context.globalAlpha = 1;
  }
  cutOutPanels(now);
  frame = requestAnimationFrame(tick);
}

window.addEventListener('resize', () => { if (kind) resize(); });

/** Shows an effect behind the launcher, or none. */
export function setBackdrop(next: Backdrop | undefined) {
  if (next === kind) return;
  start(next);
}

