// Test della logica critica condivisa (shared/core.js). Esegui con: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Core = require('../shared/core.js');
const baseConfig = require('../config/rifugio.config.js');

// Config di prova: copia profonda della demo con modifiche mirate
function cfg(patch) {
  const c = JSON.parse(JSON.stringify(baseConfig));
  c.stagioni = [{ dal: '2027-06-01', al: '2027-09-30' }];
  if (patch) patch(c);
  return c;
}

const hmac = (secret, msg) => crypto.createHmac('sha256', secret).update(msg).digest('base64url');
const NOW = Date.UTC(2027, 4, 1, 10, 0, 0); // 1 maggio 2027
const TODAY = '2027-05-01';

function request(items, extra) {
  return Object.assign({
    lang: 'it', items, website: '', t0: NOW - 10000, privacy: true,
    contact: { name: 'Anna Bianchi', email: 'anna@example.com', phone: '+39 333 1234567', notes: '' }
  }, extra || {});
}

function row(code, stato, it) {
  const r = { codice: code, stato, tipo: it.type, persone: it.persons || 0, quantita: it.qty || 0, camere: it.rooms || 0, fascia: it.slot || '' };
  if (it.type === 'camera') Object.assign(r, { chiave: it.roomId, dal: it.from, al: it.to });
  if (it.type === 'pasto') Object.assign(r, { chiave: it.service, dal: it.date, al: '' });
  if (it.type === 'tavolo') Object.assign(r, { chiave: 'tavolo', dal: it.date, al: '' });
  if (it.type === 'extra') Object.assign(r, { chiave: it.extraId, dal: it.date, al: it.nights > 1 ? Core.addDays(it.date, it.nights) : '' });
  return r;
}

test('date: notti, giorni della settimana, date non valide', () => {
  assert.deepEqual(Core.nightsList('2027-06-30', '2027-07-02'), ['2027-06-30', '2027-07-01']);
  assert.equal(Core.weekday('2027-06-13'), 0); // domenica
  assert.equal(Core.isISODate('2027-02-29'), false);
  assert.equal(Core.isISODate('2028-02-29'), true);
  assert.equal(Core.isISODate('2027-6-1'), false);
});

test('promozioni: la non cumulabile migliore vince da sola', () => {
  const promos = [
    { dal: '2027-06-01', al: '2027-06-30', tipo: 'percentuale', valore: 10, cumulabile: false, etichetta: 'A' },
    { dal: '2027-06-10', al: '2027-06-20', tipo: 'importo', valore: 8, cumulabile: false, etichetta: 'B' }
  ];
  assert.equal(Core.nightPrice(4000, '2027-06-05', promos).cents, 3600); // solo A
  const mid = Core.nightPrice(4000, '2027-06-15', promos); // A=3600, B=3200
  assert.equal(mid.cents, 3200);
  assert.deepEqual(mid.promos.map(p => p.etichetta), ['B']);
  assert.equal(Core.nightPrice(4000, '2027-07-01', promos).cents, 4000);
});

test('promozioni: le cumulabili si sommano, percentuali prima degli importi', () => {
  const promos = [
    { dal: '2027-09-01', al: '2027-09-30', tipo: 'importo', valore: 5, cumulabile: true, etichetta: 'I' },
    { dal: '2027-09-15', al: '2027-09-30', tipo: 'percentuale', valore: 10, cumulabile: true, etichetta: 'P' }
  ];
  // 4500 -10% = 4050, -500 = 3550
  assert.equal(Core.nightPrice(4500, '2027-09-20', promos).cents, 3550);
  assert.equal(Core.nightPrice(4500, '2027-09-05', promos).cents, 4000);
});

test('promozioni: cumulabili contro non cumulabile, vince il prezzo piu\' basso', () => {
  const promos = [
    { dal: '2027-07-01', al: '2027-07-31', tipo: 'percentuale', valore: 30, cumulabile: false, etichetta: 'N' },
    { dal: '2027-07-01', al: '2027-07-31', tipo: 'percentuale', valore: 10, cumulabile: true, etichetta: 'C1' },
    { dal: '2027-07-01', al: '2027-07-31', tipo: 'importo', valore: 5, cumulabile: true, etichetta: 'C2' }
  ];
  // N: 7000; C1+C2: 9000-500 = 8500 -> vince N
  assert.equal(Core.nightPrice(10000, '2027-07-10', promos).cents, 7000);
  // il prezzo non scende sotto zero
  assert.equal(Core.applyPromos(300, [{ tipo: 'importo', valore: 5 }]), 0);
});

