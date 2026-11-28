/*
  Invio mail con controllo della quota.
  - Prima di ogni invio: MailApp.getRemainingDailyQuota(). Se basta, invia con MailApp.
  - Se non basta: Brevo (solo se attivo in config e con la chiave nelle proprieta' dello script),
    altrimenti la mail va nel foglio Coda_Mail e il trigger processMailQueue la reinvia appena possibile.
  - Nessuna mail va persa: anche un errore di invio rimette la mail in coda.
  - Sotto la soglia configurata: un avviso al gestore al giorno, e l'API segnala "quota bassa" al sito.
*/
var BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

function quotaLeft_() {
  try { return MailApp.getRemainingDailyQuota(); } catch (e) { return 0; }
}

function quotaLow_() { return quotaLeft_() <= CONFIG.mail.sogliaAvviso; }

// msg: { to, subject, html, text, replyTo, attachments }
function sendMail_(msg) {
  var plan = Core.planSend(quotaLeft_(), 1, brevoOn_() && !msg.attachments);
  try {
    if (plan === 'mailapp') {
      MailApp.sendEmail({ to: msg.to, subject: msg.subject, htmlBody: msg.html, body: msg.text, name: CONFIG.rifugio.nome, replyTo: msg.replyTo || CONFIG.rifugio.mailGestore, attachments: msg.attachments || [] });
      afterSend_();
      return 'inviata';
    }
    if (plan === 'brevo' && sendBrevo_(msg)) return 'inviata_brevo';
  } catch (e) {
    log_('ERRORE', 'mail_non_inviata', e.message);
  }
  enqueue_(msg);
  return 'in_coda';
}

function brevoOn_() {
  return !!(CONFIG.mail.brevo && CONFIG.mail.brevo.attivo && PropertiesService.getScriptProperties().getProperty('BREVO_API_KEY'));
}

function sendBrevo_(msg) {
  var key = PropertiesService.getScriptProperties().getProperty('BREVO_API_KEY');
  var res = UrlFetchApp.fetch(BREVO_URL, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'api-key': key, accept: 'application/json' },
    payload: JSON.stringify({
      sender: { name: CONFIG.rifugio.nome, email: CONFIG.mail.brevo.mittente },
      to: [{ email: msg.to }], replyTo: { email: msg.replyTo || CONFIG.rifugio.mailGestore },
      subject: msg.subject, htmlContent: msg.html, textContent: msg.text
    })
  });
  var ok = res.getResponseCode() >= 200 && res.getResponseCode() < 300;
  if (!ok) log_('ERRORE', 'brevo', 'HTTP ' + res.getResponseCode());
  return ok;
}

function enqueue_(msg) {
  var sh = sheet_(SHEETS.queue);
  sh.appendRow([Utilities.getUuid(), nowText_(), msg.to, Core.sheetSafe(msg.subject), Core.sheetSafe(msg.html), Core.sheetSafe(msg.text), msg.replyTo || '', 0, 'in_coda', '', '']);
  log_('INFO', 'mail_in_coda', msg.subject.replace(/[^A-Z0-9-]/g, ' ').trim().slice(-14));
}

// Avviso di quota bassa: al massimo una volta al giorno
function afterSend_() {
  if (!quotaLow_()) return;
  var props = PropertiesService.getScriptProperties();
  var day = today_();
  if (props.getProperty('QUOTA_ALERT_DAY') === day) return;
  props.setProperty('QUOTA_ALERT_DAY', day);
  if (quotaLeft_() < 1) return;
  var text = 'Restano ' + quotaLeft_() + ' mail per oggi sull\'account del rifugio. Le prossime mail andranno in coda e partiranno appena la quota si azzera (24 ore dopo il primo invio). Il sito avvisa i clienti che la risposta arriva entro 24 ore.';
  MailApp.sendEmail({ to: CONFIG.rifugio.mailGestore, subject: 'Avviso: quota mail quasi esaurita', body: text, htmlBody: '<p>' + Core.escapeHtml(text) + '</p>', name: CONFIG.rifugio.nome });
}

// Trigger ogni 15 minuti: reinvia le mail in coda finche' c'e' quota
function processMailQueue(e) {
  if (!isOwnerOrTrigger_(e)) throw new Error('Non autorizzato');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    var sh = sheet_(SHEETS.queue);
    if (sh.getLastRow() < 2) return;
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, QUEUE_COLS.length).getValues();
    for (var i = 0; i < data.length; i++) {
      var r = data[i];
      if (r[8] !== 'in_coda') continue;
      if (quotaLeft_() < 1) break;
      var row = i + 2;
      var unq = function (s) { return String(s).replace(/^'/, ''); };
      try {
        MailApp.sendEmail({ to: r[2], subject: unq(r[3]), htmlBody: unq(r[4]), body: unq(r[5]), name: CONFIG.rifugio.nome, replyTo: r[6] || CONFIG.rifugio.mailGestore });
        sh.getRange(row, 8, 1, 4).setValues([[+r[7] + 1, 'inviata', nowText_(), '']]);
      } catch (e) {
        var tries = +r[7] + 1;
        sh.getRange(row, 8, 1, 4).setValues([[tries, tries >= 20 ? 'errore' : 'in_coda', '', String(e.message).slice(0, 200)]]);
        if (tries >= 20) log_('ERRORE', 'mail_scartata_dopo_20_tentativi', r[0]);
      }
    }
  } finally { lock.releaseLock(); }
}

