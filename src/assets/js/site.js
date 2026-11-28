/*
  Script comune a tutte le pagine:
  - selettore della lingua (tastiera, ARIA, chiusura con Esc o tocco fuori);
  - scelta della lingua salvata nel localStorage (sempre dentro try/catch);
  - alla prima visita propone la lingua del browser, se è attiva e diversa da quella della pagina,
    con una riga nella pagina (non copre nulla);
  - pop-up configurabile (es. fuori stagione) con lo sfondo sfocato;
  - carosello di foto della home: scorrimento a dito (scroll-snap), frecce, pallini e frecce della tastiera.
    Niente scorrimento automatico: si muove solo quando lo chiede il visitatore.
*/
const html = document.documentElement;

function store(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* storage non disponibile */ } }
function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

function readData() {
  const el = document.getElementById('site-data');
  if (!el) return null;
  try { return JSON.parse(el.textContent); } catch (e) { return null; }
}

/* ---------------------------------------------------------------- selettore lingua */
function picker() {
  const root = document.querySelector('[data-lp]');
  if (!root) return;
  const btn = root.querySelector('.lp__btn');
  const menu = root.querySelector('.lp__menu');
  const opts = () => [...menu.querySelectorAll('a')];
  const open = (focusFirst) => {
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    if (focusFirst) (menu.querySelector('[aria-current="true"]') || opts()[0]).focus();
  };
  const close = (refocus) => {
    if (menu.hidden) return;
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    if (refocus) btn.focus();
  };
  btn.addEventListener('click', () => (menu.hidden ? open(false) : close(false)));
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(true); }
  });
  menu.addEventListener('keydown', (e) => {
    const list = opts();
    const i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); list[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); list[list.length - 1].focus(); }
    else if (e.key === 'Tab') close(false);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(true); });
  document.addEventListener('pointerdown', (e) => { if (!root.contains(e.target)) close(false); });
  document.addEventListener('focusin', (e) => { if (!root.contains(e.target)) close(false); });
}

// Ogni link di lingua (selettore, footer, proposta) salva la scelta
function rememberChoice() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[hreflang]');
    if (a && a.getAttribute('hreflang')) store('lang', a.getAttribute('hreflang'));
  });
}

/* ---------------------------------------------------------------- proposta della lingua del browser */
function suggest(data) {
  const slot = document.querySelector('[data-lang-notice]');
  if (!data || !slot || read('lang')) return;
  const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
  let want = null;
  for (const p of prefs) {
    const code = String(p).toLowerCase().split('-')[0];
    if (data.langs.includes(code)) { want = code; break; }
  }
  if (!want || want === data.lang) { store('lang', data.lang); return; }
  const s = data.suggest[want];
  const name = data.names[want];
  const rest = location.pathname.split(`/${data.lang}/`)[1] || '';
  slot.lang = want;
  slot.textContent = `${s.text.replace('{lingua}', name)} `;
  const go = document.createElement('a');
  go.className = 'link';
  go.href = `${data.base}${want}/${rest}`;
  go.hreflang = want;
  go.textContent = s.go.replace('{lingua}', name);
  slot.append(go);
  slot.hidden = false;
  // chi resta sulla pagina ha scelto questa lingua: la proposta non torna
  store('lang', data.lang);
}

/* ---------------------------------------------------------------- pop-up */
function todayIn(tz) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
  catch (e) { return new Date().toISOString().slice(0, 10); }
}