test('preventivo: camera a persona per notte con promozione, extra per unita\'', () => {
  const c = cfg();
  const q = Core.quote(c, [
    { type: 'camera', roomId: 'camerata', from: '2027-06-29', to: '2027-07-01', persons: 2 },
    { type: 'extra', extraId: 'doccia', date: '2027-06-29', nights: 2, qty: 2 },
    { type: 'extra', extraId: 'cestino', date: '2027-06-30', nights: 1, qty: 3 },
    { type: 'pasto', service: 'pranzo', date: '2027-06-29', slot: '12:00', persons: 2 }
  ]);
  // camerata 38: 29/6 -10% = 34,20; 30/6 -10% = 34,20 -> 68,40 x 2 = 136,80
  assert.equal(q.lines[0].cents, 13680);
  assert.equal(q.lines[1].cents, 1600); // 4 x 2 persone x 2 notti
  assert.equal(q.lines[2].cents, 3600); // 12 x 3
  assert.equal(q.lines[3], null); // pranzo senza prezzo
  assert.equal(q.partial, true);
  assert.equal(q.cents, 13680 + 1600 + 3600);
});

test('disponibilita\': capienza predefinita, occupazione confermata, chiusure del gestore', () => {
  const c = cfg();
  const rows = [
    row('A', 'confermata', { type: 'camera', roomId: 'camerata', from: '2027-07-10', to: '2027-07-12', persons: 10 }),
    row('B', 'in_attesa', { type: 'camera', roomId: 'camerata', from: '2027-07-10', to: '2027-07-11', persons: 4 }),
    row('C', 'rifiutata', { type: 'camera', roomId: 'camerata', from: '2027-07-10', to: '2027-07-11', persons: 4 })
  ];
  const usage = Core.usageFromRows(c, rows);
  const overrides = [
    { pool: 'rooms', key: 'camerata', date: '2027-07-11', cap: 12, closed: false },
    { pool: 'rooms', key: '*', date: '2027-07-13', cap: null, closed: true }
  ];
  const av = Core.availabilityRange(c, '2027-07-09', '2027-07-13', usage, overrides);
  assert.equal(av.rooms.camerata['2027-07-09'], 14);
  assert.equal(av.rooms.camerata['2027-07-10'], 4); // 14 - 10 (solo le confermate contano)
  assert.equal(av.rooms.camerata['2027-07-11'], 2); // capienza 12 dal Foglio - 10
  assert.equal(av.rooms.camerata['2027-07-12'], 14);
  assert.equal(av.rooms.camerata['2027-07-13'], -1); // chiuso per tutte le camere
  assert.equal(av.rooms.sei['2027-07-13'], -1);
  const off = Core.availabilityRange(c, '2027-05-30', '2027-06-01', usage, []);
  assert.deepEqual(off.closed, ['2027-05-30', '2027-05-31']);
});

test('disponibilita\': le voci uguali della stessa richiesta si sommano', () => {
  const c = cfg();
  const items = [
    { type: 'camera', roomId: 'sei', from: '2027-07-01', to: '2027-07-02', persons: 4 },
    { type: 'camera', roomId: 'sei', from: '2027-07-01', to: '2027-07-03', persons: 3 }
  ];
  const r = Core.checkAvailability(c, items, {}, []);
  assert.equal(r.ok, false);
  assert.equal(r.problems[0].date, '2027-07-01');
  assert.equal(r.problems[0].need, 7);
  assert.equal(r.problems[0].free, 6);
});

