// Draws art.html into build/installer/art: one picture per page, four hover steps per button, and art.nsh with their places.
// Run: npm run installer:art
const { app, BrowserWindow } = require("electron");
const { writeFileSync, rmSync, mkdirSync, readdirSync } = require("node:fs");
const { join } = require("node:path");

const STEPS = 4;
const GLOW = 24; // room around the main button; its shadow must end inside it
const out = join(__dirname, "art");

app.disableHardwareAcceleration();
app.setPath("userData", join(app.getPath("temp"), "icecore-installer-art"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 760, height: 460, show: false, frame: false, useContentSize: true, webPreferences: { offscreen: { deviceScaleFactor: 2 } } });
  await win.loadFile(join(__dirname, "art.html"));
  const run = (code) => win.webContents.executeJavaScript(code);
  await run("document.fonts.ready.then(() => true)");
  const frame = async (setup) => {
    await run(`${setup}; new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))`);
    await new Promise((done) => setTimeout(done, 120));
    return win.webContents.capturePage();
  };
  // The folder itself stays: Windows may still hold it for a moment after a delete.
  mkdirSync(out, { recursive: true });
  for (const file of readdirSync(out)) rmSync(join(out, file), { force: true });
  const defines = ["; Made by render.cjs, do not edit.", `!define ICE_W 760`, `!define ICE_H 460`];
  const place = (name, r) => defines.push(`!define ICE_${name.toUpperCase()}_BOX "${r.x} ${r.y} ${r.w} ${r.h}"`);
  for (const page of ["home", "work", "done"]) {
    const base = await frame(`document.body.dataset.page = "${page}"; document.body.style.setProperty("--h", 0)`);
    const scale = base.getSize().width / 760;
    if (scale !== 2) throw new Error(`Expected pictures at 2x, got ${scale}x.`);
    writeFileSync(join(out, `${page}.png`), base.toPNG());
    const spots = await run(`[...document.querySelectorAll(".${page} [data-b], .${page} [data-spot]")].map((e) => { const r = e.getBoundingClientRect(); return { name: e.dataset.b ?? e.dataset.spot, button: Boolean(e.dataset.b), toggle: "toggle" in e.dataset, glow: e.classList.contains("main"), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } })`);
    for (const s of spots.filter((spot) => !spot.button)) place(s.name, s);
    const buttons = spots.filter((spot) => spot.button).map((s) => (s.glow ? { ...s, x: s.x - GLOW, y: s.y - GLOW, w: s.w + GLOW * 2, h: s.h + GLOW * 2 } : s));
    for (const b of buttons) place(b.name, b);
    for (const on of buttons.some((b) => b.toggle) ? [true, false] : [true]) {
      for (let step = 0; step < STEPS; step += 1) {
        const shot = await frame(`document.querySelectorAll(".${page} [data-toggle]").forEach((e) => e.classList.toggle("on", ${on})); document.body.style.setProperty("--h", ${step / (STEPS - 1)})`);
        for (const b of buttons) {
          if (!on && !b.toggle) continue;
          const crop = shot.crop({ x: b.x * 2, y: b.y * 2, width: b.w * 2, height: b.h * 2 });
          writeFileSync(join(out, `${b.name}${on ? "" : "-off"}-${step}.png`), crop.toPNG());
        }
      }
    }
  }
  writeFileSync(join(out, "art.nsh"), `${defines.join("\r\n")}\r\n`);
  console.log(defines.join("\n"));
  app.exit(0);
}).catch((error) => { console.error(error); app.exit(1); });
