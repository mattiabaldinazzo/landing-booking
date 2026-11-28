// Home del rifugio: una pagina per lingua (/it/, /en/, ...), raggiungibile dal logo.
// Sezioni: apertura (descrizione e carosello), come arrivare, camere, cucina, rifugio, footer con contatti.
import { esc, t, L, euro, formatNumber, formatDate, langUrl } from './util.mjs';
import { head, header, legalRow, scripts, arrow, icons, telHref, mapsUrl, contactButtons } from './layout.mjs';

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
    preload: `<link rel="preload" as="image" href="${base}${img.src(first.file, 800)}" imagesrcset="${img.srcset(first.file)}" imagesizes="(min-width: 1024px) 760px, 100vw" fetchpriority="high">`
  };

  // Voci del menu di navigazione: solo i moduli attivi
  const nav = [{ href: '#arrivare', label: t(ctx, 'nav.arrivare') }];
  if (roomsOn) nav.push({ href: '#camere', label: t(ctx, 'nav.camere') });
  if (foodOn) nav.push({ href: '#cucina', label: t(ctx, 'nav.cucina') });
  nav.push({ href: '#rifugio', label: t(ctx, 'nav.rifugio') });

  const hoursList = LD.orari.map((o) => `<dt>${esc(L(ctx, o.giorni))}</dt><dd>${esc(o.ore)}</dd>`).join('');

  // --- Apertura: nome, descrizione e carosello di foto (nessun pulsante: la prenotazione e' nel menu e in fondo)
  const n = F.galleria.length;
  const slides = F.galleria.map((p, i) => `<li class="carousel__slide" id="slide-${i + 1}" aria-roledescription="slide" aria-label="${esc(t(ctx, 'carosello.foto', { n: i + 1, tot: n }))}">
            ${img.tag(p.file, { alt: L(ctx, p.alt), sizes: '(min-width: 1024px) 760px, 100vw', eager: i === 0 })}
          </li>`).join('\n          ');
  const dots = F.galleria.map((p, i) => `<button type="button" class="carousel__dot" data-go="${i}" aria-label="${esc(t(ctx, 'carosello.foto', { n: i + 1, tot: n }))}"${i === 0 ? ' aria-current="true"' : ''}></button>`).join('');
  const hero = `<section class="home-hero" aria-labelledby="hero-h">
    <div class="wrap grid home-hero__grid">
      <div class="home-hero__text span-5">
        <p class="notice" data-lang-notice hidden></p>
        <p class="eyebrow">${esc(tipo)} · ${esc(quota)} m · ${esc(R.indirizzo.localita)}</p>
        <h1 id="hero-h">${esc(R.nome)}</h1>
        <p class="home-hero__lead">${esc(L(ctx, LD.descrizione))}</p>
      </div>
      <div class="carousel span-7 start-6" data-carousel aria-roledescription="carousel" aria-label="${esc(t(ctx, 'carosello.etichetta'))}">
        <ul class="carousel__track" tabindex="0" aria-label="${esc(t(ctx, 'carosello.etichetta'))}">
          ${slides}
        </ul>
        <button type="button" class="carousel__btn carousel__btn--prev" data-step="-1" aria-label="${esc(t(ctx, 'carosello.prec'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4.5 7.5 12l7.5 7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" class="carousel__btn carousel__btn--next" data-step="1" aria-label="${esc(t(ctx, 'carosello.succ'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5 16.5 12 9 19.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <div class="carousel__ctrl"><div class="carousel__dots">${dots}</div>
        </div>
      </div>
    </div>
  </section>`;

  // --- Come arrivare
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
        <div class="card span-6">
          <p class="card__label">${esc(t(ctx, 'arrivare.quota'))} ${esc(quota)} m</p>
          <address class="card__address">${esc(R.indirizzo.via)}<br>${esc(R.indirizzo.localita)}</address>
          <ul class="routes">${routes}</ul>
          <div class="btn-group">
            <a class="btn btn--primary" href="${esc(mapsUrl(ctx))}" rel="noopener noreferrer">${icons.map}${esc(t(ctx, 'arrivare.mappa'))}</a>
            <a class="btn btn--secondary" href="${telHref(ctx)}">${icons.phone}${esc(t(ctx, 'arrivare.chiamaci'))}</a>
            ${dl}
          </div>
        </div>
        <figure class="photo span-6 r-43">${img.tag(F.arrivo.file, { alt: L(ctx, F.arrivo.alt), sizes: '(min-width: 1024px) 600px, 100vw', lazy: true })}</figure>
      </div>
    </div>
  </section>`;

  // --- Camere: tipologie in card a sinistra, "Da sapere" in una card a destra
  let camere = '';
  if (M.camere.modalita === 'interno') {
    const rules = (LD.regolamento || []).map((r) => `<li>${esc(L(ctx, r))}</li>`).join('');
    const cards = cfg.camere.map((r) => {
      const facts = r.prenotazione === 'camera_intera'
        ? t(ctx, 'camere.postiCamera', { min: r.personeMin, max: r.personeMax })
        : t(ctx, 'camere.posti', { n: r.capienza });
      const inc = (r.inclusi || []).map((x) => L(ctx, x)).join(', ');
      return `<article class="room">
            <div class="room__media">${img.tag(r.foto[0].file, { alt: L(ctx, r.foto[0].alt), sizes: '(min-width: 1024px) 480px, 100vw', lazy: true })}</div>
            <div class="room__body">
              <h3>${esc(L(ctx, r.nome))}</h3>
              <p class="room__facts">${esc(facts)}</p>
              <p>${esc(L(ctx, r.descrizione))}${inc ? ' ' + esc(t(ctx, 'camere.inclusi', { lista: inc })) + '.' : ''}</p>
              <div class="room__foot">
                <span class="room__price">${esc(t(ctx, 'camere.prezzo', { prezzo: euro(ctx, r.prezzoPersonaNotte) }))}</span>
                <a class="link--arrow" href="${book}?camera=${encodeURIComponent(r.id)}">${esc(t(ctx, 'camere.prenota'))}${arrow}</a>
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
        <div class="rooms span-9">
          ${cards}
        </div>
        ${rules ? `<aside class="card span-3 start-10" aria-labelledby="regole-h"><h3 id="regole-h">${esc(t(ctx, 'regole.titolo'))}</h3><ul class="rules">${rules}</ul></aside>` : ''}
      </div>
    </div>
  </section>`;
  } else if (M.camere.modalita === 'redirect_cai') {
    const r = (cfg.camere || [])[0];
    camere = `<section class="block block--alt" id="camere" aria-labelledby="camere-h">
    <div class="wrap">
      <div class="block__head">
        <h2 id="camere-h">${esc(t(ctx, 'camere.titolo'))}</h2>
        <p>${esc(L(ctx, LD.camereDescrizione))} ${esc(t(ctx, 'camere.caiTesto'))}</p>
      </div>
      <div class="grid grid--top">
        <div class="card span-6"><a class="btn btn--primary" href="${esc(M.camere.urlCai)}" rel="noopener noreferrer">${esc(t(ctx, 'camere.cai'))}</a></div>
        ${r ? `<figure class="photo span-6 r-43">${img.tag(r.foto[0].file, { alt: L(ctx, r.foto[0].alt), sizes: '(min-width: 1024px) 600px, 100vw', lazy: true })}</figure>` : ''}
      </div>
    </div>
  </section>`;
  }

  // --- Cucina: descrizione, menu con prezzi (disattivabile da config), orari dei pasti in una card, pulsante
  let cucina = '';
  if (foodOn) {
    const rows = menuOn ? LD.cucina.menu.piatti.map((m) => `<li><span class="rows__name">${esc(L(ctx, m.nome))}</span><span class="rows__value">${esc(euro(ctx, m.prezzo))}</span></li>`).join('') : '';
    const meals = ['colazione', 'pranzo', 'cena'].filter((k) => cfg.ristorazione[k].attivo)
      .map((k) => `<dt>${esc(t(ctx, `prenota.pasti.${k}`))}</dt><dd>${cfg.ristorazione[k].fasce.map((f) => esc(f.ora)).join(' · ')}</dd>`).join('');
    const tv = cfg.ristorazione.tavoloFuoriOrario;
    const table = tv.attivo ? `<dt>${esc(t(ctx, 'cucina.tavolo'))}</dt><dd>${tv.fasce.map(esc).join(' · ')}</dd>` : '';
    const [p1] = LD.foto.cucina;
    cucina = `<section class="block" id="cucina" aria-labelledby="cucina-h">
    <div class="wrap">
      <div class="block__head">
        <h2 id="cucina-h">${esc(t(ctx, 'cucina.titolo'))}</h2>
        <p>${esc(L(ctx, LD.cucina.descrizione))}</p>
      </div>
      <div class="grid grid--top">
        ${menuOn ? `<div class="card span-4"><h3>${esc(t(ctx, 'cucina.menu'))}</h3><p class="card__note">${esc(t(ctx, 'cucina.lato'))}</p><ul class="rows">${rows}</ul></div>` : ''}
        <div class="span-4 stack${menuOn ? '' : ' span-6'}">
          <div class="card"><h3>${esc(t(ctx, 'cucina.orari'))}</h3><dl class="hours">${meals}${table}</dl></div>
          <div class="btn-group"><a class="btn btn--primary" href="${book}?tipo=pasto">${esc(t(ctx, 'cucina.prenota'))}${arrow}</a></div>
        </div>
        <figure class="photo r-45 span-4">${img.tag(p1.file, { alt: L(ctx, p1.alt), sizes: '(min-width: 1024px) 480px, 100vw', lazy: true })}</figure>
      </div>
    </div>
  </section>`;
  }

  // --- Il rifugio: presentazione, due foto, orari in una card
  const [q1, q2] = LD.foto.rifugio;
  const rifugio = `<section class="block block--alt" id="rifugio" aria-labelledby="rifugio-h">
    <div class="wrap">
      <div class="block__head">
        <h2 id="rifugio-h">${esc(t(ctx, 'rifugio.titolo'))}</h2>
        <p>${esc(L(ctx, LD.presentazione))}</p>
      </div>
      <div class="grid grid--top">
        <div class="span-8 photo-pair">
          <figure class="photo r-43">${img.tag(q1.file, { alt: L(ctx, q1.alt), sizes: '(min-width: 1024px) 400px, 50vw', lazy: true })}</figure>
          <figure class="photo r-43">${img.tag(q2.file, { alt: L(ctx, q2.alt), sizes: '(min-width: 1024px) 400px, 50vw', lazy: true })}</figure>
        </div>
        <div class="card span-4 start-9"><h3>${esc(t(ctx, 'rifugio.orari'))}</h3><dl class="hours">${hoursList}</dl></div>
      </div>
    </div>
  </section>`;

  // --- Footer: chiusura con pulsante, indirizzo, contatti come pulsanti bianchi, card di orari e stagione
  const seasons = cfg.stagioni.map((s) => `<li>${esc(t(ctx, 'arrivare.periodo', { dal: formatDate(ctx, s.dal), al: formatDate(ctx, s.al) }))}</li>`).join('');
  const footer = `<footer class="site-footer" id="contact" aria-labelledby="close-h">
  <div class="wrap">
    <div class="site-footer__cta">
      <div><h2 id="close-h">${esc(t(ctx, 'chiusura.titolo'))}</h2><p>${esc(t(ctx, 'chiusura.riga'))}</p></div>
      <a class="btn btn--primary" href="${book}">${esc(t(ctx, 'nav.prenota'))}${arrow}</a>
    </div>
    <div class="grid grid--top site-footer__grid">
      <div class="span-6">
        <address class="footer__address">${esc(R.indirizzo.via)}, ${esc(R.indirizzo.localita)}</address>
        ${contactButtons(ctx)}
      </div>
      <div class="card card--on-dark span-3 start-7"><h3>${esc(t(ctx, 'arrivare.orari'))}</h3><dl class="hours">${hoursList}</dl></div>
      <div class="card card--on-dark span-3 start-10"><h3>${esc(t(ctx, 'arrivare.stagione'))}</h3><ul class="seasons">${seasons}</ul></div>
    </div>
    ${legalRow(ctx, page)}
  </div>
</footer>`;

  // --- Pop-up (fuori stagione, sempre o tra due date): si configura in config.popup
  const PU = cfg.popup;
  const nextOpen = cfg.stagioni.map((x) => x.dal).sort();
  const popup = PU && PU.attivo ? `<dialog class="popup" id="popup" aria-labelledby="popup-h" data-popup="${esc(JSON.stringify({ id: PU.id, quando: PU.quando, dal: PU.dal, al: PU.al, riapertura: PU.mostraRiapertura, aperture: nextOpen }))}">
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
<!-- Redesign su richiesta del cliente: card e angoli arrotondati, carosello in apertura, sezioni alte quanto il contenuto.
     Palette clay-pine e font di sistema come prima. -->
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
