// Settings in tabs (General, Island, Sounds, Clips, Look, Storage, Advanced, Experimental Features, About), so only a few things show at once, and quick
// memory buttons next to the slider.

const TAB_KEY = 'settingsTab';

export function startSettingsUi() {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-settings-tab]')];
  const show = (name: string) => {
    if (!tabs.some((tab) => tab.dataset.settingsTab === name)) name = 'general';
    for (const tab of tabs) tab.setAttribute('aria-selected', String(tab.dataset.settingsTab === name));
    for (const group of document.querySelectorAll<HTMLElement>('[data-settings-group]')) {
      const shown = group.dataset.settingsGroup === name;
      group.classList.toggle('settings-hidden', !shown);
      if (shown) { group.classList.remove('settings-enter'); void group.offsetWidth; group.classList.add('settings-enter'); }
    }
    localStorage.setItem(TAB_KEY, name);
  };
  for (const tab of tabs) tab.addEventListener('click', () => show(tab.dataset.settingsTab ?? 'general'));
  document.getElementById('settingsTabs')?.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const at = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
    const next = tabs[(at + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    next.focus();
    show(next.dataset.settingsTab ?? 'general');
  });
  show(localStorage.getItem(TAB_KEY) ?? 'general');

  // Memory: one click on a common size; the slider still allows any amount.
  const range = document.getElementById('memoryRange') as HTMLInputElement | null;
  const presets = [...document.querySelectorAll<HTMLButtonElement>('#memoryPresets [data-memory]')];
  if (!range) return;
  const mark = () => { for (const preset of presets) preset.setAttribute('aria-pressed', String(Number(preset.dataset.memory) === Number(range.value))); };
  for (const preset of presets) {
    preset.addEventListener('click', () => {
      range.value = preset.dataset.memory ?? range.value;
      range.dispatchEvent(new Event('input', { bubbles: true }));
      range.dispatchEvent(new Event('change', { bubbles: true }));
      mark();
    });
  }
  range.addEventListener('input', mark);
  // The saved amount is put in after start; look again a moment later.
  setTimeout(mark, 1500);
  mark();
}
