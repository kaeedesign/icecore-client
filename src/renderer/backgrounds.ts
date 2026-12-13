// Backgrounds for the player card. Two are free (the favourite world's picture and the theme's glow); the others are
// painted scenes bought with IceCoins in the shop or straight from the profile. The server keeps who owns what;
// the one in use is kept on this computer.
import { Camera, Check, Crown, Lock, ShoppingBag, X, createElement } from 'lucide';
import { hasArt, paintArt } from './backgrounds-art';

export type CardBackground = { id: string; name: string; price: number; about: string };
export type Colours = { accent: string; left: string; right: string };
type Owned = { balance: number; backgrounds: Array<{ id: string; price: number; owned: boolean }> };

/** The prices must match CARD_BACKGROUNDS on the server. */
export const CARD_BACKGROUNDS: CardBackground[] = [
  { id: 'world', name: 'Favourite world', price: 0, about: 'The world you play the most' },
  { id: 'theme', name: 'Theme glow', price: 0, about: 'The colours of your launcher theme' },
  { id: 'aurora', name: 'Aurora', price: 250, about: 'Northern lights over snowy peaks' },
  { id: 'sakura', name: 'Sakura dusk', price: 350, about: 'Cherry blossoms under the moon' },
  { id: 'nether', name: 'Nether', price: 350, about: 'Lava glow and floating embers' },
  { id: 'nebula', name: 'Nebula', price: 450, about: 'Clouds of colour among the stars' },
  { id: 'synthwave', name: 'Synthwave', price: 500, about: 'A neon sun over an endless grid' },
  { id: 'galaxy', name: 'Milky Way', price: 600, about: 'The Milky Way over a mountain forest' },
];
const KEY = 'cardBackground';
const request = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => window.launcher.communityRequest(method, path, body) as Promise<T>;

let owned = new Set<string>();
/** The background in use: a paid one only while it is owned (as far as this computer knows). */
/** The IceCore + player's own screenshot for the card (already judged by the server), as a JPEG data URL. */
export const customPicture = () => localStorage.getItem(`${KEY}Custom`) ?? undefined;
export function chosenBackground() {
  const id = localStorage.getItem(KEY) ?? 'world';
  if (id === 'custom') return customPicture() ? 'custom' : 'world';
  const background = CARD_BACKGROUNDS.find((entry) => entry.id === id);
  return background && (background.price === 0 || owned.has(id) || localStorage.getItem(`${KEY}Owned:${id}`)) ? id : 'world';
}
function remember(list: Owned['backgrounds']) {
  owned = new Set(list.filter((entry) => entry.owned).map((entry) => entry.id));
  for (const entry of list) {
    if (entry.owned) localStorage.setItem(`${KEY}Owned:${entry.id}`, '1');
    else localStorage.removeItem(`${KEY}Owned:${entry.id}`);
  }
}

