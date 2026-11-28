/* Prima del primo disegno: classi per l'entrata dell'hero e per i momenti del kit (motion.md, moments.md).
   File esterno perche' la CSP vieta gli script inline. */
(function () {
  var h = document.documentElement;
  h.classList.add('m-enter', 'mo-js');
  setTimeout(function () { h.classList.add('m-enter-done'); }, 700);
  setTimeout(function () { h.classList.add('mo-safe'); }, 2500);
})();
