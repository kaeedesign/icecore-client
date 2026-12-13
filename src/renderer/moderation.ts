/** Moderation in Community: anyone reports a player; the team warns, mutes and bans with a reason and a time. */
import { friendlyError } from '../shared/errors';
import { playerStage } from './skin-stage';

let notify = (_text: string) => {};
/** Community passes its status line, where the sheets report what happened. */
export function speakThrough(say: (text: string) => void) { notify = say; }

type Action = 'warn' | 'mute' | 'unmute' | 'ban' | 'unban' | 'note';
type LogEntry = { action: Action; reason: string; until: number; created: number; actor?: string | null; target?: string; uuid?: string };
export type PlayerFile = {
  uuid: string; name: string; role: string | null;
  banned: boolean; bannedUntil: number | null; banReason: string | null; mutedUntil: number | null; muteReason: string | null;
  actions: LogEntry[];
  reports: Array<{ id: number; reason: string; details: string; created: number; resolved: number; reporter: string | null }>;
  counts: { messages: number; posts: number; comments: number } | null;
  recent: Array<{ id: number; channel: string; body: string; created: number }>;
};
export type Notice = { id: number; action: string; reason: string; until: number; created: number };

const request = <T>(method: 'GET' | 'POST', path: string, body?: unknown) => window.launcher.communityRequest(method, path, body) as Promise<T>;

export const REPORT_REASONS: Array<[string, string]> = [
  ['spam', 'Spam or flooding'], ['harassment', 'Harassment or bullying'], ['hate', 'Hate speech'], ['cheating', 'Cheating'],
  ['scam', 'Scam or phishing'], ['inappropriate', 'Inappropriate content'], ['impersonation', 'Pretending to be someone'], ['other', 'Something else'],
];
const REASON_PRESETS = ['Spam', 'Harassment', 'Hate speech', 'Cheating', 'Scam', 'Inappropriate content', 'Impersonation', 'Advertising'];
const MINUTE = 1, HOUR = 60, DAY = 1440;
const DURATIONS: Record<'mute' | 'ban', Array<[string, number]>> = {
  mute: [['10 min', 10 * MINUTE], ['1 hour', HOUR], ['6 hours', 6 * HOUR], ['1 day', DAY], ['7 days', 7 * DAY], ['30 days', 30 * DAY], ['Forever', 0]],
  ban: [['1 hour', HOUR], ['1 day', DAY], ['3 days', 3 * DAY], ['7 days', 7 * DAY], ['30 days', 30 * DAY], ['Forever', 0]],
};
const LABELS: Record<Action, string> = { warn: 'Warned', mute: 'Muted', unmute: 'Unmuted', ban: 'Banned', unban: 'Unbanned', note: 'Note' };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}
function button(label: string, className: string, action: () => unknown) {
  const element = el('button', className, label);
  element.type = 'button';
  element.addEventListener('click', () => { void action(); });
  return element;
}

export function untilText(until: number | null | undefined) {
  if (!until) return 'for good';
  const minutes = Math.max(1, Math.round((until - Date.now()) / 60_000));
  if (until - Date.now() > 5 * 365 * 86_400_000) return 'for good';
  if (minutes >= 2 * DAY) return `for ${Math.round(minutes / DAY)} more days`;
  if (minutes >= 2 * HOUR) return `for ${Math.round(minutes / HOUR)} more hours`;
  return `for ${minutes} more minutes`;
}
const when = (time: number) => new Date(time).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** A sheet in the look of the launcher's questions. Resolves when it closes. */
function sheet(title: string, className: string) {
  const dialog = el('dialog', `ask ask-wide mod-sheet ${className}`);
  dialog.append(el('p', '', title));
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  return dialog;
}

function chips(options: Array<[string, string]>, chosen: string, pick: (value: string) => void) {
  const row = el('div', 'mod-chips');
  const paint = (value: string) => { for (const chip of row.children) chip.toggleAttribute('aria-pressed', (chip as HTMLElement).dataset.value === value); };
  for (const [value, label] of options) {
    const chip = button(label, 'mod-chip', () => { paint(value); pick(value); });
    chip.dataset.value = value;
    row.append(chip);
  }
  paint(chosen);
  return row;
}

