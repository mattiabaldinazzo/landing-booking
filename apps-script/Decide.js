/*
  Decisioni del gestore: Conferma, Rifiuta, Archivia (lista d'attesa), Annulla.
  Tre strade, stessa logica (applyDecision_):
  - link firmati nella mail (HMAC-SHA256 con segreto nelle proprieta' dello script, con scadenza);
    il link apre solo una pagina: la decisione parte dal pulsante, cosi' gli antivirus che aprono i link
    in anticipo non confermano nulla;
  - pannello (solo proprietario);
  - cambio della colonna "stato" nel Foglio (trigger onSheetEdit).
  Alla conferma si ricontrolla la disponibilita'. Oltre la capienza: avviso, e il gestore puo' confermare comunque.
*/

function secret_() {
  var s = PropertiesService.getScriptProperties().getProperty('HMAC_SECRET');
  if (!s || s.length < 32) throw new Error('Segreto mancante: esegui setup().');
  return s;
}

function hmac_(secret, msg) {
  var sig = Utilities.computeHmacSha256Signature(msg, secret, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(sig).replace(/=+$/, '');
}

function signLink_(code, action, exp) { return Core.signToken(hmac_, secret_(), code, action, exp); }

var ACTION_TO_STATUS = { conferma: 'confermata', rifiuta: 'rifiutata', archivia: 'archiviata', annulla: 'annullata' };

function decisionPage_(token) {
  var v = Core.verifyToken(hmac_, secret_(), token, Date.now());
  var t = HtmlService.createTemplateFromFile('Decide');
  t.state = 'ok';
  t.token = token;
  t.code = v.code || '';
  t.action = v.action || '';
  t.items = [];
  t.who = '';
  t.status = '';
  if (!v.ok) {
    t.state = v.reason === 'scaduto' ? 'scaduto' : 'non_valido';
    if (v.reason !== 'scaduto') log_('ATTENZIONE', 'link_non_valido', '');
  } else {
    var rows = bookingsByCode_(v.code);
    if (!rows.length) t.state = 'non_trovata';
    else {
      t.items = itemsOfRows_(rows).map(function (it) { return describeItem_(it, 'it'); });
      t.who = String(rows[0].nome).replace(/^'/, '');
      t.status = rows[0].stato;
      if (!Core.canTransition(rows[0].stato, ACTION_TO_STATUS[v.action])) t.state = 'gia_gestita';
    }
  }
  return t.evaluate().setTitle('Richiesta ' + (v.code || '')).addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// Chiamata dalla pagina del link firmato (google.script.run). Il token e' l'unica autorizzazione.
function apiDecide(token, note, force) {
  var v = Core.verifyToken(hmac_, secret_(), String(token || ''), Date.now());
  if (!v.ok) return { ok: false, error: v.reason };
  return applyDecision_(v.code, ACTION_TO_STATUS[v.action], String(note || '').slice(0, 1000), force === true, 'link');
}

/*
  Applica una decisione. Restituisce:
  { ok: true, status } | { ok: false, error: 'oltre_capienza', problems, text } | { ok: false, error }
*/
function applyDecision_(code, status, note, force, via) {
  if (Core.STATES.indexOf(status) < 0) return { ok: false, error: 'stato' };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, error: 'occupato' };
  var mail = false;
  try {
    var rows = readBookings_();
    var mine = rows.filter(function (r) { return r.codice === code; });
    if (!mine.length) return { ok: false, error: 'non_trovata' };
    var from = mine[0].stato;
    if (!Core.canTransition(from, status)) return { ok: false, error: 'gia_gestita', status: from };
    var overrides = readOverrides_();
    if (status === 'confermata') {
      // ricontrollo: le altre confermate, senza questa richiesta
      var usage = Core.usageFromRows(CONFIG, rows, code);
      var check = Core.checkAvailability(CONFIG, itemsOfRows_(mine), usage, overrides);
      if (!check.ok && !force) return { ok: false, error: 'oltre_capienza', problems: check.problems, text: problemsIt_(check.problems) };
      if (!check.ok) log_('ATTENZIONE', 'confermata_oltre_capienza', code);
    }
    setStatus_(code, status, note || null);
    SpreadsheetApp.flush();
    refreshComputed_(Core.usageFromRows(CONFIG, readBookings_()), overrides);
    bumpAvailability_();
    log_('INFO', 'decisione_' + status + '_' + via, code);
    // archiviata = prospect chiuso, contattato fuori dal sistema: nessuna mail
    mail = status === 'confermata' || status === 'rifiutata' || status === 'annullata';
  } finally { lock.releaseLock(); }
  var sent = mail ? mailCustomerOutcome_(code, status, note) : 'nessuna';
  return { ok: true, status: status, mail: sent };
}

/*
  Trigger installabile "Quando si modifica" sul Foglio: se il gestore cambia la colonna "stato" di una riga
  di Prenotazioni, lo stato passa a tutte le voci della stessa richiesta e parte la mail al cliente.
  Oltre la capienza la conferma passa comunque (e' una scelta esplicita del gestore) con un avviso nel Foglio.
*/
function onSheetEdit(e) {
  if (!e || !e.range || typeof e.range.getSheet !== 'function') return;
  var sh = e.range.getSheet();
  if (sh.getName() !== SHEETS.bookings) {
    if ([SHEETS.rooms, SHEETS.meals, SHEETS.extras].indexOf(sh.getName()) >= 0) {
      refreshComputed_(Core.usageFromRows(CONFIG, readBookings_()), readOverrides_());
      bumpAvailability_();
    }
    return;
  }
  var cStato = BOOKING_COLS.indexOf('stato') + 1;
  if (e.range.getColumn() !== cStato || e.range.getNumRows() !== 1 || e.range.getRow() < 2) return;
  var code = String(sh.getRange(e.range.getRow(), 1).getValue());
  var status = String(e.value || '');
  var old = String(e.oldValue || '');
  if (!code || !status || status === old) return;
  // rimetto il valore precedente: decide applyDecision_, che controlla la transizione e scrive tutte le voci
  e.range.setValue(old);
  var cNota = BOOKING_COLS.indexOf('nota_gestore') + 1;
  var note = String(sh.getRange(e.range.getRow(), cNota).getValue() || '');
  var res = applyDecision_(code, status, note, true, 'foglio');
  if (!res.ok) {
    ss_().toast('Cambio non applicato: ' + (res.error === 'gia_gestita' ? 'da "' + res.status + '" non si può passare a "' + status + '"' : res.error), 'Prenotazione ' + code, 10);
  } else {
    var over = status === 'confermata' ? Core.checkAvailability(CONFIG, itemsOfRows_(bookingsByCode_(code)), Core.usageFromRows(CONFIG, readBookings_(), code), readOverrides_()) : { ok: true };
    ss_().toast('Stato aggiornato a "' + status + '". Mail al cliente: ' + res.mail + (over.ok ? '' : '. ATTENZIONE: oltre la capienza.'), 'Prenotazione ' + code, 10);
  }
}
