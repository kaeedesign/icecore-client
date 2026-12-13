// Settings → Same settings everywhere.
import type { LauncherInstance, SharedGroup, SharedOptions } from '../shared/types';
import { el, errorText } from './extras';

const GROUPS: Array<[SharedGroup, string, string]> = [
  ['controls', 'Controls', 'Key binds, mouse sensitivity, toggle sprint and crouch'],
  ['sound', 'Sound', 'Volume of every sound type, subtitles'],
  ['view', 'View', 'FOV, brightness, GUI scale, view bobbing'],
  ['chat', 'Language and chat', 'Language, chat size and opacity, narrator'],
];

export async function renderSharedSettings(panel: HTMLElement, instances: LauncherInstance[], toast: (message: string) => void) {
  let options: SharedOptions;
  try {
    options = await window.launcher.getSharedOptions();
  } catch (error) {
    panel.replaceChildren(el('div', 'panel-title', 'Same settings everywhere'), el('p', 'panel-description', errorText(error)));
    return;
  }
  const toggle = el('label', 'skin-username-toggle');
  const on = document.createElement('input');
  on.type = 'checkbox';
  on.checked = options.enabled;
  toggle.append(on, el('span', '', 'Keep these settings the same in every instance'));
  on.addEventListener('change', async () => {
    try {
      options = await window.launcher.setSharedOptions({ enabled: on.checked });
      toast(on.checked ? 'Your settings now follow you into every instance.' : 'Each instance keeps its own settings again.');
    } catch (error) {
      on.checked = !on.checked;
      toast(errorText(error));
    }
  });
  const groups = el('div', 'shared-groups');
  for (const [id, name, detail] of GROUPS) {
    const row = el('label', 'shared-group');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = options.groups.includes(id);
    check.addEventListener('change', async () => {
      const chosen = GROUPS.map(([group]) => group).filter((group) => (group === id ? check.checked : options.groups.includes(group)));
      try {
        options = await window.launcher.setSharedOptions({ groups: chosen });
      } catch (error) {
        check.checked = !check.checked;
        toast(errorText(error));
      }
    });
    const text = el('div');
    text.append(el('b', '', name), el('small', '', detail));
    row.append(check, text);
    groups.append(row);
  }
  const copy = el('div', 'shared-row');
  const picker = document.createElement('select');
  picker.className = 'text-input';
  picker.setAttribute('aria-label', 'Instance to copy settings from');
  for (const instance of instances) picker.append(new Option(`${instance.name} (${instance.version})`, instance.id, instance.selected, instance.selected));
  const button = el('button', 'tiny-action', 'Copy to all instances now');
  button.type = 'button';
  button.disabled = !instances.length;
  button.addEventListener('click', async () => {
    const instance = instances.find((entry) => entry.id === picker.value);
    if (!instance) return;
    button.disabled = true;
    try {
      const result = await window.launcher.copySharedOptions({ version: instance.version, loader: instance.loader, instanceId: instance.id });
      on.checked = true;
      toast(`Copied ${result.settings} settings from ${instance.name} into ${result.instances} instance${result.instances === 1 ? '' : 's'}.`);
    } catch (error) {
      toast(errorText(error));
    } finally {
      button.disabled = false;
    }
  });
  copy.append(el('span', 'setting-help', 'Take them from'), picker, button);
  panel.replaceChildren(
    el('div', 'panel-title', 'Same settings everywhere'),
    el('p', 'panel-description', 'Set your controls once. When you change them in any instance, every other instance gets them too the next time it starts. Worlds, mods and video quality stay per instance.'),
    toggle,
    groups,
    copy,
    el('p', 'shared-note', 'Versions older than 1.13 store keys differently, so they share settings only with each other.'),
  );
}
