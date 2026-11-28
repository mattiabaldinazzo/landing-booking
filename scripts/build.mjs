#!/usr/bin/env node
/*
  Build del sito statico.
  Uso: npm run build            (sito in dist/ + file generati per Apps Script)
       npm run build -- --check (valida soltanto la configurazione)

  Passi:
  1. carica e valida config/rifugio.config.js e i18n/*.json (errori = build ferma, in italiano);
  2. elabora le foto (scripts/images.mjs);
  3. unisce e minimizza il CSS, copia il JavaScript del kit e del sito in una cartella versionata;
  4. genera le pagine per ogni lingua attiva: landing, prenotazione, privacy; piu' radice e 404;
  5. genera i file di Apps Script che dipendono dalla config (Config.js, I18n.js, Core.js);
  6. controlla il budget di peso di ogni pagina (100 KB compressi tra HTML, CSS e JS).
*/
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createImagePipeline } from './images.mjs';
import { syncAppsScript } from './sync-shared.mjs';
import { renderHome } from '../src/templates/home.mjs';
import { renderBooking } from '../src/templates/booking.mjs';
import { renderPrivacy, renderCredits, renderRoot, render404 } from '../src/templates/pages.mjs';
import { esc } from '../src/templates/util.mjs';
import { MOUNTAIN_PATH } from '../src/templates/layout.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const args = new Set(process.argv.slice(2));
const CONFIG = process.env.RIFUGIO_CONFIG || path.join(ROOT, 'config/rifugio.config.js');
const DIST = path.join(ROOT, 'dist');
const BUDGET_KB = 100;

function fail(lines) {
  console.error('\nBuild fermata. Correggi questi errori in config/rifugio.config.js o in i18n/:\n');
  for (const l of lines) console.error(`  - ${l}`);
  console.error('');
  process.exit(1);
}

/* ---------------------------------------------------------------- 1. config e traduzioni */
let cfg;
try { cfg = require(CONFIG); } catch (e) { fail([`impossibile leggere ${path.relative(ROOT, CONFIG)}: ${e.message}`]); }
const { validate, LANGS } = require(path.join(ROOT, 'config/schema.js'));
const i18n = {};
for (const l of LANGS) {
  const f = path.join(ROOT, 'i18n', `${l}.json`);
  try { i18n[l] = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { fail([`i18n/${l}.json non leggibile: ${e.message}`]); }
}
const result = validate(cfg, { fotoDir: path.join(ROOT, 'content/foto'), downloadDir: path.join(ROOT, 'content/download'), i18n });
if (result.warnings.length) {
  console.warn(`Testi da tradurre (${result.warnings.length}), per ora mostro l'italiano:`);
  for (const w of result.warnings) console.warn(`  - ${w}`);
}
if (result.errors.length) fail(result.errors);
console.log('Configurazione valida.');
if (args.has('--check')) process.exit(0);

/* ---------------------------------------------------------------- 2. cartelle e immagini */
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
const base = cfg.sito.basePath;

// Versione degli asset: cambia a ogni modifica di sorgenti o config (cache dei browser sempre corretta)
const srcHash = crypto.createHash('sha256');
for (const dir of ['src', 'shared', 'i18n', 'config']) {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else srcHash.update(p).update(fs.readFileSync(p));
  });
  walk(path.join(ROOT, dir));
}
const VERSION = srcHash.digest('hex').slice(0, 8);
const ASSET_DIR = `assets/v-${VERSION}`;
const OUT_ASSETS = path.join(DIST, ASSET_DIR);
fs.mkdirSync(OUT_ASSETS, { recursive: true });

const pipeline = await createImagePipeline({
  srcDir: path.join(ROOT, 'content/foto'),
  outDir: path.join(DIST, 'assets/img'),
  cacheDir: path.join(ROOT, '.cache/img'),
  widths: cfg.sito.immagini.larghezze,
  maxKb: cfg.sito.immagini.pesoMaxKb
});
const F = cfg.landing.foto;
const photoFiles = new Set([...F.galleria, F.arrivo, F.prenota, ...F.cucina, ...F.rifugio].map((p) => p.file));
for (const r of cfg.camere || []) for (const f of r.foto) photoFiles.add(f.file);
const photos = {};
process.stdout.write('Immagini: ');
for (const f of photoFiles) { photos[f] = await pipeline.processFile(f); process.stdout.write('.'); }
console.log(` ${photoFiles.size} foto.`);
await pipeline.share(F.galleria[0].file, path.join(DIST, 'share.jpg'));

