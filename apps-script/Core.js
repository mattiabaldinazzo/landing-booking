// FILE GENERATO da scripts/sync-shared.mjs: non modificarlo a mano, rilancia "npm run build".
/*
  Logica condivisa: prezzi, promozioni, disponibilita', validazione, firma dei link.

  Lo stesso file gira in tre posti:
  - nel browser (la build lo unisce a booking.js);
  - in Google Apps Script (scripts/sync-shared.mjs lo copia in apps-script/Core.js);
  - nei test Node (require).
  Per questo non usa moduli ES, non accede alla rete e non legge l'ora da solo:
  tutto quello che serve (data di oggi, funzione HMAC, byte casuali) arriva come parametro.

  Importi: sempre in centesimi interi, per evitare errori di arrotondamento.
  Date: stringhe AAAA-MM-GG, calcoli in giorni UTC.
*/
var Core = (function () {
  'use strict';

  var LANGS = ['it', 'en', 'de', 'fr', 'es', 'zh', 'ja'];
  var STATES = ['in_attesa', 'confermata', 'rifiutata', 'annullata', 'lista_attesa', 'archiviata'];
  var ITEM_TYPES = ['camera', 'pasto', 'tavolo', 'extra'];
  var MEALS = ['colazione', 'pranzo', 'cena'];
  var EXTRA_UNITS = ['persona', 'persona_notte', 'prenotazione', 'notte'];
  var MAX_ITEMS = 12;

  /* ------------------------------------------------------------------ date */

  var DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  var TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

  function isISODate(s) {
    if (typeof s !== 'string') return false;
    var m = DATE_RE.exec(s);
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }

  function toDay(s) {
    var m = DATE_RE.exec(s);
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }

  function fromDay(n) {
    var d = new Date(n * 86400000);
    var mm = d.getUTCMonth() + 1;
    var dd = d.getUTCDate();
    return d.getUTCFullYear() + '-' + (mm < 10 ? '0' : '') + mm + '-' + (dd < 10 ? '0' : '') + dd;
  }

  function addDays(s, n) { return fromDay(toDay(s) + n); }
  function diffDays(a, b) { return toDay(b) - toDay(a); }
  function weekday(s) { return new Date(toDay(s) * 86400000).getUTCDay(); }

  // Le notti di un soggiorno: dal giorno di arrivo (compreso) a quello di partenza (escluso)
  function nightsList(from, to) {
    var out = [];
    for (var d = toDay(from), e = toDay(to); d < e; d++) out.push(fromDay(d));
    return out;
  }

  function inRange(date, from, to) { return date >= from && date <= to; }

  function inSeason(date, seasons) {
    if (!seasons || !seasons.length) return true;
    for (var i = 0; i < seasons.length; i++) if (inRange(date, seasons[i].dal, seasons[i].al)) return true;
    return false;
  }

  /* ------------------------------------------------------------------ testi */

  function pick(obj, lang) {
    if (obj == null) return '';
    if (typeof obj === 'string') return obj;
    return obj[lang] || obj.it || '';
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Un testo che inizia con = + - @ verrebbe letto da Fogli come formula: lo neutralizzo
  function sheetSafe(v) {
    if (typeof v !== 'string') return v;
    return /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
  }

  // Toglie caratteri di controllo e spazi ai bordi; tiene a capo e tab solo se multiline
  function cleanText(v, multiline) {
    if (typeof v !== 'string') return '';
    var s = multiline ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
                      : v.replace(/[\u0000-\u001F\u007F]/g, ' ');
    s = s.replace(/[‪-‮⁦-⁩]/g, ''); // niente caratteri di direzione del testo
    return s.trim();
  }

  function formatEuro(cents, lang) {
    var v = (cents / 100).toFixed(2);
    var parts = v.split('.');
    var sep = (lang === 'en' || lang === 'zh' || lang === 'ja') ? '.' : ',';
    var thou = (lang === 'en' || lang === 'zh' || lang === 'ja') ? ',' : '.';
    var int = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thou);
    return (parts[1] === '00' ? int : int + sep + parts[1]) + ' €';
  }

  /* ------------------------------------------------------------------ promozioni e prezzi */

  function applyPromos(baseCents, promos) {
    var pct = promos.filter(function (p) { return p.tipo === 'percentuale'; });
    var amt = promos.filter(function (p) { return p.tipo === 'importo'; });
    var p = baseCents;
    pct.forEach(function (x) { p = Math.round(p * (100 - x.valore) / 100); });
    amt.forEach(function (x) { p = p - Math.round(x.valore * 100); });
    return Math.max(0, p);
  }

  /*
    Regola delle promozioni sovrapposte, notte per notte:
    - A: ogni promozione non cumulabile, da sola;
    - B: tutte le cumulabili insieme (prima le percentuali, poi gli importi);
    vince l'opzione con il prezzo piu' basso. A parita' vince quella con meno promozioni.
    Il prezzo non scende mai sotto zero.
  */
  function nightPrice(baseCents, date, promos) {
    var active = (promos || []).filter(function (p) { return inRange(date, p.dal, p.al); });
    var best = { cents: baseCents, promos: [] };
    var consider = function (list) {
      var c = applyPromos(baseCents, list);
      if (c < best.cents || (c === best.cents && list.length < best.promos.length && list.length)) best = { cents: c, promos: list };
    };
    active.filter(function (p) { return !p.cumulabile; }).forEach(function (p) { consider([p]); });
    var cum = active.filter(function (p) { return p.cumulabile; });
    if (cum.length) consider(cum);
    return best;
  }

  function findById(list, id) {
    for (var i = 0; i < (list || []).length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  // Preventivo di una voce. Restituisce null se la voce non ha un prezzo (es. pasto senza prezzo)
  function quoteItem(cfg, item) {
    if (item.type === 'camera') {
      var room = findById(cfg.camere, item.roomId);
      var base = Math.round(room.prezzoPersonaNotte * 100);
      var nights = nightsList(item.from, item.to).map(function (d) {
        var np = nightPrice(base, d, room.promozioni);
        return { date: d, cents: np.cents, promos: np.promos.map(function (p) { return p.etichetta; }) };
      });
      var perPerson = nights.reduce(function (s, n) { return s + n.cents; }, 0);
      return { cents: perPerson * item.persons, nights: nights };
    }
    if (item.type === 'pasto') {
      var svc = cfg.ristorazione[item.service];
      if (svc.prezzoPersona == null) return null;
      return { cents: Math.round(svc.prezzoPersona * 100) * item.persons };
    }
    if (item.type === 'extra') {
      var ex = findById(cfg.extra, item.extraId);
      var unit = Math.round(ex.prezzo * 100);
      var n = item.nights || 1;
      var q = item.qty;
      var c = ex.unita === 'persona' ? unit * q
        : ex.unita === 'persona_notte' ? unit * q * n
        : ex.unita === 'notte' ? unit * n
        : unit;
      return { cents: c };
    }
    return null;
  }

  function quote(cfg, items) {
    var total = 0;
    var partial = false;
    var lines = items.map(function (it) {
      var q = quoteItem(cfg, it);
      if (q) total += q.cents; else partial = true;
      return q;
    });
    return { cents: total, lines: lines, partial: partial };
  }

  /* ------------------------------------------------------------------ disponibilita' */

  /*
    Ogni voce di prenotazione occupa "unita'" in un "pool" per data:
    - rooms   chiave roomId           unita' = persone (posto_letto) o camere (camera_intera)
    - meals   chiave servizio|fascia  unita' = persone
    - tables  chiave fascia           unita' = tavoli (1 per richiesta)
    - extras  chiave extraId          unita' = quantita' (solo disponibilita' "quantita")
  */
  function demandOf(cfg, item) {
    var out = [];
    if (item.type === 'camera') {
      var room = findById(cfg.camere, item.roomId);
      var units = room.prenotazione === 'camera_intera' ? item.rooms : item.persons;
      nightsList(item.from, item.to).forEach(function (d) { out.push({ pool: 'rooms', key: item.roomId, date: d, units: units }); });
    } else if (item.type === 'pasto') {
      out.push({ pool: 'meals', key: item.service + '|' + item.slot, date: item.date, units: item.persons });
    } else if (item.type === 'tavolo') {
      out.push({ pool: 'tables', key: item.slot, date: item.date, units: 1 });
    } else if (item.type === 'extra') {
      var ex = findById(cfg.extra, item.extraId);
      if (ex.disponibilita !== 'quantita') return out;
      var perNight = ex.unita === 'persona_notte' || ex.unita === 'notte';
      var q = ex.unita === 'persona' || ex.unita === 'persona_notte' ? item.qty : 1;
      var days = perNight ? (item.nights || 1) : 1;
      for (var i = 0; i < days; i++) out.push({ pool: 'extras', key: item.extraId, date: addDays(item.date, i), units: q });
    }
    return out;
  }

  // Le voci salvate nel Foglio (una riga per voce) tornano nel formato "item"
  function rowToItem(r) {
    var it = { type: r.tipo };
    if (r.tipo === 'camera') { it.roomId = r.chiave; it.from = r.dal; it.to = r.al; it.persons = +r.persone; it.rooms = +r.camere || 0; }
    else if (r.tipo === 'pasto') { it.service = r.chiave; it.date = r.dal; it.slot = r.fascia; it.persons = +r.persone; }
    else if (r.tipo === 'tavolo') { it.date = r.dal; it.slot = r.fascia; it.persons = +r.persone; }
    else if (r.tipo === 'extra') { it.extraId = r.chiave; it.date = r.dal; it.nights = r.al ? Math.max(1, diffDays(r.dal, r.al)) : 1; it.qty = +r.quantita || 1; }
    return it;
  }

  // Somma l'occupazione delle sole prenotazioni confermate
  function usageFromRows(cfg, rows, exceptCode) {
    var usage = {};
    (rows || []).forEach(function (r) {
      if (r.stato !== 'confermata') return;
      if (exceptCode && r.codice === exceptCode) return;
      var it = rowToItem(r);
      if (!validItemShape(cfg, it)) return;
      demandOf(cfg, it).forEach(function (d) { addUsage(usage, d); });
    });
    return usage;
  }

  function addUsage(usage, d) {
    var k = d.pool + '\u0001' + d.key + '\u0001' + d.date;
    usage[k] = (usage[k] || 0) + d.units;
  }

  function usedOf(usage, pool, key, date) { return usage[pool + '\u0001' + key + '\u0001' + date] || 0; }

  /*
    overrides: righe dei fogli di disponibilita' scritte dal gestore
    { pool, key, date, cap (numero o null = predefinito), closed (bool) }
    key "*" vale per tutte le voci del pool; per i pasti "cena|*" vale per tutte le fasce della cena.
    La riga piu' specifica vince: chiave esatta, poi servizio|*, poi *.
  */
  function indexOverrides(overrides) {
    var idx = {};
    (overrides || []).forEach(function (o) { idx[o.pool + '\u0001' + o.key + '\u0001' + o.date] = o; });
    return idx;
  }

  function lookupOverride(idx, pool, key, date) {
    var keys = [key];
    if (pool === 'meals') keys.push(key.split('|')[0] + '|*');
    keys.push('*');
    for (var i = 0; i < keys.length; i++) {
      var o = idx[pool + '\u0001' + keys[i] + '\u0001' + date];
      if (o) return o;
    }
    return null;
  }

  function defaultCap(cfg, pool, key) {
    if (pool === 'rooms') { var r = findById(cfg.camere, key); return r ? r.capienza : 0; }
    if (pool === 'meals') {
      var p = key.split('|');
      var svc = cfg.ristorazione[p[0]];
      if (!svc) return 0;
      for (var i = 0; i < svc.fasce.length; i++) if (svc.fasce[i].ora === p[1]) return svc.fasce[i].capienza;
      return 0;
    }
    if (pool === 'tables') return cfg.ristorazione.tavoloFuoriOrario.tavoliPerFascia;
    if (pool === 'extras') { var e = findById(cfg.extra, key); return e && e.disponibilita === 'quantita' ? e.quantitaPredefinita : Infinity; }
    return 0;
  }

  // Capienza effettiva per pool, chiave e data. closed = data chiusa (fuori stagione o dal gestore)
  function capacityOf(cfg, oidx, pool, key, date) {
    if (!inSeason(date, cfg.stagioni)) return { cap: 0, closed: true };
    var o = lookupOverride(oidx, pool, key, date);
    if (o && o.closed) return { cap: 0, closed: true };
    var cap = o && o.cap != null && o.cap !== '' && isFinite(o.cap) ? Math.max(0, Math.floor(+o.cap)) : defaultCap(cfg, pool, key);
    return { cap: cap, closed: false };
  }

  function freeOf(cfg, oidx, usage, pool, key, date) {
    var c = capacityOf(cfg, oidx, pool, key, date);
    if (c.closed) return { free: 0, closed: true, cap: 0 };
    return { free: Math.max(0, c.cap - usedOf(usage, pool, key, date)), closed: false, cap: c.cap };
  }

  // Controlla tutte le voci di una richiesta, sommando le voci uguali (due camere uguali la stessa notte)
  function checkAvailability(cfg, items, usage, overrides) {
    var oidx = indexOverrides(overrides);
    var need = {};
    var where = {};
    items.forEach(function (it, i) {
      demandOf(cfg, it).forEach(function (d) {
        var k = d.pool + '\u0001' + d.key + '\u0001' + d.date;
        need[k] = (need[k] || 0) + d.units;
        (where[k] = where[k] || []).push(i);
      });
    });
    var problems = [];
    Object.keys(need).forEach(function (k) {
      var p = k.split('\u0001');
      var f = freeOf(cfg, oidx, usage, p[0], p[1], p[2]);
      if (need[k] > f.free) problems.push({ pool: p[0], key: p[1], date: p[2], free: f.free, need: need[k], closed: f.closed, items: where[k] });
    });
    problems.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return { ok: problems.length === 0, problems: problems };
  }

  /*
    Disponibilita' aggregata per il calendario del sito: solo numeri, mai dati delle prenotazioni.
    { from, to, rooms: { id: { data: liberi } }, meals: { "cena|19:00": { data: liberi } },
      tables: { "15:00": { data: tavoli } }, extras: { id: { data: liberi } }, closed: [date] }
    -1 = data chiusa. Gli extra "illimitata" e "non_gestita" non compaiono.
  */
  function availabilityRange(cfg, from, to, usage, overrides) {
    var oidx = indexOverrides(overrides);
    var out = { from: from, to: to, rooms: {}, meals: {}, tables: {}, extras: {}, closed: [] };
    var days = [];
    for (var d = toDay(from), e = toDay(to); d <= e; d++) days.push(fromDay(d));
    var put = function (bucket, pool, key) {
      bucket[key] = {};
      days.forEach(function (date) {
        var f = freeOf(cfg, oidx, usage, pool, key, date);
        bucket[key][date] = f.closed ? -1 : f.free;
      });
    };
    if (cfg.moduli.camere.modalita === 'interno') (cfg.camere || []).forEach(function (r) { put(out.rooms, 'rooms', r.id); });
    if (cfg.moduli.ristorazione.attivo) {
      MEALS.forEach(function (m) {
        var s = cfg.ristorazione[m];
        if (!s || !s.attivo) return;
        s.fasce.forEach(function (f) {
          var key = m + '|' + f.ora;
          put(out.meals, 'meals', key);
          days.forEach(function (date) { if (s.giorni.indexOf(weekday(date)) < 0) out.meals[key][date] = -1; });
        });
      });
      var tv = cfg.ristorazione.tavoloFuoriOrario;
      if (tv && tv.attivo) tv.fasce.forEach(function (ora) {
        put(out.tables, 'tables', ora);
        days.forEach(function (date) { if (tv.giorni.indexOf(weekday(date)) < 0) out.tables[ora][date] = -1; });
      });
    }
    if (cfg.moduli.extra.attivo) (cfg.extra || []).forEach(function (x) { if (x.disponibilita === 'quantita') put(out.extras, 'extras', x.id); });
    days.forEach(function (date) { if (!inSeason(date, cfg.stagioni)) out.closed.push(date); });
    return out;
  }

  /* ------------------------------------------------------------------ validazione */

  var EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
  var PHONE_RE = /^\+?[0-9 ().\-\/]{6,24}$/;

  function isInt(v, min, max) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= min && v <= max; }

  function validItemShape(cfg, it) {
    if (!it || ITEM_TYPES.indexOf(it.type) < 0) return false;
    if (it.type === 'camera') return !!findById(cfg.camere, it.roomId) && isISODate(it.from) && isISODate(it.to) && it.to > it.from;
    if (it.type === 'pasto') return !!cfg.ristorazione[it.service] && MEALS.indexOf(it.service) >= 0 && isISODate(it.date);
    if (it.type === 'tavolo') return isISODate(it.date);
    if (it.type === 'extra') return !!findById(cfg.extra, it.extraId) && isISODate(it.date);
    return false;
  }

  /*
    Valida e normalizza una richiesta dal sito. today: data di oggi (AAAA-MM-GG) nel fuso del rifugio.
    Restituisce { ok, errors: [{ field, code }], value }.
    I codici di errore sono tradotti nel sito (i18n: errori.<code>).
  */
  function validateRequest(cfg, payload, today, nowMs) {
    var errors = [];
    var err = function (field, code) { errors.push({ field: field, code: code }); };
    var p = payload && typeof payload === 'object' ? payload : {};
    var P = cfg.prenotazione;
    var maxPersons = P.maxPersonePerRichiesta;
    var firstDay = addDays(today, P.anticipoMinimoGiorni || 0);
    var lastDay = addDays(today, P.finestraGiorni || 365);

    // antispam
    if (typeof p.website === 'string' && p.website !== '') err('form', 'spam');
    if (typeof p.t0 !== 'number' || !isFinite(p.t0) || nowMs - p.t0 < (cfg.antispam.secondiMinimi * 1000) || nowMs - p.t0 > 86400000) err('form', 'troppo_veloce');

    var lang = LANGS.indexOf(p.lang) >= 0 && cfg.lingue.indexOf(p.lang) >= 0 ? p.lang : 'it';
    var items = Array.isArray(p.items) ? p.items : [];
    if (!items.length) err('items', 'vuoto');
    if (items.length > MAX_ITEMS) err('items', 'troppe_voci');

    var dateOk = function (field, d) {
      if (!isISODate(d)) { err(field, 'data_non_valida'); return false; }
      if (d < firstDay || d > lastDay) { err(field, 'data_fuori_finestra'); return false; }
      if (!inSeason(d, cfg.stagioni)) { err(field, 'fuori_stagione'); return false; }
      return true;
    };

    var clean = [];
    items.slice(0, MAX_ITEMS).forEach(function (raw, i) {
      var f = 'items.' + i;
      var it = raw && typeof raw === 'object' ? raw : {};
      if (it.type === 'camera') {
        if (cfg.moduli.camere.modalita !== 'interno') return err(f, 'modulo_spento');
        var room = findById(cfg.camere, it.roomId);
        if (!room) return err(f, 'voce_sconosciuta');
        if (!dateOk(f + '.from', it.from)) return;
        if (!isISODate(it.to)) return err(f + '.to', 'data_non_valida');
        var n = diffDays(it.from, it.to);
        if (n < 1) return err(f + '.to', 'partenza_prima');
        if (n > P.maxNotti) return err(f + '.to', 'troppe_notti');
        var last = addDays(it.to, -1);
        if (!inSeason(last, cfg.stagioni) || last > lastDay) return err(f + '.to', 'fuori_stagione');
        if (!isInt(it.persons, 1, maxPersons)) return err(f + '.persons', 'persone_non_valide');
        var c = { type: 'camera', roomId: room.id, from: it.from, to: it.to, persons: it.persons, rooms: 0 };
        if (room.prenotazione === 'camera_intera') {
          if (!isInt(it.rooms, 1, room.capienza)) return err(f + '.rooms', 'camere_non_valide');
          if (it.persons < it.rooms * room.personeMin || it.persons > it.rooms * room.personeMax) return err(f + '.persons', 'persone_per_camera');
          c.rooms = it.rooms;
        } else if (it.persons > room.capienza) return err(f + '.persons', 'persone_non_valide');
        clean.push(c);
      } else if (it.type === 'pasto') {
        if (!cfg.moduli.ristorazione.attivo) return err(f, 'modulo_spento');
        var svc = MEALS.indexOf(it.service) >= 0 ? cfg.ristorazione[it.service] : null;
        if (!svc || !svc.attivo) return err(f, 'voce_sconosciuta');
        if (!dateOk(f + '.date', it.date)) return;
        if (svc.giorni.indexOf(weekday(it.date)) < 0) return err(f + '.date', 'giorno_chiuso');
        if (!svc.fasce.some(function (x) { return x.ora === it.slot; })) return err(f + '.slot', 'fascia_non_valida');
        if (!isInt(it.persons, 1, maxPersons)) return err(f + '.persons', 'persone_non_valide');
        clean.push({ type: 'pasto', service: it.service, date: it.date, slot: it.slot, persons: it.persons });
      } else if (it.type === 'tavolo') {
        var tv = cfg.ristorazione.tavoloFuoriOrario;
        if (!cfg.moduli.ristorazione.attivo || !tv || !tv.attivo) return err(f, 'modulo_spento');
        if (!dateOk(f + '.date', it.date)) return;
        if (tv.giorni.indexOf(weekday(it.date)) < 0) return err(f + '.date', 'giorno_chiuso');
        if (typeof it.slot !== 'string' || tv.fasce.indexOf(it.slot) < 0) return err(f + '.slot', 'fascia_non_valida');
        if (!isInt(it.persons, 1, tv.personeMaxTavolo)) return err(f + '.persons', 'persone_tavolo');
        clean.push({ type: 'tavolo', date: it.date, slot: it.slot, persons: it.persons });
      } else if (it.type === 'extra') {
        if (!cfg.moduli.extra.attivo) return err(f, 'modulo_spento');
        var ex = findById(cfg.extra, it.extraId);
        if (!ex) return err(f, 'voce_sconosciuta');
        if (!dateOk(f + '.date', it.date)) return;
        var perNight = ex.unita === 'persona_notte' || ex.unita === 'notte';
        var nights = perNight ? it.nights : 1;
        if (!isInt(nights, 1, P.maxNotti)) return err(f + '.nights', 'troppe_notti');
        var perPerson = ex.unita === 'persona' || ex.unita === 'persona_notte';
        var qty = perPerson ? it.qty : 1;
        if (!isInt(qty, 1, maxPersons)) return err(f + '.qty', 'quantita_non_valida');
        clean.push({ type: 'extra', extraId: ex.id, date: it.date, nights: nights, qty: qty });
      } else err(f, 'voce_sconosciuta');
    });

    var c = p.contact && typeof p.contact === 'object' ? p.contact : {};
    var name = cleanText(c.name, false);
    var email = cleanText(c.email, false).toLowerCase();
    var phone = cleanText(c.phone, false);
    var notes = cleanText(c.notes, true);
    if (name.length < 2 || name.length > 80) err('contact.name', 'nome_non_valido');
    if (email.length > 120 || !EMAIL_RE.test(email)) err('contact.email', 'email_non_valida');
    if (!phone || !PHONE_RE.test(phone)) err('contact.phone', 'telefono_non_valido');
    if (notes.length > 1000) err('contact.notes', 'note_troppo_lunghe');
    if (p.privacy !== true) err('privacy', 'privacy_obbligatoria');

    return {
      ok: errors.length === 0,
      errors: errors,
      value: {
        lang: lang,
        items: clean,
        contact: { name: name, email: email, phone: phone, notes: notes, intolerances: c.intolerances === true },
        waitlist: p.waitlist === true
      }
    };
  }

  /* ------------------------------------------------------------------ esito e mail */

  /*
    Esito di una nuova richiesta, deciso dopo il controllo della disponibilita' (sotto lock).
    - posti sufficienti: "confermata" in modalita' automatica, "in_attesa" in manuale;
    - posti insufficienti e calendario visibile: "lista_attesa" se il cliente l'ha chiesta
      e il modulo e' attivo, altrimenti "esaurito" (la richiesta non viene salvata);
    - posti insufficienti e calendario nascosto: "in_attesa", decide il gestore.
    Oltre la capienza non si conferma mai in automatico.
  */
  function decideOutcome(cfg, availabilityOk, wantsWaitlist) {
    if (availabilityOk) return cfg.moduli.conferma.modalita === 'automatica' ? 'confermata' : 'in_attesa';
    if (cfg.moduli.mostraDisponibilita) {
      var wl = cfg.moduli.listaAttesa;
      return wantsWaitlist && wl && wl.attivo ? 'lista_attesa' : 'esaurito';
    }
    return 'in_attesa';
  }

  // Quali mail partono per un esito. Obiettivo: 1 mail in automatica, 2 in manuale.
  function mailsFor(cfg, outcome) {
    if (outcome === 'confermata') return ['cliente_esito'];
    if (outcome === 'in_attesa') return ['gestore_richiesta'];
    if (outcome === 'lista_attesa') return cfg.moduli.listaAttesa && cfg.moduli.listaAttesa.avvisaGestore ? ['gestore_lista'] : [];
    return [];
  }

  // Come spedire: con MailApp se la quota basta, altrimenti Brevo (se attivo) o la coda
  function planSend(remaining, recipients, brevoOn) {
    if (remaining >= recipients) return 'mailapp';
    return brevoOn ? 'brevo' : 'queue';
  }

  // Transizioni di stato ammesse (dal pannello, dal Foglio o dai link firmati)
  var TRANSITIONS = {
    in_attesa: ['confermata', 'rifiutata', 'annullata'],
    confermata: ['annullata'],
    lista_attesa: ['confermata', 'archiviata'],
    rifiutata: [], annullata: [], archiviata: []
  };
  function canTransition(from, to) { return !!TRANSITIONS[from] && TRANSITIONS[from].indexOf(to) >= 0; }

  /* ------------------------------------------------------------------ codici e firme */

  // Alfabeto senza caratteri ambigui (niente 0/O, 1/I/L)
  var CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

  // bytes: array di almeno 8 numeri casuali 0-255 (crypto nel browser/Node, Utilities.getUuid in Apps Script)
  function makeCode(prefix, bytes) {
    var s = '';
    for (var i = 0; i < 8; i++) s += CODE_ALPHABET[(bytes[i] & 255) % CODE_ALPHABET.length];
    return (prefix ? prefix + '-' : '') + s.slice(0, 4) + '-' + s.slice(4);
  }

  function codePrefix(name) {
    var w = String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z ]/g, '').split(/\s+/).filter(Boolean);
    var main = w.length > 1 && /^(RIFUGIO|MALGA|AGRITURISMO|BAITA|CASERA)$/.test(w[0]) ? w[1] : (w[0] || 'PR');
    return main.slice(0, 3);
  }

  // Confronto a tempo costante, per non rivelare la firma un carattere alla volta
  function safeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    var r = 0;
    for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return r === 0;
  }

  /*
    Token dei link Conferma / Rifiuta: codice.azione.scadenza.firma
    firma = HMAC-SHA256(segreto, "v1|codice|azione|scadenza") in base64url.
    hmac(secret, message) deve restituire la firma in base64url (fornita da chi chiama).
  */
  var ACTIONS = ['conferma', 'rifiuta', 'archivia'];

  function signToken(hmac, secret, code, action, expiresMs) {
    var msg = 'v1|' + code + '|' + action + '|' + expiresMs;
    return code + '.' + action + '.' + expiresMs + '.' + hmac(secret, msg);
  }

  function verifyToken(hmac, secret, token, nowMs) {
    if (typeof token !== 'string' || token.length > 200) return { ok: false, reason: 'formato' };
    var p = token.split('.');
    if (p.length !== 4) return { ok: false, reason: 'formato' };
    if (!/^[A-Z0-9-]{6,20}$/.test(p[0]) || ACTIONS.indexOf(p[1]) < 0 || !/^\d{10,15}$/.test(p[2]) || !/^[A-Za-z0-9_-]{20,100}$/.test(p[3])) return { ok: false, reason: 'formato' };
    var expected = hmac(secret, 'v1|' + p[0] + '|' + p[1] + '|' + p[2]);
    if (!safeEqual(expected, p[3])) return { ok: false, reason: 'firma' };
    if (+p[2] < nowMs) return { ok: false, reason: 'scaduto', code: p[0], action: p[1] };
    return { ok: true, code: p[0], action: p[1], expires: +p[2] };
  }

  return {
    LANGS: LANGS, STATES: STATES, MEALS: MEALS, EXTRA_UNITS: EXTRA_UNITS, ACTIONS: ACTIONS,
    isISODate: isISODate, toDay: toDay, fromDay: fromDay, addDays: addDays, diffDays: diffDays, weekday: weekday,
    nightsList: nightsList, inSeason: inSeason, isTime: function (s) { return TIME_RE.test(s); },
    pick: pick, escapeHtml: escapeHtml, sheetSafe: sheetSafe, cleanText: cleanText, formatEuro: formatEuro,
    nightPrice: nightPrice, applyPromos: applyPromos, quoteItem: quoteItem, quote: quote, findById: findById,
    demandOf: demandOf, rowToItem: rowToItem, usageFromRows: usageFromRows, addUsage: addUsage, usedOf: usedOf,
    capacityOf: capacityOf, indexOverrides: indexOverrides, checkAvailability: checkAvailability,
    availabilityRange: availabilityRange, validateRequest: validateRequest, validItemShape: validItemShape,
    decideOutcome: decideOutcome, mailsFor: mailsFor, planSend: planSend, canTransition: canTransition,
    makeCode: makeCode, codePrefix: codePrefix, safeEqual: safeEqual, signToken: signToken, verifyToken: verifyToken
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Core;