/*
  Pop-up al centro con lo sfondo sfocato (<dialog> nativo: Esc lo chiude e il fuoco resta dentro).
  Si apre se "quando" lo prevede e se il visitatore non l'ha già chiuso (ricordato per id nel localStorage).
  Si chiude con la X, con il pulsante, con Esc o con un tocco fuori dal riquadro.
*/
function popup(data) {
  const dlg = document.getElementById('popup');
  if (!dlg || typeof dlg.showModal !== 'function') return;
  let cfg;
  try { cfg = JSON.parse(dlg.dataset.popup); } catch (e) { return; }
  const key = `popup:${cfg.id}`;
  if (read(key)) return;
  const today = todayIn('Europe/Rome');
  const seasons = (data && data.seasons) || [];
  const inSeason = seasons.some((s) => today >= s.dal && today <= s.al);
  const show = cfg.quando === 'sempre' || (cfg.quando === 'fuori_stagione' && !inSeason) || (cfg.quando === 'date' && today >= cfg.dal && today <= cfg.al);
  if (!show) return;
  const reopen = dlg.querySelector('[data-popup-reopen]');
  const next = (cfg.aperture || []).filter((d) => d > today).sort()[0];
  if (cfg.riapertura && next && reopen && data) {
    const [y, m, d] = next.split('-').map(Number);
    const when = new Intl.DateTimeFormat(data.locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
    reopen.textContent = data.reopen.replace('{data}', when);
    reopen.hidden = false;
  }
  const close = () => { store(key, '1'); dlg.close(); };
  dlg.querySelectorAll('[data-popup-close]').forEach((b) => b.addEventListener('click', close));
  dlg.addEventListener('cancel', () => store(key, '1'));
  // tocco sullo sfondo sfocato (fuori dal riquadro)
  dlg.addEventListener('click', (e) => {
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  });
  dlg.showModal();
  dlg.querySelector('.btn--primary')?.focus();
}

/* ---------------------------------------------------------------- carosello */
function carousels() {
  document.querySelectorAll('[data-carousel]').forEach((root) => {
    const track = root.querySelector('.carousel__track');
    const slides = [...track.children];
    const dots = [...root.querySelectorAll('.carousel__dot')];
    const prev = root.querySelector('[data-step="-1"]');
    const next = root.querySelector('[data-step="1"]');
    if (slides.length < 2) { root.querySelectorAll('.carousel__ctrl, .carousel__btn').forEach((x) => x.remove()); return; }
    let current = 0;
    const go = (i) => {
      const n = Math.max(0, Math.min(slides.length - 1, i));
      track.scrollTo({ left: slides[n].offsetLeft - track.offsetLeft, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    const mark = (i) => {
      current = i;
      dots.forEach((d, k) => { if (k === i) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
      slides.forEach((s, k) => s.setAttribute('aria-hidden', k === i ? 'false' : 'true'));
      prev.disabled = i === 0;
      next.disabled = i === slides.length - 1;
    };
    // la foto visibile e' quella piu' vicina alla posizione dello scorrimento
    let raf = 0;
    track.addEventListener('scroll', () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const w = track.clientWidth || 1;
        mark(Math.round(track.scrollLeft / w));
      });
    }, { passive: true });
    prev.addEventListener('click', () => go(current - 1));
    next.addEventListener('click', () => go(current + 1));
    dots.forEach((d) => d.addEventListener('click', () => go(+d.dataset.go)));
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(current + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(current - 1); }
    });
    // trascinamento con il mouse (sul telefono basta il dito: lo scorrimento è nativo)
    let drag = null;
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      drag = { x: e.clientX, left: track.scrollLeft, moved: false };
      track.setPointerCapture(e.pointerId);
    });
    track.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 4) { drag.moved = true; track.classList.add('is-dragging'); }
      if (drag.moved) track.scrollLeft = drag.left - dx;
    });
    const end = (e) => {
      if (!drag) return;
      const moved = drag.moved;
      const dx = e.clientX - drag.x;
      drag = null;
      track.classList.remove('is-dragging');
      if (!moved) return;
      // un trascinamento di almeno un sesto della foto passa alla foto vicina
      const w = track.clientWidth || 1;
      const target = Math.abs(dx) > w / 6 ? current + (dx < 0 ? 1 : -1) : current;
      go(target);
    };
    track.addEventListener('pointerup', end);
    track.addEventListener('pointercancel', end);
    track.addEventListener('dragstart', (e) => e.preventDefault());
    mark(0);
  });
}

/* ---------------------------------------------------------------- schede scorrevoli (camere su telefono)
   La scheda visibile solo in parte è sfocata finché non entra quasi tutta nello schermo. */
function hscroll() {
  if (!('IntersectionObserver' in window)) return;
  document.querySelectorAll('[data-hscroll]').forEach((box) => {
    const items = box.querySelectorAll('[data-hscroll-item]');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => en.target.classList.toggle('is-peek', en.intersectionRatio < 0.9 && matchMedia('(max-width: 1023px)').matches));
    }, { root: box, threshold: [0, 0.5, 0.9, 1] });
    items.forEach((it) => io.observe(it));
  });
}

picker();
rememberChoice();
const data = readData();
suggest(data);
carousels();
hscroll();
popup(data);
html.dataset.siteReady = '';
