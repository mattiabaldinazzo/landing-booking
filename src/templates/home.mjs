// Home del rifugio: una pagina per lingua (/it/, /en/, ...), raggiungibile dal logo.
// Sezioni: apertura (descrizione e carosello), come arrivare, camere, cucina, rifugio, footer con contatti.
import { esc, t, L, euro, formatNumber, langUrl } from './util.mjs';
import { head, header, legalRow, scripts, icons, telHref, mapsUrl, contactButtons } from './layout.mjs';

// Giorni della settimana in breve nella lingua della pagina, raggruppati: [1..6] -> "Lun–Sab", [0..6] -> "Lun–Dom"
function daysLabel(ctx, giorni) {
  const locale = t(ctx, 'meta.locale');
  const name = (d) => {
    const s = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + ((d + 6) % 7))));
    return s.charAt(0).toUpperCase() + s.slice(1).replace(/\.$/, '');
  };
  const order = [1, 2, 3, 4, 5, 6, 0].filter((d) => giorni.includes(d)); // da lunedì a domenica
  const pos = (d) => (d + 6) % 7;
  const groups = [];
  order.forEach((d) => {
    const g = groups[groups.length - 1];
    if (g && pos(d) === pos(g[g.length - 1]) + 1) g.push(d); else groups.push([d]);
  });
  return groups.map((g) => (g.length > 2 ? `${name(g[0])}–${name(g[g.length - 1])}` : g.map(name).join(', '))).join(', ');
}