/** Anyone reports a player, with a reason the team can sort by. */
export function reportPlayer(uuid: string, name: string) {
  const dialog = sheet(`Report ${name}`, 'mod-report');
  let reason = '';
  const details = el('textarea', 'mod-details');
  details.placeholder = 'What happened? (optional)';
  details.maxLength = 500;
  details.rows = 3;
  const send = button('Send report', 'ask-yes danger', async () => {
    if (!reason) return;
    send.disabled = true;
    try {
      await request('POST', '/v1/players/report', { uuid, reason, details: details.value });
      dialog.close();
      notify(`Thank you. ${name} was reported to the team.`);
    } catch (error) {
      send.disabled = false;
      notify(friendlyError(error));
    }
  });
  send.disabled = true;
  const actions = el('div');
  actions.append(button('Cancel', 'ask-cancel', () => dialog.close()), send);
  dialog.append(el('small', 'ask-note', 'Only the team sees reports. False reports can get you muted.'),
    chips(REPORT_REASONS, '', (value) => { reason = value; send.disabled = false; }), details, actions);
  dialog.showModal();
}

/** The team's sheet for one player: their state, history and reports, and what to do now. */
export async function moderatePlayer(uuid: string, name: string, administrator: boolean, done?: () => void) {
  const dialog = sheet(`Moderate ${name}`, 'mod-panel');
  const body = el('div', 'mod-body');
  body.append(el('small', 'ask-note', 'Loading…'));
  const close = el('div');
  close.append(button('Close', 'ask-cancel', () => dialog.close()));
  dialog.append(body, close);
  dialog.showModal();
  let file: PlayerFile;
  try {
    file = (await request<{ player: PlayerFile }>('GET', `/v1/admin/player?q=${uuid}`)).player;
  } catch (error) {
    body.replaceChildren(el('small', 'ask-note', friendlyError(error)));
    return;
  }
  // Their skin on the left, like in the Skins tab: it walks slowly and turns when dragged.
  const stage = playerStage(uuid, name);
  const side = el('div', 'mod-side');
  const main = el('div', 'mod-main');
  const paint = () => {
    body.replaceChildren(side, main);
    side.replaceChildren(stage);
    main.replaceChildren();
    const state = el('div', 'mod-state');
    if (file.role) state.append(el('span', 'mod-badge team', file.role));
    if (file.banned) state.append(el('span', 'mod-badge bad', `Banned ${untilText(file.bannedUntil)}${file.banReason ? ` · ${file.banReason}` : ''}`));
    if (file.mutedUntil) state.append(el('span', 'mod-badge warn', `Muted ${untilText(file.mutedUntil)}${file.muteReason ? ` · ${file.muteReason}` : ''}`));
    if (!file.banned && !file.mutedUntil) state.append(el('span', 'mod-badge good', 'In good standing'));
    if (file.counts) state.append(el('span', 'mod-badge', `${file.counts.messages} messages · ${file.counts.posts} discussions · ${file.counts.comments} comments`));
    side.append(el('b', 'mod-name', file.name), state);

    // What to do.
    let action: Action = 'warn';
    let minutes = 60;
    let reason = '';
    const form = el('div', 'mod-form');
    const choices: Array<[string, string]> = [['warn', 'Warn'], ['mute', 'Mute'], ['ban', 'Ban'], ['note', 'Team note']];
    if (file.mutedUntil) choices.push(['unmute', 'Unmute']);
    if (file.banned) choices.push(['unban', 'Unban']);
    const durationRow = el('div', 'mod-row');
    const reasonInput = el('input', 'mod-reason');
    reasonInput.placeholder = 'Reason (the player sees it)';
    reasonInput.maxLength = 300;
    const purge = el('label', 'mod-purge');
    const purgeBox = el('input');
    purgeBox.type = 'checkbox';
    purge.append(purgeBox, el('span', '', 'Also delete their messages, discussions and comments from the last 24 hours'));
    const apply = button('Warn', 'ask-yes danger', async () => {
      reason = reasonInput.value.trim();
      apply.disabled = true;
      try {
        const answer = await request<{ player: PlayerFile }>('POST', '/v1/admin/punish', { uuid, action, minutes, reason, purgeHours: purgeBox.checked ? 24 : 0 });
        file = answer.player;
        notify(`${LABELS[action]} ${name}.`);
        done?.();
        paint();
      } catch (error) {
        apply.disabled = false;
        notify(friendlyError(error));
      }
    });
    const reasonRow = el('div', 'mod-row');
    const presets = el('div', 'mod-chips small');
    for (const preset of REASON_PRESETS) presets.append(button(preset, 'mod-chip', () => { reasonInput.value = preset; reasonInput.focus(); }));
    reasonRow.append(el('span', 'mod-label', 'Reason'), reasonInput, presets);
    const setAction = (value: string) => {
      action = value as Action;
      durationRow.replaceChildren();
      if (action === 'mute' || action === 'ban') {
        const list = DURATIONS[action].filter(([, value]) => value || administrator || action === 'mute');
        if (!list.some(([, value]) => value === minutes)) minutes = list[1]?.[1] ?? list[0][1];
        durationRow.append(el('span', 'mod-label', 'For how long'), chips(list.map(([label, value]) => [String(value), label]), String(minutes), (value) => { minutes = Number(value); }));
        if (!administrator && action === 'ban') durationRow.append(el('small', 'ask-note', 'Moderators can ban for up to 30 days.'));
      }
      reasonRow.hidden = action === 'unmute' || action === 'unban';
      purge.hidden = action !== 'mute' && action !== 'ban';
      apply.textContent = { warn: 'Warn', mute: 'Mute', ban: 'Ban', note: 'Save note', unmute: 'Unmute', unban: 'Unban' }[action];
      apply.className = action === 'unmute' || action === 'unban' || action === 'note' ? 'ask-yes' : 'ask-yes danger';
    };
    const top = el('div', 'mod-row');
    top.append(el('span', 'mod-label', 'Action'), chips(choices, 'warn', setAction));
    form.append(top, durationRow, reasonRow, purge);
    const go = el('div', 'mod-apply');
    go.append(apply);
    form.append(go);
    setAction('warn');
    main.append(form);

    // What happened before.
    const history = el('div', 'mod-history');
    if (file.reports.length) {
      history.append(el('h4', '', `Reports (${file.reports.filter((r) => !r.resolved).length} open)`));
      for (const report of file.reports.slice(0, 12)) {
        const row = el('div', `mod-line${report.resolved ? ' done' : ''}`);
        row.append(el('b', '', REPORT_REASONS.find(([key]) => key === report.reason)?.[1] ?? report.reason), el('span', '', `${report.reporter ?? 'Someone'} · ${when(report.created)}`));
        if (report.details) row.append(el('q', '', report.details));
        history.append(row);
      }
    }
    if (file.actions.length) {
      history.append(el('h4', '', 'History'));
      for (const entry of file.actions.slice(0, 20)) {
        const row = el('div', `mod-line act-${entry.action}`);
        const time = entry.action === 'mute' || entry.action === 'ban' ? ` ${entry.until ? `until ${when(entry.until)}` : 'for good'}` : '';
        row.append(el('b', '', `${LABELS[entry.action] ?? entry.action}${time}`), el('span', '', `${entry.actor ?? 'Team'} · ${when(entry.created)}`));
        if (entry.reason) row.append(el('q', '', entry.reason));
        history.append(row);
      }
    }
    if (file.recent.length) {
      history.append(el('h4', '', 'Latest messages'));
      for (const message of file.recent.slice(0, 8)) {
        const row = el('div', 'mod-line');
        row.append(el('span', '', `${message.channel === 'community' ? 'Everyone' : 'Group'} · ${when(message.created)}`), el('q', '', message.body || '(picture)'));
        history.append(row);
      }
    }
    if (history.childElementCount) main.append(history);
  };
  paint();
}

