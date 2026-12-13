// ICECORE Client site: page changes, the island, scroll effects, themes, creators and the trailer.
(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const svg = (paths, size = 18) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true');
    for (const d of paths) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); }
    return s;
  };
  const ICON = {
    trophy: ['M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z', 'M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3'],
    globe: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z'],
    scroll: ['M8 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7', 'M8 4a2 2 0 0 0-2 2v12a2 2 0 1 1-2-2h2M11 9h6M11 13h6'],
    check: ['m5 12 5 5 9-10'],
    palette: ['M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-2 0-1.4-1-1.6-1-3 0-1 .8-2 2-2h2a4 4 0 0 0 4-4c0-4-4-7-9-7z', 'M7.5 11.5h.01M10 7.5h.01M15 7.5h.01'],
    hand: ['M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12M16 9a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L3.5 14a1.5 1.5 0 0 1 2.5-1.7L7 14'],
  };

  /* ================= The island ================= */

  // A small Minecraft-like face, drawn from a seed so each name always gets the same one.
  function face(seed) {
    const c = document.createElement('canvas'); c.width = 8; c.height = 8;
    const g = c.getContext('2d');
    let h = 0; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296);
    const skins = ['#c68a64', '#8d5a3c', '#e2b08c', '#a8724f'];
    const hairs = ['#3b2414', '#1c1c1c', '#d7b56d', '#7a3b1b', '#e8e8e8'];
    const skin = skins[Math.floor(rnd() * skins.length)], hair = hairs[Math.floor(rnd() * hairs.length)];
    g.fillStyle = skin; g.fillRect(0, 0, 8, 8);
    g.fillStyle = hair; g.fillRect(0, 0, 8, 2); g.fillRect(0, 2, 1, 2 + Math.floor(rnd() * 2)); g.fillRect(7, 2, 1, 2);
    g.fillStyle = '#fff'; g.fillRect(1, 4, 2, 1); g.fillRect(5, 4, 2, 1);
    g.fillStyle = ['#3355cc', '#2e8b57', '#6b3fa0', '#4a2f1b'][Math.floor(rnd() * 4)]; g.fillRect(2, 4, 1, 1); g.fillRect(5, 4, 1, 1);
    g.fillStyle = '#00000040'; g.fillRect(3, 6, 2, 1);
    return c;
  }

  const lead = (child, cls = '') => { const l = el('div', 'i-lead ' + cls); if (child) l.append(child); return l; };
  const words = (small, big, line, tone = '') => {
    const w = el('div', 'i-words');
    if (small) w.append(el('small', tone, small));
    if (big) w.append(el('b', '', big));
    if (line) w.append(el('span', '', line));
    return w;
  };
  const bars = () => { const b = el('div', 'i-bars'); for (let i = 0; i < 5; i++) b.append(el('i')); return b; };

  // Each state builds the row the island shows. tick runs while it is shown.
  const STATES = {
    rest: () => ({ row: null, w: 118, h: 30 }),
    hello: () => { const r = el('div', 'i-row'); r.append(lead(svg(ICON.hand)), words('ICECORE', 'Cześć!', 'Tak wygląda wyspa z launchera.', 'blue')); return { row: r }; },
    friend: () => {
      const r = el('div', 'i-row'); const l = lead(face('Frost')); l.append(el('span', 'i-online'));
      r.append(l, words('Znajomy online', 'Frost', 'gra na ICE SMP', 'green')); return { row: r };
    },
    achievement: () => {
      const r = el('div', 'i-row'); const l = lead(svg(ICON.trophy, 22), 'i-trophy'); l.append(el('span', 'i-ring'));
      r.append(l, words('Osiągnięcie', 'Diamenty!', 'Zdobądź diament')); return { row: r, cls: 'is-achievement shine', confetti: true };
    },
    invite: () => {
      const r = el('div', 'i-row'); const b = el('div', 'i-btns'); b.append(el('span', '', 'Dołącz'), el('span', '', 'Później'));
      r.append(lead(face('Mira')), words('Zaproszenie', 'Mira', 'zaprasza cię do świata', 'green'), b); return { row: r };
    },
    quest: () => {
      const r = el('div', 'i-row'); r.append(lead(svg(ICON.scroll)), words('Zadanie wykonane', 'Zagraj 30 minut ze znajomymi', '', 'green'), el('span', 'i-badge', '+120'));
      return { row: r };
    },
    download: () => {
      const r = el('div', 'i-row'); const p = el('div', 'i-progress');
      p.innerHTML = '<svg viewBox="0 0 34 34"><circle class="bg" cx="17" cy="17" r="14"/><circle class="fg" cx="17" cy="17" r="14" stroke-dashoffset="88"/></svg><b>0%</b>';
      const line = el('span', '', 'Fabric 1.21.4');
      const w = words('Pobieranie', 'Nowa instancja', null, 'blue'); w.append(line);
      r.append(p, w);
      let n = 0;
      return { row: r, tick: () => { n = Math.min(100, n + 1 + Math.random() * 3); $('.fg', p).style.strokeDashoffset = 88 - 88 * n / 100; $('b', p).textContent = Math.round(n) + '%'; if (n >= 100) line.textContent = 'Gotowe, możesz grać'; } };
    },
    music: () => { const r = el('div', 'i-row'); r.append(el('div', 'i-art'), words('Teraz gra', 'Sweden', 'C418'), bars()); return { row: r }; },
    copied: () => { const r = el('div', 'i-row'); r.append(lead(svg(ICON.check)), words(null, 'Skopiowano', 'biznes@ice-media.pl')); return { row: r }; },
    theme: (name) => { const r = el('div', 'i-row'); r.append(lead(svg(ICON.palette)), words('Motyw', name, 'tak wygląda też launcher', 'blue')); return { row: r }; },
  };

  class Island {
    constructor(node, { scale = 1 } = {}) { this.node = node; this.content = $('.island-content', node); this.scale = scale; this.timer = 0; this.tick = 0; }
    show(kind, arg) {
      const state = (STATES[kind] || STATES.rest)(arg);
      clearInterval(this.tick);
      this.content.classList.remove('show');
      this.node.classList.remove('is-achievement', 'shine');
      const place = () => {
        this.content.replaceChildren();
        if (state.row) {
          // Measure the row off-screen, then grow the pill to fit it.
          const probe = el('div'); probe.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden';
          probe.append(state.row); document.body.append(probe);
          const w = Math.ceil(state.row.getBoundingClientRect().width) + 28;
          probe.remove();
          this.content.append(state.row);
          this.node.style.setProperty('--w', w + 'px');
          this.node.style.setProperty('--h', (state.h || 52) + 'px');
          requestAnimationFrame(() => this.content.classList.add('show'));
          if (state.cls) void this.node.offsetWidth, this.node.classList.add(...state.cls.split(' '));
          if (state.confetti && !still) confetti(this.node);
          if (state.tick) this.tick = setInterval(state.tick, 90);
        } else {
          this.node.style.setProperty('--w', (state.w || 118) + 'px');
          this.node.style.setProperty('--h', (state.h || 30) + 'px');
        }
      };
      setTimeout(place, this.content.childElementCount ? 180 : 0);
    }
  }

  function confetti(node) {
    const box = node.getBoundingClientRect();
    const colors = ['#ffd166', '#8ff5b5', '#6fc3ff', '#ff8fc7', '#b794ff'];
    for (let i = 0; i < 26; i++) {
      const c = el('i', 'confetti');
      const a = Math.random() * Math.PI - Math.PI;
      c.style.cssText = `position:fixed;left:${box.left + box.width / 2}px;top:${box.top + box.height / 2}px;background:${colors[i % colors.length]};--x:${Math.cos(a) * (80 + Math.random() * 140)}px;--y:${Math.sin(a) * -1 * (40 + Math.random() * 90) + 60}px;--rot:${Math.random() * 720}deg`;
      document.body.append(c);
      setTimeout(() => c.remove(), 1400);
    }
  }

  // The island at the top of the page says hello and confirms things.
  const topIsland = new Island($('#island'));
  let topTimer = 0;
  function notify(kind, arg, ms = 3200) {
    const node = $('#island');
    node.classList.add('busy');
    topIsland.show(kind, arg);
    clearTimeout(topTimer);
    topTimer = setTimeout(() => { topIsland.show('rest'); node.classList.remove('busy'); }, ms);
  }

  // The island on the hero window plays through its states by itself.
  const heroIsland = $('#heroIsland') && new Island($('#heroIsland'));
  if (heroIsland) {
    const order = ['rest', 'friend', 'rest', 'download', 'achievement', 'rest', 'invite', 'music'];
    let i = 0;
    const next = () => { heroIsland.show(order[i % order.length]); i++; };
    setTimeout(() => { next(); setInterval(next, 3400); }, 1800);
  }

  // The big island on its own page: buttons, and a slow loop when nobody clicks.
  const big = $('#bigIsland') && new Island($('#bigIsland'));
  if (big) {
    const buttons = $$('#islandButtons button');
    let pick = 0, hold = 0;
    const choose = (index) => {
      pick = index;
      buttons.forEach((b, n) => b.classList.toggle('on', n === index));
      big.show(buttons[index].dataset.kind);
    };
    buttons.forEach((b, n) => b.addEventListener('click', () => { hold = Date.now() + 12000; choose(n); }));
    setInterval(() => { if (Date.now() > hold && isPage('/wyspa')) choose((pick + 1) % buttons.length); }, 4600);
    big.ready = () => choose(pick);
  }

  /* ================= Pages ================= */

  const pages = $$('.page');
  const tabs = $$('#tabs a');
  const pill = $('.tab-pill');
  const paths = pages.map((p) => p.dataset.path);
  const clean = (p) => { const x = p.replace(/\/+$/, '') || '/'; return paths.includes(x) ? x : '/'; };
  let current = '';
  const isPage = (p) => current === p;

  function placePill() {
    const on = tabs.find((a) => a.classList.contains('on'));
    if (!on || !pill) { if (pill) pill.style.opacity = 0; return; }
    pill.style.opacity = 1;
    pill.style.setProperty('--x', on.offsetLeft + 'px');
    pill.style.setProperty('--w', on.offsetWidth + 'px');
  }

  function show(path) {
    current = path;
    for (const p of pages) p.hidden = p.dataset.path !== path;
    const page = pages.find((p) => p.dataset.path === path);
    document.title = page.dataset.title;
    tabs.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === path));
    placePill();
    window.scrollTo(0, 0);
    $('#tabs').classList.remove('open'); $('#menuBtn').setAttribute('aria-expanded', 'false');
    if (path === '/wyspa' && big) big.ready();
  }

  function go(path, push = true) {
    path = clean(path);
    if (path === current) { window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); return; }
    if (push) history.pushState({}, '', path);
    if (document.startViewTransition && !still) document.startViewTransition(() => show(path));
    else show(path);
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-link]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    go(a.getAttribute('href'));
  });
  addEventListener('popstate', () => go(location.pathname, false));
  addEventListener('resize', placePill);
  document.fonts?.ready.then(placePill);
  $('#menuBtn').addEventListener('click', () => {
    const open = $('#tabs').classList.toggle('open');
    $('#menuBtn').setAttribute('aria-expanded', String(open));
  });

  /* ================= Text and reveal ================= */

  // Headlines come in word by word.
  for (const h of $$('.split')) {
    let i = 0;
    const wrap = (node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          for (const part of child.textContent.split(/(\s+)/)) {
            if (!part) continue;
            if (/^\s+$/.test(part)) { frag.append(' '); continue; }
            const w = el('span', 'w'); const s = el('span', '', part); s.style.setProperty('--i', i++); w.append(s); frag.append(w);
          }
          child.replaceWith(frag);
        } else if (child.nodeType === 1 && child.tagName !== 'BR') wrap(child);
      }
    };
    wrap(h);
  }

  const counted = new WeakSet();
  function count(b) {
    if (counted.has(b)) return; counted.add(b);
    const end = Number(b.dataset.count); const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / 1200); b.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('in');
      $$('[data-count]', e.target).forEach(count);
      if (e.target.dataset.count) count(e.target);
      seen.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: .05 });
  const watch = (root = document) => $$('[data-reveal], .split', root).forEach((n) => seen.observe(n));

  /* ================= Scroll and pointer ================= */

  let ticking = false;
  const root = document.documentElement;
  const progress = $('.progress');
  addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = scrollY, max = root.scrollHeight - innerHeight;
      root.style.setProperty('--scroll', y.toFixed(0));
      progress.style.setProperty('--p', max > 0 ? (y / max).toFixed(4) : 0);
      // The hero window straightens as you scroll past it.
      const win = $('#heroWindow');
      if (win && isPage('/')) { const k = Math.min(1, y / 600); win.style.setProperty('--hx', (16 * k).toFixed(2)); win.style.setProperty('--hy', (-9 * k).toFixed(2)); }
    });
  }, { passive: true });

  const stage = $('#stage');
  if (stage && !still) {
    addEventListener('pointermove', (e) => {
      if (!isPage('/') || scrollY > 700) return;
      const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
      stage.style.setProperty('--mx', (x * -1).toFixed(3));
      stage.style.setProperty('--my', (y * -1).toFixed(3));
    }, { passive: true });
  }

  // Light follows the pointer on cards; creator cards also lean towards it.
  document.addEventListener('pointermove', (e) => {
    const card = e.target.closest?.('.card, .creator');
    if (!card) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
    card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
    if (card.classList.contains('creator') && !still) { card.style.setProperty('--ry', ((x - .5) * 8).toFixed(2) + 'deg'); card.style.setProperty('--rx', ((.5 - y) * 8).toFixed(2) + 'deg'); }
  }, { passive: true });
  document.addEventListener('pointerout', (e) => {
    const card = e.target.closest?.('.creator');
    if (card && !card.contains(e.relatedTarget)) { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); }
  });

  // Big buttons lean a little towards the pointer.
  if (!still) {
    document.addEventListener('pointermove', (e) => {
      for (const b of $$('.magnet')) {
        const r = b.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        const near = Math.hypot(dx, dy) < 120;
        b.style.translate = near ? `${(dx * .18).toFixed(1)}px ${(dy * .25).toFixed(1)}px` : '';
      }
    }, { passive: true });
  }

  // The hero window shows a few pages of the launcher in turn.
  const shots = $$('.window-screens img');
  if (shots.length > 1 && !still) {
    let n = 0;
    setInterval(() => { if (!isPage('/')) return; shots[n].classList.remove('on'); n = (n + 1) % shots.length; shots[n].classList.add('on'); }, 4200);
  }

  // The story: the screen on the right follows the step in the middle of the window.
  const steps = $$('.steps li');
  const frames = $$('.screen-frame img');
  const storyNum = $('#storyNum');
  const stepWatch = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const at = steps.indexOf(e.target);
      steps.forEach((s, i) => s.classList.toggle('on', i === at));
      frames.forEach((f, i) => { f.classList.toggle('on', i === at); f.classList.toggle('gone', i < at); });
      storyNum.textContent = String(at + 1).padStart(2, '0');
    }
  }, { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach((s) => stepWatch.observe(s));

  /* ================= Themes ================= */

  const THEMES = {
    ice: { name: 'Ice', accent: '#6fc3ff', a: '#2a7dff', b: '#a02fe8', bg: '#040507' },
    nether: { name: 'Nether', accent: '#ff5f5f', a: '#c81e1e', b: '#7a0f2b', bg: '#0a0303' },
    emerald: { name: 'Emerald', accent: '#4ade80', a: '#0f9d58', b: '#14b8a6', bg: '#030805' },
    amethyst: { name: 'Amethyst', accent: '#b794ff', a: '#6d3bff', b: '#d13bff', bg: '#07040d' },
  };
  function theme(key, announce) {
    const t = THEMES[key] || THEMES.ice;
    root.dataset.theme = THEMES[key] ? key : 'ice';
    root.style.setProperty('--accent', t.accent); root.style.setProperty('--glow-a', t.a); root.style.setProperty('--glow-b', t.b); root.style.setProperty('--bg', t.bg);
    $('meta[name="theme-color"]').content = t.bg;
    $$('.swatches button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.theme === key)));
    const imgs = $$('.theme-shot img');
    const old = imgs.find((i) => i.classList.contains('on'));
    const now = imgs.find((i) => i.dataset.for === key);
    if (now && old !== now) {
      imgs.forEach((i) => i.classList.remove('under'));
      if (old) { old.classList.remove('on'); old.classList.add('under'); }
      now.style.zIndex = 2; if (old) old.style.zIndex = 1;
      void now.offsetWidth; now.classList.add('on');
    }
    try { localStorage.setItem('theme', key); } catch { /* private mode */ }
    if (announce) notify('theme', t.name, 2600);
  }
  $$('.swatches button').forEach((b) => b.addEventListener('click', (e) => {
    const shot = $('.theme-shot'); const r = shot.getBoundingClientRect();
    shot.style.setProperty('--cx', Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)) + '%');
    shot.style.setProperty('--cy', e.clientY > r.top ? Math.min(100, (e.clientY - r.top) / r.height * 100) + '%' : '0%');
    theme(b.dataset.theme, true);
  }));
  try { const saved = localStorage.getItem('theme'); if (saved && THEMES[saved]) theme(saved, false); } catch { /* private mode */ }

  /* ================= Copy the mail ================= */

  $('#copyMail')?.addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText(e.currentTarget.dataset.copy); notify('copied'); }
    catch { location.href = 'mailto:' + e.currentTarget.dataset.copy; }
  });

  /* ================= Data: version, creators, trailer ================= */

  fetch('/api/version').then((r) => r.json()).then((v) => {
    if (v.version) $$('[data-version]').forEach((n) => { n.textContent = 'wersja ' + v.version; });
    else $$('[data-version]').forEach((n) => { n.textContent = 'najnowsza wersja'; });
  }).catch(() => $$('[data-version]').forEach((n) => { n.textContent = 'najnowsza wersja'; }));

  function creatorCard(c, i) {
    const card = el(c.link ? 'a' : 'div', 'creator');
    if (c.link) { card.href = c.link; card.target = '_blank'; card.rel = 'noopener'; }
    card.dataset.reveal = ''; card.style.setProperty('--d', (i % 3) * .08 + 's');
    const head = el('div', 'creator-head');
    const pic = el('div', 'creator-face');
    if (c.image) { const img = el('img'); img.src = '/img/' + c.image; img.alt = ''; img.loading = 'lazy'; pic.append(img); }
    else pic.textContent = c.name.slice(0, 1).toUpperCase();
    const who = el('div'); who.append(el('b', '', c.name));
    const sub = [c.role, c.followers].filter(Boolean).join(' · ');
    if (sub) who.append(el('small', '', sub));
    head.append(pic, who);
    card.append(head, c.quote ? el('q', '', c.quote) : el('span'));
    if (c.link) {
      const go = el('span', 'creator-go', 'Zobacz kanał');
      go.append(svg(['M7 17 17 7M8 7h9v9'], 16));
      card.append(go);
    }
    return card;
  }

  function emptyCreators() {
    const box = el('div', 'creators-empty');
    const faces = el('div', 'ghost-faces'); faces.append(el('i'), el('i'), el('i'));
    box.append(faces, el('b', '', 'Tu niedługo pojawią się twórcy'), el('span', '', 'Grasz na ICECORE i nagrywasz? Napisz do nas w zakładce Współpraca.'));
    box.dataset.reveal = '';
    return box;
  }

  function trailer(id) {
    const video = $('.video');
    if (!video || !id) return;
    const btn = el('button', 'poster'); btn.setAttribute('aria-label', 'Odtwórz trailer');
    const img = el('img'); img.src = `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`; img.alt = ''; img.onerror = () => { img.src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`; };
    const play = el('span', 'play'); play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
    btn.append(img, play);
    btn.addEventListener('click', () => {
      const f = el('iframe');
      f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
      f.title = 'Trailer ICECORE Client';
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

  show(clean(location.pathname));
  if (clean(location.pathname) !== location.pathname.replace(/\/+$/, '') && location.pathname !== '/') history.replaceState({}, '', clean(location.pathname));
  watch();
  setTimeout(() => notify('hello', null, 3600), 1400);
})();
