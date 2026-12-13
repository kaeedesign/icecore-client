// ICECORE Client site: smooth scrolling, page changes, the island, scroll scenes, the block world, themes and creators.
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
// Motion stays on even when the system asks for less: the moving parts are what this page is about.
const still = false;
const touch = matchMedia('(pointer: coarse)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const root = document.documentElement;

/* ================= Smooth scrolling ================= */
let target = scrollY, current = scrollY, gliding = false;
const maxScroll = () => root.scrollHeight - innerHeight;
function glide() {
  current += (target - current) * .085;
  if (Math.abs(target - current) < .4) { current = target; gliding = false; }
  window.scrollTo(0, current);
  if (gliding) requestAnimationFrame(glide);
}
if (!still && !touch) {
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    const d = e.deltaMode === 1 ? e.deltaY * 36 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
    if (!gliding) current = scrollY;
    target = clamp(target + d, 0, maxScroll());
    if (!gliding) { gliding = true; requestAnimationFrame(glide); }
  }, { passive: false });
  addEventListener('scroll', () => { if (!gliding) target = current = scrollY; }, { passive: true });
}
function jump(y) { gliding = false; target = current = y; window.scrollTo(0, y); }
function glideTo(y) { if (still || touch) return window.scrollTo({ top: y, behavior: 'smooth' }); current = scrollY; target = clamp(y, 0, maxScroll()); if (!gliding) { gliding = true; requestAnimationFrame(glide); } }

/* ================= Text that builds itself ================= */
for (const h of $$('.chars')) {
  let i = 0;
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        for (const part of child.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(' '); continue; }
          const word = make('span', 'word');
          for (const ch of part) { const c = make('span', 'c', ch); c.style.setProperty('--i', i++); word.append(c); }
          frag.append(word);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === 1 && child.tagName !== 'BR') walk(child);
    }
  };
  walk(h);
}

const seen = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
}, { rootMargin: '0px 0px -10% 0px', threshold: .08 });
const watch = (box = document) => $$('.rise, .chars, .row', box).forEach((n) => seen.observe(n));

/* ================= The island, moving like the one in the launcher ================= */
const SVG = {
  trophy: '<svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/></svg>',
  scroll: '<svg viewBox="0 0 24 24"><path d="M8 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7"/><path d="M8 4a2 2 0 0 0-2 2v12a2 2 0 1 1-2-2h2M11 9h6M11 13h6"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path class="big" d="M10 3.5 Q11.1 11.9 19 13 Q11.1 14.1 10 22.5 Q8.9 14.1 1 13 Q8.9 11.9 10 3.5Z"/><path class="small" d="M19 1 Q19.5 4.5 23 5 Q19.5 5.5 19 9 Q18.5 5.5 15 5 Q18.5 4.5 19 1Z"/><circle class="small" cx="21" cy="12" r="1.3"/></svg>',
};
const face = (name, cls = 'i-face') => { const img = make('img', cls); img.src = `/media/heads/${name}.png`; img.alt = ''; return img; };
const lead = (child, cls = '') => { const l = make('span', 'i-lead ' + cls); if (typeof child === 'string') l.innerHTML = child; else if (child) l.append(child); return l; };
const words = (small, big, line, tone = '') => {
  const w = make('div', 'i-words');
  if (small) w.append(make('small', tone, small));
  if (big) w.append(make('b', 'i-type', big));
  if (line) w.append(make('span', 'i-type', line));
  return w;
};
const bars = () => { const b = make('span', 'i-bars'); for (let i = 0; i < 5; i++) b.append(make('i')); return b; };
const FRIEND = 'Jeyie', ME = 'Kaiee_';

