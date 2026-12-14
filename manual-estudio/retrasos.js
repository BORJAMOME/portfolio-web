/* ═══════════════════════════════════════════════
   manual-estudio/retrasos.js: tabla «Retrasos» del Manual de ferrocarriles (#/estudio/retrasos)
   ─────────────────────────────────────────────────
   Cancelaciones y retrasos de los trenes de Alta Velocidad, Larga y Media Distancia de Renfe por ruta, capturados cada
   5 minutos del feed GTFS-RT trip_updates (tools/rutas/retrasos.mjs → visor-ferroviario/capas/retrasos/indice.json).
   Arriba, las cuentas por día, semana, mes o año; debajo, una fila por ruta con las cifras del periodo elegido.
   · window.MERetrasos.mount(view, { root, data }) → { destroy }. Mismo aspecto y autofiltro que «Avisos» y «Estaciones».
   · Cálculos en manual-estudio/retrasos-calc.js (window.MERetrasosCalc), probados con node --test tools/rutas/retrasos-indice.test.mjs.
   · Excel con window.MEAvisos._book y el zip de window.MEEstaciones._zip (sin dependencias).
   ═══════════════════════════════════════════════ */
window.MERetrasos = (function () {
  'use strict';
  var C = window.MERetrasosCalc, F = C.F, EMPTY = '(Vacías)', RN_W = 52;
  var nf = new Intl.NumberFormat('es-ES'), pf = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 });
  var coll = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
  var state = { q: '', f: {}, sort: { k: 'prog', dir: -1 }, gran: 'semana', metric: 'ret5', sel: null, todo: false };
  var METRICS = [['ret5', 'Retraso ≥ 5 min'], ['ret15', 'Retraso ≥ 15 min'], ['canc', 'Cancelados'], ['visto', 'Trenes vistos']];

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function pct(x) { return x == null ? '' : pf.format(x); }
  function cmpVal(a, b) {
    var ea = a === '' || a == null, eb = b === '' || b == null;
    if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
    return typeof a === 'number' && typeof b === 'number' ? a - b : coll.compare(String(a), String(b));
  }
  function num(k, l, w, tip) { return { k: k, l: l, w: w || 110, t: 'num', nofilter: true, tip: tip, s: function (r) { return r.v[F[k]]; }, d: function (r) { return nf.format(r.v[F[k]]); }, x: function (r) { return r.v[F[k]]; } }; }
  function rate(k, l, tip) { return { k: 'p' + k, l: l, w: 120, t: 'num', nofilter: true, tip: tip, s: function (r) { return r.t[k]; }, d: function (r) { return pct(r.t[k]); }, x: function (r) { return r.t[k] == null ? null : Math.round(r.t[k] * 10000) / 10000; } }; }
  function txt(k, l, w, tip, m) { return { k: k, l: l, w: w, m: m, tip: tip }; }
  var COLS = [
    txt('servicio', 'Servicio', 140), txt('origen', 'Origen', 210), txt('destino', 'Destino', 210),
    txt('familia', 'Familia', 190), txt('corredores', 'Corredor', 170, 'Eje de la red de Adif por el que circula la ruta (puede ser más de uno).', 1),
    txt('regimen', 'Régimen', 250, 'Servicio público por contrato con el Estado o una comunidad (OSP) o comercial.'), txt('ambito', 'Ámbito', 150),
    txt('provincias', 'Provincias', 230, 'Provincias de todas las estaciones de la ruta.', 1), txt('comunidades', 'Comunidades', 230, null, 1),
    { k: 'dias', l: 'Días válidos', w: 110, t: 'num', nofilter: true, s: function (r) { return r.dias; }, d: function (r) { return nf.format(r.dias); }, x: function (r) { return r.dias; } },
    num('prog', 'Programados', 120, 'Trenes de la ruta en el horario oficial (GTFS) los días válidos.'),
    num('vistos', 'Vistos', 100, 'Trenes que aparecen en circulación en el tiempo real.'),
    rate('visto', '% visto', 'Vistos / programados. El feed solo informa de una parte de los trenes: lo no visto NO es una cancelación.'),
    num('canc', 'Cancelados', 110, 'Marcados como cancelados y nunca vistos en circulación después de su salida.'),
    rate('canc', '% cancelados', 'Cancelados / (vistos + cancelados): sobre los trenes con dato.'),
    num('contra', 'Contradictorios', 130, 'Marcados como cancelados y vistos circulando: cuentan como vistos.'),
    num('ret5', 'Retraso ≥ 5', 110, 'Vistos cuyo último retraso informado es de 5 minutos o más.'), rate('ret5', '% ≥ 5 min', 'Sobre los vistos.'),
    num('ret15', 'Retraso ≥ 15', 120), rate('ret15', '% ≥ 15 min', 'Sobre los vistos.'),
    num('sup', 'Fuera por corte', 130, 'Trenes que cruzan un corte vigente de la red: no cuentan como programados.'),
    num('doc', 'Corte documentado', 150, 'Programados que cruzan un corte documentado sin efecto en la oferta.'),
    txt('id', 'ID de ruta', 230)
  ].map(function (c) {
    if (!c.t) { c.v = function (r) { return r[c.k]; }; c.d = function (r) { return c.m ? r[c.k].join(', ') : r[c.k] || ''; }; c.s = c.d; }
    return c;
  });
  function colOf(k) { for (var i = 0; i < COLS.length; i++) if (COLS[i].k === k) return COLS[i]; return null; }
  function keysOf(c, r) { var v = c.v(r); if (Array.isArray(v)) return v.length ? v : [EMPTY]; return v === '' || v == null ? [EMPTY] : [String(v)]; }

  function mount(view, opts) {
    var I = opts.data, root = opts.root, seg = I.seguimiento || {}, R = I.rutas;
    R.forEach(function (r, i) { r._i = i; r._s = norm([r.servicio, r.origen, r.destino, r.familia, r.regimen, r.ambito, r.corredores.join(' '), r.provincias.join(' '), r.comunidades.join(' '), r.id].join(' ')); });
    var list = [], pop = null, popCol = null, popBtn = null, alive = true, keepSet = null;
    var df = function (d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; };
    var empty = !seg.validos;

    view.innerHTML =
      '<div class="xs xa xr">' +
      '<div class="modehead"><div class="eyebrow">Retrasos</div><h1 class="th-title">Cancelaciones y retrasos de AV, LD y MD</h1>' +
      '<p class="th-sub">Los trenes de Alta Velocidad, Larga y Media Distancia de Renfe, ruta a ruta: cuántos estaban programados, cuántos se vieron circular en el tiempo real, cuántos se cancelaron y cuántos llegaron con retraso. Cuéntalos por día, semana, mes o año.</p>' +
      '<p class="xa-scope"><b>Cómo leerlo:</b> el feed de Renfe solo informa de una parte de los trenes (no salen iryo ni OUIGO, y Renfe omite muchos de sus propios trenes), así que un tren no visto <b>no</b> es un tren cancelado. Los porcentajes de retraso son sobre los trenes vistos y usan el último retraso informado. Solo suman los días con captura válida' + (seg.desde ? '; seguimiento desde el <b>' + esc(df(seg.desde)) + '</b>, datos cerrados hasta el <b>' + esc(df(seg.hasta)) + '</b>' : '') + '.</p></div>' +
      (empty ?
        '<section class="xa-per xr-empty" role="status"><h2>Todavía no hay ningún día válido</h2><p>La captura del tiempo real empezó el ' + esc(df(seg.desde) || '—') + ' y ' + nf.format(Object.keys(I.dias || {}).length) + ' día(s) cerrados no llegan al mínimo (≥ 90 % de las capturas cada 5 minutos entre las 04:00 y las 24:00 y ningún hueco de más de 30 minutos; una captura sin trenes cuenta solo si no había ninguno previsto a esa hora). La tabla se llenará sola con el primer día completo.</p></section>' :
        '<section class="xa-per" aria-labelledby="xr-per-t"><div class="xa-per-h"><h2 id="xr-per-t">Puntualidad y cancelaciones</h2>' +
        '<div class="xa-seg" role="group" aria-label="Periodo">' + Object.keys(C.GRAN).map(function (g) { return '<button type="button" data-gran="' + g + '">' + C.GRAN[g] + '</button>'; }).join('') + '</div>' +
        '<div class="xa-seg" role="group" aria-label="Medida">' + METRICS.map(function (m) { return '<button type="button" data-metric="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div></div>' +
        '<p class="xa-note" id="xrnote"></p><div class="xa-kpis" id="xrkpis"></div>' +
        '<div class="xa-chart" id="xrchart" role="group" aria-label="Por periodo. Pulsa una barra para ver ese periodo en la tabla."></div>' +
        '<p class="xa-legend"><span class="xa-key"></span>Todos los días válidos <span class="xa-key part"></span>Con días sin captura válida: cifras de menos días</p></section>' +
        '<h2 class="xa-h2" id="xrh2">Por ruta</h2>' +
        '<div class="xs-bar">' +
        '<label class="search"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg><span class="sr">Buscar en todas las columnas</span><input id="xrq" type="search" placeholder="Buscar ruta, estación, provincia…" autocomplete="off"></label>' +
        '<p class="xs-count" id="xrcount" role="status" aria-live="polite"></p>' +
        '<button class="btn" type="button" id="xrall" aria-pressed="false">Todo el seguimiento</button>' +
        '<button class="btn" type="button" id="xrclear">Quitar filtros</button>' +
        '<button class="btn solid" type="button" id="xrxl"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg><span>Descargar Excel</span></button>' +
        '</div>' +
        '<div class="xs-chips" id="xrchips" aria-label="Filtros activos"></div>' +
        '<div class="xs-grid" id="xrgrid" role="region" aria-label="Tabla de rutas" tabindex="0">' +
        '<table class="xt"><caption class="sr">Cancelaciones y retrasos por ruta. Cada cabecera tiene un botón para ordenar y, las de texto, otro para filtrar.</caption><colgroup><col class="xc-rn">' + COLS.map(function (c) { return '<col data-cw="' + c.w + '">'; }).join('') + '</colgroup>' +
        '<thead><tr><th class="rn" scope="col"><span class="sr">Fila</span></th>' + COLS.map(function (c, i) {
          return '<th scope="col" data-k="' + c.k + '" class="' + (c.t === 'num' ? 'is-num ' : '') + (i < 2 ? 'fz fz' + i : '') + '"' + (c.tip ? ' title="' + esc(c.tip) + '"' : '') + '><div class="xh">' +
            '<button type="button" class="xh-s" data-sort="' + c.k + '"><span>' + esc(c.l) + '</span><svg class="xh-ar" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2.5 9 6.5H3z"/><path d="M6 9.5 3 5.5h6z" class="dn"/></svg></button>' +
            (c.nofilter ? '' : '<button type="button" class="xh-f" data-filter="' + c.k + '" aria-haspopup="dialog" aria-expanded="false" aria-label="Filtrar ' + esc(c.l) + '"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/></svg></button>') +
            '</div></th>';
        }).join('') + '</tr></thead><tbody id="xrbody"></tbody></table>' +
        '<p class="xs-none" id="xrnone" hidden>Ninguna ruta coincide con la búsqueda y los filtros.</p></div>') +
      '<p class="xs-src">Fuente: <a href="' + esc(I.fuente.catalogo) + '" target="_blank" rel="noopener">' + esc(I.fuente.label) + ' ↗</a> · ' + esc(I.fuente.licence) + '. Programados con el GTFS estático de cada día; vistos, cancelados y retrasos con capturas cada 5 minutos (tools/rutas/retrasos.mjs). Servicio, corredor, régimen y territorio: tabla de rutas del visor ferroviario.</p>' +
      '</div>';
    if (empty) return { destroy: function () {} };

    var $ = function (s) { return view.querySelector(s); };
    var grid = $('#xrgrid'), body = $('#xrbody'), wrap = $('.xs'), q = $('#xrq');
    Array.prototype.forEach.call(view.querySelectorAll('col[data-cw]'), function (c) { c.style.width = c.getAttribute('data-cw') + 'px'; });
    view.querySelector('col.xc-rn').style.width = RN_W + 'px';
    view.querySelector('.xt').style.width = COLS.reduce(function (t, c) { return t + c.w; }, RN_W) + 'px';
    q.value = state.q;

    function pass(r, except) {
      if (state.q) { var ws = norm(state.q).trim().split(/\s+/); for (var i = 0; i < ws.length; i++) if (r._s.indexOf(ws[i]) < 0) return false; }
      for (var k in state.f) {
        if (k === except) continue;
        var ks = keysOf(colOf(k), r), ok = false;
        for (var j = 0; j < ks.length; j++) if (state.f[k].indexOf(ks[j]) > -1) { ok = true; break; }
        if (!ok) return false;
      }
      return true;
    }
    var MAXP = { dia: 31, semana: 26, mes: 24, anio: 50 };
    function series() { return C.resumen(I, state.gran, keepSet ? function (i) { return keepSet[i]; } : null, MAXP[state.gran]); }
    function selected(res) { var s = null; res.forEach(function (p) { if (p.k === state.sel) s = p; }); return s || res[res.length - 1]; }
    function nFilters() { return Object.keys(state.f).length + (state.q.trim() ? 1 : 0); }

    function draw() {
      var base = R.filter(function (r) { return pass(r, null); });
      keepSet = nFilters() ? base.reduce(function (o, r) { o[r._i] = true; return o; }, {}) : null;
      var res = series(), sel = selected(res), tot = C.porRuta(I, state.todo ? null : sel);
      list = base.map(function (r) { var t = tot[r._i]; return Object.assign(Object.create(r), { v: t.v, t: t.t, dias: t.dias }); }).filter(function (r) { return r.dias > 0; });
      if (state.sort) { var c = colOf(state.sort.k), d = state.sort.dir; list.sort(function (a, b) { return d * cmpVal(c.s(a), c.s(b)) || coll.compare(a.id, b.id); }); }
      var html = '';
      list.forEach(function (r, i) {
        html += '<tr><th class="rn" scope="row">' + (i + 1) + '</th>';
        COLS.forEach(function (c, j) { var t = c.d(r); html += '<td class="' + (c.t === 'num' ? 'is-num' : c.k === 'id' ? 'is-code' : '') + (j < 2 ? ' fz fz' + j : '') + '"' + (t.length > 22 ? ' title="' + esc(t) + '"' : '') + '>' + esc(t) + '</td>'; });
        html += '</tr>';
      });
      body.innerHTML = html;
      $('#xrnone').hidden = list.length > 0;
      $('#xrh2').textContent = 'Por ruta · ' + (state.todo ? 'todo el seguimiento' : sel.label);
      $('#xrcount').innerHTML = '<b>' + nf.format(list.length) + '</b> rutas con datos' + (nFilters() ? ' (filtradas de ' + nf.format(R.length) + ')' : '');
      $('#xrclear').hidden = !nFilters();
      $('#xrall').setAttribute('aria-pressed', String(state.todo));
      $('#xrxl').disabled = !list.length;
      Array.prototype.forEach.call(view.querySelectorAll('thead th[data-k]'), function (th) {
        var k = th.getAttribute('data-k'), c = colOf(k), s = state.sort && state.sort.k === k ? state.sort.dir : 0, f = !!state.f[k];
        th.classList.toggle('is-f', f); th.classList.toggle('s-asc', s === 1); th.classList.toggle('s-desc', s === -1);
        if (s) th.setAttribute('aria-sort', s === 1 ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort');
        th.querySelector('.xh-s').setAttribute('aria-label', 'Ordenar por ' + c.l + (s === 1 ? ', ahora de menor a mayor' : s === -1 ? ', ahora de mayor a menor' : ''));
        var fb = th.querySelector('.xh-f'); if (fb) fb.setAttribute('aria-label', 'Filtrar ' + c.l + (f ? ' (' + state.f[k].length + ' seleccionados)' : ''));
      });
      chips(); panel(res, sel);
    }
    function panel(res, sel) {
      Array.prototype.forEach.call(view.querySelectorAll('[data-gran]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-gran') === state.gran)); });
      Array.prototype.forEach.call(view.querySelectorAll('[data-metric]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-metric') === state.metric)); });
      $('#xrnote').textContent = (nFilters() ? 'Cuentas con los filtros de la tabla. ' : '') + 'Pulsa una barra para ver ese periodo en la tabla.';
      var v = sel.v, t = sel.t, partial = sel.validos < sel.dias;
      var kp = [['Programados', nf.format(v[F.prog]), 'en el horario oficial'], ['Vistos', nf.format(v[F.vistos]), pct(t.visto) + ' de los programados'],
        ['Cancelados', nf.format(v[F.canc]), t.canc == null ? 'sin trenes con dato' : pct(t.canc) + ' de los trenes con dato'],
        ['Retraso ≥ 5 min', t.ret5 == null ? '—' : pct(t.ret5), nf.format(v[F.ret5]) + ' trenes vistos'], ['Retraso ≥ 15 min', t.ret15 == null ? '—' : pct(t.ret15), nf.format(v[F.ret15]) + ' trenes vistos'],
        ['Cobertura', sel.validos + ' de ' + sel.dias + ' días', partial ? 'solo suman los válidos' : 'todos los días válidos']];
      $('#xrkpis').innerHTML = '<p class="xa-kp-t">' + esc(sel.label) + '</p>' + kp.map(function (k, i) { return '<div class="xa-kp' + (i === 5 && partial ? ' part' : '') + '"><span class="xa-kp-l">' + k[0] + '</span><span class="xa-kp-n">' + k[1] + '</span><span class="xa-kp-s">' + k[2] + '</span></div>'; }).join('');
      var val = function (p) { return state.metric === 'canc' ? p.v[F.canc] : state.metric === 'visto' ? p.v[F.vistos] : p.t[state.metric]; };
      var isPct = state.metric === 'ret5' || state.metric === 'ret15', ml = METRICS.filter(function (m) { return m[0] === state.metric; })[0][1];
      var max = Math.max.apply(null, res.map(function (p) { return val(p) || 0; }).concat([isPct ? 0.0001 : 1]));
      $('#xrchart').innerHTML = '<div class="xa-bars">' + res.map(function (p) {
        var x = val(p), shown = x == null ? '' : isPct ? pct(x) : nf.format(x), part = p.validos < p.dias;
        var label = ml + ' · ' + p.label + ': ' + (x == null ? 'sin datos' : shown) + ' (' + p.validos + ' de ' + p.dias + ' días válidos)';
        return '<button type="button" class="xa-bar' + (part ? ' part' : '') + (p.k === sel.k ? ' on' : '') + '" data-per="' + p.k + '" aria-pressed="' + (p.k === sel.k) + '" title="' + esc(label) + '"><span class="xa-bv">' + esc(shown) + '</span><span class="xa-bb" data-h="' + ((x || 0) / max) + '"></span><span class="xa-bl">' + esc(p.short) + '</span><span class="sr">' + esc(label) + '</span></button>';
      }).join('') + '</div>';
      Array.prototype.forEach.call(view.querySelectorAll('.xa-bb'), function (b) { var h = +b.getAttribute('data-h'); b.style.height = (h ? Math.max(2, h * 100) : 0) + '%'; });
      var bars = $('.xa-bars'); if (bars) bars.scrollLeft = bars.scrollWidth;
    }
    function chips() {
      var html = Object.keys(state.f).map(function (k) {
        var c = colOf(k), vals = state.f[k], t = vals.length <= 3 ? vals.join(', ') : vals.slice(0, 2).join(', ') + ' y ' + (vals.length - 2) + ' más';
        return '<span class="xs-chip"><b>' + esc(c.l) + ':</b> ' + esc(t) + '<button type="button" data-unf="' + k + '" aria-label="Quitar el filtro de ' + esc(c.l) + '">×</button></span>';
      });
      var el = $('#xrchips'); el.innerHTML = html.join(''); el.hidden = !html.length;
    }

    /* autofiltro (mismo comportamiento que «Avisos» y «Estaciones») */
    function closePop(focus) { if (!pop) return; pop.remove(); pop = null; if (popBtn) { popBtn.setAttribute('aria-expanded', 'false'); if (focus) popBtn.focus(); } popCol = null; popBtn = null; }
    function openPop(btn) {
      var k = btn.getAttribute('data-filter'), c = colOf(k);
      if (popCol === k) { closePop(true); return; }
      closePop(false); popCol = k; popBtn = btn; btn.setAttribute('aria-expanded', 'true');
      var counts = {};
      R.forEach(function (r) { if (!pass(r, k)) return; keysOf(c, r).forEach(function (kk) { counts[kk] = (counts[kk] || 0) + 1; }); });
      (state.f[k] || []).forEach(function (v) { if (!(v in counts)) counts[v] = 0; });
      var vals = Object.keys(counts).sort(function (a, b) { if (a === EMPTY || b === EMPTY) return a === b ? 0 : a === EMPTY ? 1 : -1; return coll.compare(a, b); });
      var sel = {}; vals.forEach(function (v) { sel[v] = !state.f[k] || state.f[k].indexOf(v) > -1; });
      pop = document.createElement('div'); pop.className = 'xf'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Filtro de ' + c.l);
      pop.innerHTML = '<div class="xf-h"><span>' + esc(c.l) + '</span><button type="button" class="xf-x" data-close aria-label="Cerrar">×</button></div>' +
        '<div class="xf-sort" role="group" aria-label="Ordenar"><button type="button" data-dir="1">De la A a la Z</button><button type="button" data-dir="-1">De la Z a la A</button></div>' +
        '<label class="search xf-q"><span class="sr">Buscar valores de ' + esc(c.l) + '</span><input type="search" placeholder="Buscar" autocomplete="off"></label>' +
        '<div class="xf-list" role="group" aria-label="Valores de ' + esc(c.l) + '"></div><p class="xf-msg" role="status" aria-live="polite"></p>' +
        (c.m ? '<p class="xf-msg xf-multi">Una ruta puede tener varios valores: pasa el filtro si tiene alguno de los elegidos.</p>' : '') +
        '<div class="xf-foot"><button type="button" class="btn" data-reset>Borrar filtro</button><button type="button" class="btn solid" data-ok>Aplicar</button></div>';
      wrap.appendChild(pop);
      var listEl = pop.querySelector('.xf-list'), qi = pop.querySelector('input'), ok = pop.querySelector('[data-ok]'), msg = pop.querySelector('.xf-msg');
      if (!state.f[k]) pop.querySelector('[data-reset]').disabled = true;
      function matches() { var t = norm(qi.value.trim()); return t ? vals.filter(function (v) { return norm(v).indexOf(t) > -1; }) : vals; }
      function chosen() { return (qi.value.trim() ? matches() : vals).filter(function (v) { return sel[v]; }); }
      function paintList() {
        var m = matches(), all = m.length && m.every(function (v) { return sel[v]; }), some = m.some(function (v) { return sel[v]; });
        listEl.innerHTML = (m.length ? '<label class="xf-all"><input type="checkbox" data-all' + (all ? ' checked' : '') + '><span>' + (qi.value.trim() ? '(Seleccionar todos los resultados)' : '(Seleccionar todo)') + '</span></label>' : '') +
          m.slice(0, 400).map(function (v) { return '<label><input type="checkbox" data-i="' + vals.indexOf(v) + '"' + (sel[v] ? ' checked' : '') + '><span class="xf-v">' + esc(v) + '</span><span class="xf-n">' + nf.format(counts[v]) + '</span></label>'; }).join('');
        var a = listEl.querySelector('[data-all]'); if (a) a.indeterminate = !all && some;
        msg.textContent = m.length ? '' : 'Ningún valor coincide.'; ok.disabled = !chosen().length;
      }
      listEl.addEventListener('change', function (e) { var t = e.target; if (t.hasAttribute('data-all')) matches().forEach(function (v) { sel[v] = t.checked; }); else sel[vals[+t.getAttribute('data-i')]] = t.checked; paintList(); });
      qi.addEventListener('input', function () { if (qi.value.trim()) matches().forEach(function (v) { sel[v] = true; }); paintList(); });
      qi.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !ok.disabled) { e.preventDefault(); ok.click(); } });
      pop.addEventListener('click', function (e) {
        var t = e.target.closest('button'); if (!t) return;
        if (t.hasAttribute('data-close')) { closePop(true); return; }
        if (t.hasAttribute('data-dir')) { state.sort = { k: k, dir: +t.getAttribute('data-dir') }; closePop(true); draw(); return; }
        if (t.hasAttribute('data-reset')) { delete state.f[k]; closePop(true); draw(); return; }
        if (t.hasAttribute('data-ok')) { var ch = chosen(); if (ch.length === vals.length && !qi.value.trim()) delete state.f[k]; else state.f[k] = ch; closePop(true); draw(); }
      });
      pop.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.stopPropagation(); closePop(true); return; }
        if (e.key === 'Tab') { var f = Array.prototype.filter.call(pop.querySelectorAll('button,input'), function (x) { return !x.disabled; }), a = root.activeElement; if (e.shiftKey && a === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
      });
      paintList(); place(); qi.focus();
    }
    function place() {
      if (!pop || !popBtn) return;
      if (window.matchMedia('(max-width:640px)').matches) { pop.classList.add('sheet'); pop.style.left = ''; pop.style.top = ''; return; }
      pop.classList.remove('sheet');
      var wr = wrap.getBoundingClientRect(), br = popBtn.getBoundingClientRect(), pw = pop.offsetWidth;
      pop.style.left = Math.max(0, Math.min(Math.max(br.right - pw, wr.left), wr.right - pw) - wr.left) + 'px';
      pop.style.top = (br.bottom - wr.top + 6) + 'px';
    }

    view.addEventListener('click', function (e) {
      var g = e.target.closest('[data-gran]'), m = e.target.closest('[data-metric]'), b = e.target.closest('[data-per]');
      if (g) { state.gran = g.getAttribute('data-gran'); state.sel = null; draw(); return; }
      if (m) { state.metric = m.getAttribute('data-metric'); draw(); return; }
      if (b) { state.sel = b.getAttribute('data-per'); state.todo = false; draw(); var nb = view.querySelector('[data-per="' + state.sel + '"]'); if (nb) nb.focus(); }
    });
    q.addEventListener('input', function () { state.q = q.value; draw(); });
    $('#xrall').addEventListener('click', function () { state.todo = !state.todo; draw(); });
    $('#xrclear').addEventListener('click', function () { state.q = ''; state.f = {}; q.value = ''; draw(); q.focus(); });
    $('#xrchips').addEventListener('click', function (e) { var x = e.target.closest('[data-unf]'); if (!x) return; delete state.f[x.getAttribute('data-unf')]; draw(); q.focus(); });
    $('#xrxl').addEventListener('click', function () { exportXlsx(); });
    view.querySelector('thead').addEventListener('click', function (e) {
      var s = e.target.closest('[data-sort]'), f = e.target.closest('[data-filter]');
      if (f) { openPop(f); return; }
      if (s) { var k = s.getAttribute('data-sort'), cur = state.sort && state.sort.k === k ? state.sort.dir : 0; state.sort = cur === 0 ? { k: k, dir: 1 } : cur === 1 ? { k: k, dir: -1 } : null; draw(); }
    });
    function outside(e) { if (!pop) return; var p = e.composedPath ? e.composedPath() : []; if (p.indexOf(pop) > -1 || p.indexOf(popBtn) > -1) return; closePop(false); }
    function onKey(e) { if (e.key === 'Escape' && pop) closePop(true); }
    function onScroll() { if (!pop || pop.classList.contains('sheet')) return; var g = grid.getBoundingClientRect(), b = popBtn.getBoundingClientRect(); if (b.right < g.left + 52 || b.left > g.right) closePop(false); else place(); }
    document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', onKey);
    grid.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', place);

    function exportXlsx() {
      if (!list.length || !window.MEAvisos || !window.MEEstaciones) return;
      var XC = COLS.map(function (c) { return c.x ? { l: c.l, w: c.w, num: c.x } : c; }), res = series(), sel = selected(res);
      var lines = [['Fuente', I.fuente.label], ['Feed', I.fuente.url], ['Licencia', I.fuente.licence],
        ['Periodo', state.todo ? 'Todo el seguimiento (' + seg.desde + ' – ' + seg.hasta + ')' : sel.label], ['Días válidos', state.todo ? String(seg.validos) : sel.validos + ' de ' + sel.dias],
        ['Definiciones', '% visto = vistos / programados (no visto ≠ cancelado); % cancelados = cancelados / (vistos + cancelados); % retraso = sobre los vistos, último retraso informado'],
        ['Elaboración propia', 'tools/rutas/retrasos.mjs (borjamora.es)'], ['Descargado el', new Date().toLocaleString('es-ES')],
        ['Filas exportadas', list.length + ' rutas'], ['Filtros aplicados', window.MEAvisos._filtros(COLS, state)]];
      var blob = window.MEEstaciones._zip(window.MEAvisos._book('Retrasos', XC, list, lines));
      var url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = 'retrasos-renfe-' + (state.todo ? 'todo' : sel.k) + '.xlsx'; a.hidden = true; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }

    draw();
    return { destroy: function () { if (!alive) return; alive = false; closePop(false); document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', onKey); window.removeEventListener('resize', place); } };
  }
  return { mount: mount };
})();
