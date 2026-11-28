// Pagina di prenotazione (/it/prenota/): camere, pasti, tavolo fuori orario ed extra in una sola richiesta.
// Il markup statico contiene struttura, etichette e messaggi; booking.js gestisce calendario, voci e invio.
import { esc, t, L, langUrl } from './util.mjs';
import { head, header, scripts, contactButtons, siteFooter } from './layout.mjs';

export function bookingData(ctx) {
  const { cfg, lang, img, base } = ctx;
  const M = cfg.moduli;
  const pickAll = (o) => L(ctx, o);
  return {
    lang,
    base,
    locale: t(ctx, 'meta.locale'),
    api: cfg.api.urlPubblico || '',
    tz: cfg.rifugio.fusoOrario,
    rifugio: { nome: cfg.rifugio.nome },
    stagioni: cfg.stagioni,
    lingue: cfg.lingue,
    prenotazione: cfg.prenotazione,
    antispam: { secondiMinimi: cfg.antispam.secondiMinimi },
    moduli: {
      camere: { modalita: M.camere.modalita },
      ristorazione: { attivo: M.ristorazione.attivo },
      extra: { attivo: M.extra.attivo },
      mostraDisponibilita: M.mostraDisponibilita,
      mostraStimaPrezzo: M.mostraStimaPrezzo,
      conferma: { modalita: M.conferma.modalita },
      listaAttesa: { attivo: M.listaAttesa.attivo }
    },
    camere: M.camere.modalita === 'interno' ? cfg.camere.map((r) => ({
      id: r.id, prenotazione: r.prenotazione, capienza: r.capienza, personeMin: r.personeMin, personeMax: r.personeMax,
      prezzoPersonaNotte: r.prezzoPersonaNotte, nome: pickAll(r.nome), descrizione: pickAll(r.descrizione),
      posti: r.prenotazione === 'camera_intera' ? t(ctx, 'camere.postiCamera', { min: r.personeMin, max: r.personeMax }) : t(ctx, 'camere.posti', { n: r.capienza }),
      foto: { src: base + img.src(r.foto[0].file, 480), alt: L(ctx, r.foto[0].alt) },
      promozioni: (r.promozioni || []).map((p) => ({ dal: p.dal, al: p.al, tipo: p.tipo, valore: p.valore, cumulabile: p.cumulabile, etichetta: L(ctx, p.etichetta) }))
    })) : [],
    extra: M.extra.attivo ? cfg.extra.map((x) => ({ id: x.id, unita: x.unita, prezzo: x.prezzo, disponibilita: x.disponibilita, quantitaPredefinita: x.quantitaPredefinita, nome: pickAll(x.nome), descrizione: pickAll(x.descrizione) })) : [],
    ristorazione: cfg.ristorazione,
    t: {
      prenota: ctx.i18n[lang].prenota,
      errori: ctx.i18n[lang].errori,
      stagione: ctx.i18n[lang].stagione,
      mail: { persone: t(ctx, 'mail.persone'), persona: t(ctx, 'mail.persona'), notti: t(ctx, 'mail.notti'), notte: t(ctx, 'mail.notte'), camere: t(ctx, 'mail.camere'), camera: t(ctx, 'mail.camera'), dal: t(ctx, 'mail.dal'), il: t(ctx, 'mail.il'), alle: t(ctx, 'mail.alle') }
    }
  };
}

