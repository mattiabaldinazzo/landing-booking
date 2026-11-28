/*
  Pagina di prenotazione. La build antepone shared/core.js (oggetto Core): prezzi, promozioni,
  disponibilita' e validazione sono gli stessi del server.

  Flusso:
  1. il visitatore sceglie il tipo (camera, pasto, tavolo, extra), compila i campi e sceglie le date
     dal calendario, che mostra i posti liberi (se mostraDisponibilita e' attivo);
  2. aggiunge una o piu' voci alla richiesta (prenotazioni miste);
  3. compila i dati e invia: POST text/plain all'API di Apps Script (niente preflight CORS),
     con un id univoco per non registrare due volte la stessa richiesta se un tentativo va ripetuto.
  La bozza resta nel localStorage (try/catch), cosi' una connessione lenta non fa perdere i dati.
*/
/* global Core */
const $ = (sel, root = document) => root.querySelector(sel);
const D = JSON.parse($('#bk-data').textContent);
const T = D.t;
const DEMO = !D.api;
const DRAFT_KEY = `bk-draft:${D.base}`;
const cfg = D; // stessa forma della config per le funzioni di Core

/* ---------------------------------------------------------------- testi */
function tr(path, vars) {
  const v = path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), T);
  const s = v == null ? path : String(v);
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m)) : s;
}
function esc(s) { return Core.escapeHtml(s); }
const money = (cents) => new Intl.NumberFormat(D.locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
function dateLabel(iso, opts) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(D.locale, Object.assign({ day: 'numeric', month: 'long', timeZone: 'UTC' }, opts || {})).format(new Date(Date.UTC(y, m - 1, d)));
}
const persons = (n) => (n === 1 ? T.mail.persona : tr('mail.persone', { n }));
const nightsTxt = (n) => (n === 1 ? T.mail.notte : tr('mail.notti', { n }));

function todayIn(tz) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  catch (e) { return new Date().toISOString().slice(0, 10); }
}
const TODAY = todayIn(D.tz);
const FIRST = Core.addDays(TODAY, D.prenotazione.anticipoMinimoGiorni || 0);
const LAST = Core.addDays(TODAY, D.prenotazione.finestraGiorni || 365);

function store(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* storage pieno o bloccato */ } }
function load(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
function drop(key) { try { localStorage.removeItem(key); } catch (e) { /* niente */ } }
function randomBytes(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a]; }
function rid() { return randomBytes(16).map((b) => b.toString(16).padStart(2, '0')).join(''); }

/* ---------------------------------------------------------------- stato */
const services = Core.MEALS.filter((k) => D.ristorazione[k] && D.ristorazione[k].attivo);
const st = {
  type: null,
  form: {
    camera: { roomId: D.camere[0] ? D.camere[0].id : null, persons: 2, rooms: 1, from: null, to: null },
    pasto: { service: services[0] || null, date: null, slot: null, persons: 2 },
    tavolo: { date: null, slot: null, persons: 2 },
    extra: { extraId: D.extra[0] ? D.extra[0].id : null, date: null, nights: 1, qty: 1 }
  },
  items: [],
  month: null,
  avail: { rooms: {}, meals: {}, tables: {}, extras: {}, closed: [] },
  loaded: new Set(),
  quotaLow: false,
  t0: Date.now(),
  sending: false
};

const el = {
  app: $('[data-bk-app]'), panel: $('[data-bk-panel]'), cal: $('[data-bk-cal]'), hint: $('[data-bk-hint]'),
  add: $('[data-bk-add]'), addMsg: $('[data-bk-addmsg]'), list: $('[data-bk-list]'), empty: $('[data-bk-empty]'),
  total: $('[data-bk-total]'), form: $('[data-bk-form]'), status: $('[data-bk-status]'), submit: $('[data-bk-submit]'),
  full: $('[data-bk-full]'), result: $('[data-bk-result]'), season: $('[data-bk-season]')
};

/* ---------------------------------------------------------------- rete */
async function fetchJSON(url, opts, timeoutMs) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, Object.assign({ signal: ctl.signal, redirect: 'follow', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }, opts));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally { clearTimeout(timer); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Ritenta solo gli errori di rete; onWait mostra il conto alla rovescia
async function withRetry(fn, onWait) {
  const delays = [2000, 5000, 10000];
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) {
      if (i >= delays.length) throw e;
      if (onWait) onWait(Math.round(delays[i] / 1000));
      await sleep(delays[i]);
    }
  }
}

