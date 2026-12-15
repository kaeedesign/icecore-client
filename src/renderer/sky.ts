// The night sky of the Discovery banner, drawn on a canvas: shooting stars that fall from the top left to the
// bottom right with a glowing tail, and now and then a firework in the launcher's own colours.
// It rests while the launcher is in the background, off screen or with animations switched off.
type Meteor = { x: number; y: number; vx: number; vy: number; length: number; size: number };
type Spark = { x: number; y: number; vx: number; vy: number; color: string; life: number; max: number; size: number; flicker: boolean };
type Rocket = { x: number; y: number; vx: number; vy: number; top: number; color: string };

const random = (low: number, high: number) => low + Math.random() * (high - low);
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

export function startSky(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;
  let width = 0;
  let height = 0;
  let ratio = 1;
  const meteors: Meteor[] = [];
  const sparks: Spark[] = [];
  const rockets: Rocket[] = [];
  let palette = ['#6fc3ff', '#2a7dff', '#a02fe8', '#ffffff'];
  const readPalette = () => {
    const style = getComputedStyle(document.documentElement);
    const colors = ['--accent', '--glow-left', '--glow-right'].map((name) => style.getPropertyValue(name).trim()).filter((color) => /^#[0-9a-f]{6}$/i.test(color));
    if (colors.length) palette = [...colors, '#ffffff'];
  };
  const resize = () => {
    ratio = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  readPalette();

  const meteor = () => {
    const angle = random(24, 38) * Math.PI / 180;
    const speed = random(560, 950);
    // From the top edge or the upper part of the left edge, always heading down and to the right.
    const fromTop = Math.random() < .65;
    meteors.push({
      x: fromTop ? random(-.2, .7) * width : random(-60, -20),
      y: fromTop ? random(-50, -15) : random(0, .45) * height,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      length: random(110, 230),
      size: random(1.4, 2.6),
    });
  };
  const burst = (x: number, y: number, color: string) => {
    const second = Math.random() < .5 ? pick(palette) : color;
    const count = Math.round(random(60, 95));
    for (let index = 0; index < count; index++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = random(50, 230) * (index % 7 === 0 ? .55 : 1);
      const max = random(.9, 1.7);
      sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, color: index % 3 === 0 ? second : color, life: max, max, size: random(1.2, 2.2), flicker: Math.random() < .35 });
    }
  };
  const firework = () => {
    rockets.push({ x: random(.42, .95) * width, y: height + 6, vx: random(-30, 30), vy: -random(250, 330), top: random(.16, .45) * height, color: pick(palette) });
  };

  let nextMeteor = 400;
  let nextFirework = 1400;
  let nextPalette = 0;
  let last = performance.now();
  const born = last;
  let wasConnected = false;

  const frame = (now: number) => {
    if (!canvas.isConnected) {
      // The banner was taken away (Community drew itself again): this sky ends; a new one starts with the new banner.
      if (wasConnected || now - born > 10_000) return;
      requestAnimationFrame(frame);
      return;
    }
    wasConnected = true;
    const box = canvas.getBoundingClientRect();
    const resting = document.hidden || !document.hasFocus() || document.body.classList.contains('resting') || document.body.classList.contains('brain-busy') || document.documentElement.hasAttribute('data-still') || box.bottom < 0 || box.top > window.innerHeight || box.width === 0;
    const elapsed = Math.min(50, now - last);
    last = now;
    if (resting) {
      context.clearRect(0, 0, canvas.width, canvas.height);
      meteors.length = sparks.length = rockets.length = 0;
      setTimeout(() => requestAnimationFrame(frame), 400);
      return;
    }
    const seconds = elapsed / 1000;
    nextPalette -= elapsed;
    if (nextPalette <= 0) { readPalette(); nextPalette = 2000; }
    nextMeteor -= elapsed;
    if (nextMeteor <= 0) { meteor(); if (Math.random() < .2) meteor(); nextMeteor = random(700, 2000); }
    nextFirework -= elapsed;
    if (nextFirework <= 0) { firework(); nextFirework = random(2600, 5200); }

    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.globalCompositeOperation = 'lighter';
    context.lineCap = 'round';

    // Shooting stars: a bright head with a tail that fades out behind it.
    for (let index = meteors.length - 1; index >= 0; index--) {
      const star = meteors[index];
      star.x += star.vx * seconds;
      star.y += star.vy * seconds;
      const speed = Math.hypot(star.vx, star.vy);
      const tailX = star.x - star.vx / speed * star.length;
      const tailY = star.y - star.vy / speed * star.length;
      if (tailX > width + 20 || tailY > height + 20) { meteors.splice(index, 1); continue; }
      const tail = context.createLinearGradient(tailX, tailY, star.x, star.y);
      tail.addColorStop(0, 'rgba(255,255,255,0)');
      tail.addColorStop(.7, `${palette[0]}88`);
      tail.addColorStop(1, '#ffffff');
      context.strokeStyle = tail;
      context.lineWidth = star.size;
      context.beginPath();
      context.moveTo(tailX, tailY);
      context.lineTo(star.x, star.y);
      context.stroke();
      const glow = context.createRadialGradient(star.x, star.y, 0, star.x, star.y, star.size * 6);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(.25, `${palette[0]}aa`);
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(star.x, star.y, star.size * 6, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(star.x, star.y, star.size * 1.1, 0, Math.PI * 2);
      context.fill();
    }

    // Rockets go up with a small trail and burst at the top.
    for (let index = rockets.length - 1; index >= 0; index--) {
      const rocket = rockets[index];
      rocket.vy += 70 * seconds;
      rocket.x += rocket.vx * seconds;
      rocket.y += rocket.vy * seconds;
      if (rocket.y <= rocket.top || rocket.vy >= -40) { burst(rocket.x, rocket.y, rocket.color); rockets.splice(index, 1); continue; }
      const trail = context.createLinearGradient(rocket.x, rocket.y + 26, rocket.x, rocket.y);
      trail.addColorStop(0, 'rgba(255,255,255,0)');
      trail.addColorStop(1, rocket.color);
      context.strokeStyle = trail;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(rocket.x - rocket.vx * .08, rocket.y + 26);
      context.lineTo(rocket.x, rocket.y);
      context.stroke();
    }

    // Sparks of the fireworks: they slow down, fall a little and fade; some twinkle at the end.
    const drag = Math.max(0, 1 - 1.6 * seconds);
    for (let index = sparks.length - 1; index >= 0; index--) {
      const spark = sparks[index];
      spark.life -= seconds;
      if (spark.life <= 0) { sparks.splice(index, 1); continue; }
      spark.vx *= drag;
      spark.vy = spark.vy * drag + 85 * seconds;
      spark.x += spark.vx * seconds;
      spark.y += spark.vy * seconds;
      let alpha = Math.min(1, spark.life / spark.max * 1.4);
      if (spark.flicker && spark.life < spark.max * .45) alpha *= Math.random() < .5 ? .2 : 1;
      context.strokeStyle = spark.color;
      // A soft wide glow under a thin bright line.
      for (const [width, strength] of [[spark.size * 3.5, .18], [spark.size, 1]]) {
        context.globalAlpha = alpha * strength;
        context.lineWidth = width;
        context.beginPath();
        context.moveTo(spark.x - spark.vx * .07, spark.y - spark.vy * .07);
        context.lineTo(spark.x, spark.y);
        context.stroke();
      }
    }
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