/** The same random numbers every time, so a painted card looks the same on every draw. */
function seeded(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

function stars(context: CanvasRenderingContext2D, width: number, height: number, count: number, random: () => number, top = 1) {
  for (let index = 0; index < count; index++) {
    const x = random() * width;
    const y = random() * height * top;
    const size = random() < .08 ? 1.8 : random() * 1.1 + .3;
    context.globalAlpha = .35 + random() * .65;
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(x, y, size, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

function vertical(context: CanvasRenderingContext2D, height: number, stops: Array<[number, string]>) {
  const gradient = context.createLinearGradient(0, 0, 0, height);
  for (const [at, colour] of stops) gradient.addColorStop(at, colour);
  return gradient;
}

function blob(context: CanvasRenderingContext2D, x: number, y: number, radius: number, colour: string) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, colour);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** A jagged ridge of mountains along the bottom. */
function ridge(context: CanvasRenderingContext2D, width: number, height: number, base: number, rise: number, colour: string, random: () => number) {
  context.fillStyle = colour;
  context.beginPath();
  context.moveTo(0, height);
  let y = base;
  for (let x = 0; x <= width + 40; x += 40) {
    y = Math.max(base - rise, Math.min(base + rise * .3, y + (random() - .5) * rise * .8));
    context.lineTo(x, y);
  }
  context.lineTo(width, height);
  context.closePath();
  context.fill();
}

const PAINTERS: Record<string, (context: CanvasRenderingContext2D, width: number, height: number, colours: Colours) => void> = {
  theme(context, width, height, colours) {
    context.fillStyle = '#05070a';
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'lighter';
    blob(context, width * .1, height * .9, width * .6, `${colours.left}aa`);
    blob(context, width * .9, height * .1, width * .55, `${colours.right}99`);
    blob(context, width * .45, height * .45, width * .3, `${colours.accent}44`);
    context.globalCompositeOperation = 'source-over';
    context.fillStyle = '#ffffff10';
    for (let x = 14; x < width; x += 28) for (let y = 14; y < height; y += 28) context.fillRect(x, y, 1.4, 1.4);
  },
  aurora(context, width, height) {
    const random = seeded(7);
    context.fillStyle = vertical(context, height, [[0, '#020711'], [.6, '#06192a'], [1, '#0b2a3a']]);
    context.fillRect(0, 0, width, height);
    stars(context, width, height, 220, random, .7);
    context.globalCompositeOperation = 'lighter';
    context.filter = 'blur(10px)';
    for (const [colour, offset, amplitude] of [['#29ffa6', .32, 60], ['#3fd5ff', .42, 50], ['#b46bff', .24, 40]] as const) {
      for (let x = -20; x < width + 20; x += 6) {
        const y = height * offset + Math.sin(x / 140 + offset * 10) * amplitude + Math.sin(x / 47) * 12;
        const length = 120 + Math.sin(x / 90 + offset * 7) * 60;
        const ray = context.createLinearGradient(0, y - length, 0, y + 20);
        ray.addColorStop(0, 'rgba(0,0,0,0)');
        ray.addColorStop(.7, `${colour}33`);
        ray.addColorStop(1, `${colour}00`);
        context.fillStyle = ray;
        context.fillRect(x, y - length, 7, length + 20);
      }
    }
    context.filter = 'none';
    context.globalCompositeOperation = 'source-over';
    ridge(context, width, height, height * .78, 90, '#0a1724', random);
    ridge(context, width, height, height * .88, 50, '#050c14', random);
  },
  ocean(context, width, height) {
    const random = seeded(11);
    // Water from the bright surface down into the dark.
    context.fillStyle = vertical(context, height, [[0, '#2fb4c9'], [.18, '#0e7a96'], [.5, '#06405e'], [.82, '#031f35'], [1, '#020c18']]);
    context.fillRect(0, 0, width, height);
    // The surface seen from below: a band of moving light.
    context.globalCompositeOperation = 'lighter';
    for (let row = 0; row < 3; row++) {
      context.strokeStyle = `rgba(210,250,255,${.22 - row * .06})`;
      context.lineWidth = 3 - row;
      context.beginPath();
      for (let x = 0; x <= width; x += 8) {
        const y = 14 + row * 12 + Math.sin(x / (38 + row * 9) + row) * 5 + Math.sin(x / 13) * 2;
        if (x === 0) context.moveTo(x, y); else context.lineTo(x, y);
      }
      context.stroke();
    }
    // God rays: thin at the surface, wide and soft deep down.
    context.filter = 'blur(6px)';
    for (let index = 0; index < 14; index++) {
      const x = width * (-.05 + random() * 1.1);
      const top = 8 + random() * 10;
      const spread = 70 + random() * 150;
      const lean = 60 + random() * 120;
      const ray = context.createLinearGradient(0, 0, 0, height * .95);
      const strength = .1 + random() * .16;
      ray.addColorStop(0, `rgba(200,250,255,${strength})`);
      ray.addColorStop(.6, `rgba(150,230,255,${strength * .4})`);
      ray.addColorStop(1, 'rgba(150,230,255,0)');
      context.fillStyle = ray;
      context.beginPath();
      context.moveTo(x - 6, 0);
      context.lineTo(x + 6 + random() * 10, 0);
      context.lineTo(x + lean + spread / 2, height * .95);
      context.lineTo(x + lean - spread / 2, height * .95);
      context.closePath();
      context.fill();
    }
    context.filter = 'none';
    // Specks floating in the water.
    for (let index = 0; index < 220; index++) {
      context.fillStyle = `rgba(190,240,255,${.08 + random() * .3})`;
      context.beginPath();
      context.arc(random() * width, random() * height, random() * 1.6 + .3, 0, Math.PI * 2);
      context.fill();
    }
    context.globalCompositeOperation = 'source-over';
    // A school of fish, far away.
    const fish = (x: number, y: number, size: number, colour: string) => {
      context.fillStyle = colour;
      context.beginPath();
      context.ellipse(x, y, size, size * .42, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.moveTo(x - size * .8, y);
      context.lineTo(x - size * 1.5, y - size * .45);
      context.lineTo(x - size * 1.5, y + size * .45);
      context.closePath();
      context.fill();
    };
    for (let index = 0; index < 34; index++) fish(width * .55 + Math.cos(index * 2.4) * (40 + index * 6), height * .36 + Math.sin(index * 1.7) * (20 + index * 2), 5 + random() * 4, '#0a3a52cc');
    for (let index = 0; index < 5; index++) fish(width * (.1 + random() * .4), height * (.3 + random() * .25), 12 + random() * 8, '#06283bdd');
    // Bubbles rising in columns.
    for (let column = 0; column < 5; column++) {
      const x = width * (.08 + random() * .85);
      for (let index = 0; index < 12; index++) {
        const y = height * (.95 - index * .07) + (random() - .5) * 10;
        const radius = 2 + random() * 4;
        const bubble = context.createRadialGradient(x - radius * .3 + Math.sin(index) * 6, y - radius * .3, 0, x + Math.sin(index) * 6, y, radius);
        bubble.addColorStop(0, 'rgba(255,255,255,.75)');
        bubble.addColorStop(.6, 'rgba(180,240,255,.18)');
        bubble.addColorStop(1, 'rgba(180,240,255,.45)');
        context.fillStyle = bubble;
        context.beginPath();
        context.arc(x + Math.sin(index) * 6, y, radius, 0, Math.PI * 2);
        context.fill();
      }
    }
    // The reef: a far layer in blue haze, then coral and seagrass close up.
    const reef = (base: number, colour: string, tall: number) => {
      context.fillStyle = colour;
      context.beginPath();
      context.moveTo(0, height);
      for (let x = 0; x <= width + 30; x += 30) context.lineTo(x, base - Math.abs(Math.sin(x / 70 + base)) * tall - random() * tall * .4);
      context.lineTo(width, height);
      context.closePath();
      context.fill();
    };
    reef(height * .86, '#05304a', 40);
    for (let index = 0; index < 9; index++) {
      // Branching coral.
      const x = random() * width;
      const colour = ['#ff6f91', '#ffa24d', '#c56bff', '#3fe0c5'][index % 4];
      context.strokeStyle = colour;
      context.globalAlpha = .55;
      context.lineCap = 'round';
      const grow = (px: number, py: number, angle: number, length: number, thickness: number, depth: number) => {
        const nx = px + Math.cos(angle) * length;
        const ny = py + Math.sin(angle) * length;
        context.lineWidth = thickness;
        context.beginPath();
        context.moveTo(px, py);
        context.lineTo(nx, ny);
        context.stroke();
        if (depth > 0) {
          grow(nx, ny, angle - .45, length * .75, thickness * .7, depth - 1);
          grow(nx, ny, angle + .45, length * .75, thickness * .7, depth - 1);
        }
      };
      grow(x, height * .97, -Math.PI / 2 + (random() - .5) * .3, 26 + random() * 18, 6, 4);
      context.globalAlpha = 1;
    }
    for (let index = 0; index < 60; index++) {
      const x = random() * width;
      const tall = 40 + random() * 110;
      const sway = (random() - .5) * 50;
      context.strokeStyle = random() < .5 ? '#0b4a3c' : '#0f5c44';
      context.lineWidth = 3 + random() * 3;
      context.beginPath();
      context.moveTo(x, height);
      context.quadraticCurveTo(x + sway, height - tall / 2, x + sway * 1.4, height - tall);
      context.stroke();
    }
    reef(height * .98, '#020d16', 14);
    const vignette = context.createRadialGradient(width / 2, height * .4, height * .3, width / 2, height * .5, width * .75);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,8,16,.6)');
    context.fillStyle = vignette;
    context.fillRect(0, 0, width, height);
  },
  sakura(context, width, height) {
    const random = seeded(23);
    const horizon = Math.round(height * .64);
    // The scene above the water is painted on its own, so the lake can mirror it.
    const scene = document.createElement('canvas');
    scene.width = width;
    scene.height = horizon;
    const sky = scene.getContext('2d')!;
    sky.fillStyle = vertical(sky, horizon, [[0, '#0d0a2b'], [.4, '#2e1b5e'], [.75, '#8a3b7e'], [1, '#f39bb0']]);
    sky.fillRect(0, 0, width, horizon);
    stars(sky, width, horizon, 170, random, .6);
    const moonX = width * .73;
    const moonY = horizon * .3;
    blob(sky, moonX, moonY, 300, '#ffd6ea38');
    blob(sky, moonX, moonY, 130, '#fff1f866');
    const moon = sky.createRadialGradient(moonX - 18, moonY - 18, 6, moonX, moonY, 64);
    moon.addColorStop(0, '#ffffff');
    moon.addColorStop(1, '#ffe0ec');
    sky.fillStyle = moon;
    sky.beginPath();
    sky.arc(moonX, moonY, 64, 0, Math.PI * 2);
    sky.fill();
    // Soft clouds lit pink by the moon.
    sky.filter = 'blur(14px)';
    for (let index = 0; index < 9; index++) {
      sky.fillStyle = `rgba(255,${170 + Math.floor(random() * 50)},${200 + Math.floor(random() * 40)},${.08 + random() * .12})`;
      sky.beginPath();
      sky.ellipse(random() * width, horizon * (.25 + random() * .45), 110 + random() * 160, 16 + random() * 18, 0, 0, Math.PI * 2);
      sky.fill();
    }
    sky.filter = 'none';
    // A tall snowy mountain in the haze, with lower hills in front.
    const peakX = width * .58;
    const peakY = horizon * .28;
    const mountain = sky.createLinearGradient(0, peakY, 0, horizon);
    mountain.addColorStop(0, '#f6e6f2');
    mountain.addColorStop(.18, '#d9b6d4');
    mountain.addColorStop(.3, '#6a3f7c');
    mountain.addColorStop(1, '#3a2152');
    sky.fillStyle = mountain;
    sky.beginPath();
    sky.moveTo(peakX - 420, horizon);
    sky.quadraticCurveTo(peakX - 140, peakY + 70, peakX - 30, peakY);
    sky.lineTo(peakX + 30, peakY);
    sky.quadraticCurveTo(peakX + 140, peakY + 70, peakX + 420, horizon);
    sky.closePath();
    sky.fill();
    // Snow streaks running down from the top.
    sky.fillStyle = '#ffffffaa';
    for (let index = 0; index < 7; index++) {
      const x = peakX - 50 + index * 16;
      sky.beginPath();
      sky.moveTo(x, peakY + 4);
      sky.lineTo(x + 6, peakY + 4);
      sky.lineTo(x + 3 + (index - 3) * 9, peakY + 40 + random() * 30);
      sky.closePath();
      sky.fill();
    }
    sky.fillStyle = sky.createLinearGradient(0, horizon * .55, 0, horizon);
    (sky.fillStyle as CanvasGradient).addColorStop(0, 'rgba(240,150,190,0)');
    (sky.fillStyle as CanvasGradient).addColorStop(1, 'rgba(240,150,190,.35)');
    sky.fillRect(0, horizon * .55, width, horizon * .45);
    ridge(sky, width, horizon, horizon - 30, 34, '#2a1640ee', random);
    ridge(sky, width, horizon, horizon - 8, 16, '#170c26', random);
    context.drawImage(scene, 0, 0);
    // The lake: the same scene upside down, darker, broken by ripples.
    context.fillStyle = '#120a22';
    context.fillRect(0, horizon, width, height - horizon);
    context.save();
    context.globalAlpha = .55;
    context.translate(0, horizon * 2);
    context.scale(1, -1);
    context.drawImage(scene, 0, 0);
    context.restore();
    context.fillStyle = vertical(context, height, [[0, 'rgba(18,10,34,0)'], [.64, 'rgba(18,10,34,.15)'], [1, 'rgba(10,5,20,.85)']]);
    context.fillRect(0, horizon, width, height - horizon);
    context.globalCompositeOperation = 'lighter';
    for (let index = 0; index < 22; index++) {
      const y = horizon + 6 + index * 8;
      const wide = 110 - index * 3.5 + random() * 40;
      context.fillStyle = `rgba(255,225,240,${.32 - index * .012})`;
      context.fillRect(moonX - wide / 2 + (random() - .5) * 20, y, wide, 1.6);
    }
    context.globalCompositeOperation = 'source-over';
    context.strokeStyle = 'rgba(20,10,35,.5)';
    for (let index = 0; index < 40; index++) {
      const y = horizon + random() * (height - horizon);
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(random() * width, y);
      context.lineTo(random() * width, y);
      context.stroke();
    }
    // The near shore with paper lanterns glowing on it.
    context.fillStyle = '#0c0614';
    context.beginPath();
    context.moveTo(0, height);
    context.lineTo(0, height - 70);
    context.quadraticCurveTo(width * .25, height - 90, width * .45, height - 40);
    context.quadraticCurveTo(width * .6, height - 18, width, height - 30);
    context.lineTo(width, height);
    context.closePath();
    context.fill();
    for (const [x, y] of [[width * .3, height - 82], [width * .42, height - 56], [width * .86, height - 44]]) {
      context.globalCompositeOperation = 'lighter';
      blob(context, x, y - 6, 90, '#ffb26b77');
      context.globalCompositeOperation = 'source-over';
      context.fillStyle = '#1a0c10';
      context.fillRect(x - 1.5, y, 3, 30);
      const lantern = context.createLinearGradient(x - 10, 0, x + 10, 0);
      lantern.addColorStop(0, '#ff8a3d');
      lantern.addColorStop(.5, '#ffe2a6');
      lantern.addColorStop(1, '#ff8a3d');
      context.fillStyle = lantern;
      context.beginPath();
      context.ellipse(x, y - 6, 14, 18, 0, 0, Math.PI * 2);
      context.fill();
    }
    // The cherry tree: a dark trunk and a big cloud of blossom, light on top and deeper pink below.
    const trunk = context.createLinearGradient(0, 0, 140, 0);
    trunk.addColorStop(0, '#12060e');
    trunk.addColorStop(1, '#2c1220');
    context.strokeStyle = trunk;
    context.lineCap = 'round';
    const tips: Array<[number, number]> = [];
    const branch = (x: number, y: number, angle: number, length: number, thickness: number, depth: number) => {
      const endX = x + Math.cos(angle) * length;
      const endY = y + Math.sin(angle) * length;
      context.lineWidth = thickness;
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo((x + endX) / 2 + (random() - .5) * 26, (y + endY) / 2 + (random() - .5) * 26, endX, endY);
      context.stroke();
      if (depth > 0) {
        branch(endX, endY, angle - .55 + random() * .3, length * .72, thickness * .64, depth - 1);
        branch(endX, endY, angle + .35 + random() * .3, length * .7, thickness * .6, depth - 1);
        if (depth > 3) branch(endX, endY, angle + (random() - .5) * .3, length * .62, thickness * .55, depth - 2);
      }
      if (depth < 4) tips.push([endX, endY]);
    };
    branch(90, height + 20, -1.38, 190, 40, 7);
    context.filter = 'blur(10px)';
    for (const [x, y] of tips) {
      context.fillStyle = random() < .5 ? 'rgba(214,92,146,.5)' : 'rgba(240,130,175,.45)';
      context.beginPath();
      context.ellipse(x + (random() - .5) * 20, y + (random() - .5) * 16, 44 + random() * 20, 30 + random() * 14, random() * Math.PI, 0, Math.PI * 2);
      context.fill();
    }
    context.filter = 'none';
    const petals = ['#ffe9f2', '#ffd0e2', '#ffb5d0', '#ff9cc2', '#f383b0', '#ffffff'];
    for (const [x, y] of tips) {
      for (let index = 0; index < 70; index++) {
        const spread = Math.sqrt(random());
        const turn = random() * Math.PI * 2;
        const fx = x + Math.cos(turn) * spread * 52;
        const fy = y + Math.sin(turn) * spread * 36;
        // Lighter on top where the moon lights it, deeper pink underneath.
        const light = Math.max(0, Math.min(5, Math.floor((1 - (fy - y + 36) / 72) * 4 + random() * 2.5)));
        context.globalAlpha = .55 + random() * .45;
        context.fillStyle = petals[5 - light] ?? petals[2];
        context.beginPath();
        context.arc(fx, fy, 1.6 + random() * 3.2, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'lighter';
    for (const [x, y] of tips) if (random() < .4) blob(context, x, y - 10, 40, 'rgba(255,190,220,.12)');
    context.globalCompositeOperation = 'source-over';
    // Petals: sharp ones close, blurred ones far.
    for (const [count, blur, size] of [[60, 0, 1], [30, 3, 1.8]] as const) {
      context.filter = blur ? `blur(${blur}px)` : 'none';
      for (let index = 0; index < count; index++) {
        context.fillStyle = `rgba(255,${185 + Math.floor(random() * 45)},215,${.45 + random() * .5})`;
        context.save();
        context.translate(random() * width, random() * height);
        context.rotate(random() * Math.PI);
        context.beginPath();
        context.ellipse(0, 0, 5 * size, 2.6 * size, 0, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
    }
    context.filter = 'none';
  },
  nether(context, width, height) {
    const random = seeded(31);
    const B = 20;
    // A blocky edge, like Minecraft terrain: steps of whole blocks.
    const shades: Record<string, string[]> = {
      '#170304': ['#170304', '#1f0506', '#120203'],
      '#5a1212': ['#5a1212', '#6a1616', '#4c0e0e', '#622014'],
      '#3a0909': ['#3a0909', '#440b0b', '#300707'],
    };
    const blocky = (from: number, to: number, base: (x: number) => number, colour: string, down = false) => {
      const palette = shades[colour] ?? [colour];
      for (let x = from; x < to; x += B) {
        const y = Math.round(base(x) / B) * B;
        // Each block a little different, like netherrack.
        for (let row = down ? 0 : y; down ? row < y : row < height; row += B) {
          context.fillStyle = palette[Math.floor(random() * palette.length)];
          context.fillRect(x, row, B, B);
        }
        // A lit top edge on the cliffs.
        if (!down && palette.length > 1) {
          context.fillStyle = 'rgba(255,120,60,.18)';
          context.fillRect(x, y, B, 3);
        }
      }
    };
    context.fillStyle = vertical(context, height, [[0, '#1a0304'], [.45, '#4a0a08'], [.8, '#8c1e0a'], [1, '#ff6b1a']]);
    context.fillRect(0, 0, width, height);
    // Far away: a nether fortress bridge in the red haze.
    context.fillStyle = '#4e121a';
    const bridgeY = height * .42;
    context.fillRect(width * .32, bridgeY, width * .5, B);
    for (let x = width * .32; x < width * .82; x += B * 4) {
      context.fillRect(x, bridgeY + B, B, height * .3);
      context.fillRect(x + B * 1.5, bridgeY - B, B, B);
    }
    context.fillRect(width * .62, bridgeY - B * 5, B * 4, B * 5);
    context.fillRect(width * .62 - B, bridgeY - B * 6, B * 6, B);
    context.fillStyle = 'rgba(120,20,12,.35)';
    context.fillRect(0, height * .3, width, height * .4);
    // The ceiling with glowstone hanging from it.
    blocky(0, width, (x) => 30 + Math.sin(x / 90) * 24 + random() * 30, '#170304', true);
    context.globalCompositeOperation = 'lighter';
    for (let index = 0; index < 6; index++) {
      const x = Math.round((random() * width) / B) * B;
      const y = 40 + Math.round(random() * 2) * B;
      blob(context, x + B, y + B, 110, '#ffc65a55');
      for (let block = 0; block < 6; block++) {
        context.fillStyle = ['#ffe59a', '#f8c04e', '#e09a2e'][block % 3];
        context.fillRect(x + (block % 3) * B * .6, y + Math.floor(block / 3) * B * .6, B * .6, B * .6);
      }
    }
    context.globalCompositeOperation = 'source-over';
    // Cliffs on both sides, two layers deep.
    const sides = (colour: string, left: number, right: number) => {
      blocky(0, left + 80, (x) => (x < left ? 0 : height * (x - left) / 80 + random() * 60), colour, false);
      blocky(width - right - 80, width, (x) => (x > width - right ? 0 : height * ((width - right) - x) / 80 + random() * 60), colour, false);
    };
    sides('#3a0909', 230, 300);
    sides('#5a1212', 140, 190);
    // A crimson forest on a ledge in the middle.
    const ledge = Math.round(height * .66 / B) * B;
    context.fillStyle = '#2a0507';
    context.fillRect(width * .3, ledge, width * .42, B * 2);
    context.fillStyle = '#7a0f1a';
    context.fillRect(width * .3, ledge, width * .42, 6);
    // Big crimson fungi: a stem, a wide cap of red wart blocks hanging down at the sides, and shroomlights.
    for (const [index, spot] of [.36, .5, .64].entries()) {
      const x = Math.round(width * spot / B) * B;
      const tall = B * (5 + index % 2 * 2);
      for (let row = 0; row < tall; row += B) {
        context.fillStyle = ['#5c1020', '#6e1426', '#4e0c1a'][Math.floor(random() * 3)];
        context.fillRect(x, ledge - tall + row, B, B);
      }
      const capWide = 7;
      const capTop = ledge - tall - B * 2;
      for (let column = -3; column <= 3; column++) {
        const hang = Math.abs(column) === 3 ? 3 : Math.abs(column) === 2 ? 2 : 2;
        for (let row = 0; row < hang; row++) {
          context.fillStyle = ['#a3162c', '#8c1224', '#b81e34', '#9a1428'][Math.floor(random() * 4)];
          context.fillRect(x + column * B, capTop + row * B, B, B);
        }
      }
      context.fillStyle = 'rgba(255,120,120,.25)';
      context.fillRect(x - 3 * B, capTop, capWide * B, 3);
      context.globalCompositeOperation = 'lighter';
      for (const column of [-2, 1, 3]) {
        const lx = x + column * B;
        const ly = capTop + B + (column === 3 ? B : 0);
        blob(context, lx + B / 2, ly + B / 2, 50, '#ff9b3d77');
        context.fillStyle = '#ffc06a';
        context.fillRect(lx, ly, B, B);
        context.fillStyle = '#ffe2a8';
        context.fillRect(lx + 5, ly + 5, B - 10, B - 10);
      }
      context.globalCompositeOperation = 'source-over';
    }
    // Lava falls: wide and blocky, glowing, with a splash glow where they land.
    const sea = Math.round(height * .82 / B) * B;
    for (const x of [Math.round(width * .14 / B) * B, Math.round(width * .8 / B) * B]) {
      const top = Math.round((80 + random() * 80) / B) * B;
      context.globalCompositeOperation = 'lighter';
      blob(context, x + B, (top + sea) / 2, 160, '#ff6a1a33');
      blob(context, x + B, sea, 120, '#ffb03d88');
      context.globalCompositeOperation = 'source-over';
      for (let y = top; y < sea; y += B / 2) {
        for (let column = 0; column < 2; column++) {
          context.fillStyle = ['#ff8a1f', '#ffb347', '#ff6a12', '#ffd27a'][Math.floor(random() * 4)];
          context.fillRect(x + column * B, y, B, B / 2);
        }
      }
    }
    // The lava sea, made of glowing blocks.
    for (let x = 0; x < width; x += B) {
      for (let y = sea; y < height; y += B) {
        const hot = 1 - (y - sea) / (height - sea);
        context.fillStyle = hot > .8 ? ['#ffd27a', '#ffb347', '#ff9a2e'][Math.floor(random() * 3)] : ['#ff7a1a', '#f0601a', '#ff8f2a', '#d9480f'][Math.floor(random() * 4)];
        context.fillRect(x, y, B, B);
      }
    }
    context.globalCompositeOperation = 'lighter';
    const surface = context.createLinearGradient(0, sea - 60, 0, sea + 10);
    surface.addColorStop(0, 'rgba(255,120,30,0)');
    surface.addColorStop(1, 'rgba(255,150,50,.55)');
    context.fillStyle = surface;
    context.fillRect(0, sea - 60, width, 70);
    // Embers rising, each with a little glow.
    for (let index = 0; index < 140; index++) {
      const x = random() * width;
      const y = random() * sea;
      const size = 2 + random() * 3;
      blob(context, x, y, size * 4, 'rgba(255,140,40,.3)');
      context.fillStyle = `rgba(255,${160 + Math.floor(random() * 80)},70,${.6 + random() * .4})`;
      context.fillRect(x, y, size, size);
    }
    context.globalCompositeOperation = 'source-over';
    const vignette = context.createRadialGradient(width / 2, height / 2, height * .35, width / 2, height / 2, width * .7);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(10,0,0,.55)');
    context.fillStyle = vignette;
    context.fillRect(0, 0, width, height);
  },
  nebula(context, width, height) {
    const random = seeded(43);
    context.fillStyle = '#04020c';
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'lighter';
    context.filter = 'blur(18px)';
    for (const [x, y, radius, colour] of [[.25, .4, 380, '#ff3fa455'], [.6, .3, 420, '#4c6bff55'], [.75, .7, 330, '#2fe0d044'], [.45, .65, 260, '#b05cff55'], [.9, .2, 220, '#ff8a3d33']] as const) {
      for (let index = 0; index < 5; index++) blob(context, width * x + (random() - .5) * 160, height * y + (random() - .5) * 120, radius * (.5 + random() * .6), colour);
    }
    context.filter = 'none';
    context.globalCompositeOperation = 'source-over';
    stars(context, width, height, 320, random);
    for (let index = 0; index < 8; index++) {
      const x = random() * width;
      const y = random() * height;
      context.strokeStyle = '#ffffffcc';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(x - 9, y);
      context.lineTo(x + 9, y);
      context.moveTo(x, y - 9);
      context.lineTo(x, y + 9);
      context.stroke();
      blob(context, x, y, 10, '#ffffff88');
    }
  },
  synthwave(context, width, height) {
    const random = seeded(53);
    const horizon = height * .62;
    context.fillStyle = vertical(context, horizon, [[0, '#0b0326'], [.6, '#3a0a5e'], [1, '#ff3f9e']]);
    context.fillRect(0, 0, width, horizon);
    stars(context, width, height, 120, random, .45);
    // The sun with stripes cut out of its lower half.
    const sunX = width * .5;
    const sunY = horizon - 10;
    const sun = context.createLinearGradient(0, sunY - 150, 0, sunY);
    sun.addColorStop(0, '#ffe36e');
    sun.addColorStop(1, '#ff3f9e');
    blob(context, sunX, sunY - 70, 260, '#ff5fae55');
    context.save();
    context.beginPath();
    context.arc(sunX, sunY - 60, 140, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = sun;
    context.fillRect(sunX - 150, sunY - 210, 300, 220);
    context.fillStyle = '#3a0a5e';
    for (let index = 0; index < 6; index++) context.fillRect(sunX - 150, sunY - 60 + index * 14, 300, 3 + index * 1.4);
    context.restore();
    ridge(context, width, horizon + 2, horizon, 50, '#1a0533', random);
    context.fillStyle = vertical(context, height, [[0, '#14022a'], [1, '#050010']]);
    context.fillRect(0, horizon, width, height - horizon);
    context.strokeStyle = '#ff3fd0aa';
    context.lineWidth = 1.5;
    context.shadowColor = '#ff3fd0';
    context.shadowBlur = 8;
    for (let index = -24; index <= 24; index++) {
      context.beginPath();
      context.moveTo(sunX + index * 14, horizon);
      context.lineTo(sunX + index * 120, height);
      context.stroke();
    }
    for (let index = 1; index < 14; index++) {
      const y = horizon + (height - horizon) * Math.pow(index / 13, 2.2);
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }
    context.shadowBlur = 0;
  },
  galaxy(context, width, height) {
    // The Milky Way seen from a mountain at night: a glowing band across the sky with dark dust lanes.
    const random = seeded(67);
    const gauss = () => {
      const u = Math.max(1e-6, random());
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
    };
    context.fillStyle = vertical(context, height, [[0, '#02030c'], [.55, '#071433'], [.85, '#123050'], [1, '#2a3a52']]);
    context.fillRect(0, 0, width, height);
    stars(context, width, height, 700, random, .95);
    // The band runs from the lower left up to the upper right.
    const angle = -.52;
    const centreX = width * .48;
    const centreY = height * .5;
    const along = (t: number, off: number) => [centreX + Math.cos(angle) * t - Math.sin(angle) * off, centreY + Math.sin(angle) * t + Math.cos(angle) * off] as const;
    context.globalCompositeOperation = 'lighter';
    context.filter = 'blur(22px)';
    for (let index = 0; index < 70; index++) {
      const t = (random() - .5) * width * 1.5;
      const [x, y] = along(t, gauss() * 40);
      // Warm and bright near the centre of the galaxy (lower left), cool and faint further away.
      const warm = Math.max(0, 1 - Math.abs(t + width * .2) / (width * .45));
      const colour = warm > .4 ? `rgba(255,${190 + Math.floor(random() * 40)},150,${.18 + warm * .2})` : random() < .5 ? 'rgba(140,160,255,.16)' : 'rgba(190,140,255,.14)';
      blob(context, x, y, 60 + random() * 90 + warm * 60, colour);
    }
    context.filter = 'none';
    // Thousands of small stars packed into the band.
    for (let index = 0; index < 9000; index++) {
      const t = (random() - .5) * width * 1.6;
      const [x, y] = along(t, gauss() * (55 + random() * 30));
      context.fillStyle = `rgba(${220 + Math.floor(random() * 35)},${215 + Math.floor(random() * 40)},255,${.15 + random() * .5})`;
      const size = random() < .02 ? 1.8 : .9;
      context.fillRect(x, y, size, size);
    }
    // Pink glowing nebulae along it.
    context.filter = 'blur(5px)';
    for (let index = 0; index < 10; index++) {
      const [x, y] = along((random() - .5) * width * 1.2, gauss() * 30);
      blob(context, x, y, 8 + random() * 14, 'rgba(255,90,150,.55)');
    }
    context.filter = 'none';
    context.globalCompositeOperation = 'source-over';
    // Dark dust lanes split the bright middle.
    context.filter = 'blur(9px)';
    for (let lane = 0; lane < 3; lane++) {
      context.strokeStyle = `rgba(4,6,18,${.55 - lane * .12})`;
      context.lineWidth = 14 + random() * 18;
      context.lineCap = 'round';
      context.beginPath();
      let offset = (random() - .5) * 20;
      for (let t = -width * .8; t <= width * .8; t += 30) {
        offset += (random() - .5) * 10;
        const [x, y] = along(t, offset + Math.sin(t / 120 + lane) * 12);
        if (t === -width * .8) context.moveTo(x, y); else context.lineTo(x, y);
      }
      context.stroke();
    }
    context.filter = 'none';
    // Bright stars with spikes on top.
    context.globalCompositeOperation = 'lighter';
    for (let index = 0; index < 9; index++) {
      const x = random() * width;
      const y = random() * height * .75;
      const size = 7 + random() * 9;
      blob(context, x, y, size * 1.5, 'rgba(255,255,255,.5)');
      context.strokeStyle = 'rgba(220,230,255,.65)';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(x - size, y);
      context.lineTo(x + size, y);
      context.moveTo(x, y - size);
      context.lineTo(x, y + size);
      context.stroke();
    }
    // The faint glow over the horizon.
    blob(context, width * .2, height * 1.05, width * .5, 'rgba(255,170,90,.18)');
    context.globalCompositeOperation = 'source-over';
    // Mountains and a forest of pines in front.
    ridge(context, width, height, height * .8, 70, '#0a1324', random);
    context.fillStyle = '#03060d';
    for (let index = 0; index < 70; index++) {
      const x = random() * width;
      const tall = 30 + random() * 70;
      const base = height - random() * 26;
      context.beginPath();
      context.moveTo(x, base - tall);
      context.lineTo(x + tall * .22, base);
      context.lineTo(x - tall * .22, base);
      context.closePath();
      context.fill();
    }
    context.fillRect(0, height - 14, width, 14);
  },
};

/** Paints a background over the whole canvas; false for the favourite world, which the card draws from a photo. */
export function paintBackground(id: string, context: CanvasRenderingContext2D, width: number, height: number, colours: Colours) {
  if (hasArt(id)) {
    context.save();
    paintArt(id, context, width, height);
    context.restore();
    return true;
  }
  const painter = PAINTERS[id];
  if (!painter) return false;
  context.save();
  painter(context, width, height, colours);
  context.restore();
  return true;
}

function themeColours(): Colours {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => {
    const value = style.getPropertyValue(name).trim();
    return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  };
  return { accent: read('--accent', '#6fc3ff'), left: read('--glow-left', '#2a7dff'), right: read('--glow-right', '#a02fe8') };
}

/**
 * Glass at an angle: a few large, tilted panes in the colours of the theme with a thin light edge, over fine
 * diagonal lines, and one bright line of light across them. Quiet on the left, where the text is.
 * The top of the Play page shows it; it also stands in where a photo is missing.
 */
export function paintIce(context: CanvasRenderingContext2D, width: number, height: number, colours = themeColours()) {
  const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [left, accent, right] = [colours.left, colours.accent, colours.right].map(rgb);
  const mix = (a: number[], b: number[], t: number) => a.map((value, index) => (value + (b[index] - value) * t) | 0);
  const tint = (x: number) => (x < .5 ? mix(left, accent, x / .5) : mix(accent, right, Math.min(1, (x - .5) / .5))).join(' ');
  context.save();
  context.fillStyle = '#05070a';
  context.fillRect(0, 0, width, height);
  const angle = -32 * Math.PI / 180, unit = Math.max(.7, Math.min(1.6, height / 300));
  // Positions along the page, measured across the tilt: x is where a pane crosses the middle line.
  const tilted = (draw: () => void, x: number) => {
    context.save();
    context.translate(x, height / 2);
    context.rotate(angle);
    draw();
    context.restore();
  };
  const reach = Math.hypot(width, height);
  // Fine lines, only where the panes are.
  context.lineWidth = 1;
  for (let x = width * .3; x < width * 1.4; x += 15 * unit) {
    const part = Math.min(1, (x - width * .3) / (width * .7));
    tilted(() => {
      context.strokeStyle = `rgb(255 255 255 / ${.012 + part * .03})`;
      context.beginPath();
      context.moveTo(0, -reach);
      context.lineTo(0, reach);
      context.stroke();
    }, x);
  }
  // [where it crosses the middle, width, how far it starts above and ends below the middle, strength], all in parts of the page.
  const panes: Array<[number, number, number, number, number]> = [[.52, .07, -.9, .35, .55], [.64, .16, -.45, .9, .8], [.83, .1, -.95, .15, .65], [.97, .2, -.2, .95, 1]];
  for (const [at, wide, from, to, strength] of panes) {
    const x = at * width, w = wide * width, top = from * height * 1.4, bottom = to * height * 1.4, colour = tint(at);
    tilted(() => {
      const fill = context.createLinearGradient(-w / 2, top, w / 2, bottom);
      fill.addColorStop(0, `rgb(${colour} / ${.5 * strength})`);
      fill.addColorStop(.6, `rgb(${colour} / ${.18 * strength})`);
      fill.addColorStop(1, `rgb(${colour} / ${.03 * strength})`);
      context.fillStyle = fill;
      context.beginPath();
      context.roundRect(-w / 2, top, w, bottom - top, 26 * unit);
      context.fill();
      const edge = context.createLinearGradient(0, top, 0, bottom);
      edge.addColorStop(0, `rgb(255 255 255 / ${.42 * strength})`);
      edge.addColorStop(.5, `rgb(255 255 255 / ${.08 * strength})`);
      edge.addColorStop(1, 'rgb(255 255 255 / 0)');
      context.strokeStyle = edge;
      context.lineWidth = 1;
      context.stroke();
    }, x);
  }
  // One thin line of light, with a soft glow around it.
  tilted(() => {
    const line = context.createLinearGradient(0, -height, 0, height);
    line.addColorStop(0, 'rgb(255 255 255 / 0)');
    line.addColorStop(.42, `rgb(${tint(.75)} / .9)`);
    line.addColorStop(.5, 'rgb(255 255 255 / .95)');
    line.addColorStop(.62, `rgb(${tint(.75)} / .6)`);
    line.addColorStop(1, 'rgb(255 255 255 / 0)');
    context.shadowColor = `rgb(${tint(.75)} / .9)`;
    context.shadowBlur = 18 * unit;
    context.fillStyle = line;
    context.fillRect(-1, -height, 2.5 * unit, height * 2);
  }, width * .755);
  context.restore();
}

/** Keeps a canvas painted with paintIce at its own size and in the theme's colours. */
export function liveIce(canvas: HTMLCanvasElement) {
  let drawn = '';
  const draw = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2), width = canvas.clientWidth, height = canvas.clientHeight;
    const colours = themeColours(), key = `${width}x${height}@${ratio} ${colours.left}${colours.accent}${colours.right}`;
    if (!width || !height || key === drawn) return;
    drawn = key;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const context = canvas.getContext('2d')!;
    context.scale(ratio, ratio);
    paintIce(context, width, height, colours);
  };
  new ResizeObserver(draw).observe(canvas);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class', 'data-theme'] });
  draw();
}

/** A small picture of a background for the pickers. */
export function backgroundPreview(id: string, photo?: string) {
  const canvas = document.createElement('canvas');
  canvas.className = 'bg-preview';
  canvas.width = 600;
  canvas.height = 315;
  const context = canvas.getContext('2d')!;
  context.scale(.5, .5);
  if (!paintBackground(id, context, 1200, 630, themeColours())) {
    paintIce(context, 1200, 630);
    const image = new Image();
    image.onload = () => {
      const scale = Math.max(1200 / image.width, 630 / image.height);
      context.drawImage(image, (1200 - image.width * scale) / 2, (630 - image.height * scale) / 2, image.width * scale, image.height * scale);
    };
    if (photo) image.src = photo;
  }
  return canvas;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
const icon = (node: Parameters<typeof createElement>[0], size = 15) => createElement(node, { width: size, height: size, 'stroke-width': 2.4, 'aria-hidden': 'true' });

export type BackgroundTools = {
  toast(text: string): void;
  errorText(error: unknown): string;
  /** The IceCoin picture, for prices. */
  coin(size?: number): HTMLElement;
  /** Tells the rest of the launcher about a new balance. */
  balance?(value: number): void;
  photo?: string;
  /** Opens the shop (the profile window links to it). */
  openShop?(): void;
  /** IceCore + members can use a screenshot of their own. */
  plus?: boolean;
};

/** Which backgrounds are owned and the balance; asks the server. */
export async function loadOwned() {
  const shop = await request<Partial<Owned>>('GET', '/v1/shop');
  const backgrounds = shop.backgrounds ?? [];
  if (shop.backgrounds) remember(backgrounds);
  return { balance: shop.balance ?? 0, backgrounds, ready: Boolean(shop.backgrounds) };
}

async function buy(background: CardBackground, tools: BackgroundTools) {
  const result = await request<{ balance: number }>('POST', '/v1/shop/background', { id: background.id });
  owned.add(background.id);
  localStorage.setItem(`${KEY}Owned:${background.id}`, '1');
  tools.balance?.(result.balance);
  return result.balance;
}

/**
 * Tiles of every background: owned and free ones can be used, the others bought. Used by the profile picker
 * (choosing) and the shop (buying).
 */
export function backgroundTiles(state: Owned, tools: BackgroundTools, used: (id: string) => void, choosing: boolean) {
  const grid = make('div', 'bg-grid');
  if (state.backgrounds.length) remember(state.backgrounds);
  const draw = () => {
    const current = chosenBackground();
    const list = CARD_BACKGROUNDS.filter((background) => (choosing ? background.price === 0 || owned.has(background.id) || Boolean(localStorage.getItem(`${KEY}Owned:${background.id}`)) : background.price > 0));
    const tiles = list.map((background, index) => {
      const have = background.price === 0 || owned.has(background.id) || (choosing && Boolean(localStorage.getItem(`${KEY}Owned:${background.id}`)));
      const tile = make('article', `bg-tile${have ? '' : ' locked'}${choosing && current === background.id ? ' current' : ''}`);
      tile.style.setProperty('--i', String(index));
      const art = make('div', 'bg-tile-art');
      art.append(backgroundPreview(background.id, tools.photo));
      if (choosing && current === background.id) {
        const mark = make('span', 'bg-tile-mark');
        mark.append(icon(Check, 13));
        art.append(mark);
      }
      const text = make('div', 'bg-tile-text');
      text.append(make('b', '', background.name), make('small', '', background.about));
      const action = make('button', 'bg-tile-action');
      action.type = 'button';
      if (have) {
        const inUse = current === background.id;
        action.textContent = !choosing ? 'Owned' : inUse ? 'In use' : 'Use';
        action.disabled = !choosing || inUse;
        action.addEventListener('click', () => { localStorage.setItem(KEY, background.id); used(background.id); draw(); });
      } else {
        action.classList.add('buy');
        action.append(icon(Lock, 13), tools.coin(15), make('span', '', background.price.toLocaleString('en-US')));
        action.classList.toggle('short', state.balance < background.price);
        action.addEventListener('click', async () => {
          if (state.balance < background.price) { tools.toast(`You need ${(background.price - state.balance).toLocaleString('en-US')} more IceCoins. Weekly quests give them.`); return; }
          action.disabled = true;
          try {
            state.balance = await buy(background, tools);
            const entry = state.backgrounds.find((item) => item.id === background.id);
            if (entry) entry.owned = true;
            if (choosing) { localStorage.setItem(KEY, background.id); used(background.id); }
            tools.toast(choosing ? `${background.name} is yours and on your card now!` : `${background.name} is yours! Pick it in Profile → Background.`);
            draw();
          } catch (error) {
            const text = tools.errorText(error);
            tools.toast(/not found/i.test(text) ? 'Card backgrounds can be bought after the next shop update.' : text);
            action.disabled = false;
          }
        });
      }
      tile.append(art, text, action);
      return tile;
    });
    // IceCore +: a screenshot of their own, right after the free ones.
    if (choosing) tiles.splice(2, 0, customTile(current));
    // In the profile, a last tile leads to the shop for more.
    if (choosing && tools.openShop) {
      const more = make('button', 'bg-more');
      more.type = 'button';
      more.append(icon(ShoppingBag, 26), make('b', '', 'More backgrounds'), make('small', '', 'Get them with IceCoins in the shop'));
      more.addEventListener('click', () => tools.openShop?.());
      tiles.push(more);
    }
    grid.replaceChildren(...tiles);
  };
  /** The tile for the player's own screenshot: for IceCore + members; others see what it is. */
  function customTile(current: string) {
    const picture = customPicture();
    const tile = make('article', `bg-tile bg-custom${tools.plus ? '' : ' locked'}${current === 'custom' ? ' current' : ''}`);
    const art = make('div', 'bg-tile-art');
    if (picture && tools.plus) art.append(backgroundPreview('custom', picture));
    else {
      const empty = make('div', 'bg-custom-empty');
      empty.append(icon(Camera, 30));
      art.append(empty);
    }
    const badge = make('span', 'bg-plus-badge');
    badge.append(icon(Crown, 12), make('span', '', 'IceCore +'));
    art.append(badge);
    if (current === 'custom') {
      const mark = make('span', 'bg-tile-mark');
      mark.append(icon(Check, 13));
      art.append(mark);
    }
    const text = make('div', 'bg-tile-text');
    text.append(make('b', '', 'Your screenshot'), make('small', '', tools.plus ? 'Any picture from your Gallery' : 'Part of IceCore +'));
    const actions = make('div', 'bg-tile-actions');
    if (!tools.plus) {
      const locked = make('button', 'bg-tile-action');
      locked.type = 'button';
      locked.disabled = true;
      locked.append(icon(Lock, 13), make('span', '', 'IceCore + only'));
      actions.append(locked);
    } else {
      if (picture && current !== 'custom') {
        const use = make('button', 'bg-tile-action', 'Use');
        use.type = 'button';
        use.addEventListener('click', () => { localStorage.setItem(KEY, 'custom'); used('custom'); draw(); });
        actions.append(use);
      }
      const pick = make('button', `bg-tile-action${picture ? '' : ' primary'}`, picture ? 'Change' : 'Choose screenshot');
      pick.type = 'button';
      pick.addEventListener('click', async () => {
        if (await chooseScreenshot(tools)) { localStorage.setItem(KEY, 'custom'); used('custom'); draw(); }
      });
      actions.append(pick);
    }
    tile.append(art, text, actions);
    return tile;
  }
  draw();
  return grid;
}

/** Cuts the middle of a picture to the card's shape and makes it a JPEG. */
async function cardJpeg(url: string, width: number, quality: number) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const height = Math.round(width * 630 / 1200);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  canvas.getContext('2d')!.drawImage(image, (width - image.naturalWidth * scale) / 2, (height - image.naturalHeight * scale) / 2, image.naturalWidth * scale, image.naturalHeight * scale);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * The window of Gallery screenshots to pick from. The picked one is judged by the server (no NSFW) before it is
 * kept; true when a picture was saved.
 */
function chooseScreenshot(tools: BackgroundTools) {
  return new Promise<boolean>((done) => {
    const backdrop = make('div', 'bg-backdrop bg-shots');
    const panel = make('section', 'bg-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Choose a screenshot');
    const head = make('div', 'bg-head');
    const titles = make('div');
    titles.append(make('h2', '', 'Choose a screenshot'), make('p', '', 'Pictures from your Gallery. Each one is checked first: nothing sexual or gory.'));
    const close = make('button', 'bg-close');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.append(icon(X, 16));
    head.append(titles, close);
    const body = make('div', 'bg-body', 'Loading your screenshots…');
    panel.append(head, body);
    backdrop.append(panel);
    document.body.append(backdrop);
    requestAnimationFrame(() => backdrop.classList.add('open'));
    let finished = false;
    const shut = (saved: boolean) => {
      if (finished) return;
      finished = true;
      backdrop.classList.remove('open');
      document.removeEventListener('keydown', onKey, true);
      setTimeout(() => backdrop.remove(), 250);
      done(saved);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); shut(false); } };
    document.addEventListener('keydown', onKey, true);
    close.addEventListener('click', () => shut(false));
    backdrop.addEventListener('mousedown', (event) => { if (event.target === backdrop) shut(false); });

    void window.launcher.listGameScreenshots().then((shots) => {
      if (!shots.length) { body.replaceChildren(make('p', 'bg-note', 'No screenshots yet. Press F2 in the game to take one.')); return; }
      const grid = make('div', 'bg-shot-grid');
      for (const [index, shot] of shots.slice(0, 60).entries()) {
        const button = make('button', 'bg-shot');
        button.type = 'button';
        button.style.setProperty('--i', String(index));
        button.title = shot.name;
        const picture = make('img');
        picture.alt = shot.name;
        picture.loading = 'lazy';
        button.append(picture);
        let data: Promise<string> | undefined;
        const read = () => (data ??= window.launcher.readGameScreenshot(shot.id));
        // Thumbnails load as they scroll into view.
        new IntersectionObserver((entries, watcher) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          watcher.disconnect();
          void read().then((url) => { picture.src = url; }, () => undefined);
        }).observe(button);
        button.addEventListener('click', async () => {
          if (grid.classList.contains('checking')) return;
          grid.classList.add('checking');
          button.classList.add('checking');
          try {
            const url = await read();
            const small = await cardJpeg(url, 768, .75);
            await window.launcher.communityRequest('POST', '/v1/card/picture', { image: small.slice(small.indexOf(',') + 1) });
            localStorage.setItem(`${KEY}Custom`, await cardJpeg(url, 1200, .85));
            tools.toast('Your screenshot is on your card now!');
            shut(true);
          } catch (error) {
            const text = tools.errorText(error);
            tools.toast(/not found/i.test(text) ? 'Your own card picture works after the next server update.' : text);
            grid.classList.remove('checking');
            button.classList.remove('checking');
          }
        });
        grid.append(button);
      }
      body.replaceChildren(grid);
    }, (error: unknown) => body.replaceChildren(make('p', 'bg-note', tools.errorText(error))));
  });
}

/** The window opened from the profile: pick a background for the card, or buy one. */
export async function openBackgroundPicker(tools: BackgroundTools, used: (id: string) => void) {
  const backdrop = make('div', 'bg-backdrop');
  const panel = make('section', 'bg-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Card background');
  const head = make('div', 'bg-head');
  const titles = make('div');
  titles.append(make('h2', '', 'Card background'), make('p', '', 'Pick one of your backgrounds for the player card.'));
  const close = make('button', 'bg-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.append(icon(X, 16));
  head.append(titles, close);
  const body = make('div', 'bg-body', 'Loading…');
  panel.append(head, body);
  backdrop.append(panel);
  document.body.append(backdrop);
  requestAnimationFrame(() => backdrop.classList.add('open'));
  const shut = () => {
    backdrop.classList.remove('open');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => backdrop.remove(), 250);
  };
  const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') shut(); };
  document.addEventListener('keydown', onKey);
  close.addEventListener('click', shut);
  backdrop.addEventListener('mousedown', (event) => { if (event.target === backdrop) shut(); });

  let state: Owned = { balance: 0, backgrounds: [] };
  // Which paid ones are owned; offline, the free ones (and what this computer remembers) still work.
  state = await loadOwned().catch(() => state);
  const opened = { ...tools, openShop: tools.openShop ? () => { shut(); tools.openShop?.(); } : undefined };
  body.replaceChildren(backgroundTiles(state, opened, (id) => { used(id); }, true));
}
