/** The menu as a dock at the bottom of the window (Settings → Look → Menu). Icons grow under the mouse and can be dragged into another order. */
const ORDER_KEY = 'dockOrder';
const DRAG_START = 6;

type Item = { button: HTMLButtonElement; page: string; scale: number; speed: number };
type Drag = { item: Item; pointer: number; startX: number; startY: number; grabX: number; x: number; y: number; moving: boolean };

let dock: HTMLElement | undefined;
let items: Item[] = [];
let mouse: number | undefined;
let drag: Drag | undefined;
let dragged = false;
let frame = 0;
let before = 0;

const root = document.documentElement;
/** Only the launcher's own switch (Settings → Look) counts: many turn animations off in Windows for speed, and the dock is chosen for its movement. */
const calm = () => root.hasAttribute('data-still');
const number = (name: string, fallback: number) => Number.parseFloat(root.style.getPropertyValue(name)) || fallback;

function savedOrder(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(ORDER_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((page): page is string => typeof page === 'string') : [];
  } catch { return []; }
}

/** Pages added to the launcher later are not in the saved order yet: they go to the end. */
function sortItems(order: string[]) {
  const place = (item: Item) => { const index = order.indexOf(item.page); return index < 0 ? order.length : index; };
  items = [...items].sort((a, b) => place(a) - place(b));
  dock?.append(...items.map((item) => item.button));
}

const saveOrder = () => localStorage.setItem(ORDER_KEY, JSON.stringify(items.map((item) => item.page)));

export function resetDockOrder() {
  localStorage.removeItem(ORDER_KEY);
  sortItems([...document.querySelectorAll<HTMLElement>('.sidebar .nav-button[data-page]')].map((button) => button.dataset.page ?? ''));
}

const wake = () => { if (!frame) { before = performance.now(); frame = requestAnimationFrame(tick); } };

/** Every icon follows its wanted size like a small spring; the loop stops once nothing moves. */
function tick(now: number) {
  frame = 0;
  if (!dock) return;
  const time = Math.min(.04, (now - before) / 1000);
  before = now;
  const size = number('--dock-size', 46);
  const zoom = number('--dock-zoom', 0);
  const reach = size * 2.9;
  const centres = items.map(({ button }) => { const box = button.getBoundingClientRect(); return box.left + box.width / 2; });
  let busy = false;
  items.forEach((item, index) => {
    const distance = mouse === undefined || drag?.moving || calm() ? reach : Math.min(reach, Math.abs(mouse - centres[index]));
    const wanted = 1 + zoom * (Math.cos(Math.PI * distance / reach) + 1) / 2;
    for (let step = 0; step < 4; step += 1) {
      item.speed += ((wanted - item.scale) * 420 - item.speed * 30) * time / 4;
      item.scale += item.speed * time / 4;
    }
    if (Math.abs(wanted - item.scale) < .001 && Math.abs(item.speed) < .01) { item.scale = wanted; item.speed = 0; } else busy = true;
    item.button.style.setProperty('--s', item.scale.toFixed(4));
  });
  if (drag?.moving) { carry(drag); busy = true; }
  if (busy) { before = now; frame = requestAnimationFrame(tick); }
}

/** Where the icon belongs, without the movement of the drag. */
const slot = (button: HTMLElement) => dock!.getBoundingClientRect().left + dock!.clientLeft + button.offsetLeft;

/** Holds the dragged icon under the mouse and moves the others out of the way. */
function carry(current: Drag) {
  const { item } = current;
  const width = item.button.offsetWidth;
  const centre = current.x - current.grabX + width / 2;
  const index = items.indexOf(item);
  const middle = (other?: Item) => (other ? slot(other.button) + other.button.offsetWidth / 2 : undefined);
  const left = middle(items[index - 1]);
  const right = middle(items[index + 1]);
  if (left !== undefined && centre < left) move(index, index - 1);
  else if (right !== undefined && centre > right) move(index, index + 1);
  const lift = Math.max(-34, Math.min(8, current.y - current.startY)) - 8;
  item.button.style.transform = `translate(${current.x - current.grabX - slot(item.button)}px, ${lift}px)`;
}