test('disponibilita\': camera intera, pasti per fascia, tavoli, extra a quantita\'', () => {
  const c = cfg();
  const usage = Core.usageFromRows(c, [
    row('A', 'confermata', { type: 'camera', roomId: 'quattro', from: '2027-08-01', to: '2027-08-02', persons: 4, rooms: 2 }),
    row('B', 'confermata', { type: 'pasto', service: 'cena', date: '2027-08-01', slot: '19:00', persons: 44 }),
    row('C', 'confermata', { type: 'tavolo', date: '2027-08-01', slot: '15:00', persons: 6 }),
    row('D', 'confermata', { type: 'extra', extraId: 'cestino', date: '2027-08-01', nights: 1, qty: 19 })
  ]);
  const check = items => Core.checkAvailability(c, items, usage, []).ok;
  assert.equal(check([{ type: 'camera', roomId: 'quattro', from: '2027-08-01', to: '2027-08-02', persons: 2, rooms: 1 }]), false);
  assert.equal(check([{ type: 'pasto', service: 'cena', date: '2027-08-01', slot: '19:00', persons: 1 }]), true);
  assert.equal(check([{ type: 'pasto', service: 'cena', date: '2027-08-01', slot: '19:00', persons: 2 }]), false);
  assert.equal(check([{ type: 'tavolo', date: '2027-08-01', slot: '15:00', persons: 2 }]), true);
  assert.equal(check([{ type: 'extra', extraId: 'cestino', date: '2027-08-01', nights: 1, qty: 2 }]), false);
  assert.equal(check([{ type: 'extra', extraId: 'doccia', date: '2027-08-01', nights: 1, qty: 99 }]), true); // illimitata
});

test('conferma automatica entro la capienza, in attesa oltre', () => {
  const auto = cfg(c => { c.moduli.conferma.modalita = 'automatica'; });
  assert.equal(Core.decideOutcome(auto, true, false), 'confermata');
  assert.deepEqual(Core.mailsFor(auto, 'confermata'), ['cliente_esito']);
  // oltre capienza, calendario visibile: mai conferma automatica
  assert.equal(Core.decideOutcome(auto, false, false), 'esaurito');
  assert.equal(Core.decideOutcome(auto, false, true), 'lista_attesa');
  // oltre capienza, calendario nascosto: resta in attesa per il gestore
  const hidden = cfg(c => { c.moduli.conferma.modalita = 'automatica'; c.moduli.mostraDisponibilita = false; });
  assert.equal(Core.decideOutcome(hidden, false, true), 'in_attesa');
  assert.deepEqual(Core.mailsFor(hidden, 'in_attesa'), ['gestore_richiesta']);
  // manuale: sempre in attesa entro la capienza
  const man = cfg();
  assert.equal(Core.decideOutcome(man, true, false), 'in_attesa');
  // lista d'attesa spenta: niente prospect
  const noWl = cfg(c => { c.moduli.listaAttesa.attivo = false; });
  assert.equal(Core.decideOutcome(noWl, false, true), 'esaurito');
});

test('transizioni di stato ammesse', () => {
  assert.equal(Core.canTransition('in_attesa', 'confermata'), true);
  assert.equal(Core.canTransition('lista_attesa', 'confermata'), true);
  assert.equal(Core.canTransition('rifiutata', 'confermata'), false);
  assert.equal(Core.canTransition('confermata', 'in_attesa'), false);
});

test('coda mail: quota esaurita senza Brevo va in coda, con Brevo usa Brevo', () => {
  assert.equal(Core.planSend(5, 1, false), 'mailapp');
  assert.equal(Core.planSend(0, 1, false), 'queue');
  assert.equal(Core.planSend(0, 1, true), 'brevo');
  assert.equal(Core.planSend(1, 2, false), 'queue');
});

test('validazione: richiesta corretta e normalizzata', () => {
  const c = cfg();
  const r = Core.validateRequest(c, request([
    { type: 'camera', roomId: 'quattro', from: '2027-07-01', to: '2027-07-03', persons: 3, rooms: 1 },
    { type: 'pasto', service: 'cena', date: '2027-07-01', slot: '19:00', persons: 3 }
  ], { contact: { name: '  Anna  ', email: 'Anna@Example.com ', phone: '+39 333 1234567', notes: 'Arriviamo tardi\r\nverso le 18' } }), TODAY, NOW);
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.value.contact.name, 'Anna');
  assert.equal(r.value.contact.email, 'anna@example.com');
  assert.equal(r.value.contact.notes, 'Arriviamo tardi\nverso le 18');
});

