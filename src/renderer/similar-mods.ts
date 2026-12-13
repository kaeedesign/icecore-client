// "Mods you might like": a window opened from the instance's buttons. It looks up every mod on Modrinth, so it only
// runs when asked.
import { Sparkles, X, createElement } from 'lucide';
import type { SimilarMod } from '../shared/types';
import { el, errorText, type Place } from './extras';

type Tools = { toast(message: string): void; install(slug: string): Promise<void>; reload(): Promise<void> };

const downloads = (count: number) => (count >= 1e6 ? `${(count / 1e6).toFixed(1)}M` : count >= 1e3 ? `${Math.round(count / 1e3)}k` : String(count));

export const sparkleIcon = () => {
  const svg = createElement(Sparkles);
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.classList.add('ui-icon');
  return svg;
};

export async function openSimilarMods(place: Place, tools: Tools) {
  document.querySelector('.similar-overlay')?.remove();
  const overlay = el('div', 'similar-overlay');
  const box = el('section', 'similar');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Mods you might like');
  const head = el('div', 'similar-head');
  const text = el('div');
  text.append(el('strong', '', 'Mods you might like'), el('small', '', 'Picked from the kinds of mods you already have, for this Minecraft and loader.'));
  const close = el('button', 'similar-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  const x = createElement(X);
  x.setAttribute('width', '18');
  x.setAttribute('height', '18');
  close.append(x);
  head.append(text, close);
  const grid = el('div', 'similar-grid');
  grid.append(...Array.from({ length: 6 }, () => el('div', 'similar-card similar-loading')));
  box.append(head, grid);
  overlay.append(box);
  document.body.append(overlay);
  let installed = false;
  const shut = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    if (installed) void tools.reload();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') shut();
  };
  document.addEventListener('keydown', onKey);
  close.addEventListener('click', shut);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) shut();
  });
  close.focus();

  let mods: SimilarMod[];
  try {
    mods = await window.launcher.similarMods(place);
  } catch (error) {
    grid.replaceChildren(el('small', 'similar-note', errorText(error)));
    return;
  }
  if (!overlay.isConnected) return;
  if (!mods.length) {
    grid.replaceChildren(el('small', 'similar-note', 'No suggestions: none of your mods were found on Modrinth.'));
    return;
  }
  grid.replaceChildren(...mods.map((mod) => {
    const card = el('article', 'similar-card');
    if (mod.iconUrl) {
      const image = document.createElement('img');
      image.src = mod.iconUrl;
      image.alt = '';
      image.loading = 'lazy';
      card.append(image);
    } else card.append(el('span', 'similar-blank'));
    const body = el('div');
    const install = el('button', 'tiny-action', 'Install');
    install.type = 'button';
    install.addEventListener('click', async () => {
      install.disabled = true;
      install.textContent = 'Installing…';
      try {
        await tools.install(mod.slug);
        installed = true;
        install.textContent = 'Installed';
        tools.toast(`${mod.title} is installed.`);
      } catch (error) {
        tools.toast(errorText(error));
        install.disabled = false;
        install.textContent = 'Install';
      }
    });
    body.append(el('b', '', mod.title), el('p', '', mod.description), el('em', '', `${mod.reason} · ${downloads(mod.downloads)} downloads`), install);
    card.append(body);
    return card;
  }));
}
