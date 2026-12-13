import { Braces, ChevronDown, ChevronRight, ChevronUp, File, FileArchive, FileText, Folder, FolderOpen, FolderPlus, FilePlus, Globe, House, Image as ImageIcon, Package, Pencil, RefreshCw, Save, Search, Trash2, Upload, X, createElement, type IconNode } from 'lucide';
import { askConfirm } from './dialog';
import type { InstanceFile, InstancePlace } from '../shared/types';

type Tools = { toast(message: string): void; errorText(error: unknown): string };
type Column = 'name' | 'size' | 'created' | 'modified';

let place: InstancePlace | undefined;
let path = '';
let files: InstanceFile[] = [];
let picked = new Set<string>();
let column: Column = 'name';
let descending = false;
let search = '';
let host: HTMLElement | undefined;
let tools: Tools = { toast: () => undefined, errorText: String };
let request = 0;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  element.className = className;
  if (text) element.textContent = text;
  return element;
}

const icon = (node: IconNode, size = 16) => createElement(node, { class: 'ui-icon', width: size, height: size, strokeWidth: 1.8, 'aria-hidden': 'true', focusable: 'false' });

function button(node: IconNode, label: string, action: () => unknown, withText = false, className = '') {
  const element = el('button', `files-button ${className}`);
  element.type = 'button';
  element.append(icon(node));
  if (withText) element.append(label);
  else {
    element.title = label;
    element.setAttribute('aria-label', label);
  }
  element.addEventListener('click', (event) => {
    event.stopPropagation();
    void action();
  });
  return element;
}

const within = (name: string) => (path ? `${path}/${name}` : name);
const endingOf = (name: string) => (name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '');

function iconFor(file: InstanceFile): IconNode {
  if (file.folder) return file.name === 'mods' ? Package : file.name === 'saves' || path === 'saves' ? Globe : Folder;
  const ending = endingOf(file.name);
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ending)) return ImageIcon;
  if (['json', 'json5', 'toml', 'yml', 'yaml', 'mcmeta', 'xml'].includes(ending)) return Braces;
  if (['txt', 'log', 'cfg', 'conf', 'properties', 'ini', 'md', 'js', 'zs'].includes(ending)) return FileText;
  if (['jar', 'zip', 'gz', 'mrpack'].includes(ending)) return FileArchive;
  return File;
}

function sizeText(file: InstanceFile) {
  if (file.folder) return `${file.size} ${file.size === 1 ? 'item' : 'items'}`;
  if (file.size < 1024) return `${file.size} ${file.size === 1 ? 'byte' : 'bytes'}`;
  if (file.size < 1024 * 1024) return `${(file.size / 1024).toFixed(1)} KB`;
  if (file.size < 1024 ** 3) return `${(file.size / 1024 ** 2).toFixed(1)} MB`;
  return `${(file.size / 1024 ** 3).toFixed(2)} GB`;
}