export function renderBooking(ctx) {
  const { cfg, lang, base, img } = ctx;
  const R = cfg.rifugio;
  const M = cfg.moduli;
  const home = langUrl(base, lang, '');
  const page = {
    id: 'booking',
    path: 'prenota/',
    title: t(ctx, 'prenota.titolo', { nome: R.nome }),
    description: t(ctx, 'meta.descrizionePrenota', { nome: R.nome }),
    css: ctx.assets.bookingCss,
    bookHref: '#bk-items',
    scripts: [ctx.assets.bookingJs]
  };
  const nav = [
    { href: `${home}#arrivare`, label: t(ctx, 'nav.arrivare') },
    ...(M.camere.modalita !== 'off' ? [{ href: `${home}#camere`, label: t(ctx, 'nav.camere') }] : []),
    ...(M.ristorazione.attivo ? [{ href: `${home}#cucina`, label: t(ctx, 'nav.cucina') }] : []),
    { href: `${home}#rifugio`, label: t(ctx, 'nav.rifugio') }
  ];
  const types = [];
  if (M.camere.modalita === 'interno') types.push('camera');
  if (M.ristorazione.attivo && ['colazione', 'pranzo', 'cena'].some((k) => cfg.ristorazione[k].attivo)) types.push('pasto');
  if (M.ristorazione.attivo && cfg.ristorazione.tavoloFuoriOrario.attivo) types.push('tavolo');
  if (M.extra.attivo && cfg.extra.length) types.push('extra');
  const typeRadios = types.map((k, i) => `<label class="bk-choice"><input type="radio" name="bk-type" value="${k}"${i === 0 ? ' checked' : ''}><span>${esc(t(ctx, `prenota.tipi.${k}`))}</span></label>`).join('');
  const req = '<span class="req" aria-hidden="true">*</span>';

  return `${head(ctx, page)}
<body class="page-booking">
${header(ctx, page, nav)}
<main id="top" class="bk-page">
  <div class="wrap bk-layout">
    <section class="bk-hero" aria-labelledby="bk-h">
      <h1 id="bk-h">${esc(page.title)}</h1>
      <p class="t-lead">${esc(t(ctx, 'prenota.sottotitolo'))}</p>
      <p class="t-lead">${esc(t(ctx, 'prenota.sottotitolo2'))}</p>
      <p class="bk-season" data-bk-season hidden></p>
      <p class="bk-season" data-lang-notice hidden></p>
      <p class="bk-contacts__label">${esc(t(ctx, 'prenota.contatti'))}</p>
      ${contactButtons(ctx)}
    </section>

    <section class="bk-builder" id="bk-items" aria-labelledby="bk-h1">
      <h2 class="bk-step" id="bk-h1"><span class="bk-step__n" aria-hidden="true">1</span>${esc(t(ctx, 'prenota.passo1'))}</h2>
      <noscript><p class="bk-alert">${esc(t(ctx, 'prenota.offline'))}</p></noscript>
      <div class="bk-app" data-bk-app hidden>
        <fieldset class="bk-types">
          <legend class="bk-legend">${esc(t(ctx, 'prenota.scegliTipo'))}</legend>
          <div class="bk-choices">${typeRadios}</div>
        </fieldset>
        <div class="bk-panel" data-bk-panel></div>
        <div class="bk-cal" data-bk-cal></div>
        <p class="bk-hint" data-bk-hint aria-live="polite"></p>
        <div class="btn-row"><button class="btn btn--primary" type="button" data-bk-add>${esc(t(ctx, 'prenota.aggiungi'))}</button></div>
        <p class="bk-msg" data-bk-addmsg role="status"></p>
      </div>
    </section>

    <aside class="bk-summary" aria-labelledby="bk-sum-h">
      <h2 id="bk-sum-h" class="bk-summary__title">${esc(t(ctx, 'prenota.riepilogo'))}</h2>
      <ul class="bk-list" data-bk-list></ul>
      <p class="bk-empty muted" data-bk-empty>${esc(t(ctx, 'prenota.vuoto'))}</p>
      <div class="bk-total" data-bk-total hidden></div>
    </aside>

    <section class="bk-details" aria-labelledby="bk-h2">
      <form class="bk-form" data-bk-form novalidate>
        <h2 class="bk-step" id="bk-h2"><span class="bk-step__n" aria-hidden="true">2</span>${esc(t(ctx, 'prenota.passo2'))}</h2>
        <div class="bk-fields">
          <div class="field"><label for="bk-name">${esc(t(ctx, 'prenota.nome'))} ${req}</label>
            <input id="bk-name" name="name" type="text" autocomplete="name" maxlength="80" required aria-required="true" aria-describedby="bk-name-err">
            <p class="field__error" id="bk-name-err" hidden></p></div>
          <div class="field"><label for="bk-email">${esc(t(ctx, 'prenota.email'))} ${req}</label>
            <input id="bk-email" name="email" type="email" autocomplete="email" inputmode="email" maxlength="120" required aria-required="true" aria-describedby="bk-email-err">
            <p class="field__error" id="bk-email-err" hidden></p></div>
          <div class="field"><label for="bk-phone">${esc(t(ctx, 'prenota.telefono'))} ${req}</label>
            <input id="bk-phone" name="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="24" required aria-required="true" aria-describedby="bk-phone-err">
            <p class="field__error" id="bk-phone-err" hidden></p></div>
          <div class="field field--full"><label for="bk-notes">${esc(t(ctx, 'prenota.note'))}</label>
            <p class="field__help" id="bk-notes-help">${esc(t(ctx, 'prenota.noteAiuto'))}</p>
            <textarea id="bk-notes" name="notes" rows="4" maxlength="1000" aria-describedby="bk-notes-help bk-notes-err"></textarea>
            <p class="field__error" id="bk-notes-err" hidden></p></div>
          <div class="field field--full field--check"><input id="bk-intol" name="intolerances" type="checkbox"><label for="bk-intol">${esc(t(ctx, 'prenota.intolleranze'))}</label></div>
          <div class="field field--full field--check"><input id="bk-privacy" name="privacy" type="checkbox" required aria-required="true" aria-describedby="bk-privacy-err"><label for="bk-privacy">${esc(t(ctx, 'prenota.privacyPrima'))}<a href="${base}${lang}/privacy/" target="_blank" rel="noopener">${esc(t(ctx, 'prenota.privacyLink'))}</a>${esc(t(ctx, 'prenota.privacyDopo'))} ${req}</label>
            <p class="field__error" id="bk-privacy-err" hidden></p></div>
          <div class="bk-hp" aria-hidden="true"><label for="bk-website">Website</label><input id="bk-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
        </div>
        <div class="btn-row"><button class="btn btn--primary" type="submit" data-bk-submit>${esc(t(ctx, 'prenota.invia'))}</button></div>
        <p class="form__status" role="status" data-bk-status></p>
        <p class="bk-reply">${esc(t(ctx, 'prenota.risposta'))}</p>
        <div class="bk-alert" data-bk-full hidden role="alert"></div>
      </form>
      <div class="bk-result" data-bk-result tabindex="-1" hidden></div>
    </section>
  </div>
</main>

${siteFooter(ctx, page)}
<script type="application/json" id="bk-data">${JSON.stringify(bookingData(ctx)).replace(/</g, '\\u003c')}</script>
${scripts(ctx, page)}
</body>
</html>
`;
}
