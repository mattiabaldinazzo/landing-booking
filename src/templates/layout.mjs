// Parti comuni a tutte le pagine: <head>, testata con logo e selettore lingua, footer, contatti.
import { esc, fmt, t, L, langUrl, absUrl, LANG_ORDER } from './util.mjs';

// Content-Security-Policy: niente script esterni o inline, connessioni solo verso Apps Script
export function csp(ctx) {
  const connect = ["'self'"];
  if (ctx.cfg.api.urlPubblico) connect.push('https://script.google.com', 'https://script.googleusercontent.com');
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${connect.join(' ')}`,
    "form-action 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-src 'none'",
    "manifest-src 'self'",
    'upgrade-insecure-requests'
  ].join('; ');
}

export function head(ctx, page) {
  const { cfg, lang, base, assets } = ctx;
  const alt = cfg.lingue.map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(absUrl(cfg, l, page.path))}">`).join('\n');
  const canonical = absUrl(cfg, lang, page.path);
  const xdefault = absUrl(cfg, 'it', page.path);
  return `<!doctype html>
<html lang="${lang}" data-type="place" data-radius="round" data-buttons="pill" data-motion data-base="${esc(base)}" data-page="${esc(page.id)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="${csp(ctx)}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}">
<meta name="site-kind" content="other"><meta name="page-type" content="place"><meta name="page-kind" content="place">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:image" content="${esc(cfg.sito.url + '/' + assets.share)}">
<meta property="og:locale" content="${esc(t(ctx, 'meta.locale').replace('-', '_'))}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${base}${assets.favicon}" type="image/svg+xml">
<meta name="theme-color" content="#fbf9f5">
<link rel="canonical" href="${esc(canonical)}">
${alt}
<link rel="alternate" hreflang="x-default" href="${esc(xdefault)}">
<link rel="stylesheet" href="${base}${page.css}">
<link rel="stylesheet" href="${base}${assets.motionCss}">
<script src="${base}${assets.headJs}"></script>
${page.preload || ''}
</head>`;
}

/* ---------------------------------------------------------------- icone (SVG inline, nessun file esterno) */
// Logo: montagna stilizzata (lo stesso disegno della favicon)
export const MOUNTAIN_PATH = 'M2 26 L12.5 9 L17.5 17 L21 12 L30 26 Z';
const logo = `<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><path d="${MOUNTAIN_PATH}" fill="currentColor"/><path d="M12.5 9 L15.2 13.4 L13.6 13 L12.2 14.6 L10.9 12.6 Z" fill="var(--bg)"/></svg>`;
const globe = '<svg class="lp__globe" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M1.75 8h12.5M8 1.75c1.9 2 2.6 4 2.6 6.25S9.9 12.25 8 14.25M8 1.75C6.1 3.75 5.4 5.75 5.4 8s.7 4.25 2.6 6.25" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
const chev = '<svg class="lp__chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const check = '<svg class="lp__check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const arrow = '<svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true"><path class="m-arrow__stem" d="M1 6h8"/><path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5"/></svg>';
export const icons = {
  map: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11A6.5 6.5 0 0 1 18.5 10c0 5.4-6.5 11-6.5 11z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.4" fill="currentColor"/></svg>',
  phone: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5h3l1.5 4-2 1.3a11 11 0 0 0 6.1 6.1l1.3-2 4 1.5v3a2 2 0 0 1-2.1 2A16.6 16.6 0 0 1 4.6 5.6a2 2 0 0 1 2-2.1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  mail: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 7l8 6 8-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  // icona WhatsApp nei suoi colori
  whatsapp: '<svg class="ic ic--wa" viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12 2.2a9.8 9.8 0 0 0-8.4 14.8L2.2 21.8l4.9-1.3A9.8 9.8 0 1 0 12 2.2z"/><path fill="#fff" d="M17.3 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1-.2.3-.8.9-.9 1.1-.2.2-.3.2-.6.1-.3-.1-1.2-.5-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.4.1-.6l.4-.5.3-.5c.1-.2 0-.4 0-.5l-.9-2.1c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3 2.4 1 2.9.8 3.4.7.5-.1 1.7-.7 1.9-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.3z"/></svg>',
  download: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};

