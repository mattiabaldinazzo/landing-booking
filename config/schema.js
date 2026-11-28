/*
  Validazione della configurazione del rifugio.
  validate(config, { fotoDir, i18n }) restituisce { errors: [...], warnings: [...] }:
  - errors: la build si ferma (campi obbligatori mancanti, valori non ammessi);
  - warnings: la build prosegue (traduzioni mancanti, sostituite dall'italiano).
  Tutti i messaggi sono in italiano e indicano il percorso del campo.
*/
const fs = require('node:fs');
const path = require('node:path');

const LANGS = ['it', 'en', 'de', 'fr', 'es', 'zh', 'ja'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID_RE = /^[a-z][a-z0-9_]{1,30}$/;

function isDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function validate(cfg, opts = {}) {
  const errors = [];
  const warnings = [];
  const langs = Array.isArray(cfg && cfg.lingue) ? cfg.lingue : [];

  const fail = (p, msg) => errors.push(`${p}: ${msg}`);
  const get = (p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), cfg);
  const req = (p, check, msg) => {
    const v = get(p);
    if (v === undefined || v === null || v === '') return fail(p, 'campo obbligatorio mancante');
    if (check && !check(v)) fail(p, msg);
  };
  const str = (v) => typeof v === 'string' && v.trim().length > 0;
  const num = (min, max) => (v) => typeof v === 'number' && isFinite(v) && v >= min && v <= max;
  const int = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max;
  const oneOf = (list) => (v) => list.includes(v);
  const bool = (v) => typeof v === 'boolean';

  // Testo multilingua: italiano obbligatorio, le altre lingue attive solo avviso
  const text = (p, v, required = true) => {
    if (v == null) { if (required) fail(p, 'testo obbligatorio mancante'); return; }
    if (typeof v !== 'object' || Array.isArray(v)) return fail(p, 'deve essere un oggetto { it, en, ... }');
    if (!str(v.it)) return fail(p, 'manca il testo in italiano (it)');
    for (const k of Object.keys(v)) if (!LANGS.includes(k)) fail(p, `lingua "${k}" non riconosciuta`);
    for (const l of langs) if (l !== 'it' && !str(v[l])) warnings.push(`${p}: manca la traduzione "${l}", uso l'italiano`);
  };

  const photo = (p, v) => {
    if (!v || typeof v !== 'object') return fail(p, 'foto mancante');
    if (!str(v.file) || !/^[a-z0-9._-]+\.(jpe?g|png|webp)$/i.test(v.file)) return fail(`${p}.file`, 'nome file non valido (solo lettere, numeri, - e _)');
    if (opts.fotoDir && !fs.existsSync(path.join(opts.fotoDir, v.file))) fail(`${p}.file`, `il file content/foto/${v.file} non esiste`);
    text(`${p}.alt`, v.alt);
  };

  if (!cfg || typeof cfg !== 'object') return { errors: ['la configurazione è vuota o non è un oggetto'], warnings };

  // sito
  req('sito.url', (v) => /^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(v) && !v.endsWith('/'), 'deve iniziare con https:// e non finire con /');
  req('sito.basePath', (v) => /^\/([a-z0-9._-]+\/)*$/i.test(v), 'deve iniziare e finire con / (es. "/" oppure "/nome-repo/")');
  if (cfg.sito && cfg.sito.dominio != null && !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(cfg.sito.dominio)) fail('sito.dominio', 'dominio non valido (es. www.rifugiocimaesempio.it) oppure null');
  if (cfg.sito && cfg.sito.dominio && cfg.sito.basePath !== '/') fail('sito.basePath', 'con un dominio personalizzato deve essere "/"');
  req('sito.immagini.pesoMaxKb', int(30, 1000), 'numero intero tra 30 e 1000');
  req('sito.immagini.larghezze', (v) => Array.isArray(v) && v.length > 0 && v.every(int(200, 3000)), 'elenco di larghezze in pixel tra 200 e 3000');

  // rifugio
  req('rifugio.nome', str, 'testo non vuoto');
  req('rifugio.tipo', oneOf(['rifugio', 'malga', 'agriturismo']), 'valori ammessi: rifugio, malga, agriturismo');
  req('rifugio.indirizzo.via', str, 'testo non vuoto');
  req('rifugio.indirizzo.localita', str, 'testo non vuoto');
  req('rifugio.indirizzo.comune', str, 'testo non vuoto');
  req('rifugio.quota', int(0, 5000), 'numero intero di metri');
  req('rifugio.coordinate.lat', num(-90, 90), 'latitudine tra -90 e 90');
  req('rifugio.coordinate.lng', num(-180, 180), 'longitudine tra -180 e 180');
  req('rifugio.telefono', (v) => /^\+?[0-9 ]{6,20}$/.test(v), 'solo cifre, spazi e + iniziale');
  req('rifugio.mailGestore', (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'indirizzo mail non valido');
  req('rifugio.whatsapp', (v) => /^[0-9]{8,15}$/.test(v), 'solo cifre con prefisso internazionale, senza + (es. 393331234567)');
  req('rifugio.fusoOrario', (v) => v === 'Europe/Rome', 'per ora è supportato solo Europe/Rome');

  // lingue
  if (!Array.isArray(cfg.lingue)) fail('lingue', 'deve essere un elenco, es. ["it", "en"]');
  else {
    for (const l of cfg.lingue) if (!LANGS.includes(l)) fail('lingue', `lingua "${l}" non disponibile (ammesse: ${LANGS.join(', ')})`);
    if (!cfg.lingue.includes('it')) fail('lingue', 'l\'italiano (it) è sempre attivo: aggiungilo');
    if (!cfg.lingue.includes('en')) fail('lingue', 'l\'inglese (en) è sempre attivo: aggiungilo');
    if (new Set(cfg.lingue).size !== cfg.lingue.length) fail('lingue', 'ci sono lingue ripetute');
  }

  // stagioni
  if (!Array.isArray(cfg.stagioni) || !cfg.stagioni.length) fail('stagioni', 'serve almeno un periodo di apertura');
  else cfg.stagioni.forEach((s, i) => {
    if (!isDate(s.dal)) fail(`stagioni.${i}.dal`, 'data non valida (AAAA-MM-GG)');
    if (!isDate(s.al)) fail(`stagioni.${i}.al`, 'data non valida (AAAA-MM-GG)');
    if (isDate(s.dal) && isDate(s.al) && s.al < s.dal) fail(`stagioni.${i}`, 'la fine viene prima dell\'inizio');
    if (s.nome != null) text(`stagioni.${i}.nome`, s.nome, false);
  });
  // pop-up
  const PU = cfg.popup;
  if (!PU || typeof PU !== 'object') fail('popup', 'sezione mancante (usa attivo: false per spegnerlo)');
  else {
    if (typeof PU.attivo !== 'boolean') fail('popup.attivo', 'true o false');
    if (!['fuori_stagione', 'sempre', 'date'].includes(PU.quando)) fail('popup.quando', 'valori ammessi: fuori_stagione, sempre, date');
    if (PU.quando === 'date' && (!isDate(PU.dal) || !isDate(PU.al) || PU.al < PU.dal)) fail('popup.dal', 'con quando "date" servono dal e al validi (AAAA-MM-GG)');
    if (typeof PU.id !== 'string' || !/^[a-z0-9_-]{1,40}$/i.test(PU.id)) fail('popup.id', 'testo breve senza spazi, es. "inverno-2026"');
    if (typeof PU.mostraRiapertura !== 'boolean') fail('popup.mostraRiapertura', 'true o false');
    if (PU.attivo) { text('popup.titolo', PU.titolo); text('popup.testo', PU.testo); }
    if (PU.link != null) {
      if (typeof PU.link.href !== 'string' || !/^(https:\/\/|tel:|mailto:|\/)/.test(PU.link.href)) fail('popup.link.href', 'deve iniziare con https://, tel:, mailto: oppure /');
      text('popup.link.testo', PU.link.testo);
    }
  }

  // api
  const apiUrl = (v) => v === '' || /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(v);
  if (!cfg.api || !apiUrl(cfg.api.urlPubblico)) fail('api.urlPubblico', 'vuoto (demo) oppure https://script.google.com/macros/s/.../exec');
  if (!cfg.api || !apiUrl(cfg.api.urlPannello)) fail('api.urlPannello', 'vuoto oppure https://script.google.com/macros/s/.../exec');

  // moduli
  req('moduli.camere.modalita', oneOf(['interno', 'redirect_cai', 'off']), 'valori ammessi: interno, redirect_cai, off');
  if (get('moduli.camere.modalita') === 'redirect_cai') req('moduli.camere.urlCai', (v) => /^https:\/\//.test(v), 'serve l\'URL https della pagina su Prenota Rifugi CAI');
  req('moduli.ristorazione.attivo', bool, 'true o false');
  req('moduli.extra.attivo', bool, 'true o false');
  req('moduli.mostraDisponibilita', bool, 'true o false');
  req('moduli.mostraStimaPrezzo', bool, 'true o false');
  req('moduli.conferma.modalita', oneOf(['automatica', 'manuale']), 'valori ammessi: automatica, manuale');
  req('moduli.conferma.scadenzaLinkOre', int(1, 720), 'ore tra 1 e 720');
  req('moduli.listaAttesa.attivo', bool, 'true o false');
  req('moduli.listaAttesa.avvisaGestore', bool, 'true o false');

  req('prenotazione.maxNotti', int(1, 60), 'intero tra 1 e 60');
  req('prenotazione.maxPersonePerRichiesta', int(1, 200), 'intero tra 1 e 200');
  req('prenotazione.anticipoMinimoGiorni', int(0, 60), 'intero tra 0 e 60');
  req('prenotazione.finestraGiorni', int(7, 730), 'intero tra 7 e 730');

  const camereOn = get('moduli.camere.modalita') === 'interno';
  if (camereOn) {
    req('rifugio.cin', (v) => /^[A-Z0-9]{8,30}$/.test(v), 'il CIN è obbligatorio con il modulo camere: solo lettere maiuscole e cifre');
    if (!Array.isArray(cfg.camere) || !cfg.camere.length) fail('camere', 'serve almeno una tipologia con modalità "interno"');
  }
  const ids = new Set();
  (cfg.camere || []).forEach((r, i) => {
    const p = `camere.${i}`;
    if (!ID_RE.test(r.id || '')) fail(`${p}.id`, 'id non valido (minuscole, cifre e _, es. "doppia")');
    if (ids.has(r.id)) fail(`${p}.id`, `id "${r.id}" ripetuto`);
    ids.add(r.id);
    if (!['posto_letto', 'camera_intera'].includes(r.prenotazione)) fail(`${p}.prenotazione`, 'valori ammessi: posto_letto, camera_intera');
    if (!Number.isInteger(r.capienza) || r.capienza < 1 || r.capienza > 500) fail(`${p}.capienza`, 'intero tra 1 e 500');
    if (!(typeof r.prezzoPersonaNotte === 'number' && r.prezzoPersonaNotte >= 0)) fail(`${p}.prezzoPersonaNotte`, 'prezzo in euro (numero >= 0)');
    if (r.prenotazione === 'camera_intera') {
      if (!Number.isInteger(r.personeMin) || r.personeMin < 1) fail(`${p}.personeMin`, 'intero >= 1');
      if (!Number.isInteger(r.personeMax) || r.personeMax < r.personeMin) fail(`${p}.personeMax`, 'intero >= personeMin');
    }
    text(`${p}.nome`, r.nome);
    text(`${p}.descrizione`, r.descrizione);
    if (!Array.isArray(r.foto) || !r.foto.length) fail(`${p}.foto`, 'serve almeno una foto');
    else r.foto.forEach((f, k) => photo(`${p}.foto.${k}`, f));
    (r.inclusi || []).forEach((t, k) => text(`${p}.inclusi.${k}`, t));
    (r.promozioni || []).forEach((pr, k) => {
      const q = `${p}.promozioni.${k}`;
      if (!isDate(pr.dal) || !isDate(pr.al) || pr.al < pr.dal) fail(q, 'date dal/al non valide');
      if (!['percentuale', 'importo'].includes(pr.tipo)) fail(`${q}.tipo`, 'valori ammessi: percentuale, importo');
      if (pr.tipo === 'percentuale' && !(pr.valore > 0 && pr.valore <= 100)) fail(`${q}.valore`, 'percentuale tra 1 e 100');
      if (pr.tipo === 'importo' && !(pr.valore > 0)) fail(`${q}.valore`, 'importo in euro maggiore di 0');
      if (typeof pr.cumulabile !== 'boolean') fail(`${q}.cumulabile`, 'true o false');
      text(`${q}.etichetta`, pr.etichetta);
    });
  });

  const extraIds = new Set();
  (cfg.extra || []).forEach((x, i) => {
    const p = `extra.${i}`;
    if (!ID_RE.test(x.id || '')) fail(`${p}.id`, 'id non valido');
    if (extraIds.has(x.id)) fail(`${p}.id`, `id "${x.id}" ripetuto`);
    extraIds.add(x.id);
    if (!['persona', 'persona_notte', 'prenotazione', 'notte'].includes(x.unita)) fail(`${p}.unita`, 'valori ammessi: persona, persona_notte, prenotazione, notte');
    if (!(typeof x.prezzo === 'number' && x.prezzo >= 0)) fail(`${p}.prezzo`, 'prezzo in euro (anche 0)');
    if (!['quantita', 'illimitata', 'non_gestita'].includes(x.disponibilita)) fail(`${p}.disponibilita`, 'valori ammessi: quantita, illimitata, non_gestita');
    if (x.disponibilita === 'quantita' && !(Number.isInteger(x.quantitaPredefinita) && x.quantitaPredefinita >= 0)) fail(`${p}.quantitaPredefinita`, 'intero >= 0');
    text(`${p}.nome`, x.nome);
    text(`${p}.descrizione`, x.descrizione, false);
  });
  if (get('moduli.extra.attivo') && !(cfg.extra || []).length) fail('extra', 'modulo extra attivo ma nessun servizio configurato');

  const R = cfg.ristorazione || {};
  const days = (p, v) => { if (!Array.isArray(v) || !v.length || !v.every(int(0, 6))) fail(p, 'elenco di giorni 0-6 (0 = domenica)'); };
  ['colazione', 'pranzo', 'cena'].forEach((m) => {
    const s = R[m];
    const p = `ristorazione.${m}`;
    if (!s) return fail(p, 'sezione mancante (usa attivo: false per spegnerla)');
    if (typeof s.attivo !== 'boolean') fail(`${p}.attivo`, 'true o false');
    if (!s.attivo) return;
    days(`${p}.giorni`, s.giorni);
    if (!TIME_RE.test(s.dalle || '') || !TIME_RE.test(s.alle || '')) fail(`${p}.dalle`, 'servono dalle e alle in formato HH:MM');
    if (!Array.isArray(s.fasce) || !s.fasce.length) fail(`${p}.fasce`, 'serve almeno una fascia');
    else s.fasce.forEach((f, k) => {
      if (!TIME_RE.test(f.ora)) fail(`${p}.fasce.${k}.ora`, 'orario HH:MM');
      if (!Number.isInteger(f.capienza) || f.capienza < 1) fail(`${p}.fasce.${k}.capienza`, 'intero >= 1');
    });
    if (s.prezzoPersona != null && !(typeof s.prezzoPersona === 'number' && s.prezzoPersona >= 0)) fail(`${p}.prezzoPersona`, 'prezzo in euro oppure null');
  });
  const tv = R.tavoloFuoriOrario;
  if (!tv) fail('ristorazione.tavoloFuoriOrario', 'sezione mancante (usa attivo: false per spegnerla)');
  else if (tv.attivo) {
    days('ristorazione.tavoloFuoriOrario.giorni', tv.giorni);
    if (!TIME_RE.test(tv.dalle || '') || !TIME_RE.test(tv.alle || '')) fail('ristorazione.tavoloFuoriOrario.dalle', 'servono dalle e alle in formato HH:MM');
    if (!Array.isArray(tv.fasce) || !tv.fasce.length || !tv.fasce.every((t) => TIME_RE.test(t))) fail('ristorazione.tavoloFuoriOrario.fasce', 'elenco di orari HH:MM');
    else {
      const main = ['colazione', 'pranzo', 'cena'].flatMap((m) => (R[m] && R[m].attivo ? R[m].fasce.map((f) => f.ora) : []));
      tv.fasce.forEach((t) => { if (main.includes(t)) fail('ristorazione.tavoloFuoriOrario.fasce', `l'orario ${t} coincide con un pasto: il tavolo è fuori orario`); });
    }
    if (!Number.isInteger(tv.tavoliPerFascia) || tv.tavoliPerFascia < 1) fail('ristorazione.tavoloFuoriOrario.tavoliPerFascia', 'intero >= 1');
    if (!Number.isInteger(tv.personeMaxTavolo) || tv.personeMaxTavolo < 1) fail('ristorazione.tavoloFuoriOrario.personeMaxTavolo', 'intero >= 1');
  }

  req('mail.sogliaAvviso', int(0, 1000), 'intero tra 0 e 1000');
  req('mail.brevo.attivo', bool, 'true o false');
  if (get('mail.brevo.attivo')) req('mail.brevo.mittente', (v) => /^[^\s@]+@[^\s@]+$/.test(v), 'mail del mittente verificata su Brevo');

  req('privacy.giorniConservazione', int(1, 3650), 'intero di giorni');
  req('privacy.titolare', str, 'ragione sociale del titolare');
  req('privacy.sede', str, 'sede del titolare');
  req('privacy.piva', str, 'partita IVA o codice fiscale');

  req('antispam.secondiMinimi', int(0, 60), 'intero tra 0 e 60');
  req('antispam.richiestePerMailOra', int(1, 100), 'intero tra 1 e 100');
  req('antispam.richiesteGlobaliMinuto', int(1, 1000), 'intero tra 1 e 1000');

  // landing
  const L = cfg.landing || {};
  text('landing.descrizione', L.descrizione);
  text('landing.presentazione', L.presentazione);
  const A = L.arrivo || {};
  text('landing.arrivo.descrizione', A.descrizione);
  if (!Array.isArray(A.percorsi) || !A.percorsi.length) fail('landing.arrivo.percorsi', 'serve almeno un percorso');
  else A.percorsi.forEach((t, i) => text(`landing.arrivo.percorsi.${i}`, t));
  if (A.mappaScaricabile != null) {
    if (!/^[a-z0-9._-]+\.[a-z0-9]{2,5}$/i.test(A.mappaScaricabile)) fail('landing.arrivo.mappaScaricabile', 'nome file non valido (lettere, cifre, - e _) oppure null');
    else if (opts.downloadDir && !fs.existsSync(path.join(opts.downloadDir, A.mappaScaricabile))) fail('landing.arrivo.mappaScaricabile', `il file content/download/${A.mappaScaricabile} non esiste`);
  }
  if (!Array.isArray(L.orari)) fail('landing.orari', 'elenco di orari');
  else L.orari.forEach((o, i) => { text(`landing.orari.${i}.giorni`, o.giorni); if (!str(o.ore)) fail(`landing.orari.${i}.ore`, 'testo non vuoto'); });
  text('landing.camereDescrizione', L.camereDescrizione);
  (L.regolamento || []).forEach((t, i) => text(`landing.regolamento.${i}`, t));
  const C = L.cucina || {};
  text('landing.cucina.descrizione', C.descrizione);
  if (!C.menu || typeof C.menu.attivo !== 'boolean') fail('landing.cucina.menu.attivo', 'true o false');
  else (C.menu.piatti || []).forEach((m, i) => { text(`landing.cucina.menu.piatti.${i}.nome`, m.nome); if (!(typeof m.prezzo === 'number' && m.prezzo >= 0)) fail(`landing.cucina.menu.piatti.${i}.prezzo`, 'prezzo in euro'); });
  const F = L.foto || {};
  if (!Array.isArray(F.galleria) || F.galleria.length < 3 || F.galleria.length > 8) fail('landing.foto.galleria', 'servono da 3 a 8 foto per il carosello');
  else F.galleria.forEach((f, i) => photo(`landing.foto.galleria.${i}`, f));
  if (!Array.isArray(F.cucina) || F.cucina.length < 1 || F.cucina.length > 8) fail('landing.foto.cucina', 'servono da 1 a 8 foto');
  else F.cucina.forEach((f, i) => photo(`landing.foto.cucina.${i}`, f));
  if (!Array.isArray(F.rifugio) || F.rifugio.length < 1 || F.rifugio.length > 8) fail('landing.foto.rifugio', 'servono da 1 a 8 foto');
  else F.rifugio.forEach((f, i) => photo(`landing.foto.rifugio.${i}`, f));

  // file di traduzione: tutte le chiavi dell'italiano devono esistere in ogni lingua
  if (opts.i18n) {
    const keys = (o, pre = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${pre}${k}.`) : [`${pre}${k}`]));
    const base = new Set(keys(opts.i18n.it || {}));
    for (const l of LANGS) {
      const d = opts.i18n[l];
      if (!d) { fail(`i18n/${l}.json`, 'file mancante'); continue; }
      const have = new Set(keys(d));
      for (const k of base) if (!have.has(k)) fail(`i18n/${l}.json`, `manca la chiave "${k}"`);
    }
  }

  return { errors, warnings };
}

module.exports = { validate, LANGS };