/** A player who was warned, muted or banned hears it once, with the reason. */
export function showNotice(notice: Notice | null | undefined) {
  if (!notice) return;
  const seen = Number(localStorage.getItem('modNoticeSeen') ?? 0);
  if (notice.id <= seen) return;
  localStorage.setItem('modNoticeSeen', String(notice.id));
  const title = notice.action === 'warn' ? 'You got a warning from the Community team'
    : notice.action === 'mute' ? `You are muted ${untilText(notice.until)}`
    : `You are banned from Community ${untilText(notice.until)}`;
  const dialog = sheet(title, 'mod-notice');
  if (notice.reason) dialog.append(el('small', 'ask-note', `Reason: ${notice.reason}`));
  dialog.append(el('small', 'ask-note', notice.action === 'warn' ? 'Please keep Community friendly. More problems can lead to a mute or a ban.'
    : notice.action === 'mute' ? 'You can still read, play and talk to the island, but not write in Community until it ends.'
    : 'You can still read and play, but not write, share or host worlds in Community.'));
  const actions = el('div');
  actions.append(button('OK', 'ask-yes', () => dialog.close()));
  dialog.append(actions);
  dialog.showModal();
}

/** The team's part of the Reports page: reported players, a player search and the latest actions. */
export async function moderationPanel(administrator: boolean, isOpen: () => boolean) {
  const panel = el('section', 'content-panel mod-panel-page');
  const search = el('div', 'mod-search');
  const input = el('input');
  input.placeholder = 'Find a player by name…';
  const results = el('div', 'mod-results');
  let timer = 0;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = window.setTimeout(async () => {
      const query = input.value.trim();
      if (query.length < 2) { results.replaceChildren(); return; }
      try {
        const { players } = await request<{ players: Array<{ uuid: string; name: string; banned: boolean; muted: boolean }> }>('GET', `/v1/admin/player?q=${encodeURIComponent(query)}`);
        results.replaceChildren(...players.map((player) => {
          const row = button(player.name, 'mod-result', () => moderatePlayer(player.uuid, player.name, administrator, refresh));
          if (player.banned) row.append(el('span', 'mod-badge bad', 'banned'));
          if (player.muted) row.append(el('span', 'mod-badge warn', 'muted'));
          return row;
        }));
        if (!players.length) results.append(el('small', 'ask-note', 'Nobody with that name.'));
      } catch (error) { results.replaceChildren(el('small', 'ask-note', friendlyError(error))); }
    }, 250);
  });
  search.append(input, results);
  const reported = el('div', 'mod-reported');
  const log = el('div', 'mod-log');
  async function refresh() {
    const { players, log: entries } = await request<{ players: Array<{ uuid: string; name: string; reports: number; reasons: string[]; latest: number; banned: boolean; muted: boolean }>; log: LogEntry[] }>('GET', '/v1/admin/players');
    if (!isOpen()) return;
    reported.replaceChildren(el('h3', '', 'Reported players'));
    for (const player of players) {
      const row = el('div', 'forum-report mod-player');
      const reasons = player.reasons.map((key) => REPORT_REASONS.find(([value]) => value === key)?.[1] ?? key).join(', ');
      row.append(el('div', 'forum-meta', `${player.name} · reported ${player.reports}× · ${when(player.latest)}${player.banned ? ' · banned' : player.muted ? ' · muted' : ''}`), el('p', '', reasons));
      const actions = el('div', 'forum-actions');
      actions.append(
        button('Moderate', 'tiny-action danger', () => moderatePlayer(player.uuid, player.name, administrator, refresh)),
        button('Dismiss', 'tiny-action', async () => { await request('POST', '/v1/admin/resolve', { uuid: player.uuid }); row.remove(); }),
      );
      row.append(actions);
      reported.append(row);
    }
    if (!players.length) reported.append(el('p', 'community-empty', 'No reported players.'));
    log.replaceChildren(el('h3', '', 'Latest actions'));
    for (const entry of entries) {
      const row = el('div', `mod-line act-${entry.action}`);
      const time = entry.action === 'mute' || entry.action === 'ban' ? ` ${entry.until ? `until ${when(entry.until)}` : 'for good'}` : '';
      row.append(el('b', '', `${LABELS[entry.action] ?? entry.action} ${entry.target ?? ''}${time}`), el('span', '', `${entry.actor ?? 'Team'} · ${when(entry.created)}`));
      if (entry.reason) row.append(el('q', '', entry.reason));
      if (entry.uuid) row.addEventListener('click', () => moderatePlayer(entry.uuid!, entry.target ?? 'player', administrator, refresh));
      log.append(row);
    }
    if (!entries.length) log.append(el('p', 'community-empty', 'Nothing yet.'));
  }
  panel.append(el('h3', '', 'Find a player'), search, reported, log);
  try { await refresh(); } catch (error) { reported.replaceChildren(el('p', 'community-empty', friendlyError(error))); }
  return panel;
}