// File da scaricare (es. la mappa dei sentieri): content/download/ copiato in dist/download/
const DL_SRC = path.join(ROOT, 'content/download');
if (fs.existsSync(DL_SRC)) {
  fs.mkdirSync(path.join(DIST, 'download'), { recursive: true });
  for (const f of fs.readdirSync(DL_SRC)) if (!f.startsWith('.')) fs.copyFileSync(path.join(DL_SRC, f), path.join(DIST, 'download', f));
}

// Helper per i template: <img> con srcset, larghezza e altezza (niente spostamenti di layout)
const img = {
  pick(file, w) {
    const v = photos[file].versions;
    return v.find((x) => x.w >= w) || v[v.length - 1];
  },
  src(file, w = 800) { return `assets/img/${img.pick(file, w).name}`; },
  srcset(file) { return photos[file].versions.map((v) => `${base}assets/img/${v.name} ${v.w}w`).join(', '); },
  tag(file, o = {}) {
    const v = img.pick(file, 800);
    const attrs = [
      o.cls ? `class="${o.cls}"` : '',
      `src="${base}assets/img/${v.name}"`,
      `srcset="${img.srcset(file)}"`,
      `sizes="${esc(o.sizes || '100vw')}"`,
      `width="${v.w}" height="${v.h}"`,
      `alt="${esc(o.alt || '')}"`,
      o.eager ? 'fetchpriority="high"' : 'loading="lazy"',
      'decoding="async"',
      'data-source="stand-in"',
      o.attrs || ''
    ].filter(Boolean);
    return `<img ${attrs.join(' ')}>`;
  }
};

/* ---------------------------------------------------------------- 3. CSS e JavaScript */
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// Minimizzazione prudente del CSS: toglie commenti e spazi superflui, non riscrive le regole
function safeMin(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,>])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

const KIT = 'src/vendor/kit';
const cssSite = safeMin([read(`${KIT}/system.css`), read(`${KIT}/layout/layout.css`), read('src/assets/css/site.css')].join('\n'));
const cssBooking = safeMin([read(`${KIT}/system.css`), read('src/assets/css/site.css'), read('src/assets/css/booking.css')].join('\n'));
fs.writeFileSync(path.join(OUT_ASSETS, 'site.css'), cssSite);
fs.writeFileSync(path.join(OUT_ASSETS, 'booking.css'), cssBooking);
fs.mkdirSync(path.join(OUT_ASSETS, 'motion'), { recursive: true });
fs.writeFileSync(path.join(OUT_ASSETS, 'motion/motion.css'), safeMin(read(`${KIT}/motion/motion.css`)));
fs.writeFileSync(path.join(OUT_ASSETS, 'root.css'), safeMin(read('src/assets/css/root.css')));

// JavaScript del kit, con le stesse cartelle relative (system.js importa moments/moments.js)
const kitFiles = ['system.js', 'motion/motion.js', 'moments/moments.js', 'moments/lib.js', 'moments/picture-develops/moment.js', 'moments/picture-develops/moment.css'];
for (const f of kitFiles) {
  const out = path.join(OUT_ASSETS, 'kit', f);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const body = read(`${KIT}/${f}`);
  fs.writeFileSync(out, f.endsWith('.css') ? safeMin(body) : body);
}
for (const f of ['head.js', 'site.js', 'root.js']) fs.copyFileSync(path.join(ROOT, 'src/assets/js', f), path.join(OUT_ASSETS, f));
fs.writeFileSync(path.join(OUT_ASSETS, 'booking.js'), `${read('shared/core.js')}\n${read('src/assets/js/booking.js')}`);

