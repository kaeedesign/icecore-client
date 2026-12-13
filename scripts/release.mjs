// Publishes a new launcher version to every player: npm run release -- 1.2.0
// Write what changed in release-notes.md first. Players see that text and must update.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';

const root = join(import.meta.dirname, '..');
process.chdir(root);
const fail = (text) => { console.error(`\n${text}`); process.exit(1); };
/** Only fixed text and checked version numbers are passed here. */
const run = (command, cwd = root) => { if (spawnSync(command, { shell: true, stdio: 'inherit', cwd }).status !== 0) fail(`This did not work: ${command}`); };
const number = (text) => text.split('.').reduce((sum, part) => sum * 10000 + Number(part), 0);

const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
const version = process.argv[2] ?? manifest.version;
if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(version)) fail('Give a version like 1.2.0.');
const feed = `${manifest.build.publish.url}/latest.yml`;
const answer = await fetch(feed, { cache: 'no-store' });
if (answer.status !== 200 && answer.status !== 404) fail('The update server does not answer.');
const published = answer.status === 200 ? /^version: (\S+)/m.exec(await answer.text())?.[1] : undefined;
if (published && number(version) <= number(published)) fail(`Players already have ${published}. Choose a higher version.`);

console.log(`Publishing ${version} (players have ${published ?? 'nothing yet'}).\n\n${readFileSync('release-notes.md', 'utf8').trim()}\n`);
const input = createInterface({ input: process.stdin, output: process.stdout });
const sure = (await input.question('Every player will have to install it. Type yes: ')).trim();
input.close();
if (sure !== 'yes') fail('Nothing was published.');

writeFileSync('package.json', `${JSON.stringify({ ...manifest, version }, null, 2)}\n`);
// The dev log (News → Updates) gets this version's notes, written once here so nobody types them twice.
const notes = readFileSync('release-notes.md', 'utf8').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
  const found = /^(added|improved|fixed|changed|removed):\s*(.+)$/i.exec(line);
  const text = found ? found[2] : line;
  return { kind: found ? found[1].toLowerCase() : 'changed', text: text[0].toUpperCase() + text.slice(1) };
});
if (!notes.length) fail('release-notes.md is empty. Write what changed first.');
const devlog = existsSync('devlog.json') ? JSON.parse(readFileSync('devlog.json', 'utf8')) : [];
writeFileSync('devlog.json', `${JSON.stringify([{ version, date: new Date().toISOString().slice(0, 10), notes }, ...devlog.filter((entry) => entry.version !== version)], null, 2)}\n`);
// With a code signing certificate in the Windows store, set ICECORE_SIGN_CERT to its SHA-1 thumbprint and every file gets signed.
const certificate = (process.env.ICECORE_SIGN_CERT ?? '').replace(/\s/g, '');
if (certificate && !/^[0-9a-f]{40}$/i.test(certificate)) fail('ICECORE_SIGN_CERT must be the 40 characters of the certificate thumbprint.');
if (!certificate) console.log('No ICECORE_SIGN_CERT: this release will not be signed.');
run(certificate ? `npm run dist -- -c.win.signtoolOptions.certificateSha1=${certificate}` : 'npm run dist');
const installer = `ICECORE-Setup-${version}.exe`;
const description = readFileSync('release/latest.yml', 'utf8');
if (!existsSync(`release/${installer}`) || !description.includes(`path: ${installer}`)) fail('The installer was not made.');
const hash = createHash('sha512').update(readFileSync(`release/${installer}`)).digest('base64');
if (!description.includes(`sha512: ${hash}`)) fail('The installer and latest.yml do not match.');

// latest.yml goes last, so players never hear about a file that is not there yet.
for (const file of [installer, 'latest.yml']) run(`npx --yes wrangler r2 object put icecore-updates/${file} --remote --file="${join(root, 'release', file)}"`, join(root, 'community-server'));
run(`npx --yes wrangler r2 object put icecore-updates/devlog.json --remote --file="${join(root, 'devlog.json')}"`, join(root, 'community-server'));
// The next version starts with an empty page; this one lives in devlog.json now.
writeFileSync('release-notes.md', '');
console.log(`\nDone. Players get ${version} within 30 minutes.\nDownload page: ${new URL('/download', feed)}`);
