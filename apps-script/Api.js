/*
  Punti di ingresso della Web App. Lo stesso codice ha due distribuzioni:
  - API pubblica (esegui come: proprietario; accesso: chiunque);
  - Pannello (esegui come: proprietario; accesso: solo io).
  Rotte di doGet:
    ?a=disp&dal=AAAA-MM-GG&al=AAAA-MM-GG  disponibilita' aggregata (JSON), mai dati di prenotazioni
    ?a=decidi&t=TOKEN                     pagina di conferma/rifiuto da link firmato (solo mostra, non decide)
    ?view=arrivi&data=AAAA-MM-GG          lista arrivi stampabile (solo proprietario)
    (nessun parametro)                    pannello del gestore (solo proprietario)
  doPost: invio di una richiesta dal sito (JSON in text/plain, niente preflight CORS).

  CORS: Apps Script risponde con un redirect 302 a script.googleusercontent.com, che restituisce
  Access-Control-Allow-Origin: *. Il browser segue il redirect da solo perche' la richiesta e' "semplice"
  (GET, oppure POST text/plain senza header personalizzati). Vedi docs/cors.md.
*/

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Il proprietario (account del rifugio) e' l'unico a poter vedere pannello e lista arrivi
function isOwner_() {
  try {
    var me = Session.getActiveUser().getEmail();
    var owner = Session.getEffectiveUser().getEmail();
    return !!me && !!owner && me.toLowerCase() === owner.toLowerCase();
  } catch (e) { return false; }
}
/*
  I lavori programmati sono funzioni pubbliche (un trigger non puo' chiamare funzioni con "_"), quindi
  dal browser qualcuno potrebbe provare a chiamarle con google.script.run. Le accetto solo se:
  - le chiama il proprietario, oppure
  - arriva l'evento di un trigger con un triggerUid che esiste davvero in questo progetto (non indovinabile).
*/
function isOwnerOrTrigger_(e) {
  if (isOwner_()) return true;
  var uid = e && typeof e === 'object' ? String(e.triggerUid || '') : '';
  if (!uid) return false;
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getUniqueId() === uid; });
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.a === 'disp') return json_(availabilityApi_(p.dal, p.al));
    if (p.a === 'decidi') return decisionPage_(p.t);
    if (p.view === 'arrivi') {
      if (!isOwner_()) return denied_();
      var d = Core.isISODate(p.data) ? p.data : today_();
      return HtmlService.createHtmlOutput(arrivalsHtml_(d)).setTitle('Lista arrivi ' + d).addMetaTag('viewport', 'width=device-width, initial-scale=1');
    }
    if (!isOwner_()) return denied_();
    var t = HtmlService.createTemplateFromFile('Panel');
    t.data = JSON.stringify(panelData_('prossimi'));
    t.sheetUrl = ss_().getUrl();
    t.selfUrl = ScriptApp.getService().getUrl();
    return t.evaluate().setTitle('Pannello ' + CONFIG.rifugio.nome).addMetaTag('viewport', 'width=device-width, initial-scale=1');
  } catch (err) {
    log_('ERRORE', 'doGet', err.message);
    return p.a === 'disp' ? json_({ ok: false, error: 'generico' }) : HtmlService.createHtmlOutput('<p>Errore. Riprova tra poco.</p>');
  }
}

function denied_() { return HtmlService.createHtmlOutput('<p>Pagina non disponibile.</p>').setTitle(CONFIG.rifugio.nome); }

/* ---------------------------------------------------------------- disponibilita' */

function availabilityApi_(from, to) {
  if (!Core.isISODate(from) || !Core.isISODate(to) || to < from || Core.diffDays(from, to) > 62) return { ok: false, error: 'date' };
  var first = Core.addDays(today_(), CONFIG.prenotazione.anticipoMinimoGiorni || 0);
  var last = Core.addDays(today_(), CONFIG.prenotazione.finestraGiorni || 365);
  if (from < first) from = first;
  if (to > last) to = last;
  if (from > to) return { ok: true, from: from, to: to, rooms: {}, meals: {}, tables: {}, extras: {}, closed: [], quotaLow: quotaLow_() };
  var cache = CacheService.getScriptCache();
  var ver = cache.get('dispver') || '0';
  var key = 'disp:' + ver + ':' + from + ':' + to;
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var usage = Core.usageFromRows(CONFIG, readBookings_());
  var out = Core.availabilityRange(CONFIG, from, to, usage, readOverrides_());
  out.ok = true;
  out.quotaLow = quotaLow_();
  try { cache.put(key, JSON.stringify(out), 60); } catch (e) { /* risposta troppo grande per la cache */ }
  return out;
}