const timeText = (time: number) => (time ? new Date(time).toLocaleString([], { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

async function attempt(action: () => Promise<unknown>, done?: string) {
  try {
    await action();
    if (done) tools.toast(done);
  } catch (error) {
    tools.toast(tools.errorText(error));
  }
}

/** Shows the files of an instance. The same folder stays open when it is the same instance. */
export function showFiles(root: HTMLElement, nextPlace: InstancePlace, nextTools: Tools) {
  if (place?.instanceId !== nextPlace.instanceId) path = '';
  place = nextPlace;
  tools = nextTools;
  host = root;
  search = '';
  files = [];
  picked.clear();
  root.replaceChildren(el('div', 'files-empty', 'Loading…'));
  return open(path);
}

/** Files dropped on the launcher are copied into the open folder. */
export async function dropFiles(dropped: File[] | globalThis.File[]) {
  const target = place;
  const folder = path;
  if (!target) return;
  await attempt(() => window.launcher.addInstanceFiles(target, folder, dropped as globalThis.File[]), 'Files added.');
  if (place === target && path === folder) await open(path);
}

async function open(nextPath: string) {
  const current = ++request;
  const target = place;
  if (!target) return;
  try {
    const list = await window.launcher.listInstanceFiles(target, nextPath);
    if (current !== request) return;
    if (nextPath !== path) search = '';
    path = nextPath;
    files = list;
    picked = new Set([...picked].filter((name) => list.some((file) => file.name === name)));
    render();
  } catch (error) {
    if (current !== request) return;
    tools.toast(tools.errorText(error));
    // The folder is gone.
    if (nextPath) await open('');
    else host?.replaceChildren(el('div', 'files-empty', 'The files cannot be shown.'));
  }
}

function go(nextPath: string) {
  picked.clear();
  return open(nextPath);
}

function shown() {
  const query = search.trim().toLocaleLowerCase();
  const order = descending ? -1 : 1;
  return files.filter((file) => file.name.toLocaleLowerCase().includes(query)).sort((a, b) => {
    if (a.folder !== b.folder) return a.folder ? -1 : 1;
    const by = column === 'name' ? 0 : a[column] - b[column];
    return order * (by || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  });
}

function render() {
  if (!host) return;
  const bar = el('div', 'files-bar');
  const crumbs = el('nav', 'files-crumbs');
  crumbs.setAttribute('aria-label', 'Folder');
  crumbs.append(button(House, 'Instance folder', () => go('')));
  const parts = path.split('/').filter(Boolean);
  parts.forEach((part, index) => {
    const crumb = el('button', 'files-crumb', part);
    crumb.type = 'button';
    crumb.addEventListener('click', () => void go(parts.slice(0, index + 1).join('/')));
    crumbs.append(icon(ChevronRight, 14), crumb);
  });
  const searchBox = el('label', 'files-search');
  const input = el('input');
  input.type = 'search';
  input.placeholder = 'Search files';
  input.setAttribute('aria-label', 'Search files');
  input.value = search;
  input.addEventListener('input', () => {
    search = input.value;
    renderTable();
  });
  searchBox.append(icon(Search, 15), input);
  const upload = el('input');
  upload.type = 'file';
  upload.multiple = true;
  upload.hidden = true;
  upload.addEventListener('change', () => {
    const chosen = Array.from(upload.files ?? []);
    if (chosen.length) void dropFiles(chosen);
  });
  bar.append(crumbs, searchBox,
    button(FilePlus, 'New file', () => create(false)),
    button(FolderPlus, 'New folder', () => create(true)),
    button(Upload, 'Add files', () => upload.click()),
    button(FolderOpen, 'Open in Windows', () => attempt(() => window.launcher.openInstanceFolder(place!, path))),
    button(RefreshCw, 'Refresh', () => open(path)), upload);
  const table = el('div', 'files-table');
  host.replaceChildren(bar, table);
  renderTable();
}

function renderTable() {
  const table = host?.querySelector('.files-table');
  if (!table) return;
  const list = shown();
  const head = el('div', 'files-row files-head');
  const all = el('input', 'files-check');
  all.type = 'checkbox';
  all.setAttribute('aria-label', 'Select all');
  all.checked = list.length > 0 && list.every((file) => picked.has(file.name));
  all.indeterminate = !all.checked && list.some((file) => picked.has(file.name));
  all.addEventListener('change', () => {
    for (const file of list) {
      if (all.checked) picked.add(file.name);
      else picked.delete(file.name);
    }
    renderTable();
  });
  head.append(all);
  for (const [key, label] of [['name', 'Name'], ['size', 'Size'], ['created', 'Created'], ['modified', 'Modified']] as const) {
    const sort = el('button', `files-sort ${key}`, label);
    sort.type = 'button';
    if (column === key) sort.append(icon(descending ? ChevronDown : ChevronUp, 14));
    sort.addEventListener('click', () => {
      descending = column === key ? !descending : key !== 'name';
      column = key;
      renderTable();
    });
    head.append(sort);
  }
  const bulk = el('div', 'files-tools');
  const chosen = list.filter((file) => picked.has(file.name));
  if (chosen.length) bulk.append(button(Trash2, `Delete ${chosen.length} selected`, () => remove(chosen.map((file) => file.name)), false, 'danger'));
  head.append(bulk);

  const rows = list.map((file) => {
    const row = el('div', `files-row${picked.has(file.name) ? ' picked' : ''}`);
    row.tabIndex = 0;
    const check = el('input', 'files-check');
    check.type = 'checkbox';
    check.checked = picked.has(file.name);
    check.setAttribute('aria-label', `Select ${file.name}`);
    check.addEventListener('click', (event) => event.stopPropagation());
    check.addEventListener('change', () => {
      if (check.checked) picked.add(file.name);
      else picked.delete(file.name);
      renderTable();
    });
    const name = el('span', 'files-name');
    name.append(icon(iconFor(file), 18), el('span', '', file.name));
    const actions = el('div', 'files-tools');
    actions.append(
      button(Pencil, `Rename ${file.name}`, () => rename(file)),
      button(Trash2, `Delete ${file.name}`, () => remove([file.name]), false, 'danger'));
    row.append(check, name, el('span', 'files-fact', sizeText(file)), el('span', 'files-fact created', timeText(file.created)), el('span', 'files-fact', timeText(file.modified)), actions);
    const enter = () => (file.folder ? go(within(file.name)) : edit(file));
    row.addEventListener('click', () => void enter());
    row.addEventListener('keydown', (event) => {
      if (event.target === row && event.key === 'Enter') void enter();
    });
    return row;
  });
  table.replaceChildren(head, ...rows);
  if (!rows.length) table.append(el('div', 'files-empty', search ? 'Nothing found.' : 'This folder is empty.'));
}

async function create(folder: boolean) {
  const target = place!;
  const inside = path;
  const name = await askName(folder ? 'New folder' : 'New file', folder ? 'New folder' : 'new.txt');
  if (!name) return;
  await attempt(() => window.launcher.createInstanceFile(target, inside, name, folder));
  await open(path);
}

async function rename(file: InstanceFile) {
  const target = place!;
  const full = within(file.name);
  const name = await askName('Rename', file.name);
  if (!name || name === file.name) return;
  await attempt(() => window.launcher.renameInstanceFile(target, full, name));
  await open(path);
}

async function remove(names: string[]) {
  const what = names.length === 1 ? names[0] : `${names.length} files and folders`;
  if (!await askConfirm(`Move ${what} to the recycle bin?`, 'Delete', true)) return;
  const target = place!;
  const full = names.map(within);
  await attempt(() => window.launcher.trashInstanceFiles(target, full), 'Moved to the recycle bin.');
  await open(path);
}

function dialog(className: string, title: string, onClose: () => void) {
  const back = el('div', 'files-backdrop');
  const panel = el('div', `files-dialog ${className}`);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', title);
  const focused = document.activeElement;
  back.append(panel);
  // Other keys of the launcher must not react behind the dialog.
  back.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') onClose();
  });
  document.body.append(back);
  return {
    panel,
    close: () => {
      back.remove();
      if (focused instanceof HTMLElement) focused.focus();
    },
  };
}

function askName(title: string, value: string) {
  return new Promise<string | undefined>((resolve) => {
    const finish = (result?: string) => {
      window_.close();
      resolve(result);
    };
    const window_ = dialog('small', title, () => finish());
    const form = el('form');
    const input = el('input', 'text-input');
    input.value = value;
    input.maxLength = 200;
    input.spellcheck = false;
    input.setAttribute('aria-label', 'Name');
    const actions = el('div', 'files-dialog-actions');
    const cancel = el('button', 'tiny-action', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', () => finish());
    const save = el('button', 'primary-small', 'Save');
    save.type = 'submit';
    actions.append(cancel, save);
    form.append(el('h3', '', title), input, actions);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      finish(input.value.trim() || undefined);
    });
    window_.panel.append(form);
    input.focus();
    const dot = value.lastIndexOf('.');
    input.setSelectionRange(0, dot > 0 ? dot : value.length);
  });
}

async function edit(file: InstanceFile) {
  const target = place!;
  const full = within(file.name);
  let content;
  try {
    content = await window.launcher.readInstanceFile(target, full);
  } catch (error) {
    tools.toast(tools.errorText(error));
    return;
  }
  if (content.kind === 'other') {
    tools.toast(content.reason);
    return;
  }
  const head = el('div', 'files-editor-head');
  const title = el('div', 'files-editor-title');
  title.append(icon(iconFor(file), 18), el('b', '', file.name), el('small', '', full === file.name ? '' : full));
  if (content.kind === 'image') {
    const view = dialog('image', file.name, () => view.close());
    const image = el('img');
    image.src = content.url;
    image.alt = file.name;
    head.append(title, button(X, 'Close', () => view.close()));
    view.panel.append(head, image);
    head.querySelector('button')?.focus();
    return;
  }

  // A text field only knows \n, so the line ends of the file are put back on saving.
  const lineEnd = content.text.includes('\r\n') ? '\r\n' : '\n';
  const simple = (text: string) => text.replace(/\r\n?/g, '\n');
  let saved = simple(content.text);
  let modified = content.modified;
  let saving = false;
  const area = el('textarea', 'files-text');
  area.value = saved;
  area.spellcheck = false;
  area.wrap = 'off';
  area.setAttribute('aria-label', `Text of ${file.name}`);
  const numbers = el('pre', 'files-numbers');
  const status = el('span', 'files-status');
  const isDirty = () => area.value !== saved;
  let lines = 0;
  const update = () => {
    const count = area.value.split('\n').length;
    if (count !== lines) {
      lines = count;
      numbers.textContent = Array.from({ length: count }, (_, index) => index + 1).join('\n');
    }
    status.textContent = isDirty() ? 'Not saved' : 'Saved';
    status.classList.toggle('dirty', isDirty());
    saveButton.disabled = saving || !isDirty();
  };
  const save = async () => {
    if (saving || !isDirty()) return;
    const text = area.value;
    saving = true;
    if (endingOf(file.name) === 'json') {
      try {
        JSON.parse(text.replace(/^﻿/, ''));
      } catch {
        if (!await askConfirm('This JSON has a mistake, so the game may not read it. Save anyway?', 'Save anyway', true)) {
          saving = false;
          return;
        }
      }
    }
    update();
    try {
      const output = lineEnd === '\n' ? text : text.replace(/\n/g, lineEnd);
      let result = await window.launcher.writeInstanceFile(target, full, output, modified);
      if (result.changed) {
        if (!await askConfirm('This file was changed by something else, maybe the game. Replace it with your text?', 'Replace', true)) return;
        result = await window.launcher.writeInstanceFile(target, full, output, modified, true);
      }
      if (!result.changed) {
        modified = result.modified;
        saved = text;
      }
    } catch (error) {
      tools.toast(tools.errorText(error));
    } finally {
      saving = false;
      update();
    }
  };
  const close = async () => {
    if (saving || (isDirty() && !await askConfirm('Close without saving your changes?', 'Close', true))) return;
    view.close();
    if (place === target) void open(path);
  };
  const view = dialog('editor', file.name, () => void close());
  const saveButton = el('button', 'primary-small files-save');
  saveButton.type = 'button';
  saveButton.append(icon(Save, 15), 'Save');
  saveButton.addEventListener('click', () => void save());
  area.addEventListener('input', update);
  area.addEventListener('scroll', () => { numbers.style.transform = `translateY(${-area.scrollTop}px)`; });
  area.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      // This keeps Ctrl+Z working.
      document.execCommand('insertText', false, '  ');
    }
  });
  view.panel.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void save();
    }
  });
  head.append(title, status, saveButton, button(X, 'Close', close));
  const body = el('div', 'files-editor-body');
  const gutter = el('div', 'files-gutter');
  gutter.append(numbers);
  body.append(gutter, area);
  view.panel.append(head, body);
  update();
  area.focus();
  area.setSelectionRange(0, 0);
  area.scrollTop = 0;
}
