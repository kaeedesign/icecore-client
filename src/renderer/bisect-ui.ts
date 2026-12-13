// The broken mod search, above the mod list (see src/main/bisect.ts).
import type { BisectRound, BisectStatus } from '../shared/types';
import { askChoice, askConfirm } from './dialog';
import { el, errorText, type Place } from './extras';
import { announceAchievements } from './profile';

type Tools = { toast(message: string): void; reload(): Promise<void>; play(place: Place): Promise<void>; stillShowing(): boolean };

const name = (jar: string) => jar.replace(/\.jar$/i, '');

export async function showBisect(content: HTMLElement, place: Place, modCount: number, tools: Tools) {
  let status: BisectStatus;
  try {
    status = await window.launcher.bisectStatus(place);
  } catch {
    return;
  }
  if (!content.isConnected || !tools.stillShowing()) return;
  const box = el('section', 'bisect');
  const text = el('div', 'bisect-text');
  const actions = el('div', 'bisect-actions');
  const button = (label: string, main: boolean, action: () => Promise<void>) => {
    const node = el('button', main ? 'primary-small' : 'tiny-action', label);
    node.type = 'button';
    node.addEventListener('click', async () => {
      node.disabled = true;
      try {
        await action();
      } catch (error) {
        tools.toast(errorText(error));
      } finally {
        node.disabled = false;
      }
    });
    actions.append(node);
  };
  if (!status.active) {
    if (modCount < 2) return;
    box.classList.add('idle');
    text.append(el('strong', '', 'Find the broken mod'), el('small', '', `The game breaks and nobody knows why? The launcher switches off half of your mods each round until one is left: about ${Math.ceil(Math.log2(modCount))} game starts. Nothing is deleted.`));
    button('Start the search', false, async () => {
      if (!await askConfirm('Start the search? Each round half of the suspects is switched off. Start the game, do what made it break, close it and say what happened. Stop any time to get every mod back.', 'Start')) return;
      await window.launcher.startBisect(place);
      tools.toast('Round 1 is ready. Press Play and try to make it break.');
      await tools.reload();
    });
  } else if (status.result) {
    const found = status.result.map(name);
    text.append(el('strong', '', status.result.length === 1 ? `Found it: ${found[0]}` : `It is one of these: ${found.join(', ')}`), el('small', '', 'Every mod is back as it was. Switch the culprit off, or update it to a newer version.'));
    button(status.result.length === 1 ? 'Switch it off' : 'Switch them off', true, async () => {
      await window.launcher.stopBisect(place, status.active && status.result ? status.result : []);
      tools.toast(`${found.join(', ')} switched off.`);
      await tools.reload();
    });
    button('Keep everything on', false, async () => {
      await window.launcher.stopBisect(place, []);
      await tools.reload();
    });
  } else {
    box.classList.add('running');
    text.append(
      el('strong', '', `Finding the broken mod · round ${status.round}, about ${status.roundsLeft} left`),
      el('small', '', `${status.testing} of the ${status.suspects} suspects are on this round (${status.on} mods on in all). Press Play, try to make it break, then close the game.`),
    );
    button('Play this round', true, () => tools.play(place));
    button('It broke', false, () => answer(place, true, tools));
    button('It worked', false, () => answer(place, false, tools));
    button('Stop and put mods back', false, async () => {
      if (!await askConfirm('Stop the search and switch every mod back as it was?', 'Stop')) return;
      await window.launcher.stopBisect(place, []);
      await tools.reload();
    });
  }
  box.append(text, actions);
  content.prepend(box);
}

async function answer(place: Place, broken: boolean, tools: Pick<Tools, 'toast' | 'reload'>) {
  const next = await window.launcher.answerBisect(place, broken);
  if (next.active && next.result) void window.launcher.achievementEvent('bisectFound').then((fresh) => announceAchievements(fresh, tools.toast)).catch(() => undefined);
  if (next.active && next.result) tools.toast(next.result.length === 1 ? `Found it: ${name(next.result[0])}.` : `It is one of ${next.result.length} mods.`);
  else if (next.active) tools.toast(`Round ${next.round} is ready: ${next.testing} suspects on. Press Play again.`);
  await tools.reload();
}

/** After a test round closed: asks what happened. A crash makes "It broke" the suggested answer. */
export async function askBisectRound(round: BisectRound, tools: Pick<Tools, 'toast' | 'reload'>) {
  const crashed = round.code !== 0;
  const choice = await askChoice(crashed ? 'The game crashed. Was that the problem you are looking for?' : 'Did the problem happen this time?', 'The next round is set up from your answer.', [
    { label: 'Yes, it broke', value: 'broke', main: crashed },
    { label: 'No, it worked', value: 'ok', main: !crashed },
    { label: 'Ask me later', value: '' },
  ]);
  if (!choice) return;
  try {
    await answer({ version: round.version, loader: round.loader, instanceId: round.instanceId }, choice === 'broke', tools);
  } catch (error) {
    tools.toast(errorText(error));
  }
}