function bumpAvailability_() {
  CacheService.getScriptCache().put('dispver', String(Date.now()), 21600);
}

/* ---------------------------------------------------------------- nuova richiesta */

function doPost(e) {
  var body = e && e.postData ? e.postData.contents : '';
  if (!body || body.length > 20000) return json_({ ok: false, error: 'generico' });
  var payload;
  try { payload = JSON.parse(body); } catch (err) { return json_({ ok: false, error: 'generico' }); }
  try { return json_(handleRequest_(payload)); }
  catch (err) {
    log_('ERRORE', 'doPost', err.message);
    return json_({ ok: false, error: 'generico' });
  }
}

function handleRequest_(payload) {
  var cache = CacheService.getScriptCache();
  // stessa richiesta ripetuta dal browser (rete lenta): restituisco la risposta gia' data
  var rid = typeof payload.rid === 'string' && /^[a-f0-9]{32}$/.test(payload.rid) ? payload.rid : null;
  if (rid) { var seen = cache.get('rid:' + rid); if (seen) return JSON.parse(seen); }

  var v = Core.validateRequest(CONFIG, payload, today_(), Date.now());
  if (!v.ok) {
    var spam = v.errors.some(function (x) { return x.code === 'spam'; });
    if (spam) { log_('INFO', 'spam_bloccato', ''); return { ok: false, error: 'spam' }; }
    return { ok: false, error: 'validazione', errors: v.errors.slice(0, 20) };
  }
  var value = v.value;

  // limite di richieste: per mail (all'ora) e globale (al minuto)
  var mailKey = 'rl:m:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value.contact.email));
  var minKey = 'rl:g:' + Math.floor(Date.now() / 60000);
  var perMail = +(cache.get(mailKey) || 0);
  var global = +(cache.get(minKey) || 0);
  if (perMail >= CONFIG.antispam.richiestePerMailOra || global >= CONFIG.antispam.richiesteGlobaliMinuto) {
    log_('INFO', 'limite_richieste', '');
    return { ok: false, error: 'troppe_richieste' };
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'generico' };
  var result;
  var mailJobs = [];
  try {
    // ricontrollo della disponibilita' sotto lock: due richieste insieme non prendono lo stesso posto
    var rows = readBookings_();
    var usage = Core.usageFromRows(CONFIG, rows);
    var overrides = readOverrides_();
    var check = Core.checkAvailability(CONFIG, value.items, usage, overrides);
    var outcome = Core.decideOutcome(CONFIG, check.ok, value.waitlist);
    if (outcome === 'esaurito') {
      result = { ok: false, error: 'esaurito', problems: check.problems.map(publicProblem_), waitlist: !!CONFIG.moduli.listaAttesa.attivo };
    } else {
      var code = newCode_(rows);
      appendBooking_(code, value, outcome, Core.quote(CONFIG, value.items));
      SpreadsheetApp.flush();
      if (outcome === 'confermata') {
        refreshComputed_(Core.usageFromRows(CONFIG, readBookings_()), overrides);
        bumpAvailability_();
      }
      mailJobs = Core.mailsFor(CONFIG, outcome).map(function (m) { return { kind: m, code: code, problems: check.ok ? [] : check.problems }; });
      result = { ok: true, code: code, outcome: outcome, lowQuota: quotaLow_() };
      log_('INFO', 'richiesta_' + outcome, code);
    }
  } finally { lock.releaseLock(); }

  cache.put(mailKey, String(perMail + 1), 3600);
  cache.put(minKey, String(global + 1), 120);
  if (rid) cache.put('rid:' + rid, JSON.stringify(result), 21600);

  // le mail partono fuori dal lock (non rallentano le altre richieste)
  mailJobs.forEach(function (j) {
    if (j.kind === 'cliente_esito') mailCustomerOutcome_(j.code, 'confermata', '');
    else mailManagerRequest_(j.code, j.problems);
  });
  return result;
}

// Al sito torna solo cosa e' esaurito (numeri aggregati), mai chi ha prenotato
function publicProblem_(p) { return { pool: p.pool, key: p.key, date: p.date, free: p.free, closed: p.closed }; }

function newCode_(rows) {
  var used = {};
  rows.forEach(function (r) { used[r.codice] = true; });
  var prefix = Core.codePrefix(CONFIG.rifugio.nome);
  for (var i = 0; i < 10; i++) {
    var hex = Utilities.getUuid().replace(/-/g, '');
    var bytes = [];
    for (var k = 0; k < 16; k++) bytes.push(parseInt(hex.substr(k * 2, 2), 16));
    var code = Core.makeCode(prefix, bytes);
    if (!used[code]) return code;
  }
  throw new Error('impossibile generare un codice univoco');
}
