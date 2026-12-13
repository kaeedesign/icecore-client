// Launcher-styled replacements for two things Windows draws itself: the list a <select> opens, and the tooltip of a
// title. The native <select> stays (its value, events and styles are untouched); only its pop-up list is ours.

// ---- Dropdown lists.

let openMenu: { select: HTMLSelectElement; menu: HTMLElement; close(): void } | undefined;

function closeMenu() {
  openMenu?.close();
}

function showMenu(select: HTMLSelectElement) {
  closeMenu();
  if (select.disabled || !select.options.length) return;
  const menu = document.createElement('div');
  menu.className = 'fancy-menu';
  menu.setAttribute('role', 'listbox');
  const items: HTMLElement[] = [];
  let active = Math.max(0, select.selectedIndex);

  const addOption = (option: HTMLOptionElement, parent: HTMLElement) => {
    const item = document.createElement('div');
    item.className = 'fancy-option';
    item.setAttribute('role', 'option');
    item.textContent = option.textContent;
    item.setAttribute('aria-selected', String(option.selected));
    if (option.disabled) item.setAttribute('aria-disabled', 'true');
    const index = option.index;
    item.addEventListener('mousemove', () => highlight(index));
    item.addEventListener('mousedown', (event) => event.preventDefault());
    item.addEventListener('click', () => { if (!option.disabled) choose(index); });
    items[index] = item;
    parent.append(item);
  };
  for (const child of Array.from(select.children)) {
    if (child instanceof HTMLOptGroupElement) {
      const label = document.createElement('div');
      label.className = 'fancy-group';
      label.textContent = child.label;
      menu.append(label);
      for (const option of Array.from(child.children)) if (option instanceof HTMLOptionElement) addOption(option, menu);
    } else if (child instanceof HTMLOptionElement && !child.hidden) addOption(child, menu);
  }

  const highlight = (index: number) => {
    items[active]?.classList.remove('active');
    active = index;
    items[active]?.classList.add('active');
  };
  const choose = (index: number) => {
    const changed = select.selectedIndex !== index;
    select.selectedIndex = index;
    close();
    select.focus();
    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };

  // Under the field, or above it when there is no room; as wide as the field.
  const place = () => {
    const box = select.getBoundingClientRect();
    const below = window.innerHeight - box.bottom - 12;
    const above = box.top - 12;
    const height = Math.min(320, menu.scrollHeight);
    const up = below < Math.min(height, 200) && above > below;
    menu.style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - Math.max(box.width, 180) - 8))}px`;
    menu.style.minWidth = `${box.width}px`;
    menu.style.maxHeight = `${Math.max(120, Math.min(320, up ? above : below))}px`;
    menu.style.top = up ? '' : `${box.bottom + 6}px`;
    menu.style.bottom = up ? `${window.innerHeight - box.top + 6}px` : '';
    menu.classList.toggle('up', up);
  };

  const onKey = (event: KeyboardEvent) => {
    const step = (direction: number) => {
      let next = active;
      do next += direction; while (items[next] && items[next].getAttribute('aria-disabled') === 'true');
      if (items[next]) { highlight(next); items[next].scrollIntoView({ block: 'nearest' }); }
    };
    if (event.key === 'ArrowDown') step(1);
    else if (event.key === 'ArrowUp') step(-1);
    else if (event.key === 'Home') highlight(items.findIndex(Boolean));
    else if (event.key === 'End') highlight(items.length - 1);
    else if (event.key === 'Enter' || event.key === ' ') choose(active);
    else if (event.key === 'Escape' || event.key === 'Tab') { close(); if (event.key === 'Tab') return; }
    else if (event.key.length === 1) {
      // Typing a letter jumps to the next option that starts with it.
      const letter = event.key.toLowerCase();
      const order = [...items.keys()].slice(active + 1).concat([...items.keys()].slice(0, active + 1));
      const found = order.find((index) => items[index]?.textContent?.trim().toLowerCase().startsWith(letter));
      if (found !== undefined) { highlight(found); items[found].scrollIntoView({ block: 'nearest' }); }
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };
  const onOutside = (event: Event) => { if (!menu.contains(event.target as Node) && event.target !== select) close(); };
  const onScroll = (event: Event) => { if (!menu.contains(event.target as Node)) close(); };

  function close() {
    menu.classList.remove('open');
    select.classList.remove('fancy-open');
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('mousedown', onOutside, true);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', close);
    setTimeout(() => menu.remove(), 140);
    if (openMenu?.menu === menu) openMenu = undefined;
  }

  document.body.append(menu);
  place();
  highlight(active);
  items[active]?.scrollIntoView({ block: 'nearest' });
  requestAnimationFrame(() => menu.classList.add('open'));
  select.classList.add('fancy-open');
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('mousedown', onOutside, true);
  window.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', close);
  openMenu = { select, menu, close };
}

function isPlainSelect(target: EventTarget | null): target is HTMLSelectElement {
  return target instanceof HTMLSelectElement && !target.multiple && target.size <= 1;
}

// ---- Tooltips.

const tip = document.createElement('div');
tip.className = 'fancy-tip';
tip.setAttribute('role', 'tooltip');
let tipFor: Element | undefined;
let tipTimer: ReturnType<typeof setTimeout> | undefined;

function hideTip() {
  clearTimeout(tipTimer);
  tipFor = undefined;
  tip.classList.remove('show');
}

function showTip(element: Element, text: string) {
  tip.textContent = text;
  tip.classList.remove('below');
  tip.style.left = '0px';
  tip.style.top = '0px';
  const box = element.getBoundingClientRect();
  const size = tip.getBoundingClientRect();
  let top = box.top - size.height - 8;
  if (top < 6) { top = box.bottom + 8; tip.classList.add('below'); }
  const left = Math.max(6, Math.min(box.left + box.width / 2 - size.width / 2, window.innerWidth - size.width - 6));
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
  tip.style.setProperty('--arrow', `${box.left + box.width / 2 - left}px`);
  tip.classList.add('show');
}

/** The title moves to data-tip, so Windows does not show its own box; icon buttons keep it as their name. */
function takeTitle(element: Element) {
  const title = element.getAttribute('title');
  if (title) {
    element.setAttribute('data-tip', title);
    element.removeAttribute('title');
    if (!element.getAttribute('aria-label') && !element.textContent?.trim()) element.setAttribute('aria-label', title);
  }
  return element.getAttribute('data-tip') ?? '';
}

export function startUiPolish() {
  document.body.append(tip);

  // Every slider is filled with colour up to its value (the CSS reads --range-progress).
  const fill = (range: HTMLInputElement) => {
    const minimum = Number(range.min || 0), maximum = Number(range.max || 100);
    range.style.setProperty('--range-progress', `${maximum > minimum ? (Number(range.value) - minimum) / (maximum - minimum) * 100 : 0}%`);
  };
  const fillAll = () => document.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach(fill);
  document.addEventListener('input', (event) => { if (event.target instanceof HTMLInputElement && event.target.type === 'range') fill(event.target); }, true);
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; fillAll(); });
  }).observe(document.body, { childList: true, subtree: true });
  fillAll();

  // A plain <select> opens our list instead of the Windows one.
  document.addEventListener('mousedown', (event) => {
    if (!isPlainSelect(event.target) || event.button !== 0) return;
    event.preventDefault();
    const select = event.target;
    if (openMenu?.select === select) { closeMenu(); return; }
    select.focus();
    showMenu(select);
  }, true);
  document.addEventListener('keydown', (event) => {
    if (!isPlainSelect(event.target) || openMenu) return;
    if (event.key === ' ' || event.key === 'Enter' || (event.altKey && event.key === 'ArrowDown') || event.key === 'F4') {
      event.preventDefault();
      showMenu(event.target);
    }
  }, true);

  document.addEventListener('mouseover', (event) => {
    const element = (event.target as Element | null)?.closest?.('[title], [data-tip]');
    if (!element || element === tipFor) return;
    const text = takeTitle(element);
    hideTip();
    if (!text) return;
    tipFor = element;
    tipTimer = setTimeout(() => { if (tipFor === element && element.isConnected) showTip(element, text); }, 380);
  });
  document.addEventListener('mouseout', (event) => {
    if (!tipFor) return;
    const into = event.relatedTarget as Node | null;
    if (!into || !tipFor.contains(into)) hideTip();
  });
  for (const name of ['mousedown', 'wheel', 'keydown'] as const) document.addEventListener(name, hideTip, { capture: true, passive: true });
}
