// The small panel that opens from the tray icon: the instance that plays, a Play button, and friends online.
type Friend = { uuid: string; name: string; online?: boolean; status?: string; activity?: { server?: string; version?: string } | null };
const launcher = window.launcher;
const byId = (id: string) => document.getElementById(id)!;

async function fill() {
  try {
    const bootstrap = await launcher.getBootstrap();
    const instance = bootstrap.instances.find((entry) => entry.selected) ?? bootstrap.instances[0];
    byId('instance').textContent = instance ? `${instance.name} · ${instance.version}` : 'No instance yet';
  } catch {
    byId('instance').textContent = 'Open the launcher to sign in';
  }
  const list = byId('friends');
  try {
    if (!await launcher.isCommunityConfigured()) throw new Error('none');
    const data = await launcher.communityRequest('GET', '/v1/friends') as { friends: Friend[] };
    const online = data.friends.filter((friend) => friend.online);
    list.replaceChildren();
    if (!online.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = data.friends.length ? 'Nobody is online right now.' : 'Add friends in the launcher.';
      list.append(empty);
    }
    for (const friend of online.slice(0, 12)) {
      const row = document.createElement('div');
      row.className = 'friend';
      const face = document.createElement('img');
      face.src = `https://mc-heads.net/avatar/${encodeURIComponent(friend.uuid)}/24`;
      face.alt = '';
      const words = document.createElement('span');
      const name = document.createElement('b');
      name.textContent = friend.name;
      const what = document.createElement('small');
      what.textContent = friend.activity ? `Playing ${friend.activity.server ?? friend.activity.version ?? ''}` : 'Online';
      words.append(name, what);
      row.append(face, words);
      list.append(row);
    }
  } catch {
    list.replaceChildren(Object.assign(document.createElement('div'), { className: 'empty', textContent: 'Friends show up here once you are signed in.' }));
  }
}

byId('play').addEventListener('click', () => {
  (byId('play') as HTMLButtonElement).disabled = true;
  byId('status').textContent = 'Starting…';
  void launcher.trayAction('play');
  setTimeout(() => { (byId('play') as HTMLButtonElement).disabled = false; byId('status').textContent = 'Ready'; }, 4000);
});
byId('open').addEventListener('click', () => void launcher.trayAction('open'));
byId('clips').addEventListener('click', () => void launcher.trayAction('clips'));
byId('quit').addEventListener('click', () => void launcher.trayAction('quit'));
launcher.onTrayShown(() => void fill());
void fill();
