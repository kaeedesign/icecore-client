// The dev panel (the crown next to the profile, only for the administrator): give players a role so they can help.
// Creators add and change shop items (capes, hats and the rest); moderators handle reports and bans.
import { Crown, Palette, Shield, ShoppingBag, Trash2, UserPlus, X, createElement, type IconNode } from 'lucide';
import { faceOf } from './community';

type Member = { uuid: string; name: string; role: 'creator' | 'moderator'; created: number };
type Tools = { toast(text: string): void; errorText(error: unknown): string; openShop(): void; openCommunity(): void };

const ROLE_TEXT: Record<Member['role'], { label: string; help: string; icon: IconNode }> = {
  creator: { label: 'Creator', help: 'Adds and changes shop items: capes, hats, wings and more.', icon: Palette },
  moderator: { label: 'Moderator', help: 'Sees reports, deletes messages and bans players.', icon: Shield },
};

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
const icon = (node: IconNode, size = 15) => createElement(node, { width: size, height: size, 'stroke-width': 2.1, 'aria-hidden': 'true' });
const request = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => window.launcher.communityRequest(method, path, body) as Promise<T>;

let tools: Tools;

export function startDevPanel(next: Tools) {
  tools = next;
  const crown = document.getElementById('adminCrown');
  if (!crown) return;
  crown.setAttribute('role', 'button');
  crown.tabIndex = 0;
  crown.title = 'Dev panel';
  crown.setAttribute('aria-label', 'Open the dev panel');
  crown.classList.add('admin-crown-button');
  crown.addEventListener('click', () => void openDevPanel());
  crown.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); void openDevPanel(); } });
}

