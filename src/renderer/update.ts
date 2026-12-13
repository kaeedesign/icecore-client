import { friendlyError } from '../shared/errors';
import type { UpdateState } from '../shared/types';

const gate = () => document.getElementById('updateGate')!;
const part = (name: string) => gate().querySelector<HTMLElement>(`[data-update="${name}"]`)!;

function show(state: UpdateState) {
  const open = state.status !== 'none';
  gate().classList.toggle('open', open);
  document.querySelector('.app')?.toggleAttribute('inert', open);
  if (state.status === 'none') return;
  const downloading = state.status === 'downloading';
  const button = part('install') as HTMLButtonElement;
  part('version').textContent = `Version ${state.version}`;
  part('notes').textContent = state.notes || 'Fixes and improvements.';
  button.disabled = downloading;
  button.textContent = state.status === 'downloading' ? (state.percent >= 100 ? 'Installing…' : `Downloading ${state.percent}%`) : 'Update now';
  part('bar').hidden = !downloading;
  part('fill').style.width = state.status === 'downloading' ? `${state.percent}%` : '0';
  if (!downloading && document.activeElement !== button) button.focus();
}

export function startUpdateGate() {
  part('install').addEventListener('click', () => {
    part('error').textContent = '';
    window.launcher.installUpdate().catch((error: unknown) => { part('error').textContent = friendlyError(error); });
  });
  window.launcher.onUpdateState(show);
  void window.launcher.getUpdateState().then(show);
}