// Pillola della lingua: icona mondo, codice, freccia; menu con i nomi nella lingua stessa
export function langPicker(ctx, page) {
  const { cfg, lang, base } = ctx;
  const items = LANG_ORDER.filter((l) => cfg.lingue.includes(l)).map((l) => {
    const cur = l === lang;
    return `<li><a class="lp__opt" href="${langUrl(base, l, page.path)}" hreflang="${l}" lang="${l}" data-lang="${l}"${cur ? ' aria-current="true"' : ''}><span>${esc(ctx.i18n[l].meta.nome)}</span>${cur ? check : ''}</a></li>`;
  }).join('');
  return `<div class="lp" data-lp>
      <button class="lp__btn" type="button" aria-expanded="false" aria-controls="lp-menu" aria-label="${esc(t(ctx, 'lingua.scegli'))}: ${esc(t(ctx, 'meta.nome'))}">${globe}<span class="lp__code">${esc(t(ctx, 'meta.codice'))}</span>${chev}</button>
      <ul class="lp__menu" id="lp-menu" hidden>${items}</ul>
    </div>`;
}

/*
  Testata: logo (montagna, senza nome) a sinistra, voci al centro, poi il pulsante di prenotazione,
  il selettore della lingua e, su telefono e tablet, l'icona del menu senza bordo.
*/
export function header(ctx, page, nav) {
  const { base, lang } = ctx;
  const home = `${base}${lang}/`;
  const words = nav.map((n) => `<div class="nav__item"><a class="nav__link" href="${n.href}">${esc(n.label)}</a></div>`).join('\n      ');
  return `<header class="nav">
  <div class="wrap nav__bar">
    <a class="skip-link" href="#top">${esc(t(ctx, 'meta.skip'))}</a>
    <a class="nav__logo" href="${home}" aria-label="${esc(t(ctx, 'meta.home', { nome: ctx.cfg.rifugio.nome }))}">${logo}</a>
    <nav class="nav__links" aria-label="${esc(t(ctx, 'meta.menu'))}">
      ${words}
    </nav>
    <div class="nav__actions">
      <a class="btn btn--primary" href="${page.bookHref}">${esc(t(ctx, 'nav.prenotaBreve'))}</a>
    </div>
    ${langPicker(ctx, page)}
    <button class="nav__toggle" type="button" aria-expanded="false" aria-label="${esc(t(ctx, 'meta.menu'))}"><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M3 6.5h16M3 11h16M3 15.5h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
  </div>
</header>`;
}

/* ---------------------------------------------------------------- contatti */
export function waLink(ctx) {
  return `https://wa.me/${ctx.cfg.rifugio.whatsapp}?text=${encodeURIComponent(t(ctx, 'whatsapp.testo'))}`;
}
export function telHref(ctx) { return 'tel:' + ctx.cfg.rifugio.telefono.replace(/\s+/g, ''); }
// Google Maps alle coordinate del rifugio (si apre l'app sul telefono)
export function mapsUrl(ctx) {
  const c = ctx.cfg.rifugio.coordinate;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.lat},${c.lng}`)}`;
}

// Pulsanti bianchi: mappa, chiamata, WhatsApp, mail
export function contactButtons(ctx) {
  const R = ctx.cfg.rifugio;
  return `<ul class="contact-btns">
        <li><a class="chip" href="${esc(mapsUrl(ctx))}" rel="noopener noreferrer">${icons.map}<span>${esc(t(ctx, 'arrivare.mappa'))}</span></a></li>
        <li><a class="chip" href="${telHref(ctx)}">${icons.phone}<span>${esc(t(ctx, 'footer.chiama'))} ${esc(R.telefono)}</span></a></li>
        <li><a class="chip" href="${esc(waLink(ctx))}" rel="noopener noreferrer">${icons.whatsapp}<span>${esc(t(ctx, 'footer.whatsapp'))}</span></a></li>
        <li><a class="chip" href="mailto:${esc(R.mailGestore)}">${icons.mail}<span>${esc(t(ctx, 'footer.mail'))}</span></a></li>
      </ul>`;
}

