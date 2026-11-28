/*
  Pannello del gestore e lista arrivi. Ogni funzione chiamabile dal browser controlla che l'utente
  sia il proprietario dell'account (isOwner_): chi non lo e' riceve un errore, senza dati.
*/

function requireOwner_() { if (!isOwner_()) throw new Error('Non autorizzato'); }

// Raggruppa le righe per codice: una richiesta = un oggetto con le sue voci
function groupBookings_(rows) {
  var map = {};
  var order = [];
  rows.forEach(function (r) {
    if (!map[r.codice]) {
      map[r.codice] = { code: r.codice, stato: r.stato, ricevuta: String(r.ricevuta), lingua: r.lingua, nome: String(r.nome).replace(/^'/, ''),
        email: String(r.email), telefono: String(r.telefono).replace(/^'/, ''), note: String(r.note).replace(/^'/, ''), intolleranze: r.intolleranze === 'sì',
        nota: String(r.nota_gestore).replace(/^'/, ''), origine: r.origine, items: [], start: r.dal, end: r.al || r.dal, stima: 0 };
      order.push(r.codice);
    }
    var g = map[r.codice];
    var it = Core.rowToItem(r);
    if (Core.validItemShape(CONFIG, it)) g.items.push(describeItem_(it, 'it'));
    if (r.dal && r.dal < g.start) g.start = r.dal;
    if ((r.al || r.dal) > g.end) g.end = r.al || r.dal;
    g.stima += +String(r.stima_eur).replace(',', '.') || 0;
  });
  return order.map(function (c) { return map[c]; });
}

function panelData_(filter) {
  var today = today_();
  var all = groupBookings_(readBookings_());
  var list = all.filter(function (g) {
    if (filter === 'tutte') return true;
    if (filter === 'oggi') return g.start <= today && g.end >= today;
    if (Core.STATES.indexOf(filter) >= 0) return g.stato === filter;
    return g.end >= today; // "prossimi": tutto cio' che non e' passato
  });
  list.sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : 0; });
  return { today: today, filter: filter, quota: quotaLeft_(), queue: queueCount_(), list: list.slice(0, 200) };
}

function queueCount_() {
  var sh = ss_().getSheetByName(SHEETS.queue);
  if (!sh || sh.getLastRow() < 2) return 0;
  return sh.getRange(2, 9, sh.getLastRow() - 1, 1).getValues().filter(function (r) { return r[0] === 'in_coda'; }).length;
}

// Chiamate dal pannello (google.script.run)
function panelList(filter) {
  requireOwner_();
  var f = ['prossimi', 'oggi', 'tutte'].concat(Core.STATES).indexOf(filter) >= 0 ? filter : 'prossimi';
  return panelData_(f);
}

function panelSetStatus(code, status, note, force) {
  requireOwner_();
  if (typeof code !== 'string' || !/^[A-Z0-9-]{6,20}$/.test(code)) return { ok: false, error: 'codice' };
  return applyDecision_(code, String(status), String(note || '').slice(0, 1000), force === true, 'pannello');
}

/* ---------------------------------------------------------------- lista arrivi (stampa A4 e PDF) */

function arrivalsHtml_(date) {
  var e = Core.escapeHtml;
  var groups = groupBookings_(readBookings_()).filter(function (g) { return g.stato === 'confermata'; });
  var rows = readBookings_().filter(function (r) { return r.stato === 'confermata'; });
  var arrivals = rows.filter(function (r) { return r.tipo === 'camera' && r.dal === date; });
  var staying = rows.filter(function (r) { return r.tipo === 'camera' && r.dal < date && r.al > date; });
  var meals = rows.filter(function (r) { return (r.tipo === 'pasto' || r.tipo === 'tavolo') && r.dal === date; });
  var extras = rows.filter(function (r) { return r.tipo === 'extra' && r.dal <= date && (r.al ? r.al > date : r.dal === date); });
  var byCode = {};
  groups.forEach(function (g) { byCode[g.code] = g; });
  var line = function (r) {
    var g = byCode[r.codice] || {};
    return '<tr><td>' + e(r.codice) + '</td><td>' + e(g.nome || '') + (g.intolleranze ? ' <strong>(allergie)</strong>' : '') + '</td><td>' + e(describeItem_(Core.rowToItem(r), 'it')) + '</td><td>' + e(g.telefono || '') + '</td><td>' + e(g.note || '') + '</td><td class="check"></td></tr>';
  };
  var table = function (title, list) {
    var persons = list.reduce(function (s, r) { return s + (+r.persone || 0); }, 0);
    return '<h2>' + e(title) + ' <small>(' + list.length + ' voci, ' + persons + ' persone)</small></h2>' +
      (list.length ? '<table><thead><tr><th>Codice</th><th>Nome</th><th>Dettaglio</th><th>Telefono</th><th>Note</th><th>Arrivato</th></tr></thead><tbody>' + list.map(line).join('') + '</tbody></table>' : '<p>Nessuna.</p>');
  };
  // pasti per fascia
  var slots = {};
  meals.forEach(function (r) { var k = (r.tipo === 'tavolo' ? 'tavolo' : r.chiave) + ' ' + r.fascia; slots[k] = (slots[k] || 0) + (+r.persone || 0); });
  var slotList = Object.keys(slots).sort().map(function (k) { return '<li>' + e(k) + ': ' + slots[k] + ' persone</li>'; }).join('');
  return '<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Lista arrivi ' + e(date) + '</title><style>' +
    '@page{size:A4;margin:12mm}body{font:12px/1.4 Arial,Helvetica,sans-serif;color:#000;margin:0;padding:12px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:18px 0 6px}' +
    'table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eee}.check{width:60px}small{font-weight:normal;color:#444}' +
    '.noprint{margin:12px 0}@media print{.noprint{display:none}}</style></head><body>' +
    '<h1>' + e(CONFIG.rifugio.nome) + ': lista del ' + e(formatDateL_(date, 'it')) + '</h1>' +
    '<p class="noprint"><button onclick="window.print()">Stampa</button></p>' +
    table('Arrivi', arrivals) + table('Già al rifugio', staying) +
    '<h2>Pasti per fascia</h2>' + (slotList ? '<ul>' + slotList + '</ul>' : '<p>Nessuno.</p>') + table('Dettaglio pasti', meals) + table('Servizi extra', extras) +
    '<p><small>Generata il ' + e(nowText_()) + '. Solo prenotazioni confermate.</small></p></body></html>';
}

function arrivalsPdf_(date) {
  var html = arrivalsHtml_(date).replace('<p class="noprint"><button onclick="window.print()">Stampa</button></p>', '');
  return Utilities.newBlob(html, 'text/html', 'arrivi.html').getAs('application/pdf').setName('lista-arrivi-' + date + '.pdf');
}