const EVENTS = {
  friend: () => { const l = lead(face(FRIEND)); l.append(make('span', 'i-online')); return { row: [l, words('Friend online', FRIEND, 'is playing on IceSMP', 'green')], time: 4200 }; },
  message: () => ({ think: FRIEND, row: [lead(face(FRIEND)), words('Message', FRIEND, 'you on IceSMP tonight?', 'blue'), bars()], time: 5200 }),
  invite: () => { const b = make('span', 'i-btns'); b.append(make('span', '', 'Join'), make('span', '', 'Later')); return { row: [lead(face(FRIEND)), words('Invite', FRIEND, 'invited you to their world', 'green'), b, bars()], time: 6000 }; },
  achievement: () => ({ trophy: true, row: [lead(SVG.trophy, 'gold i-trophy'), words('Achievement unlocked', 'Diamonds!', `${ME} found a diamond`)], time: 5600 }),
  quest: () => ({ row: [lead(SVG.scroll), words('Quest complete', 'Play 30 minutes with friends', null, 'green'), make('span', 'i-badge', '+120')], time: 4800 }),
  download: () => {
    const p = make('span', 'i-progress');
    p.innerHTML = '<svg viewBox="0 0 34 34"><circle class="bg" cx="17" cy="17" r="14"/><circle class="fg" cx="17" cy="17" r="14" stroke-dashoffset="88"/></svg><b>0%</b>';
    const w = words('Downloading', 'NeoForge 1.21.1', 'Getting the game files', 'blue');
    let n = 0;
    return { row: [p, w], time: 5200, tick: () => { n = Math.min(100, n + 1.2 + Math.random() * 2.6); $('.fg', p).style.strokeDashoffset = 88 - 88 * n / 100; $('b', p).textContent = Math.round(n) + '%'; if (n >= 100) $('span', w).textContent = 'Ready to play'; } };
  },
};

class Island {
  constructor(node) { this.node = node; this.content = $('.island-content', node); this.run = 0; this.rest(); }
  idle() { const i = make('span', 'i-idle'); const s = make('span', 'i-spark'); s.innerHTML = SVG.spark; i.append(s, make('span', 'i-idle-line')); return i; }
  size(w, h) { this.node.style.setProperty('--w', w + 'px'); this.node.style.setProperty('--h', h + 'px'); }
  rest() { this.content.className = 'island-content'; this.content.replaceChildren(this.idle()); this.size(118, 30); this.node.classList.remove('round', 'is-achievement', 'shine'); requestAnimationFrame(() => this.content.classList.add('show')); }
  async play(kind) {
    const id = ++this.run;
    const alive = () => id === this.run;
    const ev = EVENTS[kind]();
    const row = make('div', 'i-row'); row.append(...ev.row);
    // Measured off-screen first, so the pill grows straight to the size of the whole text.
    const probe = make('div'); probe.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden'; probe.append(row); document.body.append(probe);
    const w = Math.min(Math.ceil(row.offsetWidth) + 38, 520), h = Math.max(52, Math.ceil(row.offsetHeight) + 18);
    probe.remove();
    this.content.classList.remove('show');
    this.node.classList.remove('is-achievement', 'shine', 'round');
    await wait(180); if (!alive()) return;
    if (ev.trophy) {
      // First a round badge with the trophy, then it opens up with the name.
      const t = make('span', 'i-trophy'); t.innerHTML = SVG.trophy;
      this.content.replaceChildren(make('span', 'i-ring'), t);
      this.node.classList.add('round', 'is-achievement'); this.size(58, 58);
      await wait(80); this.content.classList.add('show');
      await wait(900); if (!alive()) return;
      this.content.classList.remove('show'); await wait(160);
      this.node.classList.remove('round');
    } else if (ev.think) {
      // A moment of "thinking": the face and three dots, before the words come.
      const t = make('div', 'i-thinking'); const dots = make('span', 'i-dots'); dots.append(make('i'), make('i'), make('i'));
      t.append(face(ev.think), dots);
      this.content.replaceChildren(t); this.size(96, 40);
      await wait(60); this.content.classList.add('show');
      await wait(800); if (!alive()) return;
      this.content.classList.remove('show'); await wait(200);
    }
    if (!alive()) return;
    this.content.replaceChildren(row); this.size(w, h);
    await wait(240); if (!alive()) return;
    this.content.classList.add('show');
    if (ev.trophy) { this.node.classList.add('shine'); if (!still) confetti(this.node); }
    // Each letter comes up out of a soft blur just after the one before it.
    const lines = $$('.i-type', row);
    const total = lines.reduce((s, l) => s + l.textContent.length, 0);
    const gap = Math.max(8, Math.min(24, 1100 / Math.max(1, total)));
    let delay = 0;
    for (const line of lines) {
      const text = line.textContent; line.textContent = '';
      for (const letter of text) { const c = make('i', 'i-char', letter); c.style.animationDelay = Math.round(delay) + 'ms'; delay += gap; line.append(c); }
      delay += 90;
    }
    let tick = 0;
    if (ev.tick) tick = setInterval(ev.tick, 80);
    await wait(ev.time);
    clearInterval(tick);
    if (!alive()) return;
    this.content.classList.remove('show'); this.node.classList.remove('shine');
    await wait(260); if (!alive()) return;
    this.node.classList.remove('is-achievement');
    this.rest();
  }
}

