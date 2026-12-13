// The three richest player-card backgrounds, painted with the canvas: Sakura dusk, Nether and Milky Way.
// Each one is painted on its own canvas at the real pixel size, so soft (blurred) parts look the same on the small
// shop preview and on the big card.

/** Pixels per unit of the canvas being painted; blur sizes are multiplied by it. */
let K = 1;
const soft = (context: CanvasRenderingContext2D, pixels: number) => { context.filter = pixels ? `blur(${pixels * K}px)` : 'none'; };

function seeded(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}
const gaussOf = (random: () => number) => () => Math.sqrt(-2 * Math.log(Math.max(1e-6, random()))) * Math.cos(2 * Math.PI * random());

/** A smooth wavy line (a few sines added up), for hills and ridges. */
function waves(random: () => number, scale = 1) {
  const parts = Array.from({ length: 5 }, (_, index) => ({ phase: random() * 6.28, speed: (.6 + random() * .8) * (index + 1) * .006 * scale, size: 1 / (index + 1) }));
  return (x: number) => parts.reduce((sum, part) => sum + Math.sin(x * part.speed + part.phase) * part.size, 0) / 1.6;
}

function glow(context: CanvasRenderingContext2D, x: number, y: number, radius: number, colour: string) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, colour);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function gradientY(context: CanvasRenderingContext2D, top: number, bottom: number, stops: Array<[number, string]>) {
  const gradient = context.createLinearGradient(0, top, 0, bottom);
  for (const [at, colour] of stops) gradient.addColorStop(at, colour);
  return gradient;
}

function layer(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * K);
  canvas.height = Math.ceil(height * K);
  const context = canvas.getContext('2d')!;
  context.scale(K, K);
  return { canvas, context };
}

// ---- Sakura dusk: a snowy mountain over a lake at dusk, a pagoda, floating lanterns, a cherry tree in full bloom.

