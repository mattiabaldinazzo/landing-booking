/* Pagina radice: porta il visitatore alla lingua salvata, altrimenti a quella del browser se e' attiva,
   altrimenti all'italiano. Senza JavaScript la pagina mostra l'elenco delle lingue. */
(function () {
  var h = document.documentElement;
  var base = h.getAttribute('data-base') || '/';
  var langs;
  try { langs = JSON.parse(h.getAttribute('data-langs') || '["it"]'); } catch (e) { langs = ['it']; }
  var pick = null;
  try { pick = localStorage.getItem('lang'); } catch (e) { pick = null; }
  if (langs.indexOf(pick) < 0) {
    pick = null;
    var nav = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'it'];
    for (var i = 0; i < nav.length && !pick; i++) {
      var code = String(nav[i] || '').toLowerCase().split('-')[0];
      if (langs.indexOf(code) >= 0) pick = code;
    }
  }
  location.replace(base + (pick || 'it') + '/' + location.search + location.hash);
})();
