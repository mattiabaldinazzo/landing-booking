// Landing del rifugio: una pagina per lingua (/it/, /en/, ...).
// Struttura (taste-skill, pagina "place"): hero, come arrivare, camere, cucina, il rifugio, chiusura con footer.
import { esc, t, L, euro, formatNumber, formatDate, langUrl } from './util.mjs';
import { head, header, legalRow, scripts, arrow, waLink, telHref } from './layout.mjs';

export function renderHome(ctx) {
  const { cfg, lang, base, img } = ctx;
  const R = cfg.rifugio;
  const F = cfg.landing.foto;
  const M = cfg.moduli;
  const book = langUrl(base, lang, 'prenota/');
  const roomsOn = M.camere.modalita !== 'off';
  const foodOn = M.ristorazione.attivo && (cfg.landing.menu || []).length > 0;
  const tipo = t(ctx, `meta.tipi.${R.tipo}`);
  const quota = formatNumber(ctx, R.quota);
  const mapUrl = `https://www.openstreetmap.org/search?query=${encodeURIComponent(`${R.indirizzo.localita} ${R.indirizzo.comune}`)}`;

  const page = {
    id: 'home',
    path: '',
    title: t(ctx, 'meta.titoloSito', { nome: R.nome, tipo, quota, localita: R.indirizzo.localita }),
    description: t(ctx, 'meta.descrizione', { tipo, quota, localita: R.indirizzo.localita }),
    css: ctx.assets.siteCss,
    bookHref: book,
    preload: [
      `<link rel="preload" as="image" href="${base}${img.src(F.hero.file, 800)}" imagesrcset="${img.srcset(F.hero.file)}" imagesizes="(max-width: 639px) 170vw, 100vw" fetchpriority="high">`,
      `<link rel="modulepreload" href="${base}${ctx.assets.momentsJs}"><link rel="modulepreload" href="${base}${ctx.assets.momentsLib}"><link rel="modulepreload" href="${base}${ctx.assets.momentPd}">`
    ].join('\n')
  };

  // Voci del menu di navigazione: solo i moduli attivi
  const nav = [{ href: '#arrivare', label: t(ctx, 'nav.arrivare') }];
  if (roomsOn) {
    const cards = M.camere.modalita === 'interno' ? cfg.camere.slice(0, 4).map((r) => `<a class="menu-card span-${cfg.camere.length > 3 ? 3 : 4}" href="${book}?camera=${encodeURIComponent(r.id)}">
            <div class="panel">${img.tag(r.foto[0].file, { alt: L(ctx, r.foto[0].alt), sizes: '384px', cls: 'frame__img', lazy: true })}</div>
            <span class="t-card">${esc(L(ctx, r.nome))}</span>
            <span class="t-small muted">${esc(t(ctx, 'camere.prezzo', { prezzo: euro(ctx, r.prezzoPersonaNotte) }))}</span>
          </a>`).join('') : '';
    nav.push({ href: '#camere', label: t(ctx, 'nav.camere'), cards: cards || null });
  }
  if (foodOn) nav.push({ href: '#cucina', label: t(ctx, 'nav.cucina') });
  nav.push({ href: '#rifugio', label: t(ctx, 'nav.rifugio') });

  // --- Come arrivare
  const hours = cfg.landing.orari.map((o) => `<dt>${esc(L(ctx, o.giorni))}</dt><dd>${esc(o.ore)}</dd>`).join('');
  const routes = cfg.landing.comeArrivare.map((r) => `<li>${esc(L(ctx, r))}</li>`).join('');
  const arrivare = `<section class="section" id="arrivare" data-place="visit" aria-labelledby="arrivare-h">
    <div class="wrap">
      <h2 id="arrivare-h">${esc(t(ctx, 'arrivare.titolo'))}</h2>
      <p class="type-moment"><a href="${esc(mapUrl)}" rel="noopener noreferrer">${esc(R.indirizzo.localita)}</a></p>
      <div class="grid grid--top">
        <div class="visit visit--card span-6">
          <div class="visit__head"><p class="t-label muted">${esc(t(ctx, 'arrivare.quota'))} ${esc(quota)} m</p></div>
          <div class="visit__cols">
            <div class="visit__col stack-4">
              <address class="visit__address">${esc(R.indirizzo.via)}<br>${esc(R.indirizzo.localita)}</address>
              <p class="visit__links"><span><a class="link" href="${esc(mapUrl)}" rel="noopener noreferrer">${esc(t(ctx, 'arrivare.mappa'))}</a></span><span><a class="link" href="${telHref(ctx)}">${esc(t(ctx, 'arrivare.chiamaci'))}</a></span></p>
            </div>
            <div class="visit__col"><dl class="hours">${hours}</dl></div>
          </div>
          <ul class="visit__rows visit__routes">${routes}</ul>
        </div>
        <figure class="pl-photo pl-photo--end span-6 start-7 r-43">${img.tag(F.arrivo.file, { alt: L(ctx, F.arrivo.alt), sizes: '(min-width: 1024px) 588px, 100vw', lazy: true })}</figure>
      </div>
    </div>
  </section>`;

  // --- Camere
  let camere = '';
  if (M.camere.modalita === 'interno') {
    const rules = (cfg.landing.regolamento || []).map((r) => `<li>${esc(L(ctx, r))}</li>`).join('');
    const tiles = cfg.camere.map((r) => {
      const facts = r.prenotazione === 'camera_intera'
        ? t(ctx, 'camere.postiCamera', { min: r.personeMin, max: r.personeMax })
        : t(ctx, 'camere.posti', { n: r.capienza });
      const inc = (r.inclusi || []).map((x) => L(ctx, x)).join(', ');
      return `<a class="tile tile--portrait span-3" href="${book}?camera=${encodeURIComponent(r.id)}">
          <div class="tile__media">${img.tag(r.foto[0].file, { alt: L(ctx, r.foto[0].alt), sizes: '(min-width: 1024px) 480px, (min-width: 640px) 70vw, 130vw', lazy: true })}</div>
          <div class="tile__head"><h3>${esc(L(ctx, r.nome))}</h3></div>
          <p class="tile__facts">${esc(facts)} · ${esc(t(ctx, 'camere.prezzo', { prezzo: euro(ctx, r.prezzoPersonaNotte) }))}</p>
          <p>${esc(L(ctx, r.descrizione))}${inc ? ' ' + esc(t(ctx, 'camere.inclusi', { lista: inc })) + '.' : ''}</p>
          <span class="link link--arrow">${esc(t(ctx, 'camere.prenota'))}${arrow}</span>
        </a>`;
    }).join('\n        ');
    const cols = cfg.camere.length;
    camere = `<section class="section" id="camere" aria-labelledby="camere-h">
    <div class="wrap">
      <div class="grid grid--top rooms rooms--${cols}">
        <div class="rooms__head span-3">
          <h2 id="camere-h">${esc(t(ctx, 'camere.titolo'))}</h2>
          <p>${esc(t(ctx, 'camere.lato'))}</p>
          ${rules ? `<p class="t-label">${esc(t(ctx, 'regole.titolo'))}</p><ul class="rules">${rules}</ul>` : ''}
        </div>
        ${tiles}
      </div>
    </div>
  </section>`;
  } else if (M.camere.modalita === 'redirect_cai') {
    const r = (cfg.camere || [])[0];
    camere = `<section class="section" id="camere" aria-labelledby="camere-h">
    <div class="wrap">
      <div class="grid grid--top">
        <div class="span-6 stack-4">
          <h2 id="camere-h">${esc(t(ctx, 'camere.titolo'))}</h2>
          <p class="t-lead">${esc(t(ctx, 'camere.caiTesto'))}</p>
          <p><a class="btn btn--secondary" href="${esc(M.camere.urlCai)}" rel="noopener noreferrer">${esc(t(ctx, 'camere.cai'))}</a></p>
        </div>
        ${r ? `<figure class="pl-photo pl-photo--end span-6 start-7 r-43">${img.tag(r.foto[0].file, { alt: L(ctx, r.foto[0].alt), sizes: '(min-width: 1024px) 588px, 100vw', lazy: true })}</figure>` : ''}
      </div>
    </div>
  </section>`;
  }

  // --- Cucina
  let cucina = '';
  if (foodOn) {
    const rows = cfg.landing.menu.map((m) => `<li><span class="rows__name">${esc(L(ctx, m.nome))}</span><span class="rows__value">${esc(euro(ctx, m.prezzo))}</span></li>`).join('');
    const meals = ['colazione', 'pranzo', 'cena'].filter((k) => cfg.ristorazione[k].attivo)
      .map((k) => `<li><span class="rows__name">${esc(t(ctx, `prenota.pasti.${k}`))}</span><span class="rows__value">${cfg.ristorazione[k].fasce.map((f) => esc(f.ora)).join(' · ')}</span></li>`).join('');
    const [p1, p2] = cfg.landing.foto.cucina;
    cucina = `<section class="section" id="cucina" aria-labelledby="cucina-h">
    <div class="wrap">
      <div class="section-head--split">
        <div><h2 id="cucina-h">${esc(t(ctx, 'cucina.titolo'))}</h2><p>${esc(t(ctx, 'cucina.lato'))}</p></div>
        <a class="link link--arrow" href="${book}?tipo=pasto">${esc(t(ctx, 'cucina.prenota'))}${arrow}</a>
      </div>
      <div class="grid grid--top">
        <div class="span-6 menu">
          <ul class="rows">${rows}</ul>
          <ul class="rows rows--times">${meals}</ul>
        </div>
        <figure class="pl-photo span-3 start-7 r-45">${img.tag(p1.file, { alt: L(ctx, p1.alt), sizes: '(min-width: 1024px) 480px, 130vw', lazy: true })}</figure>
        <figure class="pl-photo pl-photo--end span-3 start-10 r-45">${img.tag(p2.file, { alt: L(ctx, p2.alt), sizes: '(min-width: 1024px) 480px, 130vw', lazy: true })}</figure>
      </div>
    </div>
  </section>`;
  }

  // --- Il rifugio (composizione "pair", il primo scatto con il momento picture-develops)
  const [q1, q2] = cfg.landing.foto.rifugio;
  const rifugio = `<section class="section" id="rifugio" aria-labelledby="rifugio-h">
    <div class="wrap">
      <div class="section-head">
        <h2 id="rifugio-h">${esc(t(ctx, 'rifugio.titolo'))}</h2>
        <p>${esc(L(ctx, cfg.landing.presentazione))}</p>
      </div>
      <div class="grid grid--top pair">
        <figure class="pl-photo span-6 r-43" data-moment="picture-develops">${img.tag(q1.file, { alt: L(ctx, q1.alt), sizes: '(min-width: 1024px) 588px, 100vw', lazy: true })}</figure>
        <figure class="pl-photo pl-photo--end span-6 start-7 r-43">${img.tag(q2.file, { alt: L(ctx, q2.alt), sizes: '(min-width: 1024px) 588px, 100vw', lazy: true })}</figure>
      </div>
    </div>
  </section>`;

  // --- Chiusura e footer (colour-band: la chiusura sul colore del rifugio)
  const seasons = cfg.stagioni.map((s) => `<li>${esc(t(ctx, 'arrivare.periodo', { dal: formatDate(ctx, s.dal), al: formatDate(ctx, s.al) }))}</li>`).join('');
  const footer = `<footer class="footer closing footer--visit ground-brand" id="contact" aria-labelledby="close-h">
  <div class="wrap">
    <div class="closing__cta close--photo">
      <div class="section-head--split">
        <div><h2 id="close-h">${esc(t(ctx, 'chiusura.titolo'))}</h2><p class="t-lead">${esc(t(ctx, 'chiusura.riga'))}</p></div>
        <a class="btn btn--primary" href="${book}">${esc(t(ctx, 'nav.prenota'))}${arrow}</a>
      </div>
      <div class="close__media">${img.tag(F.chiusura.file, { alt: L(ctx, F.chiusura.alt), sizes: '(max-width: 639px) 240vw, (min-width: 1024px) 1200px, 100vw', lazy: true })}</div>
    </div>
    <div class="closing__links">
      <div class="grid">
        <div class="span-6 stack-4">
          <address class="footer__address">${esc(R.indirizzo.via)}, ${esc(R.indirizzo.localita)}</address>
          <p class="footer__contacts"><a class="link" href="${esc(mapUrl)}" rel="noopener noreferrer">${esc(t(ctx, 'arrivare.mappa'))}</a><a class="link" href="${telHref(ctx)}">${esc(t(ctx, 'footer.telefono'))} ${esc(R.telefono)}</a><a class="link" href="${esc(waLink(ctx))}" rel="noopener noreferrer">${esc(t(ctx, 'footer.whatsapp'))}</a><a class="link" href="mailto:${esc(R.mailGestore)}">${esc(t(ctx, 'footer.mail'))}</a></p>
        </div>
        <div class="span-3 start-7 stack-4">
          <h3>${esc(t(ctx, 'arrivare.orari'))}</h3>
          <dl class="hours">${hours}</dl>
        </div>
        <div class="span-3 start-10 stack-4">
          <h3>${esc(t(ctx, 'arrivare.stagione'))}</h3>
          <ul class="seasons">${seasons}</ul>
        </div>
      </div>
      ${legalRow(ctx, page)}
    </div>
  </div>
</footer>`;

  return `${head(ctx, page)}
<body>
<!-- type: place (rifugio). deal: hero place, nav nav-cards, close close-photo, footer footer-visit, rhythm colour-band,
     buttons solid, mark ring, offer pair (due 4:5), place pair, type moment address, rooms side.
     moments: picture-develops (#rifugio). Font di sistema per vincolo del cliente (nessun font remoto). -->
${header(ctx, page, nav)}
<main id="top">
  <section class="hero hero--place" data-enter aria-labelledby="hero-h">
    ${img.tag(F.hero.file, { alt: L(ctx, F.hero.alt), sizes: '(max-width: 639px) 170vw, 100vw', cls: 'hero__bg', eager: true, attrs: 'data-phone-fill' })}
    <div class="wrap"><div class="hero-text">
      <div class="hero__text">
        <p class="hero__notice" data-lang-notice hidden></p>
        <p class="hero__notice" data-season-notice hidden></p>
        <h1 id="hero-h">${esc(t(ctx, 'hero.titolo', { nome: R.nome, localita: R.indirizzo.localita }))}</h1>
        <p class="hero__lead">${esc(L(ctx, cfg.landing.sottotitolo))}</p>
        <div class="btn-row"><a class="btn btn--primary" href="${book}">${esc(t(ctx, 'nav.prenota'))}${arrow}</a></div>
      </div>
    </div></div>
  </section>

  ${arrivare}

  ${camere}

  ${cucina}

  ${rifugio}
</main>

${footer}
<nav class="actionbar" aria-label="${esc(t(ctx, 'nav.prenota'))}">
  <a class="btn btn--primary" href="${book}">${esc(t(ctx, 'nav.prenota'))}</a>
</nav>
${scripts(ctx, page)}
</body>
</html>
`;
}
