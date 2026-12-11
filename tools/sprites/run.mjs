// Renderuje modele z assets/models (opis w manifest.json) do arkuszy sprite'ów w assets/sprites.
// Użycie: npm run sprites   (potrzebny zainstalowany Chrome; inną przeglądarkę wskaż zmienną CHROME_PATH)
// Opcjonalnie: node tools/sprites/run.mjs <katalog z modelami> <katalog wyjściowy> [manifest]
import * as esbuild from 'esbuild';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const modelsDir = process.argv[2] || 'assets/models';
const outDir = process.argv[3] || 'assets/sprites';
const manifest = JSON.parse(await readFile(process.argv[4] || join(modelsDir, 'manifest.json'), 'utf8'));

const wanted = new Set();
for (const u of Object.values(manifest.units ?? {})) { if (u.file) wanted.add(u.file); for (const a of u.attach ?? []) wanted.add(a.file); }
for (const b of Object.values(manifest.buildings ?? {})) for (const f of [...(b.teamFiles ?? [b.file]), ...(b.props ?? [])]) if (f) wanted.add(f);
for (const o of Object.values(manifest.objects ?? {})) for (const f of o.files) wanted.add(f);
const files = {};
for (const f of wanted) if (f && existsSync(join(modelsDir, f))) files[f] = (await readFile(join(modelsDir, f))).toString('base64');
console.log(`modele: ${Object.keys(files).length} z ${wanted.size} wymienionych w manifeście`);
if (!Object.keys(files).length) { console.log('Brak modeli do wyrenderowania. Wrzuć pliki .glb do', modelsDir); process.exit(0); }

const bundle = await esbuild.build({ entryPoints: ['tools/sprites/page.ts'], bundle: true, format: 'iife', write: false, logLevel: 'warning' });
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  // SOFTWARE_GL=1: renderowanie bez karty graficznej (np. na serwerze)
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...(process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader'] : [])],
});
const page = await browser.newPage();
page.on('pageerror', e => console.error('błąd strony:', e.message));
await page.setContent('<!DOCTYPE html><html><body></body></html>');
await page.addScriptTag({ content: bundle.outputFiles[0].text });
const res = await page.evaluate(([m, f]) => window.buildSprites(m, f), [manifest, files]);
await browser.close();

for (const line of res.log) console.log(' ', line);
await mkdir(outDir, { recursive: true });
for (const f of await readdir(outDir)) if (f.endsWith('.png') || f === 'sprites.json') await rm(join(outDir, f));
for (const s of res.sheets) await writeFile(join(outDir, s.name), Buffer.from(s.url.split(',')[1], 'base64'));
await writeFile(join(outDir, 'sprites.json'), JSON.stringify(res.json));
console.log(`zapisano ${res.sheets.length} arkuszy i sprites.json w ${outDir}. Teraz: npm run build`);
