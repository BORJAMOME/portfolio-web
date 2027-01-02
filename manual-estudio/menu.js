/* ═══════════════════════════════════════════════
   manual-estudio/menu.js: menú principal común del Manual de ferrocarriles y de las páginas del visor
   ─────────────────────────────────────────────────
   Tres grupos (Estudiar, Explorar, Analizar) que se despliegan al pasar el ratón, con clic o con el teclado, y enseñan
   sus páginas. En pantallas estrechas, un botón «Menú» con todo seguido.
   · Manual (area-privada-estudio.js, dentro de su Shadow DOM): MEMenu.html(opciones) y MEMenu.bind(nav).
   · Visor, Rutas, Oferta y Demanda: <div id="mm" data-page="…"></div>; se monta solo, en su propio Shadow DOM
     (el visor da estilo a «nav», «button» y «h1» sin clase). Esas páginas son públicas y el Manual no: sin sesión
     en el navegador, el menú solo enseña las cuatro públicas.
   Una página nueva: una entrada en GRUPOS. Aquí no va contenido privado: los títulos de los capítulos los pasa el Manual.
   ═══════════════════════════════════════════════ */
(function () {
  'use strict';
  var MANUAL = 'm', VISOR = 'v';   // de qué carpeta cuelga cada enlace
  var GRUPOS = [
    { id: 'estudiar', n: 'Estudiar', p: [
      { id: 'temas', en: MANUAL, h: '/temas', n: 'Capítulos', q: 'El libro completo, tema a tema' },
      { id: 'indicadores', en: MANUAL, h: '/indicadores', n: 'Indicadores', q: 'Cómo se calcula y se lee cada uno' },
      { id: 'glosario', en: MANUAL, h: '/glosario', n: 'Glosario', q: 'Qué significa cada término', s: [['Siglas y abreviaturas', '/glosario/siglas']] },
      { id: 'repaso', en: MANUAL, h: '/repaso', n: 'Repaso', q: 'Tarjetas para fijar lo estudiado', s: [['Mis fallos', '/repaso/fallos', 'fallos'], ['Exámenes', '/repaso/examenes', 'examenes']] }] },
    { id: 'explorar', n: 'Explorar', p: [
      { id: 'visor', en: VISOR, h: 'index.html', n: 'Visor', q: 'La red y sus trenes sobre el mapa' },
      { id: 'estaciones', en: MANUAL, h: '/estaciones', n: 'Estaciones', q: 'Qué tiene y qué une cada estación', s: [['Hoja de Excel', '/estaciones/hoja', 'hoja']] },
      { id: 'rutas', en: VISOR, h: 'cabina-rutas.html', n: 'Rutas', q: 'Qué trenes unen dos ciudades y a qué hora', s: [['Viaje y vía', 'cabina-rutas.html#t=viaje'], ['Fiabilidad y precio', 'cabina-rutas.html#t=fiabilidad']] }] },
    { id: 'analizar', n: 'Analizar', p: [
      { id: 'oferta', en: VISOR, h: 'analisis-oferta.html', n: 'Análisis de la oferta', q: 'Dónde hay tren, cuántos pasan, a qué velocidad y a qué horas', s: [['Dónde hay tren', 'analisis-oferta.html#cobertura'], ['Hora punta', 'analisis-oferta.html#punta'], ['La red', 'analisis-oferta.html#red']] },
      { id: 'demanda', en: VISOR, h: 'analisis-demanda.html', n: 'Análisis de la demanda', q: 'Cuánta gente viaja, con quién, cuánto paga y qué la haría cambiar', s: [['Viajeros', 'analisis-demanda.html#uso'], ['Competencia', 'analisis-demanda.html#competencia'], ['Precio y demanda', 'analisis-demanda.html#demanda']] },
      { id: 'incidencias', en: MANUAL, h: '/incidencias', n: 'Incidencias', q: 'Qué falla hoy y qué ha fallado' }] }
  ];
  var ANCHO = '(min-width: 900px)', ABRIR = 90, CERRAR = 240, TEMAS = 'bm_me_temas';

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function lista(xs) {
    return xs.map(function (s) { return '<li><a class="mm-sl' + (s.num ? ' mm-sl--n' : '') + '" href="' + esc(s.h) + '"' + (s.act ? ' aria-current="page"' : '') + '>' + (s.num ? '<span class="mm-num">' + esc(s.num) + '</span>' : '') + '<span>' + esc(s.n) + '</span></a></li>'; }).join('');
  }
  function capitulos(o) { return (o.temas || []).map(function (t) { return { num: t.num, n: t.t, h: o.manual + '/tema/' + t.id, act: o.tema === t.id }; }); }

  /* opciones: { manual: base de los enlaces del Manual, visor: base de los del visor, pagina, sub, tema, temas: [{id, num, t}], publico, solo: [páginas que se enseñan] } */
  function html(o) {
    function url(en, h) { return (en === MANUAL ? o.manual : o.visor) + h; }
    var gs = GRUPOS.map(function (g) { return { id: g.id, n: g.n, p: g.p.filter(function (p) { return o.solo ? o.solo.indexOf(p.id) >= 0 : !o.publico || p.en === VISOR; }) }; }).filter(function (g) { return g.p.length; });
    var flecha = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false"><path d="m2.5 4.5 3.5 3.5 3.5-3.5"/></svg>';
    var inicio = o.publico ? '' : '<a class="mm-t mm-home" data-v="home" href="' + esc(o.manual) + '"' + (o.pagina === 'home' ? ' aria-current="page"' : '') + '>Inicio</a>';
    return '<nav class="mm" aria-label="Menú principal"><div class="mm-bar">' + inicio + gs.map(function (g) {
      var aqui = g.p.some(function (p) { return p.id === o.pagina; });
      return '<button class="mm-t' + (aqui ? ' on' : '') + '" type="button" data-g="' + g.id + '" aria-expanded="false" aria-controls="mm-' + g.id + '">' + g.n + flecha + '</button>';
    }).join('') + '</div><button class="mm-btn" type="button" aria-expanded="false" aria-controls="mm-panel"><span class="mm-ic" aria-hidden="true"></span>Menú</button>' +
      '<div class="mm-velo" aria-hidden="true"></div><div class="mm-panel" id="mm-panel"><div class="mm-in">' + inicio.replace('mm-t mm-home', 'mm-home2') + gs.map(function (g) {
      return '<section class="mm-g" id="mm-' + g.id + '" data-g="' + g.id + '" aria-label="' + g.n + '"><p class="mm-gt" aria-hidden="true">' + g.n + '</p><ul class="mm-l" data-cols="' + g.p.length + '">' + g.p.map(function (p) {
        var act = p.id === o.pagina, sub = (p.s || []).map(function (s) { return { n: s[0], h: url(p.en, s[1]), act: act && !!s[2] && s[2] === o.sub }; });
        return '<li class="mm-i' + (act ? ' on' : '') + '" data-i="' + p.id + '"><a class="mm-p" data-v="' + p.id + '" href="' + esc(url(p.en, p.h)) + '"' + (act ? ' aria-current="' + (o.tema || o.sub ? 'true' : 'page') + '"' : '') + '><span class="mm-n">' + p.n + '</span><span class="mm-q">' + p.q + '</span></a>' +
          (p.id === 'temas' ? '<ul class="mm-s mm-caps" aria-label="Capítulos">' + lista(capitulos(o)) + '</ul>' : sub.length ? '<ul class="mm-s">' + lista(sub) + '</ul>' : '') + '</li>';
      }).join('') + '</ul></section>';
    }).join('') + '</div></div></nav>';
  }

  /* Las mismas páginas, para el buscador del Manual (Ctrl K): [{ n, q, h }]. De las secciones, solo las que son una página del Manual. */
  function paginas(o) {
    var xs = [];
    GRUPOS.forEach(function (g) { g.p.forEach(function (p) {
      if (o.solo && o.solo.indexOf(p.id) < 0) return;
      xs.push({ n: p.n, q: p.q, h: (p.en === MANUAL ? o.manual : o.visor) + p.h });
      if (p.en === MANUAL) (p.s || []).forEach(function (s) { xs.push({ n: s[0], q: 'En ' + p.n, h: o.manual + s[1] }); });
    }); });
    return xs;
  }

  /* Comportamiento. `nav` es el elemento .mm ya insertado; devuelve { cerrar, temas }. */
  function bind(nav, o) {
    var panel = nav.querySelector('.mm-panel'), boton = nav.querySelector('.mm-btn'), abierto = null, fijo = false, reloj = 0;
    var ts = [].slice.call(nav.querySelectorAll('.mm-t[data-g]')), gs = [].slice.call(nav.querySelectorAll('.mm-g')), ancho = window.matchMedia(ANCHO);
    function foco() { return nav.getRootNode().activeElement; }
    function alto() { if (abierto && abierto !== '*') panel.style.height = nav.querySelector('#mm-' + abierto).offsetHeight + 2 + 'px'; }
    function abrir(id) {   // id de grupo, o '*' = todo (pantalla estrecha)
      clearTimeout(reloj); if (abierto === id) return;
      var antes = ts.map(function (t) { return t.dataset.g; }).indexOf(abierto), ahora = ts.map(function (t) { return t.dataset.g; }).indexOf(id);
      nav.dataset.dir = antes < 0 ? '0' : ahora > antes ? '1' : '-1';
      abierto = id; nav.classList.add('is-open');
      gs.forEach(function (g) { g.classList.toggle('on', id === '*' || g.dataset.g === id); });
      ts.forEach(function (t) { t.setAttribute('aria-expanded', String(t.dataset.g === id)); });
      boton.setAttribute('aria-expanded', String(id === '*'));
      if (id === '*') panel.style.height = ''; else alto();
    }
    function cerrar(vuelve) {
      clearTimeout(reloj); if (!abierto) return;
      var t = abierto === '*' ? boton : ts.filter(function (x) { return x.dataset.g === abierto; })[0];
      if (vuelve) t.focus();
      abierto = null; fijo = false; nav.classList.remove('is-open');
      ts.concat(boton).forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
    }
    function luego(f, ms) { clearTimeout(reloj); reloj = setTimeout(f, ms); }
    function primero() { var a = nav.querySelector('.mm-g.on .mm-p'); if (a) a.focus(); }

    ts.forEach(function (t, i) {
      t.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && !(fijo && abierto === t.dataset.g)) luego(function () { fijo = false; abrir(t.dataset.g); }, ABRIR); });
      // El ratón ya lo ha abierto al pasar: el primer clic lo deja fijo y el segundo lo cierra.
      t.addEventListener('click', function () { if (abierto === t.dataset.g && fijo) cerrar(); else { abrir(t.dataset.g); fijo = true; } });
      t.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); abrir(t.dataset.g); fijo = true; primero(); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { var s = ts[i + (e.key === 'ArrowRight' ? 1 : -1)]; if (s) { e.preventDefault(); s.focus(); if (abierto) abrir(s.dataset.g); } }
      });
    });
    boton.addEventListener('click', function () { if (abierto) cerrar(); else abrir('*'); });
    nav.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && abierto) clearTimeout(reloj); });
    nav.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'mouse') return; clearTimeout(reloj); if (abierto && abierto !== '*' && !fijo) luego(function () { if (!panel.contains(foco())) cerrar(); }, CERRAR); });
    panel.addEventListener('pointerenter', function () { clearTimeout(reloj); });
    nav.addEventListener('keydown', function (e) { if (e.key === 'Escape' && abierto) { e.stopPropagation(); e.preventDefault(); cerrar(true); } });
    nav.addEventListener('focusout', function (e) { if (abierto && e.relatedTarget && !nav.contains(e.relatedTarget)) cerrar(); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a[href]')) cerrar(); });
    // El Manual repinta la cabecera en cada página: los avisos globales se retiran cuando este menú ya no está.
    function fuera(e) { if (!nav.isConnected) return quita(); if (abierto && e.composedPath().indexOf(nav) < 0) cerrar(); }
    function cambia() { if (!nav.isConnected) return quita(); cerrar(); panel.style.height = ''; }
    function quita() { document.removeEventListener('pointerdown', fuera); ancho.removeEventListener('change', cambia); window.removeEventListener('resize', alto); }
    document.addEventListener('pointerdown', fuera); ancho.addEventListener('change', cambia); window.addEventListener('resize', alto);
    return {
      cerrar: cerrar,
      temas: function (xs) {   // el Manual los recibe después de pintar Inicio, Estaciones e Incidencias
        o.temas = xs; try { sessionStorage.setItem(TEMAS, JSON.stringify(xs)); } catch (e) { /* sin almacenamiento: el visor no los enseña */ }
        var ul = nav.querySelector('.mm-caps'); if (ul) { ul.innerHTML = lista(capitulos(o)); alto(); }
      }
    };
  }

  /* ── Páginas del visor ── */
  function conSesion() {
    try {
      var r = JSON.parse(localStorage.getItem('bm_ap_recordada') || 'null'), s = JSON.parse(sessionStorage.getItem('bm_ap_session') || 'null');
      return !!(r && r.access_token && r.remember_until > Date.now()) || !!(s && s.access_token);
    } catch (e) { return false; }
  }
  function monta() {
    var hueco = document.getElementById('mm'), css = document.querySelector('link[data-mm-css]'); if (!hueco || !css) return;
    if (window.top !== window) { hueco.remove(); return; }   // incrustado en otra página: el menú es el de esa página
    var dentro = conSesion(), o = { manual: '../area-privada.html#/estudio', visor: '', pagina: hueco.dataset.page, publico: !dentro };
    if (dentro) { try { o.temas = JSON.parse(sessionStorage.getItem(TEMAS) || '[]'); } catch (e) { o.temas = []; } }
    var r = hueco.attachShadow({ mode: 'open' }), l = document.createElement('link'), w = document.createElement('header');
    l.rel = 'stylesheet'; l.href = css.href; w.className = 'mm-head'; w.hidden = true;
    w.innerHTML = '<div class="mm-head-in"><a class="mm-brand" href="' + (dentro ? o.manual : 'index.html') + '">' + (dentro ? 'Manual de ferrocarriles' : 'Atlas ferroviario de España') + '</a>' + html(o) + '</div>';
    l.addEventListener('load', function () { w.hidden = false; }); l.addEventListener('error', function () { w.hidden = false; });
    r.append(l, w);
    var nav = r.querySelector('.mm'); bind(nav, o);
    // La vista del mapa viaja en el hash entre Visor, Oferta y Demanda: así «Visor» y «Volver al visor» la recuperan.
    var vista = /^#(%7B|\{)/i.test(location.hash) ? location.hash : '';
    nav.addEventListener('click', function (e) {
      var a = e.target.closest('a[data-v="visor"],a[data-v="oferta"],a[data-v="demanda"]'); if (!a) return;
      if (o.pagina === 'visor') { dispatchEvent(new Event('mm:sale')); vista = location.hash; }
      a.href = a.getAttribute('href').split('#')[0] + vista;
    });
  }

  /* Variaciones con signo: verde si llevan + y rojo si llevan −. signo(texto) da la clase; signos(raíz) la pone en las celdas y cifras
     que son solo eso. Los retrasos («+12 min») no cuentan: ahí un + no es una buena noticia. */
  function signo(t) { var m = /^\(?([+\u2212-])\s?\d[\d.,]*(?:[\s\u00a0]?(?:%|€|M€|puntos?|pp|viajeros|trenes|plazas))?\)?$/.exec(String(t).trim()); return m ? (m[1] === '+' ? 'v-pos' : 'v-neg') : ''; }
  function signos(raiz) { if (raiz) raiz.querySelectorAll('td,td b,td strong,.sim-k strong').forEach(function (e) { var c = !e.children.length && signo(e.textContent); if (c) e.classList.add(c); }); }

  /* Tablas sin desplazamiento lateral. Si una tabla no cabe en su caja, primero se aprieta (tb-prieta); si no basta, cada fila pasa a ser
     una ficha con el nombre de cada columna (tb-fichas). Las que tienen celdas combinadas se quedan apretadas: no hay un nombre por celda. */
  var anchos = new WeakMap(), vistas = new WeakSet();
  function cabe(w) { return w.scrollWidth <= w.clientWidth + 1; }
  function fichas(t) {
    var filas = [].slice.call(t.rows), cab = filas[0], simple = filas.every(function (r) { return [].every.call(r.cells, function (c) { return c.rowSpan === 1 && (c.colSpan === 1 || r.cells.length === 1); }); });
    if (!cab || !simple || t.tHead && t.tHead.rows.length !== 1 || !t.tHead && [].some.call(cab.cells, function (c) { return c.tagName !== 'TH'; })) return false;
    var n = [].map.call(cab.cells, function (c) { return c.textContent.trim(); });
    t.setAttribute('role', 'table'); cab.classList.add('tb-cab');
    filas.forEach(function (r) {
      r.setAttribute('role', 'row');
      [].forEach.call(r.cells, function (c, i) { c.setAttribute('role', r === cab ? 'columnheader' : c.tagName === 'TH' ? 'rowheader' : 'cell'); if (r !== cab && r.cells.length === n.length) c.setAttribute('data-l', n[i]); });
    });
    return true;
  }
  function ajusta(w) {
    var t = w.querySelector('table'); if (!t || !w.clientWidth) return;
    anchos.set(w, w.clientWidth); w.classList.remove('tb-prieta', 'tb-fichas'); if (cabe(w)) return;
    w.classList.add('tb-prieta'); if (!cabe(w) && fichas(t)) w.classList.add('tb-fichas');
  }
  /* Vigila las cajas de una raíz (el documento o la del manual): las que hay, las que llegan y las que cambian de ancho. El alto no cuenta. */
  function tablas(raiz, cajas) {
    if (!raiz || vistas.has(raiz) || !window.ResizeObserver) return; vistas.add(raiz);
    var ro = new ResizeObserver(function (e) { e.forEach(function (x) {
      var w = x.target.closest(cajas); if (!w) return;   // la tabla también se vigila: puede crecer sin que cambie la caja
      if (anchos.get(w) !== w.clientWidth || !w.classList.contains('tb-prieta') && !cabe(w)) ajusta(w);
    }); }), cola = new Set(), pide = 0;
    var pon = function (w) { cola.add(w); if (!pide) pide = requestAnimationFrame(function () { pide = 0; cola.forEach(function (x) { if (x.isConnected) { ajusta(x); ro.observe(x); x.querySelectorAll('table').forEach(function (t) { ro.observe(t); }); } }); cola.clear(); }); };
    new MutationObserver(function (m) { m.forEach(function (x) {
      var w = x.target.closest && x.target.closest(cajas); if (w) return pon(w);
      x.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.matches(cajas)) pon(n); n.querySelectorAll(cajas).forEach(pon); } });
    }); }).observe(raiz, { childList: true, subtree: true });
    raiz.addEventListener('toggle', function (e) { if (e.target.open) e.target.querySelectorAll(cajas).forEach(pon); }, true);   // dentro de un desplegable cerrado no se puede medir
    raiz.querySelectorAll(cajas).forEach(pon);
  }
  if (document.querySelector('.cb-wrap')) tablas(document.body, '.tbl-wrap,.an-white:not(.an-calor)');

  window.MEMenu = { html: html, paginas: paginas, bind: bind, signo: signo, signos: signos, tablas: tablas };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', monta); else monta();
}());