function confetti(node) {
  const box = node.getBoundingClientRect();
  const colors = ['#ffd166', '#8ff5b5', '#6fc3ff', '#ff8fc7', '#b794ff'];
  for (let i = 0; i < 28; i++) {
    const c = make('i', 'confetti');
    const a = Math.random() * Math.PI;
    c.style.cssText = `left:${box.left + box.width / 2}px;top:${box.top + box.height / 2}px;background:${colors[i % colors.length]};--x:${Math.cos(a) * (70 + Math.random() * 150)}px;--y:${Math.sin(a) * (30 + Math.random() * 110)}px;--rot:${Math.random() * 720}deg`;
    document.body.append(c);
    setTimeout(() => c.remove(), 1400);
  }
}

// Islands that play by themselves while they are on screen.
function autoIsland(node, order, gapMs = 1200) {
  if (!node) return null;
  const island = new Island(node);
  let i = 0, on = false, hold = 0;
  new IntersectionObserver(([e]) => { on = e.isIntersecting; }).observe(node);
  (async () => {
    await wait(1200);
    for (;;) {
      if (on && Date.now() > hold && !document.hidden) { await island.play(order[i++ % order.length]); await wait(gapMs); }
      else await wait(400);
    }
  })();
  return { island, hold: (ms) => { hold = Date.now() + ms; } };
}
autoIsland($('#heroIsland'), ['friend', 'download', 'message', 'achievement', 'invite']);
autoIsland($('#teaserIsland'), ['achievement', 'friend', 'quest', 'message', 'invite', 'download']);
const big = autoIsland($('#bigIsland'), ['friend', 'message', 'invite', 'achievement', 'quest', 'download'], 900);
if (big) {
  const chips = $$('#islandChips button');
  chips.forEach((b) => b.addEventListener('click', () => {
    chips.forEach((c) => c.classList.toggle('on', c === b));
    big.hold(9000);
    big.island.play(b.dataset.kind);
  }));
}

/* ================= Pages ================= */
const pages = $$('.page');
const paths = pages.map((p) => p.dataset.path);
const links = $$('#links a');
const line = $('.links-line');
const nav = $('#nav');
const curtain = $('.curtain');
const cleanPath = (p) => { const x = (p.replace(/\/+$/, '') || '/').toLowerCase(); return paths.includes(x) ? x : '/'; };
let page = '';
const isPage = (p) => page === p;

function placeLine() {
  const on = links.find((a) => a.classList.contains('on'));
  if (!line) return;
  if (!on || getComputedStyle(line).display === 'none') { line.style.opacity = 0; return; }
  line.style.opacity = 1;
  line.style.setProperty('--x', on.offsetLeft + 14 + 'px');
  line.style.setProperty('--w', on.offsetWidth - 28 + 'px');
}

