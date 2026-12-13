// Copies this PC's own skins, capes, launcher colours and one screenshot next to the preview, so it shows real things.
import fs from 'node:fs';
import path from 'node:path';
const here = path.dirname(process.argv[1]);
const out = path.join(here, 'data');
const user = path.join(process.env.APPDATA, 'IceCore Client');
fs.mkdirSync(out, { recursive: true });
const state = JSON.parse(fs.readFileSync(path.join(user, 'launcher-state.json'), 'utf8'));
const lines = [];
state.skins.forEach((skin, index) => {
  fs.copyFileSync(skin.path, path.join(out, `skin-${index}.png`));
  lines.push(['skin', index, skin.name.replace(/\.png$/i, ''), skin.variant, skin.capeId ?? '', skin.id === state.selectedSkinId].join('\t'));
});
const capes = state.profiles[state.selectedAccountId]?.capes ?? [];
for (const [index, cape] of capes.entries()) {
  const url = new URL(cape.url);
  if (url.hostname !== 'textures.minecraft.net') continue;
  const file = path.join(out, `cape-${index}.png`);
  if (!fs.existsSync(file)) fs.writeFileSync(file, Buffer.from(await (await fetch(`https://textures.minecraft.net${url.pathname}`)).arrayBuffer()));
  lines.push(['cape', index, cape.alias, cape.id].join('\t'));
}
const look = JSON.parse(JSON.parse(fs.readFileSync(path.join(user, 'page-storage.json'), 'utf8')).appearance ?? '{}');
lines.push(['look', look.accent, look.glowLeft, look.glowRight, look.background].join('\t'));
fs.writeFileSync(path.join(out, 'library.tsv'), lines.join('\n'));
const shots = path.join(process.env.APPDATA, 'ICECORE', 'profiles', 'IceSMP', 'screenshots');
if (!fs.existsSync(path.join(out, 'background.png')) && fs.existsSync(shots)) {
  const last = fs.readdirSync(shots).filter((name) => name.endsWith('.png')).sort().at(-1);
  if (last) fs.copyFileSync(path.join(shots, last), path.join(out, 'background.png'));
}
console.log(lines.length, 'entries');