function move(from: number, to: number) {
  const still = items.filter((item) => item !== drag?.item);
  const old = still.map((item) => item.button.getBoundingClientRect().left);
  const [item] = items.splice(from, 1);
  items.splice(to, 0, item);
  // Only the neighbour changes place in the page, so the button in the hand keeps the mouse.
  const neighbour = items[from];
  if (to < from) item.button.after(neighbour.button);
  else item.button.before(neighbour.button);
  if (calm()) return;
  still.forEach(({ button }, index) => {
    const distance = old[index] - button.getBoundingClientRect().left;
    if (Math.abs(distance) > .5) button.animate([{ transform: `translateX(${distance}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2, 1.2, .35, 1)' });
  });
}

function drop() {
  const current = drag;
  drag = undefined;
  if (!dock || !current) return;
  if (dock.hasPointerCapture(current.pointer)) dock.releasePointerCapture(current.pointer);
  if (!current.moving) return;
  const { button } = current.item;
  const from = button.style.transform;
  button.style.transform = '';
  dock.classList.remove('dragging');
  button.classList.remove('held');
  if (!calm()) button.animate([{ transform: from }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2, 1.35, .4, 1)' });
  saveOrder();
  // The click that follows letting go must not open the page.
  dragged = true;
  setTimeout(() => { dragged = false; }, 0);
  wake();
}

function bounce(button: HTMLElement) {
  if (calm()) return;
  button.querySelector('.dock-tile')?.animate([
    { transform: 'translateY(0)' }, { transform: 'translateY(-17px)', offset: .28, easing: 'ease-in' }, { transform: 'translateY(0)', offset: .55, easing: 'ease-out' },
    { transform: 'translateY(-6px)', offset: .75, easing: 'ease-in' }, { transform: 'translateY(0)' },
  ], { duration: 620, easing: 'ease-out' });
}

export function startDock(open: (page: string) => void) {
  const holder = document.createElement('div');
  holder.className = 'dock-holder';
  dock = document.createElement('nav');
  dock.id = 'dock';
  dock.setAttribute('aria-label', 'Main navigation');
  holder.append(dock);
  document.querySelector('.app')?.after(holder);

  // The dock is made from the buttons of the side menu, so both always have the same pages and icons.
  for (const source of document.querySelectorAll<HTMLButtonElement>('.sidebar .nav-button[data-page]')) {
    const page = source.dataset.page ?? '';
    const name = [...source.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent).join('').trim();
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dock-item';
    button.dataset.page = page;
    button.setAttribute('aria-label', name);
    const tile = document.createElement('span');
    tile.className = 'dock-tile';
    const icon = source.querySelector('svg')?.cloneNode(true);
    if (icon) tile.append(icon);
    const label = document.createElement('span');
    label.className = 'dock-label';
    label.textContent = name;
    label.setAttribute('aria-hidden', 'true');
    button.append(tile, label);
    const item: Item = { button, page, scale: 1, speed: 0 };
    button.addEventListener('click', (event) => {
      if (dragged) { event.preventDefault(); event.stopPropagation(); return; }
      bounce(button);
      open(page);
    });
    // The same with the keyboard: Alt and an arrow.
    button.addEventListener('keydown', (event) => {
      if (!event.altKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
      event.preventDefault();
      const index = items.indexOf(item);
      const to = index + (event.key === 'ArrowLeft' ? -1 : 1);
      if (to < 0 || to >= items.length) return;
      move(index, to);
      saveOrder();
    });
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      drag = { item, pointer: event.pointerId, startX: event.clientX, startY: event.clientY, grabX: 0, x: event.clientX, y: event.clientY, moving: false };
    });
    const mirror = () => {
      if (source.hasAttribute('aria-current')) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    };
    new MutationObserver(mirror).observe(source, { attributes: true, attributeFilter: ['aria-current'] });
    mirror();
    items.push(item);
  }
  sortItems(savedOrder());

  dock.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') mouse = event.clientX;
    if (drag && event.pointerId === drag.pointer) {
      drag.x = event.clientX;
      drag.y = event.clientY;
      if (!drag.moving && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > DRAG_START) {
        drag.moving = true;
        // The icon shrinks back to its normal size in the hand, so it is held in the middle.
        drag.grabX = number('--dock-size', 46) / 2;
        dock!.setPointerCapture(drag.pointer);
        dock!.classList.add('dragging');
        drag.item.button.classList.add('held');
      }
    }
    wake();
  });
  dock.addEventListener('pointerleave', () => { if (!drag?.moving) { mouse = undefined; wake(); } });
  window.addEventListener('pointerup', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const box = dock!.getBoundingClientRect();
    if (event.clientY < box.top - 40 || event.clientX < box.left || event.clientX > box.right) mouse = undefined;
    drop();
  });
  window.addEventListener('pointercancel', drop);
  window.addEventListener('blur', () => { drop(); mouse = undefined; wake(); });
  // Buttons and pictures have their own dragging in the browser.
  dock.addEventListener('dragstart', (event) => event.preventDefault());
}
