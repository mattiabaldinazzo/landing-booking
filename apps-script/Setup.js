/*
  Setup del Foglio del rifugio. Si esegue una volta dall'editor di Apps Script (funzione "setup"),
  e si puo' rieseguire senza danni dopo ogni aggiornamento: non cancella dati.
  Crea: i sei fogli con intestazioni, convalide e protezioni; il segreto per firmare i link;
  i trigger (riepilogo 06:00, coda mail ogni 15 minuti, conservazione ogni notte, modifica del Foglio).
*/
function setup() {
  if (!isOwner_()) throw new Error('Esegui setup dall\'editor con l\'account del rifugio.');
  var ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error('Apri lo script dal Foglio (Estensioni > Apps Script).');
  ss.setSpreadsheetTimeZone(CONFIG.rifugio.fusoOrario);

  var ensure = function (name, cols, widths) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var head = sh.getRange(1, 1, 1, cols.length);
    head.setValues([cols]).setFontWeight('bold').setBackground('#e2d9cb');
    sh.setFrozenRows(1);
    (widths || []).forEach(function (w, i) { if (w) sh.setColumnWidth(i + 1, w); });
    return sh;
  };

  var b = ensure(SHEETS.bookings, BOOKING_COLS, [130, 50, 150, 60, 100, 70, 90, 320, 100, 100, 60, 70, 70, 70, 80, 160, 200, 130, 240, 90, 110, 150, 240]);
  var stateRule = SpreadsheetApp.newDataValidation().requireValueInList(Core.STATES, true).setAllowInvalid(false).build();
  b.getRange(2, BOOKING_COLS.indexOf('stato') + 1, b.getMaxRows() - 1, 1).setDataValidation(stateRule);
  b.getRange(2, 1, b.getMaxRows() - 1, BOOKING_COLS.length).setNumberFormat('@');

  var dateRule = SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).setHelpText('Scrivi una data, es. 25/07/2027').build();
  var yes = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  var numRule = SpreadsheetApp.newDataValidation().requireNumberGreaterThanOrEqualTo(0).setAllowInvalid(false).setHelpText('Un numero, vuoto = valore predefinito').build();

  var r = ensure(SHEETS.rooms, AVAIL_COLS.rooms, [110, 140, 90, 70, 90, 90]);
  r.getRange(2, 1, r.getMaxRows() - 1, 1).setDataValidation(dateRule).setNumberFormat('dd/mm/yyyy');
  r.getRange(2, 2, r.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['*'].concat(CONFIG.camere.map(function (x) { return x.id; })), true).build());
  r.getRange(2, 3, r.getMaxRows() - 1, 1).setDataValidation(numRule);
  r.getRange(2, 4, r.getMaxRows() - 1, 1).setDataValidation(yes);

  var m = ensure(SHEETS.meals, AVAIL_COLS.meals, [110, 120, 80, 90, 70, 90, 90]);
  m.getRange(2, 1, m.getMaxRows() - 1, 1).setDataValidation(dateRule).setNumberFormat('dd/mm/yyyy');
  m.getRange(2, 2, m.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['*', 'colazione', 'pranzo', 'cena', 'tavolo'], true).build());
  var slots = ['*'];
  ['colazione', 'pranzo', 'cena'].forEach(function (k) { if (CONFIG.ristorazione[k].attivo) CONFIG.ristorazione[k].fasce.forEach(function (f) { slots.push(f.ora); }); });
  if (CONFIG.ristorazione.tavoloFuoriOrario.attivo) slots = slots.concat(CONFIG.ristorazione.tavoloFuoriOrario.fasce);
  m.getRange(2, 3, m.getMaxRows() - 1, 1).setNumberFormat('@').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(slots, true).build());
  m.getRange(2, 4, m.getMaxRows() - 1, 1).setDataValidation(numRule);
  m.getRange(2, 5, m.getMaxRows() - 1, 1).setDataValidation(yes);

  var x = ensure(SHEETS.extras, AVAIL_COLS.extras, [110, 140, 90, 70, 90, 90]);
  x.getRange(2, 1, x.getMaxRows() - 1, 1).setDataValidation(dateRule).setNumberFormat('dd/mm/yyyy');
  x.getRange(2, 2, x.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['*'].concat(CONFIG.extra.map(function (e) { return e.id; })), true).build());
  x.getRange(2, 3, x.getMaxRows() - 1, 1).setDataValidation(numRule);
  x.getRange(2, 4, x.getMaxRows() - 1, 1).setDataValidation(yes);

  ensure(SHEETS.queue, QUEUE_COLS, [120, 150, 200, 260, 120, 120, 160, 70, 80, 150, 200]);
  ensure(SHEETS.log, LOG_COLS, [150, 90, 220, 300]);

  // Protezioni: colonne calcolate e fogli dello script con avviso (il proprietario resta l'unico editor)
  var protect = function (range, desc) {
    range.getSheet().getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(function (p) { if (p.getDescription() === desc) p.remove(); });
    range.protect().setDescription(desc).setWarningOnly(true);
  };
  protect(r.getRange('E:F'), 'Calcolate dallo script');
  protect(m.getRange('F:G'), 'Calcolate dallo script');
  protect(x.getRange('E:F'), 'Calcolate dallo script');
  [SHEETS.queue, SHEETS.log].forEach(function (n) {
    var sh = ss.getSheetByName(n);
    sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(function (p) { p.remove(); });
    sh.protect().setDescription('Gestito dallo script').setWarningOnly(true);
  });
  var bp = b.getRange('A:T');
  protect(bp, 'Dati della richiesta: cambia solo stato e nota_gestore');

  // Segreto per firmare i link (non viene mai mostrato)
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('HMAC_SECRET')) props.setProperty('HMAC_SECRET', Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());

  // Trigger: li ricreo da zero per non averne doppi
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('dailySummary').timeBased().everyDays(1).atHour(6).inTimezone(CONFIG.rifugio.fusoOrario).create();
  ScriptApp.newTrigger('processMailQueue').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('retention').timeBased().everyDays(1).atHour(3).inTimezone(CONFIG.rifugio.fusoOrario).create();
  ScriptApp.newTrigger('onSheetEdit').forSpreadsheet(ss).onEdit().create();

  log_('INFO', 'setup_completato', 'versione config ' + CONFIG.rifugio.nome);
  Logger.log('Setup completato. Ora pubblica le due Web App (vedi README, passo 3).');
}

// Ruota il segreto dei link (i link gia' inviati smettono di funzionare)
function rotateSecret() {
  if (!isOwner_()) throw new Error('Non autorizzato');
  PropertiesService.getScriptProperties().setProperty('HMAC_SECRET', Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());
  Logger.log('Segreto rinnovato.');
}
