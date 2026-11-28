/*
  Test del backend Apps Script in Node: i file di apps-script/ girano in una sandbox (vm) con
  servizi Google simulati (Foglio in memoria, MailApp con quota, Lock, Cache, Proprieta', Utilities).
  Verificano: conferma automatica entro e oltre la capienza, coda mail a quota esaurita,
  lista d'attesa, link firmati, accesso al pannello e ai lavori programmati.
  Prima di eseguirli: npm run build (genera Core.js, Config.js e I18n.js).
*/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const DIR = path.join(__dirname, '..', 'apps-script');
const FILES = ['Core.js', 'Config.js', 'I18n.js', 'Store.js', 'Mail.js', 'Api.js', 'Decide.js', 'Panel.js', 'Jobs.js'];

/* ---------------------------------------------------------------- servizi simulati */
function fakeSheet(name) {
  const rows = [];
  const sh = {
    name, rows,
    getName: () => name,
    getLastRow: () => rows.length,
    getMaxRows: () => Math.max(1000, rows.length),
    appendRow: (r) => { rows.push(r.slice()); },
    deleteRow: (i) => { rows.splice(i - 1, 1); },
    deleteRows: (i, n) => { rows.splice(i - 1, n); },
    getRange(r, c, nr = 1, nc = 1) {
      const cell = (i, j) => { while (rows.length < r + i) rows.push([]); return rows[r - 1 + i][c - 1 + j]; };
      return {
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const v = cell(i, j); return v === undefined ? '' : v; })),
        getValue: () => { const v = cell(0, 0); return v === undefined ? '' : v; },
        setValues(v) { v.forEach((row, i) => row.forEach((x, j) => { cell(i, j); rows[r - 1 + i][c - 1 + j] = x; })); return this; },
        setValue(x) { cell(0, 0); rows[r - 1][c - 1] = x; return this; },
        setNumberFormat() { return this; },
        getColumn: () => c, getRow: () => r, getNumRows: () => nr, getSheet: () => sh
      };
    }
  };
  return sh;
}