function sakura(context: CanvasRenderingContext2D, width: number, height: number) {
  const random = seeded(23);
  const gauss = gaussOf(random);
  const horizon = Math.round(height * .6);
  const { canvas: scene, context: sky } = layer(width, horizon);

  sky.fillStyle = gradientY(sky, 0, horizon, [[0, '#0a0a24'], [.32, '#221858'], [.62, '#62307e'], [.86, '#c95f90'], [1, '#ffb1b6']]);
  sky.fillRect(0, 0, width, horizon);
  for (let index = 0; index < 260; index++) {
    const y = random() * horizon * .62;
    sky.globalAlpha = (.25 + random() * .75) * (1 - y / (horizon * .62));
    sky.fillStyle = random() < .2 ? '#ffd9ec' : '#ffffff';
    sky.beginPath();
    sky.arc(random() * width, y, random() < .06 ? 1.5 : .4 + random() * .8, 0, Math.PI * 2);
    sky.fill();
  }
  sky.globalAlpha = 1;

  // The moon, big and soft, with a thin cloud across it.
  const moonX = width * .77;
  const moonY = horizon * .27;
  sky.globalCompositeOperation = 'lighter';
  glow(sky, moonX, moonY, 300, 'rgba(255,190,220,.2)');
  glow(sky, moonX, moonY, 130, 'rgba(255,225,240,.35)');
  sky.globalCompositeOperation = 'source-over';
  const moon = sky.createRadialGradient(moonX - 14, moonY - 16, 4, moonX, moonY, 46);
  moon.addColorStop(0, '#ffffff');
  moon.addColorStop(.8, '#ffeef5');
  moon.addColorStop(1, '#ffd9e8');
  sky.fillStyle = moon;
  sky.beginPath();
  sky.arc(moonX, moonY, 46, 0, Math.PI * 2);
  sky.fill();
  sky.fillStyle = 'rgba(236,196,214,.35)';
  for (const [dx, dy, size] of [[-12, 8, 9], [14, -10, 6], [6, 18, 5], [-20, -12, 4]]) {
    sky.beginPath();
    sky.arc(moonX + dx, moonY + dy, size, 0, Math.PI * 2);
    sky.fill();
  }
  soft(sky, 5);
  for (let index = 0; index < 14; index++) {
    const y = horizon * (.12 + random() * .55);
    sky.fillStyle = random() < .35 ? 'rgba(52,26,80,.45)' : `rgba(255,${180 + Math.floor(random() * 40)},${205 + Math.floor(random() * 30)},${.1 + random() * .14})`;
    sky.beginPath();
    sky.ellipse(random() * width, y, 160 + random() * 260, 4 + random() * 9, 0, 0, Math.PI * 2);
    sky.fill();
  }
  soft(sky, 0);

  // The mountain: a clean volcano shape, lit pink on the right and in shadow on the left, split by a ridge, with
  // a bright snow cap that runs down in a few long fingers and fades into the haze at its foot.
  const peakX = width * .47;
  const peakY = horizon * .38;
  const half = 620;
  const crater = 52;
  const slope = (x: number) => {
    const distance = Math.max(0, Math.abs(x - peakX) - crater) / (half - crater);
    return peakY + (horizon - peakY) * Math.pow(distance, .66) + (Math.abs(x - peakX) < crater ? Math.sin((x - peakX) / crater * Math.PI * 3) * 1.5 : 0);
  };
  const mountainPath = new Path2D();
  mountainPath.moveTo(peakX - half, horizon + 2);
  for (let x = peakX - half; x <= peakX + half; x += 4) mountainPath.lineTo(x, slope(x));
  mountainPath.lineTo(peakX + half, horizon + 2);
  mountainPath.closePath();
  sky.fillStyle = '#7d4f9e';
  sky.fill(mountainPath);
  sky.save();
  sky.clip(mountainPath);
  // The shadow side: everything left of a ridge that wanders down from the peak.
  const ridgeX = (y: number) => peakX - 6 + Math.sin((y - peakY) / 38) * 10 + (y - peakY) * .12;
  sky.fillStyle = '#3e2765';
  sky.beginPath();
  sky.moveTo(peakX - half, horizon + 2);
  for (let y = horizon; y >= peakY - 4; y -= 4) sky.lineTo(ridgeX(y), y);
  sky.lineTo(peakX - half, peakY - 4);
  sky.closePath();
  sky.fill();
  // A few gullies on the lit side for texture.
  sky.strokeStyle = 'rgba(62,39,101,.55)';
  sky.lineWidth = 3;
  for (const offset of [40, 95, 160, 240]) {
    sky.beginPath();
    sky.moveTo(peakX + offset * .35, slope(peakX + offset * .35) + 30);
    sky.quadraticCurveTo(peakX + offset * .7, horizon * .62, peakX + offset, horizon * .86);
    sky.stroke();
  }
  // The snow cap.
  const snowBase = peakY + (horizon - peakY) * .36;
  // Many thin streaks of snow, longer in the middle, like Fuji in spring.
  const fingers = Array.from({ length: 17 }, (_, index) => { const at = -.92 + index * .115; return [at, (.08 + Math.abs(Math.sin(index * 2.3)) * .22) * (1 - Math.abs(at) * .5)]; });
  const snow = new Path2D();
  snow.moveTo(peakX - half, peakY - 20);
  snow.lineTo(peakX + half, peakY - 20);
  // The cap is exactly as wide as the mountain at the snow line.
  const capHalf = crater + Math.pow((snowBase - peakY) / (horizon - peakY), 1 / .66) * (half - crater);
  snow.lineTo(peakX + capHalf, snowBase - 6);
  // Each finger tapers to a soft point, like snow left in a gully.
  for (const [at, length] of [...fingers].reverse()) {
    const x = peakX + at * capHalf;
    const wide = 3 + Math.abs(Math.sin(at * 9)) * 4;
    const base = snowBase + Math.sin(at * 7) * 6;
    const tipY = base + (horizon - snowBase) * length * .8;
    snow.lineTo(x + wide * 1.6, base - 3);
    snow.quadraticCurveTo(x + wide * .5, base + (tipY - base) * .45, x + 1, tipY);
    snow.quadraticCurveTo(x - wide * .7, base + (tipY - base) * .4, x - wide * 1.6, base - 2);
  }
  snow.lineTo(peakX - capHalf, snowBase - 6);
  snow.closePath();
  sky.fillStyle = '#fff1f8';
  sky.fill(snow);
  sky.save();
  sky.clip(snow);
  sky.fillStyle = '#c8b0e4';
  sky.beginPath();
  sky.moveTo(peakX - half, horizon);
  for (let y = horizon; y >= peakY - 4; y -= 4) sky.lineTo(ridgeX(y), y);
  sky.lineTo(peakX - half, peakY - 4);
  sky.closePath();
  sky.fill();
  sky.restore();
  // A pink rim of moonlight along the right edge, then haze swallowing the foot of the mountain.
  sky.strokeStyle = 'rgba(255,200,230,.55)';
  sky.lineWidth = 2;
  sky.beginPath();
  for (let x = peakX + crater; x <= peakX + half * .7; x += 4) { if (x === peakX + crater) sky.moveTo(x, slope(x) + 1); else sky.lineTo(x, slope(x) + 1); }
  sky.stroke();
  sky.fillStyle = gradientY(sky, horizon * .72, horizon, [[0, 'rgba(201,95,144,0)'], [1, 'rgba(230,130,175,.55)']]);
  sky.fillRect(peakX - half, horizon * .72, half * 2, horizon * .28);
  sky.restore();

  // Haze over the water, then two lines of hills, the near one with trees and a pagoda.
  sky.fillStyle = gradientY(sky, horizon * .5, horizon, [[0, 'rgba(255,160,195,0)'], [1, 'rgba(255,160,195,.42)']]);
  sky.fillRect(0, horizon * .5, width, horizon * .5);
  const farHills = waves(random, 1.2);
  const nearHills = waves(random, 1.6);
  sky.fillStyle = '#5a3274';
  sky.beginPath();
  sky.moveTo(0, horizon);
  for (let x = 0; x <= width; x += 8) sky.lineTo(x, horizon - 34 - farHills(x) * 22);
  sky.lineTo(width, horizon);
  sky.fill();
  sky.fillStyle = gradientY(sky, horizon - 70, horizon, [[0, 'rgba(255,170,205,.22)'], [1, 'rgba(255,170,205,0)']]);
  sky.fillRect(0, horizon - 70, width, 70);
  sky.fillStyle = '#251538';
  sky.beginPath();
  sky.moveTo(0, horizon);
  for (let x = 0; x <= width; x += 6) {
    const y = horizon - 14 - Math.max(0, nearHills(x)) * 20;
    sky.lineTo(x, y - (random() < .5 ? random() * 5 : 0));
  }
  sky.lineTo(width, horizon);
  sky.fill();
  // The pagoda: five roofs, each a little narrower, with a light in the top window.
  const pagodaX = width * .83;
  let floor = horizon - 18;
  for (let tier = 0; tier < 5; tier++) {
    const wide = 34 - tier * 5;
    const tall = 13 - tier;
    sky.fillRect(pagodaX - wide * .32, floor - tall, wide * .64, tall);
    sky.beginPath();
    sky.moveTo(pagodaX - wide, floor - tall + 2);
    sky.quadraticCurveTo(pagodaX - wide * .4, floor - tall - 2, pagodaX, floor - tall - 7);
    sky.quadraticCurveTo(pagodaX + wide * .4, floor - tall - 2, pagodaX + wide, floor - tall + 2);
    sky.closePath();
    sky.fill();
    floor -= tall + 5;
  }
  sky.fillRect(pagodaX - 1, floor - 14, 2, 16);
  sky.globalCompositeOperation = 'lighter';
  glow(sky, pagodaX, horizon - 30, 16, 'rgba(255,190,110,.8)');
  sky.globalCompositeOperation = 'source-over';
  context.drawImage(scene, 0, 0, width, horizon);

  // The lake: the scene mirrored in thin strips that sway a little, so it ripples.
  const water = height - horizon;
  context.fillStyle = '#140b28';
  context.fillRect(0, horizon, width, water);
  context.globalAlpha = .62;
  for (let row = 0; row < water; row += 2) {
    const shift = Math.sin(row * .45) * (1 + row * .05);
    const sourceY = Math.max(0, horizon - row - 2);
    context.drawImage(scene, 0, sourceY * K, scene.width, 2 * K, shift, horizon + row, width, 2);
  }
  context.globalAlpha = 1;
  context.fillStyle = gradientY(context, horizon, height, [[0, 'rgba(20,10,40,0)'], [1, 'rgba(10,5,22,.8)']]);
  context.fillRect(0, horizon, width, water);
  context.globalCompositeOperation = 'lighter';
  for (let index = 0; index < 34; index++) {
    const y = horizon + 4 + index * 6 + random() * 3;
    const wide = Math.max(6, 120 - index * 3 + gauss() * 20);
    context.fillStyle = `rgba(255,228,240,${Math.max(.03, .4 - index * .011)})`;
    context.fillRect(moonX - wide / 2 + gauss() * 8, y, wide, 1.4);
  }
  // Paper lanterns floating on the lake, each with its light on the water.
  for (let index = 0; index < 9; index++) {
    const x = width * (.3 + random() * .62);
    const y = horizon + 18 + random() * (water - 60);
    const size = 3 + (y - horizon) / water * 6;
    glow(context, x, y, size * 7, 'rgba(255,160,80,.35)');
    context.fillStyle = 'rgba(255,170,90,.25)';
    context.fillRect(x - size * .4, y + size, size * .8, size * 5);
    context.fillStyle = '#ffd59a';
    context.fillRect(x - size * .6, y - size * .6, size * 1.2, size * 1.2);
  }
  context.globalCompositeOperation = 'source-over';

  // The near shore under the tree.
  context.fillStyle = '#0b0615';
  context.beginPath();
  context.moveTo(0, height);
  context.lineTo(0, height - 96);
  context.bezierCurveTo(width * .16, height - 104, width * .3, height - 60, width * .46, height - 22);
  context.lineTo(width * .5, height);
  context.closePath();
  context.fill();

  // The cherry tree: limbs that spread wide over the top left, then the blossom in layers of light.
  const tips: Array<[number, number, number]> = [];
  const limbs: Array<[number, number, number, number, number]> = [];
  const grow = (x: number, y: number, angle: number, length: number, thickness: number, depth: number) => {
    const bend = (random() - .5) * .5;
    const endX = x + Math.cos(angle + bend) * length;
    const endY = y + Math.sin(angle + bend) * length;
    limbs.push([x, y, endX, endY, thickness]);
    if (depth <= 0 || thickness < 2) { tips.push([endX, endY, thickness]); return; }
    if (depth <= 3) tips.push([(x + endX) / 2, (y + endY) / 2, thickness]);
    // Limbs lean out sideways rather than straight up, like an old cherry.
    const lean = (target: number) => angle + (target - angle) * .35;
    grow(endX, endY, lean(-.25) + (random() - .5) * .5, length * (.72 + random() * .12), thickness * .66, depth - 1);
    grow(endX, endY, lean(-2.4) + (random() - .5) * .5, length * (.64 + random() * .12), thickness * .6, depth - 1);
    if (random() < .55) grow(endX, endY, angle + (random() - .5) * .8, length * .55, thickness * .5, depth - 2);
  };
  grow(width * .07, height + 30, -1.32, 150, 46, 7);
  const bark = context.createLinearGradient(0, height, width * .5, 0);
  bark.addColorStop(0, '#0d0509');
  bark.addColorStop(1, '#2a1121');
  context.strokeStyle = bark;
  context.lineCap = 'round';
  for (const [x, y, endX, endY, thickness] of limbs) {
    context.lineWidth = thickness;
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo((x + endX) / 2 + (random() - .5) * 18, (y + endY) / 2 + (random() - .5) * 18, endX, endY);
    context.stroke();
  }
  const clusters = tips.filter(([, , thickness]) => thickness < 12);
  // Shadowed blossom deep inside, then the lit mass, then single flowers, then highlights where the moon hits.
  soft(context, 9);
  for (const [x, y] of clusters) {
    context.fillStyle = 'rgba(128,30,86,.55)';
    context.beginPath();
    context.ellipse(x + 6, y + 12, 40 + random() * 18, 26 + random() * 12, random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }
  soft(context, 4);
  for (const [x, y] of clusters) {
    context.fillStyle = random() < .5 ? 'rgba(226,104,160,.6)' : 'rgba(244,138,182,.55)';
    context.beginPath();
    context.ellipse(x, y, 28 + random() * 14, 19 + random() * 9, random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }
  soft(context, 0);
  const flowers = ['#a8306e', '#d2558f', '#ef7fae', '#ffa9ca', '#ffd0e3', '#fff1f7'];
  for (const [x, y] of clusters) {
    for (let index = 0; index < 60; index++) {
      const dx = gauss() * 22;
      const dy = gauss() * 15;
      // Lit from the moon (up and to the right): lighter there, deeper pink underneath.
      const light = Math.max(0, Math.min(5, Math.round(2.6 - dy / 9 + dx / 30 + gauss() * .9)));
      context.fillStyle = flowers[light];
      context.globalAlpha = .7 + random() * .3;
      context.beginPath();
      context.arc(x + dx, y + dy, 1.4 + random() * 2.4, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'lighter';
  for (const [x, y] of clusters) if (random() < .5) glow(context, x + 6, y - 10, 26, 'rgba(255,200,225,.14)');
  context.globalCompositeOperation = 'source-over';
  // A few dark twigs in front of the blossom, for depth.
  context.strokeStyle = 'rgba(30,10,24,.85)';
  for (const [x, y, endX, endY, thickness] of limbs) {
    if (thickness > 6 || random() < .6) continue;
    context.lineWidth = Math.max(1, thickness * .6);
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(endX, endY);
    context.stroke();
  }

  // Falling petals: little curved shapes, a few big blurred ones close to the eye.
  const petal = (x: number, y: number, size: number, turn: number, colour: string) => {
    context.save();
    context.translate(x, y);
    context.rotate(turn);
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(0, -size);
    context.bezierCurveTo(size * .9, -size * .6, size * .7, size * .7, 0, size);
    context.bezierCurveTo(-size * .5, size * .4, -size * .6, -size * .5, 0, -size);
    context.fill();
    context.restore();
  };
  for (let index = 0; index < 120; index++) {
    const x = random() * width;
    const y = random() * height;
    petal(x, y, 2.4 + random() * 2.6, random() * Math.PI * 2, `rgba(255,${190 + Math.floor(random() * 50)},${215 + Math.floor(random() * 30)},${.5 + random() * .5})`);
  }
  soft(context, 3);
  for (let index = 0; index < 7; index++) petal(width * (.35 + random() * .65), height * random(), 9 + random() * 6, random() * Math.PI * 2, 'rgba(255,190,215,.45)');
  soft(context, 0);
}

// ---- Nether: built from blocks like the game, with depth: small hazy blocks far away, big sharp ones close.

type Rgb = [number, number, number];
function nether(context: CanvasRenderingContext2D, width: number, height: number) {
  const random = seeded(31);
  const haze: Rgb = [150, 40, 18];
  const paint = (x: number, y: number, size: number, colour: Rgb, fog: number, jitter = 12) => {
    const shift = (random() - .5) * jitter;
    const mix = (index: number) => Math.round(Math.max(0, Math.min(255, (colour[index] + shift) * (1 - fog) + haze[index] * fog)));
    context.fillStyle = `rgb(${mix(0)},${mix(1)},${mix(2)})`;
    context.fillRect(Math.floor(x), Math.floor(y), Math.ceil(size), Math.ceil(size));
  };
  const NETHERRACK: Rgb[] = [[112, 30, 28], [98, 24, 24], [124, 38, 34], [88, 20, 22]];
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
  /** A column of blocks from a top edge down to the bottom. */
  const ground = (size: number, fog: number, from: number, to: number, top: (x: number) => number, palette: Rgb[], cap?: Rgb[], bottom = height) => {
    for (let x = Math.floor(from / size) * size; x < to; x += size) {
      const edge = Math.round(top(x) / size) * size;
      for (let y = edge; y < bottom; y += size) paint(x, y, size, y === edge && cap ? pick(cap) : pick(palette), fog);
    }
  };

  context.fillStyle = gradientY(context, 0, height, [[0, '#1a0404'], [.45, '#5c140c'], [.72, '#b03a12'], [1, '#ff8a2a']]);
  context.fillRect(0, 0, width, height);

  // Far away: hazy cliffs and a fortress bridge with lit windows.
  const far = waves(random, .8);
  ground(10, .62, 0, width, (x) => height * .46 + far(x) * 60, NETHERRACK);
  const bridgeY = height * .4;
  const brick: Rgb[] = [[44, 14, 20], [52, 18, 26], [38, 12, 18]];
  for (let x = width * .52; x < width * .98; x += 10) {
    paint(x, bridgeY, 10, pick(brick), .45);
    paint(x, bridgeY + 10, 10, pick(brick), .45);
    if (Math.floor(x / 10) % 7 === 0) for (let y = bridgeY + 20; y < height * .62; y += 10) for (const dx of [0, 10]) paint(x + dx, y, 10, pick(brick), .45);
  }
  for (let y = bridgeY - 80; y < bridgeY; y += 10) for (let x = width * .7; x < width * .7 + 50; x += 10) paint(x, y, 10, pick(brick), .45);
  context.globalCompositeOperation = 'lighter';
  for (const [x, y] of [[width * .7 + 20, bridgeY - 60], [width * .7 + 20, bridgeY - 30]]) {
    glow(context, x + 5, y + 5, 26, 'rgba(255,150,60,.5)');
    context.fillStyle = '#ffb35a';
    context.fillRect(x, y, 10, 10);
  }
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = gradientY(context, height * .3, height * .7, [[0, 'rgba(160,45,20,0)'], [.6, 'rgba(160,45,20,.4)'], [1, 'rgba(160,45,20,0)']]);
  context.fillRect(0, height * .3, width, height * .4);

  // The ceiling, with glowstone hanging from it.
  const roof = waves(random, 1.4);
  for (let x = 0; x < width; x += 15) {
    const depth = 40 + roof(x) * 26 + (random() < .15 ? 30 : 0);
    for (let y = 0; y < depth; y += 15) paint(x, y, 15, pick([[52, 10, 12], [62, 14, 14], [44, 8, 10]]), .05);
  }
  for (let cluster = 0; cluster < 6; cluster++) {
    const x = Math.round((width * (.06 + cluster * .17 + random() * .06)) / 12) * 12;
    const y = 36 + Math.round(random() * 2) * 12;
    context.globalCompositeOperation = 'lighter';
    glow(context, x + 18, y + 20, 120, 'rgba(255,200,90,.32)');
    context.globalCompositeOperation = 'source-over';
    const shape = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 3], [2, 2]].filter(() => random() < .9);
    for (const [column, row] of shape) paint(x + column * 12, y + row * 12, 12, pick([[255, 226, 140], [240, 186, 80], [255, 240, 190], [214, 150, 60]]), 0, 6);
  }

  // A lava fall pouring from the ceiling into the sea.
  const sea = Math.round(height * .8 / 15) * 15;
  const fallX = Math.round(width * .4 / 15) * 15;
  context.globalCompositeOperation = 'lighter';
  glow(context, fallX + 15, height * .5, 190, 'rgba(255,110,30,.3)');
  glow(context, fallX + 15, sea, 130, 'rgba(255,190,80,.55)');
  context.globalCompositeOperation = 'source-over';
  for (let y = 60; y < sea; y += 15) for (const dx of [0, 15]) paint(fallX + dx, y, 15, pick([[255, 140, 30], [255, 180, 70], [255, 110, 20], [255, 210, 120]]), 0, 8);

  // The crimson forest on a cliff on the left: red nylium on top, big fungi with glowing shroomlights.
  const cliff = waves(random, 2);
  const plateau = (x: number) => height * .56 + cliff(x) * 18 + Math.max(0, x - width * .3) * .9;
  ground(15, .12, 0, width * .38, plateau, NETHERRACK, [[156, 20, 36], [140, 16, 30], [170, 28, 42]]);
  for (const [spot, tall] of [[.07, 10], [.2, 13], [.3, 8]] as const) {
    const x = Math.round(width * spot / 15) * 15;
    const base = Math.round(plateau(x) / 15) * 15;
    const top = base - tall * 15;
    for (let y = top; y < base; y += 15) paint(x, y, 15, pick([[112, 32, 60], [128, 40, 70], [96, 26, 52]]), .08);
    const capTop = top - 30;
    for (let column = -3; column <= 3; column++) {
      const hang = Math.abs(column) === 3 ? 3 : Math.abs(column) === 2 ? 2 : 2;
      for (let row = 0; row < hang; row++) paint(x + column * 15, capTop + row * 15, 15, pick([[176, 20, 38], [150, 16, 32], [196, 30, 48]]), .06);
    }
    context.fillStyle = 'rgba(255,140,150,.3)';
    context.fillRect(x - 45, capTop, 105, 3);
    context.globalCompositeOperation = 'lighter';
    for (const column of [-2, 1, 3]) {
      const lightX = x + column * 15;
      const lightY = capTop + 15 + (Math.abs(column) === 3 ? 15 : 0);
      glow(context, lightX + 7, lightY + 7, 60, 'rgba(255,150,60,.5)');
      paint(lightX, lightY, 15, [255, 196, 110], 0, 6);
      context.fillStyle = 'rgba(255,240,200,.7)';
      context.fillRect(lightX + 4, lightY + 4, 7, 7);
    }
    context.globalCompositeOperation = 'source-over';
    // Weeping vines hanging under the cap.
    for (const column of [-3, -1, 2]) {
      const length = 2 + Math.floor(random() * 3);
      for (let row = 0; row < length; row++) paint(x + column * 15 + 5, capTop + 45 + row * 8, 5, [160, 20, 36], .05, 20);
    }
  }

  // The lava sea: hot and bright at the surface, with lighter streaks.
  for (let x = 0; x < width; x += 15) {
    for (let y = sea; y < height; y += 15) {
      const depth = (y - sea) / (height - sea);
      paint(x, y, 15, depth < .12 ? pick([[255, 214, 120], [255, 190, 80]]) : pick([[255, 128, 24], [240, 100, 18], [255, 150, 40], [220, 80, 14]]), 0, 10);
    }
  }
  context.globalCompositeOperation = 'lighter';
  for (let index = 0; index < 26; index++) {
    context.fillStyle = 'rgba(255,230,150,.35)';
    context.fillRect(Math.round(random() * width / 15) * 15, sea + 15 + Math.floor(random() * 6) * 15, 15 * (2 + Math.floor(random() * 4)), 4);
  }
  context.fillStyle = gradientY(context, sea - 90, sea + 8, [[0, 'rgba(255,120,30,0)'], [1, 'rgba(255,160,60,.6)']]);
  context.fillRect(0, sea - 90, width, 98);
  context.globalCompositeOperation = 'source-over';

  // Close up on the right: a big netherrack ledge with a lit Nether portal.
  const ledgeTop = (x: number) => height * .6 + Math.max(0, width * .74 - x) * 1.4;
  ground(24, 0, width * .6, width, ledgeTop, NETHERRACK, [[134, 44, 38], [120, 36, 32]]);
  const portalX = Math.round(width * .79 / 24) * 24;
  const portalBase = Math.round(ledgeTop(portalX + 48) / 24) * 24;
  const obsidian: Rgb[] = [[22, 12, 38], [30, 16, 50], [18, 10, 30], [36, 20, 60]];
  context.globalCompositeOperation = 'lighter';
  glow(context, portalX + 48, portalBase - 72, 110, 'rgba(140,60,220,.16)');
  context.globalCompositeOperation = 'source-over';
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 5; row++) {
      const x = portalX + column * 24;
      const y = portalBase - (row + 1) * 24;
      const inside = column > 0 && column < 3 && row > 0 && row < 4;
      if (!inside) { paint(x, y, 24, pick(obsidian), 0, 6); continue; }
      const swirl = context.createLinearGradient(x, y, x + 24, y + 24);
      swirl.addColorStop(0, '#4a1c86');
      swirl.addColorStop(.5, '#6b34b0');
      swirl.addColorStop(1, '#3d1470');
      context.fillStyle = swirl;
      context.fillRect(x, y, 24, 24);
    }
  }
  context.globalCompositeOperation = 'lighter';
  context.strokeStyle = 'rgba(200,160,255,.16)';
  context.lineWidth = 2;
  for (let index = 0; index < 7; index++) {
    context.beginPath();
    const y = portalBase - 96 + index * 11;
    context.moveTo(portalX + 26, y);
    context.bezierCurveTo(portalX + 40, y - 8, portalX + 58, y + 8, portalX + 70, y - 2);
    context.stroke();
  }
  context.globalCompositeOperation = 'source-over';

  // The red haze over the portal too, so it sits in the scene instead of popping out.
  context.fillStyle = 'rgba(120,30,16,.32)';
  context.fillRect(portalX - 8, portalBase - 128, 112, 132);
  // Embers rising and grey ash, then a dark edge all round.
  context.globalCompositeOperation = 'lighter';
  for (let index = 0; index < 160; index++) {
    const x = random() * width;
    const y = random() * sea;
    const size = 1.5 + random() * 2.5;
    glow(context, x, y, size * 4, 'rgba(255,140,40,.3)');
    context.fillStyle = `rgba(255,${170 + Math.floor(random() * 70)},80,${.6 + random() * .4})`;
    context.fillRect(x, y, size, size);
  }
  context.globalCompositeOperation = 'source-over';
  for (let index = 0; index < 60; index++) {
    context.fillStyle = `rgba(190,170,170,${.2 + random() * .3})`;
    context.fillRect(random() * width, random() * height, 2, 2);
  }
  const vignette = context.createRadialGradient(width / 2, height * .55, height * .3, width / 2, height * .55, width * .72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(12,0,0,.6)');
  context.fillStyle = vignette;
  context.fillRect(0, 0, width, height);
}

// ---- Milky Way: the band of the galaxy over mountains and a pine forest, a warm tent glowing at the bottom.

function galaxy(context: CanvasRenderingContext2D, width: number, height: number) {
  const random = seeded(67);
  const gauss = gaussOf(random);
  context.fillStyle = gradientY(context, 0, height, [[0, '#010209'], [.42, '#040b22'], [.72, '#0a1c3a'], [.88, '#183450'], [1, '#2c4256']]);
  context.fillRect(0, 0, width, height);
  // Airglow: a faint green and warm light low in the sky.
  context.globalCompositeOperation = 'lighter';
  context.fillStyle = gradientY(context, height * .5, height * .85, [[0, 'rgba(80,190,140,0)'], [1, 'rgba(80,190,140,.08)']]);
  context.fillRect(0, height * .5, width, height * .35);
  glow(context, width * .1, height * .95, width * .45, 'rgba(255,150,80,.14)');

  // Stars of every size and colour.
  const tints = ['255,255,255', '210,225,255', '255,236,210', '255,214,170', '190,210,255'];
  for (let index = 0; index < 1500; index++) {
    const size = .4 + Math.pow(random(), 7) * 2.4;
    context.fillStyle = `rgba(${tints[Math.floor(random() * tints.length)]},${.25 + random() * .7})`;
    context.beginPath();
    context.arc(random() * width, random() * height * .9, size, 0, Math.PI * 2);
    context.fill();
  }

  // The band: a gentle curve from the lower left up to the top right, widest and warmest near the core.
  const start: [number, number] = [-width * .05, height * .98];
  const bend: [number, number] = [width * .42, height * .5];
  const end: [number, number] = [width * 1.05, -height * .05];
  const at = (t: number) => {
    const u = 1 - t;
    const x = u * u * start[0] + 2 * u * t * bend[0] + t * t * end[0];
    const y = u * u * start[1] + 2 * u * t * bend[1] + t * t * end[1];
    const dx = 2 * u * (bend[0] - start[0]) + 2 * t * (end[0] - bend[0]);
    const dy = 2 * u * (bend[1] - start[1]) + 2 * t * (end[1] - bend[1]);
    const length = Math.hypot(dx, dy);
    return { x, y, nx: -dy / length, ny: dx / length };
  };
  const core = .3;
  const wide = (t: number) => 95 + 90 * Math.exp(-((t - core) ** 2) / .04);
  const warmth = (t: number) => Math.exp(-((t - core) ** 2) / .03);
  const point = (t: number, spread: number) => {
    const place = at(t);
    const offset = gauss() * wide(t) * spread;
    return [place.x + place.nx * offset, place.y + place.ny * offset, offset] as const;
  };
  soft(context, 34);
  for (let index = 0; index < 140; index++) {
    const t = random();
    const [x, y] = point(t, .55);
    const warm = warmth(t);
    glow(context, x, y, 90 + random() * 110 + warm * 80, warm > .35 ? `rgba(255,${200 + Math.floor(random() * 30)},160,${.07 + warm * .09})` : `rgba(${150 + Math.floor(random() * 50)},175,255,${.05 + random() * .05})`);
  }
  soft(context, 8);
  for (let index = 0; index < 420; index++) {
    const t = random();
    const [x, y] = point(t, .7);
    glow(context, x, y, 14 + random() * 34, `rgba(235,235,255,${.04 + random() * .07 + warmth(t) * .05})`);
  }
  soft(context, 0);
  for (let index = 0; index < 20000; index++) {
    const t = random();
    const [x, y] = point(t, .62);
    const warm = warmth(t);
    context.fillStyle = `rgba(${235 + Math.floor(random() * 20)},${225 + Math.floor(random() * 30 - warm * 20)},${245 - Math.floor(warm * 50)},${.12 + random() * .55})`;
    const size = random() < .03 ? 1.7 : .8;
    context.fillRect(x, y, size, size);
  }
  // Dark dust: torn clouds along the middle, thickest by the core.
  context.globalCompositeOperation = 'source-over';
  soft(context, 6);
  for (let index = 0; index < 420; index++) {
    const t = random();
    const place = at(t);
    const lane = Math.sin(t * 13) * wide(t) * .2 + Math.sin(t * 31) * 10 + gauss() * wide(t) * .22;
    const x = place.x + place.nx * lane;
    const y = place.y + place.ny * lane;
    context.fillStyle = `rgba(4,6,16,${.05 + random() * .1 + warmth(t) * .08})`;
    context.beginPath();
    context.ellipse(x, y, 5 + random() * 16, 3 + random() * 7, Math.atan2(place.ny, place.nx) + Math.PI / 2 + (random() - .5) * .6, 0, Math.PI * 2);
    context.fill();
  }
  soft(context, 0);
  // Glowing nebulae (pink) and a few young blue ones, and stars in front of the dust.
  context.globalCompositeOperation = 'lighter';
  soft(context, 3);
  for (let index = 0; index < 16; index++) {
    const [x, y] = point(random(), .5);
    glow(context, x, y, 7 + random() * 16, random() < .75 ? 'rgba(255,80,140,.45)' : 'rgba(110,160,255,.4)');
  }
  soft(context, 0);
  for (let index = 0; index < 1600; index++) {
    const [x, y] = point(random(), .6);
    context.fillStyle = `rgba(255,255,255,${.3 + random() * .6})`;
    context.fillRect(x, y, 1, 1);
  }
  const heart = at(core);
  glow(context, heart.x, heart.y, 240, 'rgba(255,205,150,.16)');
  // Bright stars with soft spikes.
  for (let index = 0; index < 12; index++) {
    const x = random() * width;
    const y = random() * height * .7;
    const size = 6 + random() * 12;
    glow(context, x, y, size * 1.3, 'rgba(255,255,255,.55)');
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const line = context.createLinearGradient(x - dx * size * 1.6, y - dy * size * 1.6, x + dx * size * 1.6, y + dy * size * 1.6);
      line.addColorStop(0, 'rgba(220,230,255,0)');
      line.addColorStop(.5, 'rgba(230,240,255,.8)');
      line.addColorStop(1, 'rgba(220,230,255,0)');
      context.strokeStyle = line;
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(x - dx * size * 1.6, y - dy * size * 1.6);
      context.lineTo(x + dx * size * 1.6, y + dy * size * 1.6);
      context.stroke();
    }
  }
  // One shooting star.
  const meteor = context.createLinearGradient(width * .62, height * .14, width * .74, height * .26);
  meteor.addColorStop(0, 'rgba(255,255,255,0)');
  meteor.addColorStop(1, 'rgba(255,255,255,.85)');
  context.strokeStyle = meteor;
  context.lineWidth = 1.6;
  context.beginPath();
  context.moveTo(width * .62, height * .14);
  context.lineTo(width * .74, height * .26);
  context.stroke();
  glow(context, width * .74, height * .26, 6, 'rgba(255,255,255,.9)');
  context.globalCompositeOperation = 'source-over';

  // Mountains in three layers, lighter far away, and the glow of the sky on their edges.
  const ranges: Array<[number, number, string, number]> = [[height * .7, 60, '#1b2b45', 1], [height * .78, 48, '#0e1a2e', 1.5], [height * .86, 30, '#060c18', 2.2]];
  for (const [base, rise, colour, scale] of ranges) {
    const line = waves(random, scale);
    context.fillStyle = colour;
    context.beginPath();
    context.moveTo(0, height);
    for (let x = 0; x <= width; x += 6) context.lineTo(x, base - Math.abs(line(x)) * rise - line(x * 3) * rise * .15);
    context.lineTo(width, height);
    context.fill();
    context.fillStyle = gradientY(context, base - rise, base + 20, [[0, 'rgba(120,160,210,.08)'], [1, 'rgba(120,160,210,0)']]);
    context.fillRect(0, base - rise, width, rise + 20);
  }
  // A pine forest: each tree a stack of drooping tiers, taller at the edges of the picture.
  context.fillStyle = '#02050b';
  const pine = (x: number, base: number, tall: number) => {
    const tiers = 6;
    for (let tier = 0; tier < tiers; tier++) {
      const y = base - tall + (tier / tiers) * tall;
      const half = tall * (.05 + tier * .045);
      context.beginPath();
      context.moveTo(x, y - tall * .08);
      context.lineTo(x + half, y + tall / tiers * 1.05);
      context.lineTo(x - half, y + tall / tiers * 1.05);
      context.closePath();
      context.fill();
    }
    context.fillRect(x - 1.5, base - 6, 3, 8);
  };
  for (let index = 0; index < 120; index++) {
    const x = random() * width;
    const edge = Math.abs(x / width - .5) * 2;
    pine(x, height - random() * 20, 26 + random() * 50 + edge * edge * 90);
  }
  context.fillRect(0, height - 12, width, 12);
  // A small tent glowing warm in the trees.
  const tentX = width * .6;
  const tentY = height - 8;
  context.globalCompositeOperation = 'lighter';
  glow(context, tentX, tentY - 12, 90, 'rgba(255,160,70,.35)');
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = '#ffb45e';
  context.beginPath();
  context.moveTo(tentX, tentY - 30);
  context.lineTo(tentX + 26, tentY);
  context.lineTo(tentX - 26, tentY);
  context.closePath();
  context.fill();
  context.fillStyle = '#ffe2b0';
  context.beginPath();
  context.moveTo(tentX, tentY - 20);
  context.lineTo(tentX + 7, tentY);
  context.lineTo(tentX - 7, tentY);
  context.closePath();
  context.fill();
}

// ---- Deep ocean: light pouring down from the surface, a manta ray gliding, kelp, a coral reef on lit sand.

function ocean(context: CanvasRenderingContext2D, width: number, height: number) {
  const random = seeded(11);
  const gauss = gaussOf(random);
  context.fillStyle = gradientY(context, 0, height, [[0, '#5fd6df'], [.12, '#1d9bb4'], [.38, '#0a5f86'], [.7, '#06305a'], [1, '#04183a']]);
  context.fillRect(0, 0, width, height);
  // The surface from below: bright wavy cells of light along the top.
  context.globalCompositeOperation = 'lighter';
  soft(context, 2);
  for (let index = 0; index < 160; index++) {
    const x = random() * width;
    const y = random() * 60;
    context.strokeStyle = `rgba(210,255,250,${.12 + random() * .25})`;
    context.lineWidth = 1 + random() * 2;
    context.beginPath();
    context.ellipse(x, y, 18 + random() * 30, 4 + random() * 6, (random() - .5) * .4, 0, Math.PI * 2);
    context.stroke();
  }
  soft(context, 0);
  context.fillStyle = gradientY(context, 0, 90, [[0, 'rgba(220,255,250,.45)'], [1, 'rgba(220,255,250,0)']]);
  context.fillRect(0, 0, width, 90);
  // God rays fanning out from a sun up to the right.
  const sunX = width * .62;
  soft(context, 10);
  for (let index = 0; index < 18; index++) {
    const spread = (random() - .5) * 1.3;
    const length = height * (.7 + random() * .5);
    const wide = 18 + random() * 50;
    const ray = context.createLinearGradient(0, -20, 0, length);
    ray.addColorStop(0, `rgba(200,255,250,${.16 + random() * .14})`);
    ray.addColorStop(1, 'rgba(200,255,250,0)');
    context.fillStyle = ray;
    context.beginPath();
    context.moveTo(sunX + spread * 120 - wide * .2, -20);
    context.lineTo(sunX + spread * 120 + wide * .2, -20);
    context.lineTo(sunX + spread * length * .9 + wide, length);
    context.lineTo(sunX + spread * length * .9 - wide, length);
    context.closePath();
    context.fill();
  }
  glow(context, sunX, -40, 360, 'rgba(210,255,250,.3)');
  soft(context, 0);
  context.globalCompositeOperation = 'source-over';

  // A manta ray gliding far away, softened by the water.
  const ray = (x: number, y: number, size: number, alpha: number) => {
    context.save();
    context.translate(x, y);
    context.rotate(-.12);
    context.fillStyle = `rgba(4,40,70,${alpha})`;
    context.beginPath();
    context.moveTo(0, -size * .35);
    context.bezierCurveTo(size * .5, -size * .3, size * .9, -size * .05, size * 1.15, size * .18);
    context.bezierCurveTo(size * .7, size * .12, size * .4, size * .25, size * .12, size * .45);
    context.lineTo(0, size * 1.3);
    context.lineTo(-size * .12, size * .45);
    context.bezierCurveTo(-size * .4, size * .25, -size * .7, size * .12, -size * 1.15, size * .18);
    context.bezierCurveTo(-size * .9, -size * .05, -size * .5, -size * .3, 0, -size * .35);
    context.fill();
    context.restore();
  };
  soft(context, 1.5);
  ray(width * .3, height * .36, 80, .55);
  soft(context, 3);
  ray(width * .82, height * .52, 34, .3);
  soft(context, 0);
  // A school of small fish turning in a curve.
  for (let index = 0; index < 140; index++) {
    const t = random();
    const x = width * (.48 + t * .3) + gauss() * 16;
    const y = height * .26 + Math.sin(t * 4) * 40 + gauss() * 10;
    const size = 3 + random() * 3;
    context.fillStyle = `rgba(5,45,75,${.45 + random() * .3})`;
    context.beginPath();
    context.ellipse(x, y, size, size * .38, Math.cos(t * 4) * .5, 0, Math.PI * 2);
    context.fill();
  }

  // The sea floor: lit sand with a net of light on it.
  const floor = height * .82;
  context.fillStyle = gradientY(context, floor - 20, height, [[0, '#1a6f8c'], [1, '#0c3a58']]);
  context.beginPath();
  context.moveTo(0, height);
  for (let x = 0; x <= width; x += 10) context.lineTo(x, floor + Math.sin(x / 130) * 10 + Math.sin(x / 47) * 4);
  context.lineTo(width, height);
  context.fill();
  context.globalCompositeOperation = 'lighter';
  context.strokeStyle = 'rgba(140,240,240,.12)';
  context.lineWidth = 1.2;
  for (let index = 0; index < 90; index++) {
    const x = random() * width;
    const y = floor + 10 + random() * (height - floor);
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(x + 14, y - 6, x + 26 + random() * 10, y + (random() - .5) * 6);
    context.stroke();
  }
  context.globalCompositeOperation = 'source-over';

  // The reef: a soft blue ridge of rock far back, then a garden of coral in clear colours, lit from above.
  const corals = ['#ff7aa8', '#ffa36b', '#b98cff', '#6fe0d0', '#ff8fb8'];
  // Halfway between the colour and white.
  const lighter = (hex: string) => `rgb(${[1, 3, 5].map((at) => Math.round((parseInt(hex.slice(at, at + 2), 16) + 255) / 2)).join(',')})`;
  const dome = (x: number, y: number, size: number, colour: string) => {
    context.fillStyle = colour;
    context.beginPath();
    context.ellipse(x, y, size, size * .62, 0, Math.PI, 0);
    context.fill();
    context.fillStyle = lighter(colour);
    context.beginPath();
    context.ellipse(x - size * .15, y - size * .32, size * .55, size * .2, 0, Math.PI, 0);
    context.fill();
    context.strokeStyle = 'rgba(10,40,60,.35)';
    context.lineWidth = 1.5;
    for (let line = -2; line <= 2; line++) {
      context.beginPath();
      context.ellipse(x, y, size * (.35 + Math.abs(line) * .12), size * .5, 0, Math.PI * 1.1, Math.PI * 1.9);
      context.stroke();
    }
  };
  const tubes = (x: number, y: number, size: number, colour: string) => {
    for (let index = 0; index < 4; index++) {
      const tall = size * (1.4 + random() * 1.4);
      const left = x + (index - 1.5) * size * .55;
      context.fillStyle = colour;
      context.fillRect(left - size * .22, y - tall, size * .44, tall);
      context.fillStyle = lighter(colour);
      context.fillRect(left - size * .22, y - tall, size * .44, size * .16);
      context.fillStyle = 'rgba(8,30,50,.55)';
      context.fillRect(left - size * .12, y - tall + size * .04, size * .24, size * .08);
    }
  };
  const fan = (x: number, y: number, size: number, colour: string) => {
    const grow = (fromX: number, fromY: number, angle: number, length: number, level: number) => {
      const toX = fromX + Math.cos(angle) * length;
      const toY = fromY + Math.sin(angle) * length;
      context.lineWidth = Math.max(2, level * 2.2);
      context.beginPath();
      context.moveTo(fromX, fromY);
      context.lineTo(toX, toY);
      context.stroke();
      if (level > 0) {
        grow(toX, toY, angle - .38 - random() * .2, length * .76, level - 1);
        grow(toX, toY, angle + .38 + random() * .2, length * .76, level - 1);
      }
    };
    context.strokeStyle = colour;
    context.lineCap = 'round';
    grow(x, y, -Math.PI / 2 + (random() - .5) * .3, size, 4);
  };
  const anemone = (x: number, y: number, size: number, colour: string) => {
    context.strokeStyle = colour;
    context.lineWidth = 2.5;
    context.lineCap = 'round';
    for (let arm = 0; arm < 9; arm++) {
      const angle = -Math.PI + (arm / 8) * Math.PI;
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo(x + Math.cos(angle) * size * .6, y - size * .9, x + Math.cos(angle) * size, y - Math.abs(Math.sin(angle)) * size * 1.1);
      context.stroke();
    }
    context.fillStyle = lighter(colour);
    context.beginPath();
    context.arc(x, y - 2, size * .25, 0, Math.PI * 2);
    context.fill();
  };
  // Big rounded rocks of reef along the bottom, lit on top, and covered in coral.
  type Rock = { x: number; base: number; wide: number; tall: number };
  const rocks: Rock[] = [
    { x: width * .17, base: height + 10, wide: 250, tall: 150 },
    { x: width * .42, base: height + 10, wide: 170, tall: 92 },
    { x: width * .63, base: height + 10, wide: 210, tall: 118 },
    { x: width * .86, base: height + 10, wide: 260, tall: 168 },
  ];
  const topOf = (rock: Rock, x: number) => {
    const t = (x - rock.x) / rock.wide;
    return Math.abs(t) >= 1 ? Infinity : rock.base - rock.tall * Math.sqrt(1 - t * t) - Math.sin(x / 17) * 5;
  };
  for (const rock of rocks) {
    context.fillStyle = '#0a3048';
    context.beginPath();
    context.moveTo(rock.x - rock.wide, rock.base);
    for (let x = rock.x - rock.wide; x <= rock.x + rock.wide; x += 6) context.lineTo(x, topOf(rock, x));
    context.lineTo(rock.x + rock.wide, rock.base);
    context.fill();
    // Light from above on the top of the rock, darker underneath.
    context.fillStyle = '#14587a';
    context.beginPath();
    for (let x = rock.x - rock.wide * .92; x <= rock.x + rock.wide * .92; x += 6) context.lineTo(x, topOf(rock, x));
    for (let x = rock.x + rock.wide * .92; x >= rock.x - rock.wide * .92; x -= 6) context.lineTo(x, topOf(rock, x) + 10 + Math.sin(x / 11) * 3);
    context.fill();
    context.fillStyle = 'rgba(4,20,36,.45)';
    for (let hole = 0; hole < 6; hole++) {
      context.beginPath();
      context.ellipse(rock.x + (random() - .5) * rock.wide * 1.2, rock.base - rock.tall * (.15 + random() * .4), 6 + random() * 10, 4 + random() * 6, 0, 0, Math.PI * 2);
      context.fill();
    }
  }
  // Coral packed along the tops of the rocks, and a few on the sand between them.
  const spots: Array<[number, number, number]> = [];
  for (const rock of rocks) {
    const count = Math.round(rock.wide / 26);
    for (let index = 0; index < count; index++) {
      const x = rock.x + (index / (count - 1) - .5) * rock.wide * 1.6 + (random() - .5) * 14;
      spots.push([x, topOf(rock, x) + 6, 20 + random() * 18]);
    }
  }
  for (let index = 0; index < 10; index++) {
    const x = random() * width;
    if (rocks.some((rock) => topOf(rock, x) < floor + 20)) continue;
    spots.push([x, floor + 22 + random() * 30, 16 + random() * 12]);
  }
  spots.sort((left, right) => left[1] - right[1]);
  for (const [x, y, size] of spots) {
    const colour = corals[Math.floor(random() * corals.length)];
    const kind = random();
    if (kind < .3) dome(x, y, size, colour);
    else if (kind < .55) tubes(x, y, size * .62, colour);
    else if (kind < .82) fan(x, y, size * .95, colour);
    else anemone(x, y, size * .85, colour);
  }
  // Little bright fish darting round the reef.
  for (let index = 0; index < 22; index++) {
    const x = width * (.08 + random() * .84);
    const y = height * (.7 + random() * .16);
    const size = 4 + random() * 3;
    const flip = random() < .5 ? 1 : -1;
    context.fillStyle = ['#ffd36b', '#ff9a5a', '#7ff0e0', '#ffffff'][Math.floor(random() * 4)];
    context.beginPath();
    context.ellipse(x, y, size, size * .5, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(x - flip * size * .8, y);
    context.lineTo(x - flip * size * 1.7, y - size * .6);
    context.lineTo(x - flip * size * 1.7, y + size * .6);
    context.closePath();
    context.fill();
  }
  context.globalAlpha = 1;
  // Kelp up both sides: thick stems and wide leaves, a lighter edge where the light catches them.
  const kelp = (x: number, tall: number, sway: number) => {
    const dark = '#0f4a40';
    const light = '#2a7a5c';
    context.strokeStyle = dark;
    context.lineWidth = 7;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x, height + 10);
    for (let y = 0; y <= tall; y += 10) context.lineTo(x + Math.sin(y / 70 + sway) * 18, height - y);
    context.stroke();
    for (let y = 24; y < tall; y += 22) {
      const stemX = x + Math.sin(y / 70 + sway) * 18;
      const side = Math.round(y / 22) % 2 ? 1 : -1;
      context.fillStyle = dark;
      context.beginPath();
      context.ellipse(stemX + side * 15, height - y, 18, 6.5, side * -.55, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = light;
      context.beginPath();
      context.ellipse(stemX + side * 17, height - y - 2, 12, 2.4, side * -.55, 0, Math.PI * 2);
      context.fill();
    }
  };
  for (let index = 0; index < 5; index++) kelp(width * (.01 + random() * .14), height * (.5 + random() * .4), random() * 6);
  for (let index = 0; index < 5; index++) kelp(width * (.86 + random() * .13), height * (.45 + random() * .45), random() * 6);

  // Floating specks and bubbles, a few big soft ones close to the eye.
  context.globalCompositeOperation = 'lighter';
  for (let index = 0; index < 220; index++) {
    context.fillStyle = `rgba(200,255,250,${.08 + random() * .25})`;
    context.beginPath();
    context.arc(random() * width, random() * height, .6 + random() * 1.4, 0, Math.PI * 2);
    context.fill();
  }
  for (let index = 0; index < 30; index++) {
    const x = width * (.2 + random() * .6);
    const y = random() * height * .9;
    const size = 2 + random() * 5;
    context.strokeStyle = 'rgba(220,255,255,.35)';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(x, y, size, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = 'rgba(255,255,255,.4)';
    context.fillRect(x - size * .4, y - size * .5, 1.5, 1.5);
  }
  soft(context, 5);
  for (let index = 0; index < 8; index++) glow(context, random() * width, random() * height, 10 + random() * 18, 'rgba(200,255,250,.18)');
  soft(context, 0);
  context.globalCompositeOperation = 'source-over';
}

/** A soft dark edge round every scene. */
function finish(context: CanvasRenderingContext2D, width: number, height: number) {
  const edge = context.createRadialGradient(width / 2, height / 2, height * .4, width / 2, height / 2, width * .75);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(0,0,0,.34)');
  context.fillStyle = edge;
  context.fillRect(0, 0, width, height);
}

// ---- The pixel-art look: every scene is cut down to a small hand-picked palette, with a little ordered dithering
// where two colours meet, like the dreamy pixel wallpapers people pin.

const PALETTES: Record<string, string[]> = {
  sakura: ['#0a0920', '#141235', '#1f1a4a', '#2e2163', '#45297a', '#62358c', '#843f98', '#ab4f9f', '#d066a6', '#ec8ab8', '#ffb3cd', '#ffd9e8', '#fff5f9', '#2a1430', '#130a1a', '#f4c27e', '#ffe7b0', '#5a2f6e'],
  nether: ['#160304', '#2a0707', '#430c0b', '#621411', '#862015', '#ad3516', '#d6551a', '#f87d22', '#ffa940', '#ffd57a', '#fff1bf', '#4a0f22', '#7c1430', '#b21f3e', '#e2465a', '#0d0204', '#4b1c92', '#8a45f0', '#3a0a10', '#57101a'],
  galaxy: ['#020309', '#060a1c', '#0c1430', '#142147', '#20305e', '#353f78', '#545792', '#7c72ad', '#a894cc', '#d6c6ec', '#ffffff', '#ffe2b8', '#ffbf87', '#ff8f6a', '#ff6fa8', '#c35ec4', '#03060c', '#0a1220', '#162236'],
  ocean: ['#03102a', '#061c3c', '#09294f', '#0c3a66', '#104e7e', '#156596', '#1f80ad', '#2f9fc2', '#4fc0d4', '#8ae0e6', '#d4fbf8', '#ff7aa8', '#ffa36b', '#b98cff', '#6fe0d0', '#0b2a33', '#0f4440', '#1c6650'],
  nebula: ['#0c0a14', '#14101d', '#1c1528', '#251b35', '#2f2043', '#3b2652', '#4a2d62', '#5b3574', '#6e3f86', '#844b99', '#9c5aac', '#b76ec2', '#d28ad8', '#ecb2ee', '#ffe4ff', '#ffffff'],
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((value) => value / 16 - .5);

function quantize(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D, palette: string[], dither = 18) {
  const colours = palette.map((hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  const cache = new Map<number, number>();
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const at = (y * canvas.width + x) * 4;
      const nudge = BAYER[(y % 4) * 4 + (x % 4)] * dither;
      const red = Math.max(0, Math.min(255, data[at] + nudge));
      const green = Math.max(0, Math.min(255, data[at + 1] + nudge));
      const blue = Math.max(0, Math.min(255, data[at + 2] + nudge));
      const key = ((red >> 2) << 12) | ((green >> 2) << 6) | (blue >> 2);
      let best = cache.get(key);
      if (best === undefined) {
        let nearest = Infinity;
        best = 0;
        colours.forEach(([r, g, b], index) => {
          // Weighted like the eye sees it: green counts most.
          const distance = (red - r) ** 2 * 2 + (green - g) ** 2 * 4 + (blue - b) ** 2 * 3;
          if (distance < nearest) { nearest = distance; best = index; }
        });
        cache.set(key, best);
      }
      const [r, g, b] = colours[best];
      data[at] = r;
      data[at + 1] = g;
      data[at + 2] = b;
      data[at + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
}

/** Pixel sparkles: a bright dot with a long thin cross and a faint glow, like the stars in pixel art skies. */
function sparkles(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D, count: number, seed: number, top = 1, tint = '#ffd9ff') {
  const random = seeded(seed);
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  for (let index = 0; index < count; index++) {
    const x = Math.floor(random() * canvas.width);
    const y = Math.floor(random() * canvas.height * top);
    const arm = 2 + Math.floor(random() * (random() < .3 ? 7 : 4));
    context.fillStyle = tint;
    context.globalAlpha = .35;
    context.fillRect(x - 1, y - 1, 3, 3);
    for (let step = 1; step <= arm; step++) {
      context.globalAlpha = 1 - step / (arm + 1);
      context.fillRect(x + step, y, 1, 1);
      context.fillRect(x - step, y, 1, 1);
      context.fillRect(x, y + step, 1, 1);
      context.fillRect(x, y - step, 1, 1);
    }
    context.globalAlpha = 1;
    context.fillStyle = '#ffffff';
    context.fillRect(x, y, 1, 1);
  }
  // And plenty of single-pixel stars.
  for (let index = 0; index < count * 18; index++) {
    context.fillStyle = random() < .25 ? tint : '#ffffff';
    context.globalAlpha = .3 + random() * .7;
    context.fillRect(Math.floor(random() * canvas.width), Math.floor(random() * canvas.height * top), 1, 1);
  }
  context.restore();
}

// ---- Nebula: soft pixel clouds of purple, shaded in bands, with bright pink rims where the light hits.

function nebula(context: CanvasRenderingContext2D) {
  const canvas = context.canvas;
  const columns = canvas.width;
  const rows = canvas.height;
  const random = seeded(43);
  const grid = Array.from({ length: 4096 }, () => random());
  const hash = (x: number, y: number) => grid[((x * 73856093) ^ (y * 19349663)) & 4095];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const noise = (x: number, y: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = smooth(x - x0), fy = smooth(y - y0);
    const top = hash(x0, y0) * (1 - fx) + hash(x0 + 1, y0) * fx;
    const bottom = hash(x0, y0 + 1) * (1 - fx) + hash(x0 + 1, y0 + 1) * fx;
    return top * (1 - fy) + bottom * fy;
  };
  const fbm = (x: number, y: number) => {
    let sum = 0, size = 1, total = 0;
    for (let octave = 0; octave < 5; octave++) { sum += noise(x * size, y * size) * (1 / size); total += 1 / size; size *= 2; }
    return sum / total;
  };
  const scale = 7 / columns;
  const density = (x: number, y: number) => {
    // A wide band of cloud running across, thicker in the middle.
    const u = x / columns, v = y / rows;
    const band = Math.exp(-(((v - .52 - Math.sin(u * 5) * .08) / .3) ** 2));
    const warp = fbm(x * scale * .6 + 9, y * scale * .6) * 2;
    return fbm(x * scale + warp, y * scale * 1.3 + warp) * (.5 + band * .4) - .2;
  };
  const values = new Float32Array(columns * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) values[y * columns + x] = density(x, y);
  // Spread the values over 0…1, so every shade of the palette gets used.
  let low = Infinity, high = -Infinity;
  for (const value of values) { low = Math.min(low, value); high = Math.max(high, value); }
  for (let index = 0; index < values.length; index++) values[index] = (values[index] - low) / (high - low);
  const palette = PALETTES.nebula.map((hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]);
  const image = context.createImageData(columns, rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const value = values[y * columns + x];
      // Light comes from the lower left: a cloud edge facing it gets a bright rim.
      const behind = values[Math.min(rows - 1, y + 2) * columns + Math.max(0, x - 2)];
      // Few, clear bands of shade, like hand-made pixel art.
      const level = Math.max(0, Math.min(6, Math.floor(Math.pow(Math.max(0, value - .34) / .66, .8) * 7 + BAYER[(y % 4) * 4 + (x % 4)] * .5)));
      let index = value < .34 ? 1 : 2 + level * 2;
      // The brightest edges, facing the light, glow pink-white.
      if (value > .8 && value - behind > .06) index = 14;
      const [r, g, b] = palette[Math.min(palette.length - 1, index)];
      const at = (y * columns + x) * 4;
      image.data[at] = r;
      image.data[at + 1] = g;
      image.data[at + 2] = b;
      image.data[at + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
}

const ART: Record<string, (context: CanvasRenderingContext2D, width: number, height: number) => void> = { sakura, nether, galaxy, ocean, nebula };
export const hasArt = (id: string) => id in ART;

/** How big one pixel of each scene is: they are painted small and blown up sharp, like pixel art. */
const PIXEL: Record<string, number> = { sakura: 4, nether: 4, galaxy: 4, ocean: 4, nebula: 4 };
/** Sparkles over the sky: how many, how far down, and their colour. */
const SPARKLES: Record<string, [number, number, string]> = { sakura: [10, .5, '#ffd9ec'], galaxy: [16, .75, '#e6dcff'], nebula: [14, 1, '#ffd2ff'], ocean: [0, 0, ''], nether: [0, 0, ''] };

/** Paints one of these backgrounds into the context, as crisp pixel art. */
export function paintArt(id: string, target: CanvasRenderingContext2D, width: number, height: number) {
  K = 1 / (PIXEL[id] ?? 4);
  const { canvas, context } = layer(width, height);
  ART[id](context, width, height);
  if (id !== 'nebula') finish(context, width, height);
  quantize(canvas, context, PALETTES[id], id === 'nebula' ? 0 : 20);
  const [count, top, tint] = SPARKLES[id] ?? [0, 0, ''];
  if (count) sparkles(canvas, context, count, 77, top, tint);
  K = 1;
  target.imageSmoothingEnabled = false;
  target.drawImage(canvas, 0, 0, width, height);
  target.imageSmoothingEnabled = true;
}