/* ---------------------------------------------------------------- disponibilita' */
const monthStart = (iso) => iso.slice(0, 8) + '01';
const monthEnd = (iso) => { const [y, m] = iso.split('-').map(Number); return Core.fromDay(Core.toDay(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`) - 1); };

function merge(data) {
  ['rooms', 'meals', 'tables', 'extras'].forEach((k) => {
    Object.entries(data[k] || {}).forEach(([key, days]) => { st.avail[k][key] = Object.assign(st.avail[k][key] || {}, days); });
  });
  st.avail.closed = [...new Set([...(st.avail.closed || []), ...(data.closed || [])])];
}

async function loadMonth(month) {
  if (!D.moduli.mostraDisponibilita || st.loaded.has(month)) return;
  const from = month < FIRST ? FIRST : month;
  // il mese piu' 14 giorni, per i soggiorni a cavallo di due mesi
  let to = Core.addDays(monthEnd(month), 14);
  if (to > LAST) to = LAST;
  if (from > to) { st.loaded.add(month); return; }
  setCalStatus(tr('prenota.caricamento'));
  try {
    const data = DEMO
      ? Core.availabilityRange(cfg, from, to, {}, [])
      : await withRetry(() => fetchJSON(`${D.api}?a=disp&dal=${from}&al=${to}`, { method: 'GET' }, 12000).then((r) => { if (!r.ok) throw new Error(r.error || 'api'); return r; }),
        (s) => setCalStatus(tr('prenota.riprova', { s })));
    merge(data);
    st.quotaLow = !!data.quotaLow;
    st.loaded.add(month);
    setCalStatus('');
  } catch (e) {
    setCalStatus(tr('prenota.offline'), true);
  }
}

function setCalStatus(text, isError) {
  const s = $('.bk-cal__status', el.cal);
  if (s) { s.textContent = text; s.classList.toggle('is-error', !!isError); }
}

// Unita' gia' nel carrello per pool/chiave/data (per non mostrare posti gia' presi da altre voci)
function cartUse(skipIndex) {
  const use = {};
  st.items.forEach((it, i) => {
    if (i === skipIndex) return;
    Core.demandOf(cfg, it).forEach((d) => Core.addUsage(use, d));
  });
  return use;
}

// Posti liberi: numero, -1 chiuso, Infinity se non gestito, null se non noto
function freeOf(pool, key, date) {
  if (date < FIRST || date > LAST || !Core.inSeason(date, D.stagioni)) return -1;
  if (!D.moduli.mostraDisponibilita) return null;
  const bucket = st.avail[pool] && st.avail[pool][key];
  if (pool === 'extras' && !bucket) return Infinity;
  if (!bucket || bucket[date] == null) return null;
  const v = bucket[date];
  if (v < 0) return -1;
  return Math.max(0, v - Core.usedOf(cartUse(), pool, key, date));
}

/* ---------------------------------------------------------------- voce corrente */
const roomOf = (id) => D.camere.find((r) => r.id === id);
const extraOf = (id) => D.extra.find((x) => x.id === id);

function currentItem() {
  const f = st.form[st.type];
  if (st.type === 'camera') {
    const r = roomOf(f.roomId);
    return { type: 'camera', roomId: f.roomId, from: f.from, to: f.to, persons: +f.persons, rooms: r && r.prenotazione === 'camera_intera' ? +f.rooms : 0 };
  }
  if (st.type === 'pasto') return { type: 'pasto', service: f.service, date: f.date, slot: f.slot, persons: +f.persons };
  if (st.type === 'tavolo') return { type: 'tavolo', date: f.date, slot: f.slot, persons: +f.persons };
  const x = extraOf(f.extraId);
  const perNight = x && (x.unita === 'persona_notte' || x.unita === 'notte');
  const perPerson = x && (x.unita === 'persona' || x.unita === 'persona_notte');
  return { type: 'extra', extraId: f.extraId, date: f.date, nights: perNight ? +f.nights : 1, qty: perPerson ? +f.qty : 1 };
}

// Pool e unita' che il giorno deve avere libere per la voce corrente
function dayNeed(date) {
  const f = st.form[st.type];
  if (st.type === 'camera') {
    const r = roomOf(f.roomId);
    return [{ pool: 'rooms', key: f.roomId, units: r.prenotazione === 'camera_intera' ? +f.rooms : +f.persons }];
  }
  if (st.type === 'pasto') {
    const s = D.ristorazione[f.service];
    if (!s || s.giorni.indexOf(Core.weekday(date)) < 0) return null;
    return [{ pool: 'meals', any: s.fasce.map((x) => `${f.service}|${x.ora}`), units: +f.persons }];
  }
  if (st.type === 'tavolo') {
    const tv = D.ristorazione.tavoloFuoriOrario;
    if (tv.giorni.indexOf(Core.weekday(date)) < 0) return null;
    return [{ pool: 'tables', any: tv.fasce, units: 1 }];
  }
  const x = extraOf(f.extraId);
  if (!x || x.disponibilita !== 'quantita') return [];
  return [{ pool: 'extras', key: x.id, units: x.unita === 'persona' || x.unita === 'persona_notte' ? +f.qty : 1 }];
}

// Stato di un giorno nel calendario: { ok, free }
function dayState(date) {
  if (date < FIRST || date > LAST || !Core.inSeason(date, D.stagioni)) return { ok: false, free: -1 };
  const needs = dayNeed(date);
  if (needs === null) return { ok: false, free: -1 };
  let shown = null;
  for (const n of needs) {
    const keys = n.any || [n.key];
    const frees = keys.map((k) => freeOf(n.pool, k, date));
    if (frees.every((v) => v === -1)) return { ok: false, free: -1 };
    if (frees.some((v) => v === null)) continue;
    const best = Math.max(...frees);
    shown = shown == null ? best : Math.min(shown, best);
    if (best < n.units) return { ok: false, free: best };
  }
  return { ok: true, free: shown };
}

// Per la partenza: tutte le notti tra arrivo e il giorno prima devono avere posto
function departureOk(from, to) {
  const n = Core.diffDays(from, to);
  if (n < 1 || n > D.prenotazione.maxNotti) return false;
  if (!Core.inSeason(Core.addDays(to, -1), D.stagioni)) return false;
  return Core.nightsList(from, to).every((d) => dayState(d).ok);
}

/* ---------------------------------------------------------------- pannelli */
function options(n, from, sel) {
  let s = '';
  for (let i = from; i <= n; i++) s += `<option value="${i}"${i === +sel ? ' selected' : ''}>${i}</option>`;
  return s;
}
function field(id, label, control) { return `<div class="field"><label for="${id}">${esc(label)}</label>${control}</div>`; }

function renderPanel() {
  const f = st.form[st.type];
  const maxP = D.prenotazione.maxPersonePerRichiesta;
  let h = '';
  if (st.type === 'camera') {
    const rooms = D.camere.map((r) => {
      const meta = r.prenotazione === 'camera_intera' ? `${r.personeMin}-${r.personeMax} · ${r.descrizione}` : `${r.capienza} · ${r.descrizione}`;
      return `<label class="bk-option bk-option--room"><input type="radio" name="bk-room" value="${esc(r.id)}"${r.id === f.roomId ? ' checked' : ''}>
        <img src="${esc(r.foto.src)}" alt="" loading="lazy" width="64" height="48">
        <span><span class="bk-option__name">${esc(r.nome)}</span><span class="bk-option__meta">${esc(meta)}</span></span>
        <span class="bk-option__price">${esc(money(Math.round(r.prezzoPersonaNotte * 100)))}</span></label>`;
    }).join('');
    const r = roomOf(f.roomId);
    const whole = r.prenotazione === 'camera_intera';
    const maxPers = Math.min(maxP, whole ? r.capienza * r.personeMax : r.capienza);
    if (+f.persons > maxPers) f.persons = maxPers;
    h = `<fieldset class="bk-options"><legend>${esc(tr('prenota.scegliCamera'))}</legend>${rooms}</fieldset>
      <div class="bk-row">${field('bk-persons', tr('prenota.persone'), `<select id="bk-persons" data-f="persons">${options(maxPers, 1, f.persons)}</select>`)}
      ${whole ? field('bk-rooms', tr('prenota.camere'), `<select id="bk-rooms" data-f="rooms">${options(r.capienza, 1, f.rooms)}</select>`) : ''}</div>`;
  } else if (st.type === 'pasto') {
    const sel = services.map((k) => `<option value="${k}"${k === f.service ? ' selected' : ''}>${esc(tr(`prenota.pasti.${k}`))}</option>`).join('');
    h = `<div class="bk-row">${field('bk-service', tr('prenota.scegliPasto'), `<select id="bk-service" data-f="service">${sel}</select>`)}
      ${field('bk-persons', tr('prenota.persone'), `<select id="bk-persons" data-f="persons">${options(maxP, 1, f.persons)}</select>`)}</div>
      ${slotsHtml(D.ristorazione[f.service].fasce.map((x) => x.ora), (ora) => freeOf('meals', `${f.service}|${ora}`, f.date), +f.persons, f.slot)}`;
  } else if (st.type === 'tavolo') {
    const tv = D.ristorazione.tavoloFuoriOrario;
    if (+f.persons > tv.personeMaxTavolo) f.persons = tv.personeMaxTavolo;
    h = `<div class="bk-row">${field('bk-persons', tr('prenota.persone'), `<select id="bk-persons" data-f="persons">${options(tv.personeMaxTavolo, 1, f.persons)}</select>`)}</div>
      ${slotsHtml(tv.fasce, (ora) => freeOf('tables', ora, f.date), 1, f.slot)}`;
  } else if (st.type === 'extra') {
    const sel = D.extra.map((x) => `<option value="${esc(x.id)}"${x.id === f.extraId ? ' selected' : ''}>${esc(x.nome)} · ${esc(money(Math.round(x.prezzo * 100)))} ${esc(tr(`prenota.unita.${x.unita}`))}</option>`).join('');
    const x = extraOf(f.extraId);
    const perNight = x.unita === 'persona_notte' || x.unita === 'notte';
    const perPerson = x.unita === 'persona' || x.unita === 'persona_notte';
    h = `<div class="bk-row">${field('bk-extra', tr('prenota.scegliExtra'), `<select id="bk-extra" data-f="extraId">${sel}</select>`)}</div>
      ${x.descrizione ? `<p class="muted">${esc(x.descrizione)}</p>` : ''}
      ${x.disponibilita === 'non_gestita' ? `<p>${esc(tr('prenota.nonGestita'))}</p>` : ''}
      <div class="bk-row">${perPerson ? field('bk-qty', tr('prenota.persone'), `<select id="bk-qty" data-f="qty">${options(D.prenotazione.maxPersonePerRichiesta, 1, f.qty)}</select>`) : ''}
      ${perNight ? field('bk-nights', tr('prenota.notti'), `<select id="bk-nights" data-f="nights">${options(D.prenotazione.maxNotti, 1, f.nights)}</select>`) : ''}</div>`;
  }
  el.panel.innerHTML = h;
}

function slotsHtml(slots, freeFn, need, selected) {
  const f = st.form[st.type];
  const rows = slots.map((ora) => {
    const free = f.date ? freeFn(ora) : null;
    const off = f.date && free !== null && free !== Infinity && (free < need);
    const meta = !f.date ? '' : free === -1 ? tr('prenota.chiusoBreve') : free == null || free === Infinity ? '' : free < need ? tr('prenota.esauritoBreve') : tr('prenota.liberi', { n: free });
    return `<label class="bk-option"><input type="radio" name="bk-slot" value="${esc(ora)}"${ora === selected && !off ? ' checked' : ''}${off ? ' disabled' : ''}>
      <span class="bk-option__name">${esc(ora)}</span><span class="bk-option__price">${esc(meta)}</span></label>`;
  }).join('');
  return `<fieldset class="bk-options"><legend>${esc(tr('prenota.fascia'))}</legend>${rows}</fieldset>`;
}

/* ---------------------------------------------------------------- calendario */
const chevL = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5 4 6l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const chevR = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function renderCal(focusDate) {
  const month = st.month;
  const [y, m] = month.split('-').map(Number);
  const title = new Intl.DateTimeFormat(D.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
  const first = Core.weekday(month);
  const lead = (first + 6) % 7; // settimana da lunedi'
  const days = Core.diffDays(month, monthEnd(month)) + 1;
  const dow = [];
  for (let i = 0; i < 7; i++) dow.push(new Intl.DateTimeFormat(D.locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + i))));
  const f = st.form[st.type];
  const range = st.type === 'camera';
  const pickingEnd = range && f.from && !f.to;
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span class="bk-cal__empty" aria-hidden="true"></span>';
  let tabbable = null;
  const list = [];
  for (let d = 1; d <= days; d++) {
    const iso = `${month.slice(0, 8)}${String(d).padStart(2, '0')}`;
    let ok; let free;
    if (pickingEnd) { ok = iso > f.from && departureOk(f.from, iso); free = null; }
    else { const s = dayState(iso); ok = s.ok; free = s.free; }
    const sel = range ? (iso === f.from || iso === f.to) : iso === f.date;
    const inRange = range && f.from && f.to && iso > f.from && iso < f.to;
    const cls = ['bk-day'];
    if (sel) cls.push(iso === f.to ? 'is-end' : 'is-sel');
    if (inRange) cls.push('is-range');
    if (iso === TODAY) cls.push('is-today');
    if (ok && free != null && free !== Infinity && free <= 3) cls.push('is-low');
    const small = free === -1 ? tr('prenota.chiusoBreve') : free == null || free === Infinity ? '' : free === 0 ? tr('prenota.esauritoBreve') : tr('prenota.liberi', { n: free });
    const label = `${dateLabel(iso, { weekday: 'long', year: 'numeric' })}${small ? ', ' + small : ''}`;
    list.push({ iso, ok, sel });
    cells += `<button type="button" class="${cls.join(' ')}" data-day="${iso}"${ok ? '' : ' disabled'} aria-pressed="${sel}" aria-label="${esc(label)}" tabindex="-1">${d}${small && !pickingEnd ? `<small aria-hidden="true">${esc(small)}</small>` : ''}</button>`;
  }
  const want = focusDate || (list.find((x) => x.sel && x.ok) || list.find((x) => x.ok) || {}).iso;
  tabbable = want;
  const prevOk = month > monthStart(FIRST);
  const nextOk = monthEnd(month) < LAST;
  const hint = range ? (!f.from || f.to ? tr('prenota.scegliArrivo') : tr('prenota.scegliPartenza')) : tr('prenota.scegliGiorno');
  el.cal.innerHTML = `<div class="bk-cal__head">
      <p class="bk-cal__title" aria-live="polite">${esc(title)}</p>
      <div class="bk-cal__nav"><button type="button" data-cal="-1" aria-label="${esc(tr('prenota.mesePrec'))}"${prevOk ? '' : ' disabled'}>${chevL}</button><button type="button" data-cal="1" aria-label="${esc(tr('prenota.meseSucc'))}"${nextOk ? '' : ' disabled'}>${chevR}</button></div>
    </div>
    <div class="bk-cal__grid" role="group" aria-label="${esc(title)}">${dow.map((x) => `<span class="bk-cal__dow" aria-hidden="true">${esc(x)}</span>`).join('')}${cells}</div>
    <p class="bk-cal__status" role="status"></p>`;
  const t = tabbable && el.cal.querySelector(`[data-day="${tabbable}"]`);
  if (t) t.tabIndex = 0;
  el.hint.textContent = hint;
  el.hint.classList.remove('is-error');
  if (focusDate && t) t.focus();
}

async function goMonth(delta, focus) {
  const [y, m] = st.month.split('-').map(Number);
  const nm = m + delta;
  const ny = y + Math.floor((nm - 1) / 12);
  const mm = ((nm - 1) % 12 + 12) % 12 + 1;
  st.month = `${ny}-${String(mm).padStart(2, '0')}-01`;
  renderCal();
  await loadMonth(st.month);
  renderCal(focus);
  if (st.type === 'pasto' || st.type === 'tavolo') renderPanel();
}

function pickDay(iso) {
  const f = st.form[st.type];
  if (st.type === 'camera') {
    if (!f.from || f.to || iso <= f.from) { f.from = iso; f.to = null; }
    else f.to = iso;
  } else {
    f.date = iso;
  }
  renderPanel();
  renderCal(iso);
  saveDraft();
}

/* ---------------------------------------------------------------- aggiunta voci */
function itemText(it) {
  if (it.type === 'camera') {
    const r = roomOf(it.roomId);
    const n = Core.diffDays(it.from, it.to);
    const parts = [persons(it.persons)];
    if (it.rooms) parts.push(it.rooms === 1 ? T.mail.camera : tr('mail.camere', { n: it.rooms }));
    parts.push(`${tr('mail.dal', { dal: dateLabel(it.from), al: dateLabel(it.to) })} (${nightsTxt(n)})`);
    return { name: r ? r.nome : it.roomId, meta: parts.join(' · ') };
  }
  if (it.type === 'pasto') return { name: tr(`prenota.pasti.${it.service}`), meta: `${persons(it.persons)} · ${tr('mail.il', { data: dateLabel(it.date) })} ${tr('mail.alle', { ora: it.slot })}` };
  if (it.type === 'tavolo') return { name: tr('prenota.pasti.tavolo'), meta: `${persons(it.persons)} · ${tr('mail.il', { data: dateLabel(it.date) })} ${tr('mail.alle', { ora: it.slot })}` };
  const x = extraOf(it.extraId);
  const parts = [];
  if (x && (x.unita === 'persona' || x.unita === 'persona_notte')) parts.push(persons(it.qty));
  parts.push(tr('mail.il', { data: dateLabel(it.date) }));
  if (it.nights > 1) parts.push(nightsTxt(it.nights));
  return { name: x ? x.nome : it.extraId, meta: parts.join(' · ') };
}

function addItem() {
  const it = currentItem();
  const msg = (text, bad) => { el.addMsg.textContent = text; el.addMsg.classList.toggle('is-error', !!bad); el.addMsg.classList.toggle('is-ok', !bad); };
  const fake = { lang: D.lang, items: [it], website: '', t0: 0, privacy: true, contact: { name: 'xx', email: 'a@b.co' } };
  const errs = Core.validateRequest(cfg, fake, TODAY, 86400000).errors.filter((e) => e.field.indexOf('items.') === 0);
  if ((it.type === 'camera' && (!it.from || !it.to)) || (it.type !== 'camera' && !it.date)) return msg(tr('errori.data_non_valida'), true);
  if ((it.type === 'pasto' || it.type === 'tavolo') && !it.slot) return msg(tr('errori.fascia_non_valida'), true);
  if (errs.length) return msg(tr(`errori.${errs[0].code}`, { max: it.type === 'tavolo' ? D.ristorazione.tavoloFuoriOrario.personeMaxTavolo : D.prenotazione.maxNotti }), true);
  if (D.moduli.mostraDisponibilita) {
    const check = localCheck([...st.items, it]);
    if (!check.ok) return msg(`${tr('errori.esaurito')} ${problemsText(check.problems)}`, true);
  }
  st.items.push(it);
  const f = st.form[st.type];
  if (st.type === 'camera') { f.from = null; f.to = null; } else { f.date = null; if ('slot' in f) f.slot = null; }
  msg(tr('prenota.aggiunto'), false);
  renderAll();
  saveDraft();
}

// Controllo locale con i dati scaricati (il server ricontrolla sempre, con il lock)
function localCheck(items) {
  const need = {};
  items.forEach((it) => Core.demandOf(cfg, it).forEach((d) => Core.addUsage(need, d)));
  const problems = [];
  Object.keys(need).forEach((k) => {
    const [pool, key, date] = k.split('\u0001');
    const b = st.avail[pool] && st.avail[pool][key];
    const v = b ? b[date] : null;
    if (v == null) return;
    if (v < 0 || need[k] > v) problems.push({ pool, key, date, free: Math.max(0, v), closed: v < 0 });
  });
  return { ok: problems.length === 0, problems };
}

function problemsText(problems) {
  return problems.slice(0, 4).map((p) => {
    let name = p.key;
    if (p.pool === 'rooms') name = (roomOf(p.key) || {}).nome || p.key;
    else if (p.pool === 'meals') { const [s, ora] = p.key.split('|'); name = `${tr(`prenota.pasti.${s}`)} ${ora}`; }
    else if (p.pool === 'tables') name = `${tr('prenota.pasti.tavolo')} ${p.key}`;
    else if (p.pool === 'extras') name = (extraOf(p.key) || {}).nome || p.key;
    const free = p.closed ? tr('prenota.chiusoBreve') : tr('prenota.liberi', { n: p.free });
    return `${name}, ${dateLabel(p.date)} (${free})`;
  }).join('; ');
}

function renderList() {
  el.list.innerHTML = st.items.map((it, i) => {
    const tx = itemText(it);
    const q = D.moduli.mostraStimaPrezzo ? Core.quoteItem(cfg, it) : null;
    return `<li><span class="bk-list__name">${esc(tx.name)}</span><span class="bk-list__meta">${esc(tx.meta)}</span>
      <span class="bk-list__price${q ? '' : ' is-muted'}">${q ? esc(money(q.cents)) : D.moduli.mostraStimaPrezzo ? esc(tr('prenota.inLoco')) : ''}</span>
      <button type="button" class="bk-list__remove" data-remove="${i}" aria-label="${esc(tr('prenota.rimuovi'))}: ${esc(tx.name)}">${esc(tr('prenota.rimuovi'))}</button></li>`;
  }).join('');
  el.empty.hidden = st.items.length > 0;
  if (D.moduli.mostraStimaPrezzo && st.items.length) {
    const q = Core.quote(cfg, st.items);
    el.total.innerHTML = `<span class="bk-total__sum">${esc(tr('prenota.stima', { totale: money(q.cents) }))}</span>
      <span class="bk-total__note">${esc(tr('prenota.stimaNota'))}${q.partial ? ' ' + esc(tr('prenota.stimaParziale')) : ''}</span>`;
    el.total.hidden = false;
  } else el.total.hidden = true;
}

function renderAll() { renderPanel(); renderCal(); renderList(); }

/* ---------------------------------------------------------------- bozza */
function contactValues() {
  const f = el.form.elements;
  return { name: f.name.value, email: f.email.value, phone: f.phone.value, notes: f.notes.value, intolerances: f.intolerances.checked };
}
function saveDraft() { store(DRAFT_KEY, { v: 1, at: Date.now(), type: st.type, form: st.form, items: st.items, contact: contactValues() }); }
function restoreDraft() {
  const d = load(DRAFT_KEY);
  if (!d || d.v !== 1 || Date.now() - d.at > 7 * 86400000) return false;
  const valid = (d.items || []).filter((it) => Core.validItemShape(cfg, it) && (it.from || it.date) >= FIRST);
  st.items = valid;
  if (d.form) Object.keys(st.form).forEach((k) => Object.assign(st.form[k], d.form[k] || {}));
  if (d.type) st.type = d.type;
  const f = el.form.elements;
  const c = d.contact || {};
  f.name.value = c.name || ''; f.email.value = c.email || ''; f.phone.value = c.phone || ''; f.notes.value = c.notes || ''; f.intolerances.checked = !!c.intolerances;
  return valid.length > 0 || !!c.name;
}

/* ---------------------------------------------------------------- invio */
const FIELD_OF = { 'contact.name': 'name', 'contact.email': 'email', 'contact.phone': 'phone', 'contact.notes': 'notes', privacy: 'privacy' };

function showFieldErrors(errors) {
  el.form.querySelectorAll('.field__error').forEach((p) => { p.hidden = true; p.textContent = ''; });
  el.form.querySelectorAll('[aria-invalid]').forEach((i) => i.removeAttribute('aria-invalid'));
  let first = null;
  let count = 0;
  errors.forEach((e) => {
    const name = FIELD_OF[e.field];
    if (!name) return;
    const input = el.form.elements[name];
    const p = document.getElementById(`bk-${name}-err`);
    if (!input || !p || !p.hidden) return;
    input.setAttribute('aria-invalid', 'true');
    p.textContent = tr(`errori.${e.code}`);
    p.hidden = false;
    count++;
    if (!first) first = input;
  });
  return { first, count };
}

async function submit(e, waitlist) {
  if (e) e.preventDefault();
  if (st.sending) return;
  el.full.hidden = true;
  const c = contactValues();
  const payload = {
    v: 1, rid: rid(), lang: D.lang, items: st.items, contact: c, privacy: el.form.elements.privacy.checked,
    website: el.form.elements.website.value, t0: st.t0, waitlist: !!waitlist
  };
  const pre = Core.validateRequest(cfg, payload, TODAY, Date.now());
  const own = pre.errors.filter((x) => x.code !== 'troppo_veloce');
  const shown = showFieldErrors(own);
  if (!st.items.length) {
    el.status.textContent = tr('errori.vuoto');
    $('#bk-items').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (shown.count) { el.status.textContent = tr('errori.conta', { n: shown.count }); shown.first.focus(); return; }
  // tempo minimo di compilazione: aspetto in silenzio invece di bloccare chi e' veloce davvero
  const wait = D.antispam.secondiMinimi * 1000 - (Date.now() - st.t0);
  st.sending = true;
  el.submit.disabled = true;
  const slow = setTimeout(() => { el.status.textContent = tr('prenota.invio'); }, 300);
  try {
    if (wait > 0) await sleep(wait + 200);
    const res = DEMO ? await demoSend(payload) : await withRetry(
      () => fetchJSON(D.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) }, 20000),
      (s) => { el.status.textContent = tr('prenota.riprova', { s }); }
    );
    handle(res);
  } catch (err) {
    el.status.innerHTML = `${esc(tr('prenota.offline'))} <button type="button" class="link" data-retry>${esc(tr('prenota.riprovaOra'))}</button>`;
  } finally {
    clearTimeout(slow);
    st.sending = false;
    el.submit.disabled = false;
  }
}

async function demoSend(payload) {
  await sleep(700);
  const v = Core.validateRequest(cfg, payload, TODAY, Date.now());
  if (!v.ok) return { ok: false, error: 'validazione', errors: v.errors };
  const check = localCheck(v.value.items);
  const outcome = Core.decideOutcome(cfg, check.ok, v.value.waitlist);
  if (outcome === 'esaurito') return { ok: false, error: 'esaurito', problems: check.problems, waitlist: !!D.moduli.listaAttesa.attivo };
  return { ok: true, code: Core.makeCode(Core.codePrefix(D.rifugio.nome), randomBytes(8)), outcome, lowQuota: false };
}

function handle(res) {
  if (!res || typeof res !== 'object') { el.status.textContent = tr('errori.generico'); return; }
  if (res.ok) return success(res);
  if (res.error === 'validazione') {
    const shown = showFieldErrors(res.errors || []);
    const itemErr = (res.errors || []).find((x) => x.field.indexOf('items') === 0);
    if (itemErr) el.status.textContent = tr(`errori.${itemErr.code}`, { max: D.prenotazione.maxNotti });
    else if (shown.count) { el.status.textContent = tr('errori.conta', { n: shown.count }); shown.first.focus(); }
    else el.status.textContent = tr(`errori.${(res.errors[0] || {}).code || 'generico'}`);
    return;
  }
  if (res.error === 'esaurito') {
    el.status.textContent = '';
    const wl = res.waitlist ? `<button type="button" class="btn btn--secondary" data-waitlist>${esc(tr('prenota.esaurito.lista'))}</button><p class="t-small">${esc(tr('prenota.esaurito.listaNota'))}</p>` : '';
    el.full.innerHTML = `<p><strong>${esc(tr('prenota.esaurito.titolo'))}</strong></p><p>${esc(tr('prenota.esaurito.testo', { dettagli: problemsText(res.problems || []) }))}</p>${wl}<p><a class="link" href="#bk-items">${esc(tr('prenota.esaurito.cambia'))}</a></p>`;
    el.full.hidden = false;
    // aggiorno i posti con i dati veri
    st.loaded.clear();
    loadMonth(st.month).then(() => renderAll());
    return;
  }
  el.status.textContent = tr(`errori.${res.error}`) !== `errori.${res.error}` ? tr(`errori.${res.error}`) : tr('errori.generico');
}

function success(res) {
  const email = el.form.elements.email.value.trim();
  const out = res.outcome;
  const lead = { confermata: 'confermata', in_attesa: 'in_attesa', lista_attesa: 'lista_attesa' }[out] || 'in_attesa';
  el.result.innerHTML = `<h2>${esc(tr(`prenota.esito.${lead}`))}</h2>
    <p>${esc(tr(`prenota.esito.${lead}Testo`, { email }))}</p>
    ${res.lowQuota ? `<p>${esc(tr('prenota.esito.lenta'))}</p>` : ''}
    <div><p class="t-label">${esc(tr('prenota.codice'))}</p><p class="bk-code">${esc(res.code)}</p><p class="t-small">${esc(tr('prenota.codiceNota'))}</p></div>
    <button type="button" class="btn btn--primary" data-new>${esc(tr('prenota.nuova'))}</button>`;
  el.result.hidden = false;
  el.form.hidden = true;
  el.status.textContent = '';
  st.items = [];
  st.t0 = Date.now();
  drop(DRAFT_KEY);
  renderList();
  el.result.focus();
}

/* ---------------------------------------------------------------- avvio */
function setType(type, keepFocus) {
  st.type = type;
  const radio = document.querySelector(`input[name="bk-type"][value="${type}"]`);
  if (radio) radio.checked = true;
  renderPanel();
  renderCal();
  if (!keepFocus) el.addMsg.textContent = '';
}

function initialMonth() {
  if (Core.inSeason(FIRST, D.stagioni)) return monthStart(FIRST);
  const next = D.stagioni.map((s) => (s.dal > FIRST ? s.dal : null)).filter(Boolean).sort()[0];
  return monthStart(next || FIRST);
}

function bind() {
  document.querySelectorAll('input[name="bk-type"]').forEach((r) => r.addEventListener('change', () => { setType(r.value); saveDraft(); }));
  el.panel.addEventListener('change', (e) => {
    const t = e.target;
    const f = st.form[st.type];
    if (t.name === 'bk-room') { f.roomId = t.value; f.from = null; f.to = null; }
    else if (t.name === 'bk-slot') f.slot = t.value;
    else if (t.dataset.f) { f[t.dataset.f] = t.dataset.f === 'service' || t.dataset.f === 'extraId' ? t.value : +t.value; if (t.dataset.f === 'service') f.slot = null; }
    renderPanel();
    renderCal();
    const again = t.id ? document.getElementById(t.id) : document.querySelector(`input[name="${t.name}"][value="${CSS.escape(t.value)}"]`);
    if (again) again.focus();
    saveDraft();
  });
  el.cal.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-cal]');
    if (nav) return goMonth(+nav.dataset.cal);
    const day = e.target.closest('[data-day]');
    if (day && !day.disabled) pickDay(day.dataset.day);
  });
  // Frecce per muoversi tra i giorni (tabindex mobile: un solo giorno raggiungibile con Tab)
  el.cal.addEventListener('keydown', (e) => {
    const day = e.target.closest('[data-day]');
    if (!day) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    const target = Core.addDays(day.dataset.day, step);
    const btn = el.cal.querySelector(`[data-day="${target}"]`);
    if (btn) { el.cal.querySelectorAll('[data-day]').forEach((b) => { b.tabIndex = -1; }); btn.tabIndex = 0; btn.focus(); }
    else if (target >= monthStart(FIRST) && target <= LAST) goMonth(step > 0 ? 1 : -1, target);
  });
  el.add.addEventListener('click', addItem);
  el.list.addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove]');
    if (!b) return;
    st.items.splice(+b.dataset.remove, 1);
    renderAll();
    saveDraft();
    el.addMsg.textContent = '';
  });
  el.form.addEventListener('submit', (e) => submit(e, false));
  el.form.addEventListener('input', () => saveDraft());
  el.form.addEventListener('click', (e) => {
    if (e.target.closest('[data-waitlist]')) submit(null, true);
    if (e.target.closest('[data-retry]')) submit(null, false);
  });
  el.result.addEventListener('click', (e) => {
    if (!e.target.closest('[data-new]')) return;
    el.result.hidden = true;
    el.form.hidden = false;
    el.form.reset();
    renderAll();
    $('#bk-items').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

async function init() {
  const types = [...document.querySelectorAll('input[name="bk-type"]')].map((r) => r.value);
  if (!types.length) return;
  el.app.hidden = false;
  const restored = restoreDraft();
  const q = new URLSearchParams(location.search);
  const wantRoom = q.get('camera');
  const wantType = q.get('tipo');
  if (wantRoom && roomOf(wantRoom)) { st.form.camera.roomId = wantRoom; st.type = 'camera'; }
  else if (wantType && types.includes(wantType)) st.type = wantType;
  if (!st.type || !types.includes(st.type)) st.type = types[0];
  st.month = initialMonth();
  if (!Core.inSeason(TODAY, D.stagioni) && el.season) {
    const next = D.stagioni.map((s) => s.dal).filter((d) => d > TODAY).sort()[0];
    if (next) { el.season.textContent = `${tr('stagione.chiuso')}. ${tr('stagione.riapre', { data: dateLabel(next) })}`; el.season.hidden = false; }
  }
  bind();
  setType(st.type, true);
  renderList();
  if (restored) el.addMsg.textContent = tr('prenota.bozza');
  await loadMonth(st.month);
  renderAll();
}

init();
