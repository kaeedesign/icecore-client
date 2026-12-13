// The site's admin panel: the trailer link and the "Who uses ICECORE?" cards.
(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  let key = sessionStorage.getItem('adminKey') || '';
  let dirty = false;

  const api = (path, options = {}) => fetch(path, { ...options, headers: { ...(options.headers || {}), authorization: 'Bearer ' + key } });

  function say(text, bad = false) {
    const s = $('#status');
    s.textContent = text; s.classList.toggle('bad', bad); s.classList.add('show');
    clearTimeout(say.t); say.t = setTimeout(() => s.classList.remove('show'), 3000);
  }

  // Pictures are cut to a 256 px square in the browser before they are sent.
  async function shrink(file) {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    canvas.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
    return new Promise((ok) => canvas.toBlob(ok, 'image/webp', .88));
  }

  function row(c = {}) {
    const node = $('#row').content.firstElementChild.cloneNode(true);
    node.dataset.id = c.id || crypto.randomUUID();
    node.dataset.image = c.image || '';
    for (const input of node.querySelectorAll('[data-f]')) input.value = c[input.dataset.f] || '';
    const img = $('.pic img', node);
    if (c.image) img.src = '/img/' + c.image;
    $('input[type=file]', node).addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        say('Wysyłam zdjęcie…');
        const blob = await shrink(file);
        const res = await api('/api/admin/image', { method: 'POST', headers: { 'content-type': 'image/webp' }, body: blob });
        const out = await res.json();
        if (!res.ok) throw new Error(out.error || 'Błąd');
        node.dataset.image = out.id;
        img.src = URL.createObjectURL(blob);
        dirty = true;
        say('Zdjęcie gotowe. Pamiętaj o „Zapisz”.');
      } catch (err) { say('Nie udało się wysłać zdjęcia: ' + err.message, true); }
    });
    node.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'up' && node.previousElementSibling) node.previousElementSibling.before(node);
      if (a === 'down' && node.nextElementSibling) node.nextElementSibling.after(node);
      if (a === 'del' && confirm('Usunąć tę osobę?')) node.remove();
      if (a) dirty = true;
    });
    node.addEventListener('input', () => { dirty = true; });
    return node;
  }

  function collect() {
    return {
      trailer: $('#trailer').value.trim(),
      creators: [...$('#list').children].map((n) => {
        const c = { id: n.dataset.id, image: n.dataset.image };
        for (const input of n.querySelectorAll('[data-f]')) c[input.dataset.f] = input.value.trim();
        return c;
      }),
    };
  }

  async function load() {
    const site = await (await fetch('/api/site', { cache: 'no-store' })).json();
    $('#trailer').value = site.trailer ? 'https://www.youtube.com/watch?v=' + site.trailer : '';
    $('#list').replaceChildren(...(site.creators || []).map(row));
    dirty = false;
  }

  async function enter() {
    const res = await api('/api/admin/check');
    if (!res.ok) { sessionStorage.removeItem('adminKey'); return false; }
    sessionStorage.setItem('adminKey', key);
    $('#login').hidden = true; $('#panel').hidden = false;
    await load();
    return true;
  }

  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    key = $('#key').value.trim();
    $('#loginErr').textContent = '';
    if (!(await enter())) $('#loginErr').textContent = 'Zły klucz.';
  });

  $('#logout').addEventListener('click', () => { sessionStorage.removeItem('adminKey'); location.reload(); });
  $('#add').addEventListener('click', () => { const n = row(); $('#list').append(n); $('[data-f=name]', n).focus(); dirty = true; });

  $('#save').addEventListener('click', async () => {
    const data = collect();
    const missing = data.creators.findIndex((c) => !c.name);
    if (missing >= 0) { say('Osoba nr ' + (missing + 1) + ' nie ma nicku.', true); return; }
    const res = await api('/api/admin/site', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    if (!res.ok) { say('Nie zapisano: ' + ((await res.json().catch(() => ({}))).error || res.status), true); return; }
    const saved = await res.json();
    if (data.trailer && !saved.trailer) say('Zapisano, ale link do trailera nie wygląda na YouTube.', true);
    else say('Zapisano. Strona już to pokazuje.');
    dirty = false;
  });

  addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });
  if (key) enter();
})();