function show(path) {
  page = path;
  for (const p of pages) { const on = p.dataset.path === path; p.hidden = !on; p.classList.remove('shown'); if (on) { void p.offsetWidth; p.classList.add('shown'); } }
  document.title = pages.find((p) => p.dataset.path === path).dataset.title;
  links.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === path));
  placeLine();
  jump(0);
  $('#links').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false');
  onScroll();
}

let changing = false;
async function go(path, push = true) {
  path = cleanPath(path);
  if (path === page) { glideTo(0); return; }
  if (push) history.pushState({}, '', path);
  if (still || changing) { show(path); return; }
  changing = true;
  curtain.className = 'curtain cover';
  await wait(560);
  show(path);
  curtain.className = 'curtain cover leave';
  await wait(650);
  curtain.className = 'curtain';
  changing = false;
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); go(a.getAttribute('href')); return; }
  const hash = e.target.closest('a[href^="#"]');
  if (hash) { e.preventDefault(); const t = $(hash.getAttribute('href')); if (t) glideTo(t.offsetTop); }
});
addEventListener('popstate', () => go(location.pathname, false));
addEventListener('resize', placeLine);
document.fonts?.ready.then(placeLine);
$('#burger').addEventListener('click', () => { const open = $('#links').classList.toggle('open'); $('#burger').setAttribute('aria-expanded', String(open)); });

/* ================= The block world ================= */
let heroWorld = null, walkWorld = null;
const FOG = { ice: '#0b1626', nether: '#1c0b0e', emerald: '#071a14', amethyst: '#150c26' };
import('./world.js').then(({ createWorld }) => {
  try {
    const hero = $('#world');
    heroWorld = createWorld(hero, { mode: 'fly', seed: 4 });
    hero.classList.add('ready');
    const walk = $('#walk');
    walkWorld = createWorld(walk, { mode: 'walk', seed: 11 });
    walk.classList.add('ready');
    const saved = root.dataset.theme;
    if (saved && FOG[saved]) { heroWorld.tint(FOG[saved]); walkWorld.tint(FOG[saved]); }
  } catch { /* no WebGL: the sky and aurora still show */ }
}).catch(() => {});

if (!touch) addEventListener('pointermove', (e) => {
  const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
  heroWorld?.pointer(x, y);
  walkWorld?.pointer(x * .6, y * .4);
}, { passive: true });

// The HUD over the walking world shows real numbers from it, and the keys press as it walks.
const hud = { fps: $('#hudFps'), xyz: $('#hudXyz'), cps: $('#hudCps'), keys: Object.fromEntries($$('.hud-keys i').map((k) => [k.dataset.k, k])), slots: $$('.hud-bar i') };
let clicks = [];
setInterval(() => {
  if (!walkWorld || !isPage('/')) return;
  const s = walkWorld.state;
  hud.fps.textContent = s.fps;
  hud.xyz.textContent = `${Math.round(s.x)} / ${Math.round(s.y)} / ${Math.round(s.z)}`;
  hud.keys.w.classList.toggle('on', Math.random() > .08);
  hud.keys.a.classList.toggle('on', Math.random() > .82);
  hud.keys.d.classList.toggle('on', Math.random() > .86);
  hud.keys.s.classList.remove('on');
  const click = Math.random() > .55;
  hud.keys.lmb.classList.toggle('on', click);
  hud.keys.rmb.classList.toggle('on', Math.random() > .93);
  if (click) clicks.push(Date.now());
  clicks = clicks.filter((t) => Date.now() - t < 1000);
  hud.cps.textContent = clicks.length * 2;
  if (Math.random() > .94) { const on = Math.floor(Math.random() * hud.slots.length); hud.slots.forEach((sl, i) => sl.classList.toggle('on', i === on)); }
}, 160);