// Riga legale: CIN, codice regionale, lingue attive come link testuali, privacy, crediti
export function legalRow(ctx, page) {
  const { cfg, lang, base } = ctx;
  const R = cfg.rifugio;
  const langs = LANG_ORDER.filter((l) => cfg.lingue.includes(l)).map((l) => `<a href="${langUrl(base, l, page.path)}" hreflang="${l}" lang="${l}"${l === lang ? ' aria-current="true"' : ''}>${esc(ctx.i18n[l].meta.nome)}</a>`).join('');
  const ids = [];
  if (R.cin) ids.push(`<span>${esc(t(ctx, 'footer.cin'))} ${esc(R.cin)}</span>`);
  if (R.codiceRegionale) ids.push(`<span>${esc(t(ctx, 'footer.codiceRegionale'))} ${esc(R.codiceRegionale)}</span>`);
  return `<div class="footer__legal">
        <span>&copy; ${ctx.year} ${esc(R.nome)}</span>
        <span class="legal__ids">${ids.join('')}</span>
        <nav class="legal__langs" aria-label="${esc(t(ctx, 'footer.lingue'))}">${langs}</nav>
        <a href="${base}${lang}/privacy/">${esc(t(ctx, 'footer.privacy'))}</a>
        <a class="credits-link" href="${base}${lang}/crediti/">${esc(t(ctx, 'footer.creditiRiga'))}</a>
      </div>`;
}

export function dateNum(ctx, iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(t(ctx, 'meta.locale'), { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

// Stagioni di apertura: "Inverno dal 20/12/2026 al 06/04/2027"
export function seasonsItems(ctx) {
  return ctx.cfg.stagioni.map((s) => `<li>${s.nome ? `<strong>${esc(L(ctx, s.nome))}</strong> ` : ''}${esc(t(ctx, 'rifugio.apertoDal', { dal: dateNum(ctx, s.dal), al: dateNum(ctx, s.al) }))}</li>`).join('');
}

// Footer uguale su tutte le pagine: indirizzo, contatti come pulsanti bianchi, card di orari e stagione, riga legale
export function siteFooter(ctx, page) {
  const R = ctx.cfg.rifugio;
  const hoursList = ctx.cfg.landing.orari.map((o) => `<dt>${esc(L(ctx, o.giorni))}</dt><dd>${esc(o.ore)}</dd>`).join('');
  return `<footer class="site-footer" id="contact">
  <div class="wrap">
    <div class="grid grid--top site-footer__grid">
      <div class="span-6">
        <address class="footer__address">${esc(R.indirizzo.via)}, ${esc(R.indirizzo.localita)}</address>
        ${contactButtons(ctx)}
      </div>
      <div class="card card--on-dark span-3 start-7"><h3>${esc(t(ctx, 'arrivare.orari'))}</h3><dl class="hours">${hoursList}</dl></div>
      <div class="card card--on-dark span-3 start-10"><h3>${esc(t(ctx, 'arrivare.stagione'))}</h3><ul class="seasons">${seasonsItems(ctx)}</ul></div>
    </div>
    ${legalRow(ctx, page)}
  </div>
</footer>`;
}

// Dati per site.js (JSON non eseguibile, compatibile con la CSP)
function siteData(ctx) {
  const { cfg, lang, base, i18n } = ctx;
  const pickL = (o) => (o && (o[lang] || o.it)) || '';
  return {
    lang, base, langs: cfg.lingue, seasons: cfg.stagioni,
    names: Object.fromEntries(cfg.lingue.map((l) => [l, i18n[l].meta.nome])),
    reopen: t(ctx, 'stagione.riapre'),
    locale: t(ctx, 'meta.locale'),
    carousel: { photo: t(ctx, 'carosello.foto') },
    suggest: Object.fromEntries(cfg.lingue.map((l) => [l, { text: i18n[l].lingua.proponi, go: i18n[l].lingua.vai }]))
  };
}

export function scripts(ctx, page) {
  const { base, assets } = ctx;
  const extra = (page.scripts || []).map((s) => `<script type="module" src="${base}${s}"></script>`).join('\n');
  return `<script type="application/json" id="site-data">${JSON.stringify(siteData(ctx)).replace(/</g, '\\u003c')}</script>
<script type="module" src="${base}${assets.systemJs}"></script>
<script type="module" src="${base}${assets.motionJs}"></script>
<script type="module" src="${base}${assets.siteJs}"></script>
${extra}`;
}

export { fmt };