test('validazione: errori su date, persone, fasce, antispam e privacy', () => {
  const c = cfg();
  const codes = (items, extra) => Core.validateRequest(c, request(items, extra), TODAY, NOW).errors.map(e => e.code);
  assert.ok(codes([{ type: 'camera', roomId: 'camerata', from: '2027-05-20', to: '2027-05-21', persons: 1 }]).includes('fuori_stagione'));
  assert.ok(codes([{ type: 'camera', roomId: 'camerata', from: '2027-07-02', to: '2027-07-01', persons: 1 }]).includes('partenza_prima'));
  assert.ok(codes([{ type: 'camera', roomId: 'quattro', from: '2027-07-01', to: '2027-07-02', persons: 5, rooms: 1 }]).includes('persone_per_camera'));
  assert.ok(codes([{ type: 'camera', roomId: 'nessuna', from: '2027-07-01', to: '2027-07-02', persons: 1 }]).includes('voce_sconosciuta'));
  assert.ok(codes([{ type: 'pasto', service: 'cena', date: '2027-07-01', slot: '20:00', persons: 2 }]).includes('fascia_non_valida'));
  assert.ok(codes([{ type: 'pasto', service: 'pranzo', date: '2027-07-05', slot: '12:00', persons: 2 }]).includes('giorno_chiuso')); // lunedi'
  assert.ok(codes([{ type: 'tavolo', date: '2027-07-01', slot: '15:00', persons: 9 }]).includes('persone_tavolo'));
  assert.ok(codes([{ type: 'camera', roomId: 'camerata', from: '2027-07-01', to: '2027-07-02', persons: 1.5 }]).includes('persone_non_valide'));
  assert.ok(codes([]).includes('vuoto'));
  const ok = [{ type: 'pasto', service: 'cena', date: '2027-07-01', slot: '19:00', persons: 2 }];
  assert.ok(codes(ok, { website: 'http://spam' }).includes('spam'));
  assert.ok(codes(ok, { t0: NOW - 1000 }).includes('troppo_veloce'));
  assert.ok(codes(ok, { privacy: false }).includes('privacy_obbligatoria'));
  assert.ok(codes(ok, { contact: { name: 'A', email: 'non-una-mail', phone: 'abc' } }).includes('email_non_valida'));
  assert.ok(codes(ok, { contact: { name: 'Anna', email: 'a@b.it', phone: 'abc' } }).includes('telefono_non_valido'));
});

test('sicurezza: testi neutralizzati per Fogli e HTML', () => {
  assert.equal(Core.sheetSafe('=IMPORTXML("http://x")'), '\'=IMPORTXML("http://x")');
  assert.equal(Core.sheetSafe('+39 333'), '\'+39 333');
  assert.equal(Core.sheetSafe('Anna'), 'Anna');
  assert.equal(Core.escapeHtml('<img src=x onerror="a">'), '&lt;img src=x onerror=&quot;a&quot;&gt;');
  assert.equal(Core.cleanText('Anna‮\u0007 ', false), 'Anna');
});

test('firma dei link: valida, manomessa, scaduta, azione cambiata', () => {
  const secret = 'segreto-di-prova-lungo-almeno-32-caratteri';
  const exp = NOW + 3600000;
  const tok = Core.signToken(hmac, secret, 'LAR-ABCD-EFGH', 'conferma', exp);
  assert.deepEqual(Core.verifyToken(hmac, secret, tok, NOW), { ok: true, code: 'LAR-ABCD-EFGH', action: 'conferma', expires: exp });
  assert.equal(Core.verifyToken(hmac, 'altro-segreto', tok, NOW).ok, false);
  assert.equal(Core.verifyToken(hmac, secret, tok.replace('conferma', 'rifiuta'), NOW).reason, 'firma');
  assert.equal(Core.verifyToken(hmac, secret, tok.replace(String(exp), String(exp + 1)), NOW).reason, 'firma');
  assert.equal(Core.verifyToken(hmac, secret, tok, exp + 1).reason, 'scaduto');
  assert.equal(Core.verifyToken(hmac, secret, 'x.y.z', NOW).reason, 'formato');
  assert.equal(Core.safeEqual('abc', 'abd'), false);
});

test('codice prenotazione: formato e prefisso', () => {
  const code = Core.makeCode(Core.codePrefix('Rifugio Larici Finto'), [0, 1, 2, 3, 4, 5, 6, 255]);
  assert.match(code, /^LAR-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
  assert.equal(Core.codePrefix('Malga Ölberg'), 'OLB');
});

test('validazione: il telefono è obbligatorio', () => {
  const c = cfg();
  const r = Core.validateRequest(c, request([{ type: 'pasto', service: 'cena', date: '2027-07-01', slot: '19:00', persons: 2 }], { contact: { name: 'Anna', email: 'a@b.it', phone: '' } }), TODAY, NOW);
  assert.ok(r.errors.some((e) => e.field === 'contact.phone'));
});