/* ================= Scroll scenes ================= */
const hero = $('#hero');
const reveal = $('#reveal'), revealWin = $('#revealWindow'), revealLines = $$('.reveal-line');
const rail = $('#rail'), railTrack = $('#railTrack'), railBar = $('#railBar'), railCards = $$('.rail-card');
let ticking = false;
function onScroll() {
  const y = scrollY;
  nav.classList.toggle('solid', y > 30);
  if (!isPage('/')) return;
  const k = clamp(y / innerHeight);
  hero.style.setProperty('--heroY', (k * 140).toFixed(1) + 'px');
  hero.style.setProperty('--heroO', (1 - k * 1.5).toFixed(3));
  heroWorld?.scroll(k);

  const r = reveal.getBoundingClientRect();
  const p = clamp(-r.top / (r.height - innerHeight));
  revealWin.style.setProperty('--k', clamp(p / .55).toFixed(4));
  const at = p < .3 ? 0 : p < .62 ? 1 : 2;
  revealLines.forEach((l, i) => { l.classList.toggle('on', i === at && r.top < innerHeight * .6); l.classList.toggle('off', i < at); });

  const rr = rail.getBoundingClientRect();
  const q = clamp(-rr.top / (rr.height - innerHeight));
  const travel = railTrack.scrollWidth - innerWidth;
  railTrack.style.setProperty('--rx', (-q * travel).toFixed(1) + 'px');
  railBar.style.setProperty('--p', q.toFixed(4));
  const mid = innerWidth / 2;
  for (const c of railCards) {
    const b = c.getBoundingClientRect();
    const d = Math.min(1, Math.abs(b.left + b.width / 2 - mid) / innerWidth);
    c.style.setProperty('--s', (1 - d * .14).toFixed(3));
    c.style.setProperty('--o', (1 - d * .4).toFixed(3));
  }
}
addEventListener('scroll', () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; onScroll(); }); }, { passive: true });
addEventListener('resize', onScroll);

/* ================= Pointer effects ================= */
const glow = $('.glow-cursor');
if (!touch && !still) {
  addEventListener('pointermove', (e) => {
    glow.style.setProperty('--gx', e.clientX + 'px'); glow.style.setProperty('--gy', e.clientY + 'px');
    const card = e.target.closest?.('.card, .creator');
    if (card) {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      if (card.classList.contains('creator')) { card.style.setProperty('--ry', ((x - .5) * 8).toFixed(2) + 'deg'); card.style.setProperty('--rx', ((.5 - y) * 8).toFixed(2) + 'deg'); }
    }
    for (const b of $$('.magnet')) {
      const r = b.getBoundingClientRect();
      if (!r.width) continue;
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      b.style.translate = Math.hypot(dx, dy) < 130 ? `${(dx * .2).toFixed(1)}px ${(dy * .28).toFixed(1)}px` : '';
    }
  }, { passive: true });
  document.addEventListener('pointerout', (e) => {
    const card = e.target.closest?.('.creator');
    if (card && !card.contains(e.relatedTarget)) { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); }
  });
}

/* ================= Themes ================= */
const THEMES = {
  ice: { accent: '#6fc3ff', a: '#2a7dff', b: '#a02fe8' },
  nether: { accent: '#ff5f5f', a: '#c81e1e', b: '#7a0f2b' },
  emerald: { accent: '#4ade80', a: '#0f9d58', b: '#14b8a6' },
  amethyst: { accent: '#b794ff', a: '#6d3bff', b: '#d13bff' },
};
function theme(key) {
  const t = THEMES[key] || THEMES.ice;
  root.dataset.theme = THEMES[key] ? key : 'ice';
  root.style.setProperty('--accent', t.accent); root.style.setProperty('--glow-a', t.a); root.style.setProperty('--glow-b', t.b);
  $$('.swatches button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.theme === key)));
  const imgs = $$('.theme-shot img');
  const old = imgs.find((i) => i.classList.contains('on')), now = imgs.find((i) => i.dataset.for === key);
  if (now && old !== now) {
    imgs.forEach((i) => { i.classList.remove('under'); i.style.zIndex = ''; });
    if (old) { old.classList.remove('on'); old.classList.add('under'); old.style.zIndex = 1; }
    now.style.zIndex = 2; void now.offsetWidth; now.classList.add('on');
  }
  heroWorld?.tint(FOG[key] || FOG.ice); walkWorld?.tint(FOG[key] || FOG.ice);
  try { localStorage.setItem('theme', key); } catch { /* private mode */ }
}
$$('.swatches button').forEach((b) => b.addEventListener('click', (e) => {
  const shot = $('.theme-shot'), r = shot.getBoundingClientRect();
  shot.style.setProperty('--cx', clamp((e.clientX - r.left) / r.width) * 100 + '%');
  shot.style.setProperty('--cy', clamp((e.clientY - r.top) / r.height) * 100 + '%');
  theme(b.dataset.theme);
}));
try { const saved = localStorage.getItem('theme'); if (saved && THEMES[saved]) theme(saved); } catch { /* private mode */ }

/* ================= Copy the mail ================= */
$('#copyMail')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget, label = $('span', btn);
  try { await navigator.clipboard.writeText(btn.dataset.copy); label.textContent = 'Copied'; }
  catch { label.textContent = 'Copy failed'; }
  setTimeout(() => { label.textContent = 'Copy'; }, 2000);
});

