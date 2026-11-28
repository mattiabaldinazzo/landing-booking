// Funzioni di supporto per i template.

// Ordine fisso delle lingue nel selettore e nel footer
export const LANG_ORDER = ['it', 'en', 'de', 'fr', 'es', 'zh', 'ja'];

// Escape HTML di ogni testo inserito nelle pagine (anche quelli della config)
export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Sostituisce {chiave} con i valori; i valori NON vengono escapati qui
export function fmt(str, vars) {
  return String(str).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m));
}

// Stringa dell'interfaccia per la lingua corrente, con ripiego sull'italiano
export function t(ctx, key, vars) {
  const get = (d) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), d);
  let v = get(ctx.i18n[ctx.lang]);
  if (v == null) v = get(ctx.i18n.it);
  if (v == null) throw new Error(`Chiave di traduzione mancante: ${key}`);
  return vars ? fmt(v, vars) : v;
}

// Testo multilingua della config: lingua corrente, altrimenti italiano (la build lo segnala)
export function L(ctx, obj) {
  if (obj == null) return '';
  if (typeof obj === 'string') return obj;
  if (obj[ctx.lang]) return obj[ctx.lang];
  ctx.missing.add(ctx.lang);
  return obj.it || '';
}

export function langUrl(base, lang, path) { return `${base}${lang}/${path || ''}`; }
export function absUrl(cfg, lang, path) { return `${cfg.sito.url}/${lang}/${path || ''}`; }

export function euro(ctx, value) {
  const loc = t(ctx, 'meta.locale');
  return new Intl.NumberFormat(loc, { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);
}

export function formatDate(ctx, iso, opts) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(t(ctx, 'meta.locale'), Object.assign({ day: 'numeric', month: 'long', timeZone: 'UTC' }, opts || {})).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatNumber(ctx, n) { return new Intl.NumberFormat(t(ctx, 'meta.locale')).format(n); }
