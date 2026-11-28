/*
  Lavori programmati (trigger creati da setup):
  - dailySummary   ogni giorno alle 06:00 (Europe/Rome): arrivi, pasti per fascia, extra, richieste in attesa,
                   con il PDF della lista arrivi in allegato;
  - processMailQueue ogni 15 minuti (in Mail.js);
  - retention      ogni notte: anonimizza i dati personali delle prenotazioni passate e pulisce la coda mail.
  Sono funzioni "pubbliche" (i trigger non possono chiamare funzioni con "_"), quindi controllano il proprietario.
*/

function dailySummary(ev) {
  if (!isOwnerOrTrigger_(ev)) throw new Error('Non autorizzato');
  var date = today_();
  var e = Core.escapeHtml;
  var groups = groupBookings_(readBookings_());
  var pending = groups.filter(function (g) { return g.stato === 'in_attesa'; });
  var waiting = groups.filter(function (g) { return g.stato === 'lista_attesa' && g.end >= date; });
  var body = arrivalsHtml_(date).replace(/^[\s\S]*<body>/, '').replace(/<\/body>[\s\S]*$/, '').replace('<p class="noprint"><button onclick="window.print()">Stampa</button></p>', '');
  var pend = function (title, list) {
    return '<h2>' + e(title) + ' (' + list.length + ')</h2>' + (list.length ? '<ul>' + list.map(function (g) { return '<li><strong>' + e(g.code) + '</strong> ' + e(g.nome) + ': ' + e(g.items.join('; ')) + '</li>'; }).join('') + '</ul>' : '<p>Nessuna.</p>');
  };
  var html = mailShell_('it', 'Riepilogo del ' + formatDateL_(date, 'it'), body + pend('Richieste da confermare', pending) + pend('Lista d\'attesa (prospect)', waiting) +
    (CONFIG.api.urlPannello ? '<p><a href="' + e(CONFIG.api.urlPannello) + '">Apri il pannello</a></p>' : '') +
    '<p style="font-size:13px;color:#5a5c53">Mail rimaste oggi: ' + quotaLeft_() + '. In coda: ' + queueCount_() + '.</p>');
  var text = 'Riepilogo del ' + date + '\nRichieste da confermare: ' + pending.length + '\nLista d\'attesa: ' + waiting.length + '\nLa lista arrivi è nel PDF allegato.';
  var res = sendMail_({ to: CONFIG.rifugio.mailGestore, subject: 'Riepilogo ' + date + ': ' + pending.length + ' da confermare', html: html, text: text, attachments: [arrivalsPdf_(date)] });
  if (res === 'in_coda') {
    // la coda non porta allegati: il PDF resta disponibile nel pannello (lista arrivi)
    log_('ATTENZIONE', 'riepilogo_in_coda_senza_pdf', date);
  }
}

// Anonimizza nome, mail, telefono, note e intolleranze delle prenotazioni finite da piu' di N giorni
function retention(ev) {
  if (!isOwnerOrTrigger_(ev)) throw new Error('Non autorizzato');
  var limit = Core.addDays(today_(), -CONFIG.privacy.giorniConservazione);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return;
  try {
    var sh = sheet_(SHEETS.bookings);
    var rows = readBookings_();
    // l'ultima data di ogni richiesta (tutte le voci devono essere passate)
    var last = {};
    rows.forEach(function (r) { var end = r.al || r.dal; if (!last[r.codice] || end > last[r.codice]) last[r.codice] = end; });
    var cols = ['nome', 'email', 'telefono', 'note', 'intolleranze'].map(function (c) { return BOOKING_COLS.indexOf(c) + 1; });
    var count = 0;
    rows.forEach(function (r) {
      if (!last[r.codice] || last[r.codice] >= limit || r.nome === 'anonimizzato') return;
      cols.forEach(function (c, i) { sh.getRange(r._row, c).setValue(i === 0 ? 'anonimizzato' : ''); });
      count++;
    });
    // coda mail: le mail inviate o scartate contengono dati personali, si cancellano dopo 7 giorni
    var q = sheet_(SHEETS.queue);
    if (q.getLastRow() > 1) {
      var data = q.getRange(2, 1, q.getLastRow() - 1, QUEUE_COLS.length).getValues();
      var cut = Utilities.formatDate(new Date(Date.now() - 7 * 86400000), tz_(), 'yyyy-MM-dd');
      for (var i = data.length - 1; i >= 0; i--) {
        if (data[i][8] !== 'in_coda' && String(data[i][1]).slice(0, 10) < cut) q.deleteRow(i + 2);
      }
    }
    if (count) log_('INFO', 'anonimizzate_righe', count);
  } finally { lock.releaseLock(); }
}
