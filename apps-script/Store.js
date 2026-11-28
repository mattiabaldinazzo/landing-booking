/*
  Accesso al Foglio: nomi dei fogli, colonne, lettura delle prenotazioni e delle disponibilita'.
  Regole di sicurezza:
  - ogni testo scritto passa da Core.sheetSafe (niente formule iniettate);
  - le date delle prenotazioni sono testo AAAA-MM-GG (nessuna conversione di fuso);
  - le funzioni interne finiscono con "_": google.script.run non puo' chiamarle dal browser.
*/
var SHEETS = {
  bookings: 'Prenotazioni',
  rooms: 'Disponibilita_Camere',
  meals: 'Disponibilita_Pasti',
  extras: 'Disponibilita_Extra',
  queue: 'Coda_Mail',
  log: 'Log'
};

// Colonne del foglio Prenotazioni (una riga per voce; le voci di una richiesta hanno lo stesso codice)
var BOOKING_COLS = ['codice', 'voce', 'ricevuta', 'lingua', 'origine', 'tipo', 'chiave', 'descrizione', 'dal', 'al', 'fascia',
  'persone', 'camere', 'quantita', 'stima_eur', 'nome', 'email', 'telefono', 'note', 'intolleranze', 'stato', 'data_decisione', 'nota_gestore'];
var AVAIL_COLS = {
  rooms: ['data', 'tipologia', 'capienza', 'chiuso', 'occupati', 'liberi'],
  meals: ['data', 'servizio', 'fascia', 'capienza', 'chiuso', 'occupati', 'liberi'],
  extras: ['data', 'servizio', 'quantita', 'chiuso', 'occupati', 'liberi']
};
var QUEUE_COLS = ['id', 'creata', 'destinatario', 'oggetto', 'html', 'testo', 'reply_to', 'tentativi', 'stato', 'inviata', 'errore'];
var LOG_COLS = ['quando', 'livello', 'evento', 'dettagli'];

function ss_() { return SpreadsheetApp.getActive(); }
function sheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('Foglio mancante: ' + name + '. Esegui setup().');
  return sh;
}
function col_(cols, name) { return cols.indexOf(name); }
function tz_() { return CONFIG.rifugio.fusoOrario || 'Europe/Rome'; }
function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function nowText_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm:ss'); }

// Una cella data puo' arrivare come Date (scritta dal gestore) o come testo
function isoOf_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  var s = String(v == null ? '' : v).trim().replace(/^'/, '');
  if (Core.isISODate(s)) return s;
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s); // 25/07/2027
  if (m) { var iso = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); if (Core.isISODate(iso)) return iso; }
  return '';
}
function timeOf_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'HH:mm');
  return String(v == null ? '' : v).trim().replace(/^'/, '');
}

/* ---------------------------------------------------------------- prenotazioni */

function readBookings_() {
  var sh = sheet_(SHEETS.bookings);
  var n = sh.getLastRow() - 1;
  if (n < 1) return [];
  var values = sh.getRange(2, 1, n, BOOKING_COLS.length).getValues();
  return values.map(function (r, i) {
    var o = { _row: i + 2 };
    BOOKING_COLS.forEach(function (c, k) { o[c] = r[k]; });
    o.codice = String(o.codice);
    o.dal = isoOf_(o.dal);
    o.al = isoOf_(o.al);
    o.fascia = timeOf_(o.fascia);
    o.stato = String(o.stato);
    return o;
  }).filter(function (o) { return o.codice; });
}

function bookingsByCode_(code, rows) {
  return (rows || readBookings_()).filter(function (r) { return r.codice === code; });
}