function makeEnv(opts = {}) {
  const sheets = {};
  const mails = [];
  const store = { props: { HMAC_SECRET: 'segreto-di-test-'.repeat(4) }, cache: {} };
  const state = { quota: opts.quota == null ? 100 : opts.quota, active: opts.active || '', owner: 'rifugio@gmail.example', now: opts.now };
  const ctx = {
    console,
    SpreadsheetApp: {
      getActive: () => ({ getSheetByName: (n) => sheets[n] || null, getUrl: () => 'https://docs.google.com/x', toast: () => {} }),
      flush: () => {}
    },
    MailApp: {
      getRemainingDailyQuota: () => state.quota,
      sendEmail: (m) => { if (state.quota < 1) throw new Error('quota'); state.quota--; mails.push(m); }
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
    CacheService: { getScriptCache: () => ({ get: (k) => (k in store.cache ? store.cache[k] : null), put: (k, v) => { store.cache[k] = v; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => store.props[k] || null, setProperty: (k, v) => { store.props[k] = v; } }) },
    Session: { getActiveUser: () => ({ getEmail: () => state.active }), getEffectiveUser: () => ({ getEmail: () => state.owner }) },
    ScriptApp: { getProjectTriggers: () => [{ getUniqueId: () => 'trigger-123' }], getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/X/exec' }) },
    UrlFetchApp: { fetch: () => { throw new Error('rete non disponibile nei test'); } },
    ContentService: { createTextOutput: (s) => ({ setMimeType() { return this; }, text: s }), MimeType: { JSON: 'json' } },
    HtmlService: {
      createHtmlOutput: (h) => ({ html: h, setTitle() { return this; }, addMetaTag() { return this; } }),
      createTemplateFromFile: (f) => ({ file: f, evaluate() { return { tpl: this, setTitle() { return this; }, addMetaTag() { return this; } }; } })
    },
    Utilities: {
      formatDate: (d, tz, fmt) => {
        const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(d);
        const g = (t) => p.find((x) => x.type === t).value;
        return fmt.replace('yyyy', g('year')).replace('MM', g('month')).replace('dd', g('day')).replace('HH', g('hour')).replace('mm', g('minute')).replace('ss', g('second'));
      },
      getUuid: () => crypto.randomUUID(),
      computeHmacSha256Signature: (msg, key) => [...crypto.createHmac('sha256', key).update(msg).digest()],
      computeDigest: (alg, s) => [...crypto.createHash('sha256').update(s).digest()],
      base64EncodeWebSafe: (b) => Buffer.from(b.map((x) => x & 255)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      newBlob: () => ({ getAs() { return { setName() { return this; } }; } }),
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }
    }
  };
  vm.createContext(ctx);
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), ctx, { filename: f });
  // config di prova: stagione larga, lista d'attesa attiva
  vm.runInContext(`CONFIG.stagioni = [{ dal: '2020-01-01', al: '2099-12-31' }]; CONFIG.api.urlPubblico = 'https://script.google.com/macros/s/X/exec';`, ctx);
  if (opts.mode) vm.runInContext(`CONFIG.moduli.conferma.modalita = '${opts.mode}';`, ctx);
  for (const n of Object.values(vm.runInContext('SHEETS', ctx))) sheets[n] = fakeSheet(n);
  sheets.Prenotazioni.appendRow(vm.runInContext('BOOKING_COLS', ctx));
  sheets.Coda_Mail.appendRow(vm.runInContext('QUEUE_COLS', ctx));
  sheets.Log.appendRow(['quando', 'livello', 'evento', 'dettagli']);
  for (const k of ['Disponibilita_Camere', 'Disponibilita_Pasti', 'Disponibilita_Extra']) sheets[k].appendRow(['data']);
  return { ctx, sheets, mails, state, store };
}

const DAY = (() => { const d = new Date(Date.now() + 30 * 86400000); return d.toISOString().slice(0, 10); })();
const NEXT = (() => { const d = new Date(Date.now() + 31 * 86400000); return d.toISOString().slice(0, 10); })();
function payload(items, extra) {
  return Object.assign({ rid: crypto.randomBytes(16).toString('hex'), lang: 'en', items, website: '', t0: Date.now() - 60000, privacy: true,
    contact: { name: 'Anna Bianchi', email: `anna${Math.random().toString(36).slice(2)}@example.com`, phone: '+39 333 1234567', notes: '=HYPERLINK("x")' } }, extra || {});
}
const room = (persons) => ({ type: 'camera', roomId: 'sei', from: DAY, to: NEXT, persons });

/* ---------------------------------------------------------------- test */

test('conferma automatica entro la capienza: confermata, 1 mail al cliente, posti scalati', () => {
  const env = makeEnv({ mode: 'automatica' });
  const res = env.ctx.handleRequest_(payload([room(4)]));
  assert.equal(res.ok, true);
  assert.equal(res.outcome, 'confermata');
  assert.match(res.code, /^[A-Z]{2,3}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.equal(env.mails.length, 1);
  assert.match(env.mails[0].subject, new RegExp(res.code));
  assert.match(env.mails[0].htmlBody, /wa\.me/);
  const av = env.ctx.availabilityApi_(DAY, DAY);
  assert.equal(av.rooms.sei[DAY], 2);
  // le note con una formula sono salvate come testo
  const row = env.sheets.Prenotazioni.rows[1];
  assert.equal(row[env.ctx.BOOKING_COLS.indexOf('note')], '\'=HYPERLINK("x")');
});

test('oltre la capienza non si conferma mai in automatico: esaurito o lista d\'attesa', () => {
  const env = makeEnv({ mode: 'automatica' });
  env.ctx.handleRequest_(payload([room(5)]));
  const full = env.ctx.handleRequest_(payload([room(2)]));
  assert.equal(full.ok, false);
  assert.equal(full.error, 'esaurito');
  assert.equal(full.waitlist, true);
  assert.equal(full.problems[0].free, 1);
  assert.equal(JSON.stringify(full).includes('Anna'), false); // nessun dato di altre prenotazioni
  const wl = env.ctx.handleRequest_(payload([room(2)], { waitlist: true }));
  assert.equal(wl.outcome, 'lista_attesa');
  assert.equal(env.mails.length, 1); // lista d'attesa: nessuna mail (avvisaGestore false)
});

test('modalità manuale: in attesa, 1 mail al gestore con link firmati, poi conferma con mail al cliente', () => {
  const env = makeEnv({ mode: 'manuale' });
  const res = env.ctx.handleRequest_(payload([room(2), { type: 'pasto', service: 'cena', date: DAY, slot: '19:00', persons: 2 }]));
  assert.equal(res.outcome, 'in_attesa');
  assert.equal(env.mails.length, 1);
  assert.equal(env.mails[0].to, env.ctx.CONFIG.rifugio.mailGestore);
  const token = decodeURIComponent(/a=decidi&(?:amp;)?t=([^"&\s]+)/.exec(env.mails[0].htmlBody)[1]).replace(/&amp;/g, '&');
  assert.equal(env.ctx.availabilityApi_(DAY, DAY).rooms.sei[DAY], 6); // in attesa non occupa posti
  const ok = env.ctx.apiDecide(token, 'A presto', false);
  assert.equal(ok.ok, true);
  assert.equal(ok.status, 'confermata');
  assert.equal(env.mails.length, 2);
  assert.match(env.mails[1].subject, /Booking confirmed/);
  assert.match(env.mails[1].htmlBody, /A presto/);
  assert.equal(env.ctx.apiDecide(token, '', false).error, 'gia_gestita');
  const tampered = token.replace('conferma', 'rifiuta');
  assert.equal(env.ctx.apiDecide(tampered, '', false).error, 'firma');
});

test('conferma manuale oltre la capienza: avviso, poi conferma forzata', () => {
  const env = makeEnv({ mode: 'manuale' });
  const a = env.ctx.handleRequest_(payload([room(4)]));
  const b = env.ctx.handleRequest_(payload([room(4)]));
  env.state.active = env.state.owner;
  assert.equal(env.ctx.panelSetStatus(a.code, 'confermata', '', false).ok, true);
  const warn = env.ctx.panelSetStatus(b.code, 'confermata', '', false);
  assert.equal(warn.error, 'oltre_capienza');
  assert.equal(env.ctx.panelSetStatus(b.code, 'confermata', '', true).ok, true);
});

test('coda mail a quota esaurita: nessuna mail persa, invio dal trigger quando torna la quota', () => {
  const env = makeEnv({ mode: 'automatica', quota: 0 });
  const res = env.ctx.handleRequest_(payload([room(1)]));
  assert.equal(res.ok, true);
  assert.equal(res.lowQuota, true);
  assert.equal(env.mails.length, 0);
  const q = env.sheets.Coda_Mail.rows;
  assert.equal(q.length, 2);
  assert.equal(q[1][8], 'in_coda');
  env.state.quota = 50;
  env.ctx.processMailQueue({ triggerUid: 'trigger-123' });
  assert.equal(env.mails.length, 1);
  assert.equal(env.sheets.Coda_Mail.rows[1][8], 'inviata');
});

test('sicurezza: pannello, lavori programmati e lista arrivi solo per il proprietario', () => {
  const env = makeEnv();
  assert.throws(() => env.ctx.panelList('tutte'), /Non autorizzato/);
  assert.throws(() => env.ctx.panelSetStatus('LAR-AAAA-BBBB', 'confermata', '', true), /Non autorizzato/);
  assert.throws(() => env.ctx.processMailQueue({ triggerUid: 'inventato' }), /Non autorizzato/);
  assert.throws(() => env.ctx.retention({}), /Non autorizzato/);
  assert.match(env.ctx.doGet({ parameter: {} }).html, /non disponibile/);
  assert.match(env.ctx.doGet({ parameter: { view: 'arrivi' } }).html, /non disponibile/);
  env.state.active = env.state.owner;
  assert.equal(env.ctx.panelList('tutte').list.length, 0);
});

test('antispam: honeypot, compilazione troppo veloce, limite per mail, richiesta ripetuta', () => {
  const env = makeEnv({ mode: 'automatica' });
  assert.equal(env.ctx.handleRequest_(payload([room(1)], { website: 'x' })).error, 'spam');
  assert.equal(env.ctx.handleRequest_(payload([room(1)], { t0: Date.now() })).error, 'validazione');
  const p = payload([room(1)]);
  const first = env.ctx.handleRequest_(p);
  const again = env.ctx.handleRequest_(p); // stesso rid: stessa risposta, nessun doppione
  assert.equal(again.code, first.code);
  assert.equal(env.sheets.Prenotazioni.rows.length, 2);
  const email = 'spam@example.com';
  let last;
  for (let i = 0; i < 4; i++) last = env.ctx.handleRequest_(payload([{ type: 'pasto', service: 'cena', date: DAY, slot: '19:00', persons: 1 }], { contact: { name: 'Mario', email, phone: '+39 333 7654321' } }));
  assert.equal(last.error, 'troppe_richieste');
});
