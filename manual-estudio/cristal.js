/* ═══════════════════════════════════════════════
   manual-estudio/cristal.js: piezas comunes de «Incidencias» y «Estaciones»
   ─────────────────────────────────────────────────
   Estilos en css/manual-estudio-estaciones.css (cr-, dz- y pd-), que cargan las dos páginas.
   · MECristal.desliza(el) → { destroy }: quita la barra del sistema a una zona que se desplaza y pone un indicador fino, que
     aparece al mover, crece al acercar el puntero y se puede arrastrar. El contenido se desvanece por el lado donde queda más.
     El teclado, la rueda y el dedo siguen siendo los del navegador. El padre de `el` debe tener position.
   · MECristal.pista(caja) → { destroy, hide }: bocadillo con los datos de cualquier elemento con data-pd="Título|línea|línea",
     con puntero, dedo o foco. Es un refuerzo: lo mismo tiene que estar en el texto accesible.
   ═══════════════════════════════════════════════ */
window.MECristal = (function () {
  'use strict';
  function desliza(el) {
    var rail = document.createElement('div'), th = document.createElement('i'), drag = null, off = 0;
    rail.className = 'dz-r'; rail.setAttribute('aria-hidden', 'true'); rail.appendChild(th); el.classList.add('dz'); el.insertAdjacentElement('afterend', rail);
    function draw() {
      var H = el.clientHeight, T = el.scrollHeight, room = T - H, y = el.scrollTop;
      rail.hidden = room < 2; el.style.setProperty('--dz-a', Math.min(28, y) + 'px'); el.style.setProperty('--dz-b', Math.max(0, Math.min(28, room - y)) + 'px');
      if (room < 2) return;
      rail.style.top = el.offsetTop + 8 + 'px'; rail.style.height = H - 16 + 'px';
      var L = H - 16, h = Math.max(36, L * H / T); th.style.height = h + 'px'; th.style.transform = 'translateY(' + (L - h) * y / room + 'px)';
    }
    function wake() { rail.classList.add('on'); clearTimeout(off); off = setTimeout(function () { if (!drag) rail.classList.remove('on'); }, 900); }
    function onScroll() { draw(); wake(); }
    function down(e) {
      e.preventDefault(); var room = el.scrollHeight - el.clientHeight, span = rail.clientHeight - th.offsetHeight;
      if (e.target !== th) el.scrollTop = room * Math.max(0, Math.min(1, (e.clientY - rail.getBoundingClientRect().top - th.offsetHeight / 2) / span));
      drag = { y: e.clientY, s: el.scrollTop, k: room / span }; rail.setPointerCapture(e.pointerId); rail.classList.add('drag');
    }
    function move(e) { if (drag) el.scrollTop = drag.s + (e.clientY - drag.y) * drag.k; }
    function up() { drag = null; rail.classList.remove('drag'); wake(); }
    el.addEventListener('scroll', onScroll, { passive: true }); el.addEventListener('pointerenter', wake);
    rail.addEventListener('pointerdown', down); rail.addEventListener('pointermove', move); rail.addEventListener('pointerup', up); rail.addEventListener('pointercancel', up);
    var ro = new ResizeObserver(draw), watch = function () { ro.disconnect(); ro.observe(el); Array.prototype.forEach.call(el.children, function (c) { ro.observe(c); }); draw(); }, mo = new MutationObserver(watch);
    mo.observe(el, { childList: true }); watch(); wake();
    return { draw: draw, destroy: function () { clearTimeout(off); ro.disconnect(); mo.disconnect(); el.removeEventListener('scroll', onScroll); el.removeEventListener('pointerenter', wake); rail.remove(); } };
  }

  function pista(box) {
    var tip = document.createElement('div'), cur = null; tip.className = 'pd cr'; tip.setAttribute('aria-hidden', 'true'); tip.hidden = true; box.appendChild(tip);
    function of(e) { var t = e.target; return t && t.closest ? t.closest('[data-pd]') : null; }
    function show(el) {
      var en = el.closest(':fullscreen') || box; if (tip.parentNode !== en) en.appendChild(tip);   // la caja se ha vuelto a pintar, o está a pantalla completa
      if (el !== cur || tip.hidden) {
        cur = el; tip.textContent = '';
        el.getAttribute('data-pd').split('|').forEach(function (t, i) { var n = document.createElement(i ? 'span' : 'b'); n.textContent = t; tip.appendChild(n); });
        tip.hidden = false;
      }
    }
    function place(x, top, bottom) {   // position:fixed, salvo que un antepasado con filtro lo ancle: se mide dónde cae y se corrige
      tip.style.left = '0px'; tip.style.top = '0px';
      var o = tip.getBoundingClientRect(), w = o.width, h = o.height, y = top - h - 10; if (y < 8) y = bottom + 12;
      tip.style.left = Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, x - w / 2)) - o.left + 'px'; tip.style.top = y - o.top + 'px';
    }
    function hide() { cur = null; tip.hidden = true; }
    function over(e) { var el = of(e); if (!el) { if (cur) hide(); return; } show(el); place(e.clientX, e.clientY - 6, e.clientY + 6); }
    function focus(e) { var el = of(e), r; if (!el || !el.matches(':focus-visible')) return; r = el.getBoundingClientRect(); show(el); place(r.left + r.width / 2, r.top, r.bottom); }
    function out(e) { if (!e.relatedTarget || !box.contains(e.relatedTarget)) hide(); }
    box.addEventListener('pointermove', over); box.addEventListener('pointerdown', over); box.addEventListener('pointerleave', hide); box.addEventListener('focusin', focus); box.addEventListener('focusout', out); box.addEventListener('scroll', hide, true);
    return { hide: hide, destroy: function () { tip.remove(); box.removeEventListener('pointermove', over); box.removeEventListener('pointerdown', over); box.removeEventListener('pointerleave', hide); box.removeEventListener('focusin', focus); box.removeEventListener('focusout', out); box.removeEventListener('scroll', hide, true); } };
  }
  return { desliza: desliza, pista: pista };
})();
