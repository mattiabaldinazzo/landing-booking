// Pagine semplici: informativa privacy per lingua, pagina radice con scelta della lingua, 404.
import { esc, t, langUrl, formatDate, LANG_ORDER } from './util.mjs';
import { head, header, legalRow, scripts, csp } from './layout.mjs';

export function renderPrivacy(ctx) {
  const { cfg, lang, base } = ctx;
  const R = cfg.rifugio;
  const P = cfg.privacy;
  const home = langUrl(base, lang, '');
  const page = {
    id: 'privacy',
    path: 'privacy/',
    title: `${t(ctx, 'privacy.titolo')}: ${R.nome}`,
    description: t(ctx, 'privacy.sottotitolo'),
    css: ctx.assets.bookingCss,
    bookHref: langUrl(base, lang, 'prenota/')
  };
  const vars = { titolare: esc(P.titolare), sede: esc(P.sede), piva: esc(P.piva), email: `<a href="mailto:${esc(R.mailGestore)}">${esc(R.mailGestore)}</a>`, tel: esc(R.telefono), giorni: esc(P.giorniConservazione) };
  // I testi delle traduzioni sono fidati (file del repo); i valori della config sono escapati sopra
  const tx = (k) => t(ctx, k, vars).replace(/&(?![a-z#0-9]+;)/gi, '&amp;');
  const blocks = ['titolare', 'dati', 'fini', 'conservazione', 'dove', 'sito', 'diritti', 'reclamo'].map((k) => {
    let body = `<p>${tx(`privacy.${k}`)}</p>`;
    if (k === 'dove' && cfg.mail.brevo.attivo) body += `<p>${tx('privacy.brevo')}</p>`;
    return `<section class="doc__block"><h2>${esc(t(ctx, `privacy.${k}T`))}</h2>${body}</section>`;
  }).join('\n      ');
  const nav = [{ href: `${home}#arrivare`, label: t(ctx, 'nav.arrivare') }, { href: `${home}#rifugio`, label: t(ctx, 'nav.rifugio') }];
  return `${head(ctx, page)}
<body class="page-doc">
${header(ctx, page, nav)}
<main id="top" class="doc">
  <div class="wrap">
    <article class="doc__body">
      <h1>${esc(t(ctx, 'privacy.titolo'))}</h1>
      <p class="t-lead">${esc(t(ctx, 'privacy.sottotitolo'))}</p>
      <p class="muted t-small">${esc(t(ctx, 'privacy.aggiornata', { data: formatDate(ctx, ctx.buildDate, { year: 'numeric' }) }))}</p>
      ${blocks}
      <p><a class="link" href="${home}">${esc(t(ctx, 'nav.home'))}</a></p>
    </article>
  </div>
</main>
<footer class="footer bk-footer">
  <div class="wrap">
    ${legalRow(ctx, page)}
  </div>
</footer>
${scripts(ctx, page)}
</body>
</html>
`;
}

// Pagina radice: propone la lingua del browser se attiva, altrimenti l'italiano. Funziona anche senza JavaScript.
export function renderRoot(ctx) {
  const { cfg, base, assets } = ctx;
  const langs = LANG_ORDER.filter((l) => cfg.lingue.includes(l));
  const links = langs.map((l) => `<li><a href="${langUrl(base, l, '')}" hreflang="${l}" lang="${l}" data-lang="${l}">${esc(ctx.i18n[l].meta.nome)}</a></li>`).join('');
  const alt = langs.map((l) => `<link rel="alternate" hreflang="${l}" href="${esc(`${cfg.sito.url}/${l}/`)}">`).join('\n');
  return `<!doctype html>
<html lang="it" data-base="${esc(base)}" data-langs='${JSON.stringify(langs)}'>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp(ctx)}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(cfg.rifugio.nome)}</title>
<meta name="description" content="${esc(ctx.i18n.it.meta.descrizione.replace('{tipo}', ctx.i18n.it.meta.tipi[cfg.rifugio.tipo]).replace('{localita}', cfg.rifugio.indirizzo.localita).replace('{quota}', cfg.rifugio.quota))}">
<link rel="icon" href="${base}${assets.favicon}" type="image/svg+xml">
<link rel="canonical" href="${esc(cfg.sito.url)}/it/">
${alt}
<link rel="alternate" hreflang="x-default" href="${esc(cfg.sito.url)}/">
<link rel="stylesheet" href="${base}${assets.rootCss}">
<script src="${base}${assets.rootJs}"></script>
</head>
<body>
<main class="root">
  <p class="root__name">${esc(cfg.rifugio.nome)}</p>
  <ul class="root__langs">${links}</ul>
</main>
</body>
</html>
`;
}

export function render404(ctx) {
  const { cfg, base, assets } = ctx;
  const langs = LANG_ORDER.filter((l) => cfg.lingue.includes(l));
  const links = langs.map((l) => `<li><a href="${langUrl(base, l, '')}" hreflang="${l}" lang="${l}">${esc(ctx.i18n[l].meta.nome)}</a></li>`).join('');
  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp(ctx)}">
<meta name="robots" content="noindex">
<title>404: ${esc(cfg.rifugio.nome)}</title>
<link rel="icon" href="${base}${assets.favicon}" type="image/svg+xml">
<link rel="stylesheet" href="${base}${assets.rootCss}">
</head>
<body>
<main class="root">
  <p class="root__name">${esc(cfg.rifugio.nome)}</p>
  <p>404</p>
  <ul class="root__langs">${links}</ul>
</main>
</body>
</html>
`;
}

// Crediti delle foto: una pagina per lingua, collegata da una sola riga nel footer
export function renderCredits(ctx) {
  const { cfg, lang, base } = ctx;
  const home = langUrl(base, lang, '');
  const page = {
    id: 'credits', path: 'crediti/',
    title: `${t(ctx, 'crediti.titolo')}: ${cfg.rifugio.nome}`,
    description: t(ctx, 'crediti.testo'),
    css: ctx.assets.bookingCss,
    bookHref: langUrl(base, lang, 'prenota/')
  };
  const rows = ctx.credits.map((c) => `<li><a href="${esc(c.source)}" rel="noopener noreferrer">${esc(c.file)}</a>: ${esc(c.author)}, <a href="${esc(c.licenceUrl)}" rel="noopener noreferrer">${esc(c.licence)}</a></li>`).join('');
  const nav = [{ href: `${home}#arrivare`, label: t(ctx, 'nav.arrivare') }, { href: `${home}#rifugio`, label: t(ctx, 'nav.rifugio') }];
  return `${head(ctx, page)}
<body class="page-doc">
${header(ctx, page, nav)}
<main id="top" class="doc">
  <div class="wrap">
    <article class="doc__body">
      <h1>${esc(t(ctx, 'crediti.titolo'))}</h1>
      <p class="t-lead">${esc(t(ctx, 'crediti.testo'))}</p>
      <ul class="credits__list">${rows}</ul>
      <p><a class="link" href="${home}">${esc(t(ctx, 'nav.home'))}</a></p>
    </article>
  </div>
</main>
<footer class="footer bk-footer">
  <div class="wrap">
    ${legalRow(ctx, page)}
  </div>
</footer>
${scripts(ctx, page)}
</body>
</html>
`;
}
