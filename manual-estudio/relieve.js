/* ═══════════════════════════════════════════════
   manual-estudio/relieve.js: base gris con relieve de Europa y el norte de África para los mapas de «Incidencias» y «Estaciones»
   ─────────────────────────────────────────────────
   Los archivos de img/mapa/ los genera tools/terreno/relieve_gris.py, que imprime las extensiones de aquí (Web Mercator).
   Fuera de España no hay nombres ni fronteras: solo tierra, mar y relieve. Si algo no carga, el mapa sigue con España.
   · window.MERelieve = { IMAGENES: [{ url, caja: [oeste, norte, este, sur] }], FUENTE, tierra() }
     tierra() → Promise([[anillo exterior, huecos…]]), cada anillo [[lon, lat]…]; no incluye España.
   ═══════════════════════════════════════════════ */
window.MERelieve = (function () {
  'use strict';
  var pide = null;
  function anillo(c) { var o = [], x = 0, y = 0; for (var i = 0; i < c.length; i += 2) { x += c[i]; y += c[i + 1]; o.push([x / 1e3, y / 1e3]); } return o; }
  return {
    IMAGENES: [
      { url: './img/mapa/relieve-europa.webp', caja: [-33.75, 64.168107, 33.75, 16.636192] },
      { url: './img/mapa/relieve-espana.webp', caja: [-9.84375, 44.087585, 5.625, 35.46067] }
    ],
    FUENTE: 'Relieve derivado de MDT IGN, CC BY 4.0 scne.es; fuera de España, Terrain Tiles (Mapzen y colaboradores) y costa de Natural Earth.',
    tierra: function () {
      if (!pide) pide = fetch('./img/mapa/tierra.json').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (P) { return P.map(function (p) { return p.map(anillo); }); }).catch(function (e) { pide = null; if (window.console) console.warn('Relieve:', e.message); return []; });
      return pide;
    }
  };
})();