// Favicon: la montagna stilizzata del logo, bianca su verde
fs.writeFileSync(path.join(OUT_ASSETS, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#2e5b44"/><path fill="#ffffff" d="${MOUNTAIN_PATH}"/></svg>`);

const assets = {
  siteCss: `${ASSET_DIR}/site.css`,
  bookingCss: `${ASSET_DIR}/booking.css`,
  rootCss: `${ASSET_DIR}/root.css`,
  motionCss: `${ASSET_DIR}/motion/motion.css`,
  headJs: `${ASSET_DIR}/head.js`,
  siteJs: `${ASSET_DIR}/site.js`,
  rootJs: `${ASSET_DIR}/root.js`,
  bookingJs: `${ASSET_DIR}/booking.js`,
  systemJs: `${ASSET_DIR}/kit/system.js`,
  motionJs: `${ASSET_DIR}/kit/motion/motion.js`,
  momentsJs: `${ASSET_DIR}/kit/moments/moments.js`,
  momentsLib: `${ASSET_DIR}/kit/moments/lib.js`,
  momentPd: `${ASSET_DIR}/kit/moments/picture-develops/moment.js`,
  favicon: `${ASSET_DIR}/favicon.svg`,
  share: 'share.jpg'
};

/* ---------------------------------------------------------------- 4. pagine */
const credits = JSON.parse(read('content/foto/crediti.json')).filter((c) => photoFiles.has(c.file));
const buildDate = new Date().toISOString().slice(0, 10);
const missing = new Set();
const pages = [];
const tidy = (s) => s.replace(/\n[ \t]+/g, '\n').replace(/\n{2,}/g, '\n');
const write = (rel, html) => {
  const out = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, tidy(html));
  pages.push(rel);
};

for (const lang of cfg.lingue) {
  const ctx = { cfg, lang, base, i18n, img, assets, credits, missing, year: new Date().getFullYear(), buildDate };
  write(`${lang}/index.html`, renderHome(ctx));
  write(`${lang}/prenota/index.html`, renderBooking(ctx));
  write(`${lang}/privacy/index.html`, renderPrivacy(ctx));
  write(`${lang}/crediti/index.html`, renderCredits(ctx));
}
const rootCtx = { cfg, lang: 'it', base, i18n, img, assets, credits, missing, year: new Date().getFullYear(), buildDate };
write('index.html', renderRoot(rootCtx));
write('404.html', render404(rootCtx));
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
if (cfg.sito.dominio) fs.writeFileSync(path.join(DIST, 'CNAME'), `${cfg.sito.dominio}\n`);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${cfg.sito.url}/sitemap.xml\n`);
const urls = cfg.lingue.flatMap((l) => ['', 'prenota/'].map((p) => `${cfg.sito.url}/${l}/${p}`));
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u)}</loc><lastmod>${buildDate}</lastmod></url>`).join('\n')}\n</urlset>\n`);

/* ---------------------------------------------------------------- 5. Apps Script */
syncAppsScript({ root: ROOT, cfg, i18n });

/* ---------------------------------------------------------------- 6. budget di peso */
const gz = (p) => zlib.gzipSync(fs.readFileSync(p), { level: 9 }).length;
const over = [];
console.log('\nPeso per pagina (HTML + CSS + JS, compressi gzip):');
for (const rel of pages) {
  const file = path.join(DIST, rel);
  const html = fs.readFileSync(file, 'utf8');
  const refs = new Set();
  for (const m of html.matchAll(/(?:href|src)="([^"]+\.(?:css|js))"/g)) refs.add(m[1]);
  // moduli caricati dopo (momenti del kit) se la pagina ne usa uno
  if (html.includes('data-moment="picture-develops"')) {
    refs.add(`${base}${assets.momentsJs}`); refs.add(`${base}${assets.momentsLib}`); refs.add(`${base}${assets.momentPd}`);
    refs.add(`${base}${ASSET_DIR}/kit/moments/picture-develops/moment.css`);
  }
  let total = zlib.gzipSync(html, { level: 9 }).length;
  for (const r of refs) {
    const p = path.join(DIST, r.slice(base.length));
    if (fs.existsSync(p)) total += gz(p);
  }
  const kb = total / 1024;
  console.log(`  ${rel.padEnd(26)} ${kb.toFixed(1)} KB`);
  if (kb > BUDGET_KB) over.push(`${rel}: ${kb.toFixed(1)} KB oltre il budget di ${BUDGET_KB} KB`);
}
if (missing.size) console.warn(`\nLingue con testi della config mancanti (mostrato l'italiano): ${[...missing].join(', ')}`);
if (over.length) fail(over);
console.log(`\nSito generato in dist/ (${pages.length} pagine, asset v-${VERSION}).`);
