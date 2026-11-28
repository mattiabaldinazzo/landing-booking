#!/usr/bin/env node
/*
  Genera i file di Apps Script che dipendono dal repo, cosi' sito e server usano le stesse regole:
  - apps-script/Core.js   copia di shared/core.js (prezzi, disponibilita', validazione, firme)
  - apps-script/Config.js la config del rifugio senza i testi della landing
  - apps-script/I18n.js   le stringhe delle mail e dei servizi nelle lingue attive
  Non modificare a mano questi tre file: si rigenerano a ogni build.
  Uso diretto: node scripts/sync-shared.mjs
*/
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HEADER = '// FILE GENERATO da scripts/sync-shared.mjs: non modificarlo a mano, rilancia "npm run build".\n';

export function syncAppsScript({ root, cfg, i18n }) {
  const dir = path.join(root, 'apps-script');
  fs.mkdirSync(dir, { recursive: true });
  const core = fs.readFileSync(path.join(root, 'shared/core.js'), 'utf8');
  fs.writeFileSync(path.join(dir, 'Core.js'), HEADER + core);

  // La config che serve al server: niente testi della landing, niente foto
  const server = {
    sito: { url: cfg.sito.url },
    rifugio: cfg.rifugio,
    lingue: cfg.lingue,
    stagioni: cfg.stagioni,
    api: cfg.api,
    moduli: cfg.moduli,
    prenotazione: cfg.prenotazione,
    camere: (cfg.camere || []).map((r) => ({
      id: r.id, prenotazione: r.prenotazione, capienza: r.capienza, personeMin: r.personeMin, personeMax: r.personeMax,
      prezzoPersonaNotte: r.prezzoPersonaNotte, nome: r.nome, promozioni: r.promozioni || []
    })),
    extra: (cfg.extra || []).map((x) => ({ id: x.id, unita: x.unita, prezzo: x.prezzo, disponibilita: x.disponibilita, quantitaPredefinita: x.quantitaPredefinita, nome: x.nome })),
    ristorazione: cfg.ristorazione,
    mail: cfg.mail,
    privacy: { giorniConservazione: cfg.privacy.giorniConservazione },
    antispam: cfg.antispam
  };
  fs.writeFileSync(path.join(dir, 'Config.js'), `${HEADER}var CONFIG = ${JSON.stringify(server, null, 2)};\n`);

  const strings = {};
  for (const l of cfg.lingue) {
    const d = i18n[l];
    strings[l] = { mail: d.mail, pasti: d.prenota.pasti, unita: d.prenota.unita, locale: d.meta.locale, nome: d.meta.nome };
  }
  fs.writeFileSync(path.join(dir, 'I18n.js'), `${HEADER}var I18N = ${JSON.stringify(strings, null, 2)};\n`);
}

// Uso da riga di comando
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const require = createRequire(import.meta.url);
  const cfg = require(path.join(root, 'config/rifugio.config.js'));
  const i18n = Object.fromEntries(['it', 'en', 'de', 'fr', 'es', 'zh', 'ja'].map((l) => [l, JSON.parse(fs.readFileSync(path.join(root, 'i18n', `${l}.json`), 'utf8'))]));
  syncAppsScript({ root, cfg, i18n });
  console.log('File di Apps Script aggiornati.');
}