// Una riga per voce, con i dati di contatto ripetuti (servono per filtri e stampa)
function appendBooking_(code, value, outcome, quote) {
  var sh = sheet_(SHEETS.bookings);
  var received = nowText_();
  var rows = value.items.map(function (it, i) {
    var q = quote.lines[i];
    var r = {
      codice: code, voce: i + 1, ricevuta: received, lingua: value.lang, origine: outcome === 'lista_attesa' ? 'lista_attesa' : 'sito',
      tipo: it.type, chiave: it.roomId || it.service || it.extraId || 'tavolo', descrizione: describeItem_(it, 'it'),
      dal: it.from || it.date, al: it.to || (it.type === 'extra' && it.nights > 1 ? Core.addDays(it.date, it.nights) : ''),
      fascia: it.slot || '', persone: it.persons || (it.type === 'extra' ? it.qty : ''), camere: it.rooms || '',
      quantita: it.type === 'extra' ? it.qty : '', stima_eur: q ? q.cents / 100 : '',
      nome: value.contact.name, email: value.contact.email, telefono: value.contact.phone, note: value.contact.notes,
      intolleranze: value.contact.intolerances ? 'sì' : 'no', stato: outcome, data_decisione: outcome === 'confermata' ? received : '', nota_gestore: ''
    };
    return BOOKING_COLS.map(function (c) { return Core.sheetSafe(r[c] === undefined ? '' : r[c]); });
  });
  var start = sh.getLastRow() + 1;
  var range = sh.getRange(start, 1, rows.length, BOOKING_COLS.length);
  // testo puro per date, orari, telefono e codice: Fogli non deve reinterpretarli
  range.setNumberFormat('@');
  range.setValues(rows);
}

function setStatus_(code, status, note) {
  var sh = sheet_(SHEETS.bookings);
  var rows = bookingsByCode_(code);
  var when = nowText_();
  var cS = col_(BOOKING_COLS, 'stato') + 1;
  var cD = col_(BOOKING_COLS, 'data_decisione') + 1;
  var cN = col_(BOOKING_COLS, 'nota_gestore') + 1;
  rows.forEach(function (r) {
    sh.getRange(r._row, cS).setValue(status);
    sh.getRange(r._row, cD).setValue(when);
    if (note != null) sh.getRange(r._row, cN).setValue(Core.sheetSafe(String(note).slice(0, 1000)));
  });
  return rows.length;
}

/* ---------------------------------------------------------------- disponibilita' scritte dal gestore */

function readOverrides_() {
  var out = [];
  var read = function (key, pool, map) {
    var sh = ss_().getSheetByName(SHEETS[key]);
    if (!sh || sh.getLastRow() < 2) return;
    var cols = AVAIL_COLS[key];
    sh.getRange(2, 1, sh.getLastRow() - 1, cols.length).getValues().forEach(function (r) {
      var date = isoOf_(r[0]);
      if (!date) return;
      var o = map(r);
      if (!o) return;
      o.date = date;
      out.push(o);
    });
  };
  var closed = function (v) { return v === true || /^(s[iì]|x|true|1|chiuso)$/i.test(String(v).trim()); };
  var num = function (v) { return v === '' || v == null ? null : (isFinite(+v) ? +v : null); };
  read('rooms', 'rooms', function (r) { return { pool: 'rooms', key: String(r[1]).trim() || '*', cap: num(r[2]), closed: closed(r[3]) }; });
  read('meals', 'meals', function (r) {
    var svc = String(r[1]).trim() || '*';
    var slot = timeOf_(r[2]) || '*';
    if (svc === 'tavolo') return { pool: 'tables', key: slot, cap: num(r[3]), closed: closed(r[4]) };
    if (svc === '*') return { pool: 'meals', key: '*', cap: num(r[3]), closed: closed(r[4]) };
    return { pool: 'meals', key: svc + '|' + slot, cap: num(r[3]), closed: closed(r[4]) };
  });
  read('extras', 'extras', function (r) { return { pool: 'extras', key: String(r[1]).trim() || '*', cap: num(r[2]), closed: closed(r[3]) }; });
  // "cena|*" vale per tutte le fasce della cena
  out.forEach(function (o) { if (o.pool === 'meals' && /\|\*$/.test(o.key) === false && o.key.split('|')[1] === '*') o.key = o.key; });
  return out;
}

