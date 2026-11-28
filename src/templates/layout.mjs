// Parti comuni a tutte le pagine: <head>, testata con selettore lingua, footer, barra azioni.
import { esc, fmt, t, langUrl, absUrl, LANG_ORDER } from './util.mjs';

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
<html lang="${lang}" data-type="place" data-radius="soft" data-buttons="solid" data-motion data-base="${esc(base)}" data-page="${esc(page.id)}">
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
<meta name="theme-color" content="#efe9e0">
<link rel="canonical" href="${esc(canonical)}">
${alt}
<link rel="alternate" hreflang="x-default" href="${esc(xdefault)}">
<link rel="stylesheet" href="${base}${page.css}">
<link rel="stylesheet" href="${base}${assets.motionCss}">
<script src="${base}${assets.headJs}"></script>
${page.preload || ''}
</head>`;
}

const globe = '<svg class="lp__globe" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M1.75 8h12.5M8 1.75c1.9 2 2.6 4 2.6 6.25S9.9 12.25 8 14.25M8 1.75C6.1 3.75 5.4 5.75 5.4 8s.7 4.25 2.6 6.25" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
const chev = '<svg class="lp__chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const check = '<svg class="lp__check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const arrow = '<svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true"><path class="m-arrow__stem" d="M1 6h8"/><path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5"/></svg>';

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

export function header(ctx, page, nav) {
  const { base, lang } = ctx;
  const home = `${base}${lang}/`;
  const words = nav.map((n) => {
    if (!n.cards) return `<div class="nav__item"><a class="nav__link" href="${n.href}">${esc(n.label)}</a></div>`;
    return `<div class="nav__item">
        <a class="nav__link" href="${n.href}">${esc(n.label)} <svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
        <div class="nav__menu"><div class="wrap grid">${n.cards}</div></div>
      </div>`;
  }).join('\n      ');
  return `<header class="nav">
  <div class="wrap nav__bar">
    <a class="skip-link" href="#top">${esc(t(ctx, 'meta.skip'))}</a>
    <a class="nav__logo" href="${home}"><span class="mark" data-mark="ring" aria-hidden="true"></span>${esc(ctx.cfg.rifugio.nome)}</a>
    <nav class="nav__links" aria-label="${esc(t(ctx, 'meta.menu'))}">
      ${words}
    </nav>
    ${langPicker(ctx, page)}
    <div class="nav__actions">
      <a class="btn btn--primary" href="${page.bookHref}">${esc(t(ctx, 'nav.prenota'))}</a>
    </div>
    <button class="nav__toggle" type="button" aria-expanded="false" aria-label="${esc(t(ctx, 'meta.menu'))}"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
  </div>
</header>`;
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

export function waLink(ctx) {
  return `https://wa.me/${ctx.cfg.rifugio.whatsapp}?text=${encodeURIComponent(t(ctx, 'whatsapp.testo'))}`;
}

export function telHref(ctx) { return 'tel:' + ctx.cfg.rifugio.telefono.replace(/\s+/g, ''); }

// Dati per site.js (JSON non eseguibile, compatibile con la CSP)
function siteData(ctx) {
  const { cfg, lang, base, i18n } = ctx;
  const pickL = (o) => (o && (o[lang] || o.it)) || '';
  return {
    lang, base, langs: cfg.lingue, seasons: cfg.stagioni,
    names: Object.fromEntries(cfg.lingue.map((l) => [l, i18n[l].meta.nome])),
    offSeason: pickL(cfg.avvisoFuoriStagione),
    reopen: t(ctx, 'stagione.riapre'),
    locale: t(ctx, 'meta.locale'),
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