function dateNum(ctx, iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(t(ctx, 'meta.locale'), { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

// Carosello di foto: scorrimento a dito o trascinando, frecce sui bordi, pallini sotto
function carousel(ctx, photos, opts) {
  const { img } = ctx;
  const n = photos.length;
  const label = t(ctx, 'carosello.etichetta');
  const slides = photos.map((p, i) => `<li class="carousel__slide" aria-roledescription="slide" aria-label="${esc(t(ctx, 'carosello.foto', { n: i + 1, tot: n }))}">
            ${img.tag(p.file, { alt: L(ctx, p.alt), sizes: opts.sizes, eager: opts.eager && i === 0 })}
          </li>`).join('\n          ');
  const dots = photos.map((p, i) => `<button type="button" class="carousel__dot" data-go="${i}" aria-label="${esc(t(ctx, 'carosello.foto', { n: i + 1, tot: n }))}"${i === 0 ? ' aria-current="true"' : ''}></button>`).join('');
  return `<div class="carousel ${opts.cls || ''}" data-carousel aria-roledescription="carousel" aria-label="${esc(label)}">
        <ul class="carousel__track${opts.ratio ? ' carousel__track--' + opts.ratio : ''}" tabindex="0" aria-label="${esc(label)}">
          ${slides}
        </ul>
        <button type="button" class="carousel__btn carousel__btn--prev" data-step="-1" aria-label="${esc(t(ctx, 'carosello.prec'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4.5 7.5 12l7.5 7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" class="carousel__btn carousel__btn--next" data-step="1" aria-label="${esc(t(ctx, 'carosello.succ'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5 16.5 12 9 19.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <div class="carousel__ctrl"><div class="carousel__dots">${dots}</div></div>
      </div>`;
}

export function renderHome(ctx) {
  const { cfg, lang, base, img } = ctx;
  const R = cfg.rifugio;
  const LD = cfg.landing;
  const F = LD.foto;
  const M = cfg.moduli;
  const book = langUrl(base, lang, 'prenota/');
  const roomsOn = M.camere.modalita !== 'off';
  const foodOn = M.ristorazione.attivo;
  const menuOn = foodOn && LD.cucina.menu.attivo && (LD.cucina.menu.piatti || []).length > 0;
  const tipo = t(ctx, `meta.tipi.${R.tipo}`);
  const quota = formatNumber(ctx, R.quota);
  const first = F.galleria[0];

  const page = {
    id: 'home',
    path: '',
    title: t(ctx, 'meta.titoloSito', { nome: R.nome, tipo, quota, localita: R.indirizzo.localita }),
    description: t(ctx, 'meta.descrizione', { tipo, quota, localita: R.indirizzo.localita }),
    css: ctx.assets.siteCss,
    bookHref: book,
    preload: `<link rel="preload" as="image" href="${base}${img.src(first.file, 800)}" imagesrcset="${img.srcset(first.file)}" imagesizes="(min-width: 1024px) 600px, 100vw" fetchpriority="high">`
  };

  // Voci del menu di navigazione: solo i moduli attivi
  const nav = [{ href: '#arrivare', label: t(ctx, 'nav.arrivare') }];
  if (roomsOn) nav.push({ href: '#camere', label: t(ctx, 'nav.camere') });
  if (foodOn) nav.push({ href: '#cucina', label: t(ctx, 'nav.cucina') });
  nav.push({ href: '#rifugio', label: t(ctx, 'nav.rifugio') });

  // Tabella degli orari del rifugio (voce | orario)
  const rifugioTable = `<table class="table">
            <thead><tr><th scope="col">${esc(t(ctx, 'orari.servizio'))}</th><th scope="col">${esc(t(ctx, 'orari.orario'))}</th></tr></thead>
            <tbody>${LD.orari.map((o) => `<tr><th scope="row">${esc(L(ctx, o.giorni))}</th><td>${esc(o.ore)}</td></tr>`).join('')}</tbody>
          </table>`;
  const seasonsList = cfg.stagioni.map((s) => `<li>${s.nome ? `<strong>${esc(L(ctx, s.nome))}</strong> ` : ''}${esc(t(ctx, 'rifugio.apertoDal', { dal: dateNum(ctx, s.dal), al: dateNum(ctx, s.al) }))}</li>`).join('');

  // --- Apertura: nome, descrizione e carosello di foto (nessun pulsante: la prenotazione e' nel menu)
  const hero = `<section class="home-hero" aria-labelledby="hero-h">
    <div class="wrap grid home-hero__grid">
      <div class="home-hero__text span-5">
        <p class="notice" data-lang-notice hidden></p>
        <p class="eyebrow">${esc(tipo)} · ${esc(quota)} m · ${esc(R.indirizzo.localita)}</p>
        <h1 id="hero-h">${esc(R.nome)}</h1>
        <p class="home-hero__lead">${esc(L(ctx, LD.descrizione))}</p>
      </div>
      ${carousel(ctx, F.galleria, { cls: 'span-6 start-7', sizes: '(min-width: 1024px) 600px, 100vw', eager: true })}
    </div>
  </section>`;

  // --- Come arrivare: card con indirizzo e percorsi, pulsanti a destra (desktop) o sotto (telefono)
  const A = LD.arrivo;
  const routes = A.percorsi.map((r) => `<li>${esc(L(ctx, r))}</li>`).join('');
  const dl = A.mappaScaricabile ? `<a class="btn btn--secondary" href="${base}download/${encodeURIComponent(A.mappaScaricabile)}" download>${icons.download}${esc(t(ctx, 'arrivare.scarica'))}</a>` : '';
  const arrivare = `<section class="block" id="arrivare" aria-labelledby="arrivare-h">
    <div class="wrap">
      <div class="block__head">
        <h2 id="arrivare-h">${esc(t(ctx, 'arrivare.titolo'))}</h2>
        <p>${esc(L(ctx, A.descrizione))}</p>
      </div>
      <div class="grid grid--top">
        <div class="card span-8">
          <p class="card__label">${esc(t(ctx, 'arrivare.quota'))} ${esc(quota)} m</p>
          <address class="card__address">${esc(R.indirizzo.via)}<br>${esc(R.indirizzo.localita)}</address>
          <ul class="routes">${routes}</ul>
        </div>
        <div class="btn-stack span-4">
          <a class="btn btn--primary" href="${esc(mapsUrl(ctx))}" rel="noopener noreferrer">${icons.map}${esc(t(ctx, 'arrivare.mappa'))}</a>
          <a class="btn btn--secondary" href="${telHref(ctx)}">${icons.phone}${esc(t(ctx, 'arrivare.chiamaci'))}</a>
          ${dl}
        </div>
      </div>
    </div>
  </section>`;

  // --- Camere: card affiancate (scorrevoli su telefono), "Da sapere" a destra con il solo bordo
  let camere = '';
  if (M.camere.modalita === 'interno') {
    const rules = (LD.regolamento || []).map((r) => `<li>${esc(L(ctx, r))}</li>`).join('');
    const cards = cfg.camere.map((r) => {
      const facts = r.prenotazione === 'camera_intera'
        ? t(ctx, 'camere.postiCamera', { min: r.personeMin, max: r.personeMax })
        : t(ctx, 'camere.posti', { n: r.capienza });
      const inc = (r.inclusi || []).map((x) => L(ctx, x)).join(', ');
      return `<article class="room" data-hscroll-item>
            <div class="room__media">${img.tag(r.foto[0].file, { alt: L(ctx, r.foto[0].alt), sizes: '(min-width: 1024px) 480px, 90vw', lazy: true })}</div>
            <div class="room__body">
              <h3>${esc(L(ctx, r.nome))}</h3>
              <p class="room__facts">${esc(facts)}</p>
              <p>${esc(L(ctx, r.descrizione))}${inc ? ' ' + esc(t(ctx, 'camere.inclusi', { lista: inc })) + '.' : ''}</p>
              <div class="room__foot">
                <span class="room__price">${esc(t(ctx, 'camere.prezzo', { prezzo: euro(ctx, r.prezzoPersonaNotte) }))}</span>
                <a class="btn btn--primary btn--sm" href="${book}?camera=${encodeURIComponent(r.id)}">${esc(t(ctx, 'camere.prenota'))}</a>
              </div>
            </div>
          </article>`;
    }).join('\n          ');
    camere = `<section class="block block--alt" id="camere" aria-labelledby="camere-h">
    <div class="wrap">
      <div class="block__head">
        <h2 id="camere-h">${esc(t(ctx, 'camere.titolo'))}</h2>
        <p>${esc(L(ctx, LD.camereDescrizione))} ${esc(t(ctx, 'camere.lato'))}</p>
      </div>
      <div class="grid grid--top">
        <div class="rooms span-9" data-hscroll>
          ${cards}
        </div>
        ${rules ? `<aside class="card card--outline span-3 start-10" aria-labelledby="regole-h"><h3 id="regole-h">${esc(t(ctx, 'regole.titolo'))}</h3><ul class="bullets">${rules}</ul></aside>` : ''}
      </div>
    </div>
  </section>`;
  } else if (M.camere.modalita === 'redirect_cai') {
    camere = `<section class="block block--alt" id="camere" aria-labelledby="camere-h">
    <div class="wrap">
      <div class="block__head">
        <h2 id="camere-h">${esc(t(ctx, 'camere.titolo'))}</h2>
        <p>${esc(L(ctx, LD.camereDescrizione))} ${esc(t(ctx, 'camere.caiTesto'))}</p>
      </div>
      <a class="btn btn--primary" href="${esc(M.camere.urlCai)}" rel="noopener noreferrer">${esc(t(ctx, 'camere.cai'))}</a>
    </div>
  </section>`;
  }

  // --- Cucina: orari in tabella con il pulsante (sinistra), foto a destra, menu sotto (se attivo)
  let cucina = '';
  if (foodOn) {
    const R2 = cfg.ristorazione;
    const services = ['colazione', 'pranzo', 'cena'].filter((k) => R2[k].attivo).map((k) => ({ label: t(ctx, `prenota.pasti.${k}`), s: R2[k] }));
    if (R2.tavoloFuoriOrario.attivo) services.push({ label: t(ctx, 'cucina.tavolo'), s: R2.tavoloFuoriOrario });
    const table = `<table class="table table--3">
            <thead><tr><th scope="col">${esc(t(ctx, 'orari.servizio'))}</th><th scope="col">${esc(t(ctx, 'orari.giorni'))}</th><th scope="col">${esc(t(ctx, 'orari.orario'))}</th></tr></thead>
            <tbody>${services.map(({ label, s }) => `<tr><th scope="row">${esc(label)}</th><td>${esc(daysLabel(ctx, s.giorni))}</td><td>${esc(s.dalle)} – ${esc(s.alle)}</td></tr>`).join('')}</tbody>
          </table>`;
    const rows = menuOn ? LD.cucina.menu.piatti.map((m) => `<li><span class="rows__name">${esc(L(ctx, m.nome))}</span><span class="rows__value">${esc(euro(ctx, m.prezzo))}</span></li>`).join('') : '';
    cucina = `<section class="block" id="cucina" aria-labelledby="cucina-h">
    <div class="wrap">
      <div class="block__head">
        <h2 id="cucina-h">${esc(t(ctx, 'cucina.titolo'))}</h2>
        <p>${esc(L(ctx, LD.cucina.descrizione))}</p>
      </div>
      <div class="grid grid--top kitchen">
        <div class="card card--outline span-5 kitchen__hours">
          <h3>${esc(t(ctx, 'cucina.orari'))}</h3>
          ${table}
          <div><a class="btn btn--primary" href="${book}?tipo=pasto">${esc(t(ctx, 'cucina.prenota'))}</a></div>
        </div>
        ${carousel(ctx, LD.foto.cucina, { cls: 'span-7 start-6 kitchen__photos', sizes: '(min-width: 1024px) 700px, 100vw', ratio: 'wide' })}
        ${menuOn ? `<div class="card card--outline span-12 kitchen__menu"><h3>${esc(t(ctx, 'cucina.menu'))}</h3><p class="card__note">${esc(t(ctx, 'cucina.lato'))}</p><ul class="rows rows--2">${rows}</ul></div>` : ''}
      </div>
    </div>
  </section>`;
  }

  // --- Il rifugio: orari e stagione a sinistra, foto a destra
  const rifugio = `<section class="block block--alt" id="rifugio" aria-labelledby="rifugio-h">
    <div class="wrap">
      <div class="block__head">
        <h2 id="rifugio-h">${esc(t(ctx, 'rifugio.titolo'))}</h2>
        <p>${esc(L(ctx, LD.presentazione))}</p>
      </div>
      <div class="grid grid--top">
        <div class="span-5 stack">
          <div class="card card--outline"><h3>${esc(t(ctx, 'rifugio.orari'))}</h3>${rifugioTable}</div>
          <div class="card card--outline"><h3>${esc(t(ctx, 'rifugio.stagione'))}</h3><ul class="bullets">${seasonsList}</ul></div>
        </div>
        ${carousel(ctx, LD.foto.rifugio, { cls: 'span-7 start-6', sizes: '(min-width: 1024px) 700px, 100vw', ratio: 'wide' })}
      </div>
    </div>
  </section>`;

  // --- Footer: indirizzo, contatti come pulsanti bianchi, card di orari e stagione
  const hoursList = LD.orari.map((o) => `<dt>${esc(L(ctx, o.giorni))}</dt><dd>${esc(o.ore)}</dd>`).join('');
  const footer = `<footer class="site-footer" id="contact">
  <div class="wrap">
    <div class="grid grid--top site-footer__grid">
      <div class="span-6">
        <address class="footer__address">${esc(R.indirizzo.via)}, ${esc(R.indirizzo.localita)}</address>
        ${contactButtons(ctx)}
      </div>
      <div class="card card--on-dark span-3 start-7"><h3>${esc(t(ctx, 'arrivare.orari'))}</h3><dl class="hours">${hoursList}</dl></div>
      <div class="card card--on-dark span-3 start-10"><h3>${esc(t(ctx, 'arrivare.stagione'))}</h3><ul class="seasons">${seasonsList}</ul></div>
    </div>
    ${legalRow(ctx, page)}
  </div>
</footer>`;

  // --- Pop-up (fuori stagione, sempre o tra due date): si configura in config.popup
  const PU = cfg.popup;
  const opens = cfg.stagioni.map((x) => x.dal).sort();
  const popup = PU && PU.attivo ? `<dialog class="popup" id="popup" aria-labelledby="popup-h" data-popup="${esc(JSON.stringify({ id: PU.id, quando: PU.quando, dal: PU.dal, al: PU.al, riapertura: PU.mostraRiapertura, aperture: opens }))}">
  <button type="button" class="popup__close" data-popup-close aria-label="${esc(t(ctx, 'popup.chiudi'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
  <h2 id="popup-h">${esc(L(ctx, PU.titolo))}</h2>
  <p>${esc(L(ctx, PU.testo))}</p>
  <p class="popup__reopen" data-popup-reopen hidden></p>
  <div class="btn-group">
    <button type="button" class="btn btn--primary" data-popup-close>${esc(t(ctx, 'popup.ok'))}</button>
    ${PU.link ? `<a class="btn btn--secondary" href="${esc(PU.link.href)}">${esc(L(ctx, PU.link.testo))}</a>` : ''}
  </div>
</dialog>` : '';

  return `${head(ctx, page)}
<body class="page-home">
${header(ctx, page, nav)}
<main id="top">
  ${hero}

  ${arrivare}

  ${camere}

  ${cucina}

  ${rifugio}
</main>

${footer}
${popup}
<nav class="actionbar" aria-label="${esc(t(ctx, 'nav.prenota'))}">
  <a class="btn btn--primary" href="${book}">${esc(t(ctx, 'nav.prenota'))}</a>
</nav>
${scripts(ctx, page)}
</body>
</html>
`;
}