// Aggiorna le colonne calcolate (occupati, liberi) nei fogli di disponibilita'
function refreshComputed_(usage, overrides) {
  var oidx = Core.indexOverrides(overrides);
  var fill = function (key, keyOf, poolOf, capCol) {
    var sh = ss_().getSheetByName(SHEETS[key]);
    if (!sh || sh.getLastRow() < 2) return;
    var cols = AVAIL_COLS[key];
    var n = sh.getLastRow() - 1;
    var data = sh.getRange(2, 1, n, cols.length).getValues();
    var out = data.map(function (r) {
      var date = isoOf_(r[0]);
      var k = keyOf(r);
      var pool = poolOf(r);
      if (!date || !k || k.indexOf('*') >= 0) return ['', ''];
      var c = Core.capacityOf(CONFIG, oidx, pool, k, date);
      var used = Core.usedOf(usage, pool, k, date);
      return [used, c.closed ? 'chiuso' : (c.cap === Infinity ? '' : c.cap - used)];
    });
    sh.getRange(2, cols.indexOf('occupati') + 1, n, 2).setValues(out);
  };
  fill('rooms', function (r) { return String(r[1]).trim(); }, function () { return 'rooms'; });
  fill('meals', function (r) { var s = String(r[1]).trim(); var f = timeOf_(r[2]); return s === 'tavolo' ? f : s + '|' + f; }, function (r) { return String(r[1]).trim() === 'tavolo' ? 'tables' : 'meals'; });
  fill('extras', function (r) { return String(r[1]).trim(); }, function () { return 'extras'; });
}

/* ---------------------------------------------------------------- log senza dati personali */

function log_(level, event, details) {
  try {
    var sh = sheet_(SHEETS.log);
    sh.appendRow([nowText_(), level, event, Core.sheetSafe(String(details || '').slice(0, 500))]);
    if (sh.getLastRow() > 5000) sh.deleteRows(2, 1000);
  } catch (e) { console.error(e); }
}

/* ---------------------------------------------------------------- testi delle voci */

function describeItem_(it, lang) {
  var S = I18N[lang] || I18N.it;
  var nameOf = function (obj) { return obj ? (obj[lang] || obj.it) : ''; };
  var dfmt = function (iso) { return formatDateL_(iso, lang); };
  var pers = function (n) { return n === 1 ? S.mail.persona : S.mail.persone.replace('{n}', n); };
  if (it.type === 'camera') {
    var room = Core.findById(CONFIG.camere, it.roomId);
    var n = Core.diffDays(it.from, it.to);
    var parts = [nameOf(room && room.nome), pers(it.persons)];
    if (it.rooms) parts.push(it.rooms === 1 ? S.mail.camera : S.mail.camere.replace('{n}', it.rooms));
    parts.push(S.mail.dal.replace('{dal}', dfmt(it.from)).replace('{al}', dfmt(it.to)) + ' (' + (n === 1 ? S.mail.notte : S.mail.notti.replace('{n}', n)) + ')');
    return parts.join(' · ');
  }
  if (it.type === 'pasto' || it.type === 'tavolo') {
    var label = it.type === 'tavolo' ? S.pasti.tavolo : S.pasti[it.service];
    return [label, pers(it.persons), S.mail.il.replace('{data}', dfmt(it.date)) + ' ' + S.mail.alle.replace('{ora}', it.slot)].join(' · ');
  }
  var ex = Core.findById(CONFIG.extra, it.extraId);
  var p = [nameOf(ex && ex.nome)];
  if (ex && (ex.unita === 'persona' || ex.unita === 'persona_notte')) p.push(pers(it.qty));
  p.push(S.mail.il.replace('{data}', dfmt(it.date)));
  if (it.nights > 1) p.push(S.mail.notti.replace('{n}', it.nights));
  return p.join(' · ');
}

function formatDateL_(iso, lang) {
  var MONTHS = {
    it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
    fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  };
  var p = iso.split('-');
  var d = +p[2]; var m = +p[1]; var y = p[0];
  if (lang === 'zh' || lang === 'ja') return y + '年' + m + '月' + d + '日';
  var months = MONTHS[lang] || MONTHS.it;
  if (lang === 'en') return d + ' ' + months[m - 1] + ' ' + y;
  if (lang === 'de') return d + '. ' + months[m - 1] + ' ' + y;
  return d + ' ' + months[m - 1] + ' ' + y;
}

// Ricostruisce le voci di una richiesta dalle righe del Foglio
function itemsOfRows_(rows) {
  return rows.map(function (r) { return Core.rowToItem(r); }).filter(function (it) { return Core.validItemShape(CONFIG, it); });
}