/* ---------------------------------------------------------------- modelli */

function mailShell_(lang, title, bodyHtml) {
  return '<!doctype html><html lang="' + lang + '"><body style="margin:0;background:#efe9e0;font-family:Arial,Helvetica,sans-serif;color:#22261f">' +
    '<div style="max-width:560px;margin:0 auto;padding:24px">' +
    '<p style="font-size:18px;margin:0 0 16px"><strong>' + Core.escapeHtml(CONFIG.rifugio.nome) + '</strong></p>' +
    '<div style="background:#ffffff;border-radius:8px;padding:24px;font-size:16px;line-height:1.5">' +
    (title ? '<h1 style="font-size:22px;margin:0 0 16px;font-weight:normal">' + Core.escapeHtml(title) + '</h1>' : '') +
    bodyHtml + '</div></div></body></html>';
}

function waLink_(lang) {
  return 'https://wa.me/' + CONFIG.rifugio.whatsapp;
}

function privacyUrl_(lang) { return CONFIG.sito.url + '/' + lang + '/privacy/'; }

// Mail al cliente con l'esito (confermata, rifiutata, annullata), nella sua lingua
function mailCustomerOutcome_(code, status, note) {
  var rows = bookingsByCode_(code);
  if (!rows.length) return 'nessuna_riga';
  var r0 = rows[0];
  var lang = CONFIG.lingue.indexOf(r0.lingua) >= 0 ? r0.lingua : 'it';
  var S = I18N[lang].mail;
  var fill = function (s, v) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : m; }); };
  var key = { confermata: 'confermata', rifiutata: 'rifiutata', annullata: 'annullata' }[status];
  if (!key) return 'stato_senza_mail';
  var subj = fill(S['oggetto' + key.charAt(0).toUpperCase() + key.slice(1)], { codice: code });
  var items = itemsOfRows_(rows);
  var lines = items.map(function (it) { return describeItem_(it, lang); });
  var total = rows.reduce(function (s, r) { return s + (+String(r.stima_eur).replace(',', '.') || 0); }, 0);
  var tel = CONFIG.rifugio.telefono;
  var e = Core.escapeHtml;
  var html = '<p>' + e(fill(S.saluto, { nome: String(r0.nome).replace(/^'/, '') })) + '</p>' +
    '<p>' + e(fill(S[key], { rifugio: CONFIG.rifugio.nome })) + '</p>' +
    (note ? '<p><strong>' + e(S.notaGestore) + ':</strong> ' + e(note) + '</p>' : '') +
    '<p style="margin:16px 0 4px;color:#5a5c53">' + e(S.codice) + '</p><p style="font-size:22px;letter-spacing:1px;margin:0"><strong>' + e(code) + '</strong></p>' +
    '<p style="margin:16px 0 4px;color:#5a5c53">' + e(S.dettagli) + '</p><ul style="padding-left:20px;margin:0">' + lines.map(function (l) { return '<li>' + e(l) + '</li>'; }).join('') + '</ul>' +
    (status === 'confermata' && CONFIG.moduli.mostraStimaPrezzo && total > 0 ? '<p>' + e(S.stima) + ': ' + e(total.toFixed(2).replace('.', lang === 'en' ? '.' : ',')) + ' €</p><p>' + e(S.pagamento) + '</p>' : '') +
    '<p>' + e(fill(S.contatti, { tel: tel })) + '</p>' +
    '<p><a href="' + e(waLink_(lang)) + '" style="color:#2e5b44">' + e(S.whatsapp) + '</a> · <a href="tel:' + e(tel.replace(/\s+/g, '')) + '" style="color:#2e5b44">' + e(tel) + '</a></p>' +
    '<p>' + e(fill(S.firma, { rifugio: CONFIG.rifugio.nome })) + '</p>' +
    '<p style="font-size:13px;color:#5a5c53">' + e(fill(S.privacy, { link: privacyUrl_(lang) })) + '</p>';
  var text = [fill(S.saluto, { nome: r0.nome }), fill(S[key], { rifugio: CONFIG.rifugio.nome }), note ? S.notaGestore + ': ' + note : '',
    S.codice + ': ' + code, S.dettagli + ':', lines.map(function (l) { return '- ' + l; }).join('\n'),
    fill(S.contatti, { tel: tel }), 'WhatsApp: ' + waLink_(lang), fill(S.firma, { rifugio: CONFIG.rifugio.nome }), fill(S.privacy, { link: privacyUrl_(lang) })].filter(Boolean).join('\n\n');
  return sendMail_({ to: String(r0.email), subject: subj, html: mailShell_(lang, subj, html), text: text, replyTo: CONFIG.rifugio.mailGestore });
}

// Mail al gestore (sempre in italiano) con i pulsanti firmati Conferma / Rifiuta (o Archivia per la lista d'attesa)
function mailManagerRequest_(code, problems) {
  var rows = bookingsByCode_(code);
  if (!rows.length) return 'nessuna_riga';
  var r0 = rows[0];
  var e = Core.escapeHtml;
  var isWait = r0.stato === 'lista_attesa';
  var hours = CONFIG.moduli.conferma.scadenzaLinkOre;
  var exp = Date.now() + hours * 3600000;
  var link = function (action) { return CONFIG.api.urlPubblico + '?a=decidi&t=' + encodeURIComponent(signLink_(code, action, exp)); };
  var btn = function (href, label, primary) {
    return '<a href="' + e(href) + '" style="display:inline-block;padding:12px 20px;margin:4px 8px 4px 0;border-radius:4px;text-decoration:none;' +
      (primary ? 'background:#2e5b44;color:#ffffff' : 'background:#ffffff;color:#22261f;border:1px solid #22261f') + '">' + e(label) + '</a>';
  };
  var items = itemsOfRows_(rows).map(function (it) { return describeItem_(it, 'it'); });
  var subj = (isWait ? 'Lista d\'attesa ' : 'Nuova richiesta ') + code + ': ' + String(r0.nome).replace(/^'/, '');
  var warn = problems && problems.length ? '<p style="background:#fbe9e2;padding:12px;border-radius:4px"><strong>Attenzione:</strong> oltre la capienza per ' + e(problemsIt_(problems)) + '.</p>' : '';
  var html = '<p>' + (isWait ? 'Un cliente chiede di entrare in lista d\'attesa (prospect). Contattalo tu se si liberano posti.' : 'Nuova richiesta di prenotazione da confermare.') + '</p>' + warn +
    '<p style="margin:16px 0 4px;color:#5a5c53">Codice</p><p style="font-size:22px;margin:0"><strong>' + e(code) + '</strong></p>' +
    '<ul style="padding-left:20px">' + items.map(function (l) { return '<li>' + e(l) + '</li>'; }).join('') + '</ul>' +
    '<p>' + e(String(r0.nome).replace(/^'/, '')) + '<br><a href="mailto:' + e(r0.email) + '">' + e(r0.email) + '</a>' + (r0.telefono ? '<br>' + e(String(r0.telefono).replace(/^'/, '')) : '') +
    '<br>Lingua: ' + e(r0.lingua) + (r0.intolleranze === 'sì' ? '<br><strong>Allergie o intolleranze nel gruppo: chiedi di persona.</strong>' : '') + '</p>' +
    (r0.note ? '<p>Note del cliente: ' + e(String(r0.note).replace(/^'/, '')) + '</p>' : '') +
    '<p>' + btn(link('conferma'), 'Conferma', true) + btn(link(isWait ? 'archivia' : 'rifiuta'), isWait ? 'Archivia' : 'Rifiuta', false) + '</p>' +
    '<p style="font-size:13px;color:#5a5c53">I pulsanti scadono tra ' + hours + ' ore. Dopo, usa il pannello o cambia lo stato nel Foglio. Il cliente riceve in automatico la mail con l\'esito nella sua lingua.</p>' +
    (CONFIG.api.urlPannello ? '<p><a href="' + e(CONFIG.api.urlPannello) + '">Apri il pannello</a></p>' : '');
  var text = subj + '\n\n' + items.join('\n') + '\n\nConferma: ' + link('conferma') + '\n' + (isWait ? 'Archivia: ' + link('archivia') : 'Rifiuta: ' + link('rifiuta'));
  return sendMail_({ to: CONFIG.rifugio.mailGestore, subject: subj, html: mailShell_('it', '', html), text: text, replyTo: String(r0.email) });
}

function problemsIt_(problems) {
  return problems.slice(0, 5).map(function (p) {
    var name = p.key;
    if (p.pool === 'rooms') { var r = Core.findById(CONFIG.camere, p.key); name = r ? r.nome.it : p.key; }
    if (p.pool === 'meals') name = p.key.replace('|', ' ');
    if (p.pool === 'tables') name = 'tavolo ' + p.key;
    if (p.pool === 'extras') { var x = Core.findById(CONFIG.extra, p.key); name = x ? x.nome.it : p.key; }
    return name + ' il ' + formatDateL_(p.date, 'it') + ' (liberi ' + p.free + ', richiesti ' + p.need + ')';
  }).join('; ');
}