/* ================= Data: version, creators, trailer ================= */
fetch('/api/version').then((r) => r.json()).then((v) => {
  $$('[data-version]').forEach((n) => { n.textContent = v.version ? 'Version ' + v.version : 'Latest version'; });
}).catch(() => {});

const arrowSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';
function creatorCard(c, i) {
  const card = make(c.link ? 'a' : 'div', 'creator rise');
  if (c.link) { card.href = c.link; card.target = '_blank'; card.rel = 'noopener'; }
  card.style.setProperty('--d', (i % 3) * .08 + 's');
  const head = make('div', 'creator-head');
  const pic = make('div', 'creator-face');
  if (c.image) { const img = make('img'); img.src = '/img/' + c.image; img.alt = ''; img.loading = 'lazy'; pic.append(img); }
  else pic.textContent = c.name.slice(0, 1).toUpperCase();
  const who = make('div'); who.append(make('b', '', c.name));
  const sub = [c.role, c.followers].filter(Boolean).join(' · ');
  if (sub) who.append(make('small', '', sub));
  head.append(pic, who);
  card.append(head, c.quote ? make('q', '', c.quote) : make('span'));
  if (c.link) { const g = make('span', 'creator-go', 'Visit channel'); g.insertAdjacentHTML('beforeend', arrowSvg); card.append(g); }
  return card;
}
function emptyCreators() {
  const box = make('div', 'creators-empty rise');
  box.append(make('b', '', 'Creators are coming soon'), make('span', '', 'Play on ICECORE and make videos? Write to us on the Work with us page.'));
  return box;
}
function trailer(id) {
  const video = $('.video');
  if (!video || !id) return;
  const btn = make('button', 'poster'); btn.setAttribute('aria-label', 'Play the trailer');
  const img = make('img'); img.src = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`; img.alt = ''; img.onerror = () => { img.src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`; };
  const play = make('span', 'play'); play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
  btn.append(img, play);
  btn.addEventListener('click', () => {
    const f = make('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
    f.title = 'ICECORE Client trailer';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    video.replaceChildren(f);
  });
  video.replaceChildren(btn);
}
fetch('/api/site').then((r) => r.json()).then((site) => {
  const list = Array.isArray(site.creators) ? site.creators : [];
  for (const box of $$('[data-creators]')) {
    const limit = box.dataset.creators === 'all' ? list.length : Number(box.dataset.creators);
    box.replaceChildren(...(list.length ? list.slice(0, limit).map(creatorCard) : [emptyCreators()]));
    watch(box);
  }
  trailer(site.trailer);
}).catch(() => $$('[data-creators]').forEach((box) => { box.replaceChildren(emptyCreators()); watch(box); }));

/* ================= Start ================= */
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
show(cleanPath(location.pathname));
if (location.pathname !== '/' && cleanPath(location.pathname) === '/') history.replaceState({}, '', '/');
watch();