async function openDevPanel() {
  if (document.querySelector('.dev-backdrop')) return;
  const backdrop = make('div', 'dev-backdrop');
  const panel = make('section', 'dev-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Dev panel');
  const head = make('div', 'dev-head');
  const mark = make('span', 'dev-mark');
  mark.append(icon(Crown, 20));
  const title = make('div', 'dev-title');
  title.append(make('h2', '', 'Dev panel'), make('small', '', 'Give players a role so they can help you run ICECORE.'));
  const close = make('button', 'notify-close dev-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.append(icon(X, 15));
  head.append(mark, title, close);

  // Quick ways to the places the team works in.
  const shortcuts = make('div', 'dev-shortcuts');
  const shortcut = (node: IconNode, label: string, text: string, go: () => void) => {
    const button = make('button', 'dev-shortcut');
    button.type = 'button';
    const badge = make('span', 'dev-shortcut-icon');
    badge.append(icon(node, 18));
    const words = make('span', 'dev-shortcut-words');
    words.append(make('b', '', label), make('small', '', text));
    button.append(badge, words);
    button.addEventListener('click', () => { shut(); go(); });
    return button;
  };
  shortcuts.append(
    shortcut(ShoppingBag, 'Shop items', 'Upload capes, hats and accessories', () => tools.openShop()),
    shortcut(Shield, 'Reports', 'Messages and posts players reported', () => tools.openCommunity()),
  );

  // Adding someone: their Minecraft name and a role.
  const add = make('form', 'dev-add');
  const name = make('input', 'text-input');
  name.placeholder = 'Minecraft name';
  name.maxLength = 16;
  name.setAttribute('aria-label', 'Minecraft name');
  const roles = make('div', 'dev-role-pick');
  let chosen: Member['role'] = 'creator';
  const roleButtons = (Object.keys(ROLE_TEXT) as Array<Member['role']>).map((role) => {
    const button = make('button', 'dev-role-option');
    button.type = 'button';
    button.append(icon(ROLE_TEXT[role].icon, 14), make('span', '', ROLE_TEXT[role].label));
    button.title = ROLE_TEXT[role].help;
    button.addEventListener('click', () => { chosen = role; draw(); });
    roles.append(button);
    return [role, button] as const;
  });
  const help = make('p', 'dev-role-help');
  const draw = () => {
    for (const [role, button] of roleButtons) button.setAttribute('aria-pressed', String(role === chosen));
    help.textContent = ROLE_TEXT[chosen].help;
  };
  draw();
  const submit = make('button', 'primary-small dev-add-button');
  submit.type = 'submit';
  submit.append(icon(UserPlus, 15), make('span', '', 'Give role'));
  const addRow = make('div', 'dev-add-row');
  addRow.append(name, roles, submit);
  add.append(addRow, help);

  const listTitle = make('div', 'dev-section', 'Team');
  const list = make('div', 'dev-list');
  list.append(make('p', 'dev-empty', 'Loading…'));
  panel.append(head, shortcuts, make('div', 'dev-section', 'Give someone a role'), add, listTitle, list);
  backdrop.append(panel);
  document.body.append(backdrop);
  requestAnimationFrame(() => backdrop.classList.add('open'));

  const render = (members: Member[]) => {
    listTitle.textContent = `Team · ${members.length}`;
    list.replaceChildren(...members.map((member) => {
      const row = make('div', 'dev-member');
      const who = make('div', 'dev-member-who');
      who.append(faceOf(member.uuid, member.name));
      const words = make('div');
      words.append(make('b', '', member.name), make('small', '', `Since ${new Date(member.created).toLocaleDateString()}`));
      who.append(words);
      const pick = make('div', 'dev-role-pick small');
      for (const role of Object.keys(ROLE_TEXT) as Array<Member['role']>) {
        const button = make('button', 'dev-role-option');
        button.type = 'button';
        button.append(icon(ROLE_TEXT[role].icon, 13), make('span', '', ROLE_TEXT[role].label));
        button.title = ROLE_TEXT[role].help;
        button.setAttribute('aria-pressed', String(role === member.role));
        button.addEventListener('click', () => { if (role !== member.role) void change({ uuid: member.uuid, role }, `${member.name} is now a ${ROLE_TEXT[role].label}.`); });
        pick.append(button);
      }
      const remove = make('button', 'dev-remove');
      remove.type = 'button';
      remove.title = `Take ${member.name}'s role away`;
      remove.setAttribute('aria-label', remove.title);
      remove.append(icon(Trash2, 15));
      remove.addEventListener('click', () => void change({ uuid: member.uuid, role: null }, `${member.name} is no longer in the team.`));
      row.append(who, pick, remove);
      return row;
    }));
    if (!members.length) list.append(make('p', 'dev-empty', 'Nobody has a role yet. Give one above.'));
  };
  const change = async (body: Record<string, unknown>, done: string) => {
    try {
      const answer = await request<{ staff: Member[] }>('POST', '/v1/admin/staff', body);
      render(answer.staff);
      tools.toast(done);
      return true;
    } catch (error) {
      tools.toast(tools.errorText(error));
      return false;
    }
  };
  add.addEventListener('submit', async (event) => {
    event.preventDefault();
    const value = name.value.trim();
    if (!value || submit.disabled) return;
    submit.disabled = true;
    if (await change({ name: value, role: chosen }, `${value} is now a ${ROLE_TEXT[chosen].label}.`)) name.value = '';
    submit.disabled = false;
  });

  const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') shut(); };
  const shut = () => {
    document.removeEventListener('keydown', escape);
    backdrop.classList.remove('open');
    setTimeout(() => backdrop.remove(), 220);
  };
  close.addEventListener('click', shut);
  backdrop.addEventListener('mousedown', (event) => { if (event.target === backdrop) shut(); });
  document.addEventListener('keydown', escape);
  name.focus();

  try {
    render((await request<{ staff: Member[] }>('GET', '/v1/admin/staff')).staff);
  } catch (error) {
    const text = tools.errorText(error);
    list.replaceChildren(make('p', 'dev-empty', /not found/i.test(text) ? 'Roles are not online yet: the server needs its update first.' : text));
  }
}
