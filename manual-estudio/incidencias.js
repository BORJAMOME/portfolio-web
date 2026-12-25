/* ═══════════════════════════════════════════════
   manual-estudio/incidencias.js: página «Incidencias» del Manual de ferrocarriles (#/estudio/incidencias)
   ─────────────────────────────────────────────────
   Solo Alta Velocidad, Larga y Media Distancia de Renfe. De arriba abajo:
   · en directo: KPI y mapa con la captura del tiempo real (Supabase, cada 5 min) cruzada con el horario (incidencias-vivo.js,
     incidencias-mapa.js). Se refresca sola mientras la página está a la vista;
   · histórico: días cerrados de visor-ferroviario/capas/retrasos/indice.json (retrasos-calc.js), por día, semana, mes o año;
   · detalle: una fila por ruta con lo que pasa ahora, cuánto falla y si falla más que su servicio. El mismo periodo y
     territorio que el histórico. Cada fila se abre con su ficha, que es también el panel del mapa;
     entre los dos, «Dónde se concentran» (incidencias-zonas.js): provincias y rutas con más casos.
   «Afectado» = tren cancelado o visto con 15 minutos de retraso o más, sobre los trenes con dato (vistos + cancelados).
   · window.MEIncidencias.mount(view, {root, trenes, mapa, api, maplibre, retry}) → {destroy}. root = ShadowRoot del manual; trenes y
     mapa = los índices (null si no cargan); api(ruta) = lectura de Supabase; maplibre() = promesa que carga la biblioteca.
   · CSP estricta: sin estilos en línea; anchos por CSSOM o atributos SVG. Excel con el zip de window.MEEstaciones._zip.
   ═══════════════════════════════════════════════ */
window.MEIncidencias = (function () {
  'use strict';
  var CA = window.MEAvisosCalc, CR = window.MERetrasosCalc, L = window.MEIncidenciasVivo, F = CR.F, IZ = window.MEIncidenciasZonas;
  var MAXP = { dia: 31, semana: 26, mes: 24, anio: 50 }, POR = { dia: 'por día', semana: 'por semana', mes: 'por mes', anio: 'por año' };
  var MIN_N = 10, PAG = 25, CADA = 60e3, VIEJO = 20 * 60e3;   // trenes mínimos para comparar una ruta; filas por página; consulta; captura atrasada
  var nf = new Intl.NumberFormat('es-ES'), pf = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1 }), pf0 = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 0 });
  var coll = new Intl.Collator('es', { sensitivity: 'base', numeric: true }), hora = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' });
  var CAPAS = [['grave', 'Retraso de 1 h o más'], ['medio', 'Retraso de 30 a 59 min'], ['leve', 'Retraso de 15 a 29 min'], ['canc', 'Cancelado hoy'], ['bus', 'Sin trenes: servicio en autobús']];
  var GRAVEDAD = { grave: 5, canc: 4, medio: 3, leve: 2, bus: 1 };
  // Se conserva mientras dure la sesión de la página.
  var state = { gran: 'dia', sel: null, terr: '', vista: 'todas', q: '', sort: { k: 'afect', dir: -1 }, metric: 'afect', n: PAG, abierta: null, fija: null, capas: { grave: true, medio: true, leve: true, canc: true, bus: true }, quieto: false, zona: 'total', modo: 'n' };

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function pct(x) { return x == null ? '—' : pf.format(x); }
  function fdia(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : ''; }
  function dcorto(d) { return CA.periodos('dia', d, d)[0].short; }
  function plural(n, uno, varios) { return nf.format(n) + ' ' + (n === 1 ? uno : varios); }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function dur(m) { return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : ''); }
  // Nombres de estación como se dicen: sin apellidos y con las preposiciones en minúscula.
  function corto(n) {
    return String(n).replace(/-?\s*Puerta de Atocha.*$/i, '-Atocha').replace(/-?\s*Atocha Cercan[ií]as/i, '-Atocha').replace(/-Clara Campoamor|-Julio Anguita|-Fernando Zóbel|-Miguel Hern[aá]ndez|-Almudena Grandes/gi, '').replace(/ (De|Del|La|Las|El|Los|Y|I)(?= )/g, function (m) { return m.toLowerCase(); });
  }
  function hace(d) { var n = Math.round((Date.now() - Date.parse(d + 'T00:00Z')) / 864e5); return n > 60 ? Math.round(n / 30.4) + ' meses' : n + ' días'; }

  var ICON = {
    lupa: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
    baja: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
    flecha: '<svg class="it-ar" width="10" height="10" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 9.5 2 4h8z"/></svg>',
    abre: '<svg class="it-ab" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 2 4 4-4 4"/></svg>'
  };
  function marca(k) { return '<span class="im-k k-' + k + '" aria-hidden="true"></span>'; }

  /* ══ montaje ═══════════════════════════════ */
  function mount(view, opts) {
    var root = opts.root, IR = opts.trenes, M = opts.mapa, alive = true, seg = IR && IR.seguimiento || {}, hayR = !!(IR && seg.validos);
    var vivo = null, errVivo = !M, mapa = null, reloj = null, ultimaPedida = 0;

    /* ── rutas: las del histórico y las del horario actual, unidas por su id ── */
    var rutas = [], porId = {}, porMapa = {};
    if (IR) IR.rutas.forEach(function (r, i) { var x = Object.assign({}, r, { i: i, m: -1, bus: [] }); rutas.push(x); porId[r.id] = x; });
    if (M) M.rutas.forEach(function (r, m) {
      var x = porId[r.id];
      if (!x) { x = porId[r.id] = { id: r.id, i: -1, bus: [], servicio: r.id.split('|')[1], familia: '', regimen: '', ambito: '', corredores: [], provincias: [], comunidades: [], origen: M.estaciones[r.o][0], destino: M.estaciones[r.d][0] }; rutas.push(x); }
      x.m = m; porMapa[m] = x;
    });
    if (M) M.autobus.forEach(function (b, i) { b.rutas.forEach(function (m) { porMapa[m].bus.push(i); }); });
    rutas.forEach(function (r) { r.nombre = corto(r.origen) + ' → ' + corto(r.destino); r._s = norm([r.nombre, r.origen, r.destino, r.servicio, r.familia, r.regimen].concat(r.corredores, r.provincias, r.comunidades).join(' ')); });
    var dias = hayR ? Object.keys(IR.series).sort() : [];
    // Serie diaria por ruta: [afectados, con dato] de cada día válido.
    var serie = rutas.map(function () { return {}; });
    dias.forEach(function (d) { IR.series[d].forEach(function (f) { serie[f[0]][d] = [f[1 + F.ret15] + f[1 + F.canc], f[1 + F.vistos] + f[1 + F.canc]]; }); });

    // Solo los periodos con algún día de captura completa: un hueco no es un cero y no se puede elegir.
    function periods() { return CR.resumen(IR, state.gran).filter(function (p) { return p.validos; }); }
    function enTerr(r) { var i = state.terr.indexOf('|'); return i < 0 || r[state.terr.slice(0, i)].indexOf(state.terr.slice(i + 1)) > -1; }
    function afect(v) { return v[F.ret15] + v[F.canc]; }
    function base(v) { return v[F.vistos] + v[F.canc]; }

    /* ── HTML fijo ── */
    var terr = { comunidades: {}, provincias: {} };
    rutas.forEach(function (r) { each(['comunidades', 'provincias'], function (k) { r[k].forEach(function (v) { if (k === 'comunidades' || v !== 'Fuera de España') terr[k][v] = 1; }); }); });
    function options(k, l) { return '<optgroup label="' + l + '">' + Object.keys(terr[k]).sort(coll.compare).map(function (v) { return '<option value="' + esc(k + '|' + v) + '">' + esc(v) + '</option>'; }).join('') + '</optgroup>'; }
    var COLS = [
      { k: 'nombre', l: 'Ruta' },
      { k: 'ahora', l: 'Ahora', tip: 'Lo que dice el tiempo real de Renfe en la última captura.' },
      { k: 'afect', l: 'Trenes afectados', tip: 'Cancelados o con 15 minutos de retraso o más, sobre los trenes con dato. Ordena por número de trenes.' },
      { k: 'vs', l: 'Frente a su servicio', tip: 'Diferencia con la media de todas las rutas del mismo servicio (AVE, Intercity, Regional…). Hacen falta ' + MIN_N + ' trenes con dato.' },
      { k: 'canc', l: 'Cancelados', num: 1 },
      { k: 'dia', l: 'Día a día', nosort: 1, tip: 'Porcentaje de trenes afectados en cada día con datos.' },
      { k: 'peor', l: 'Peor día' }
    ];
    var VISTAS = [['todas', 'Todas'], ['ahora', 'Con incidencia ahora'], ['canc', 'Con cancelaciones'], ['bus', 'En autobús']];
    view.innerHTML =
      '<div class="xs in">' +
      '<div class="modehead in-head"><div><h1 class="th-title">Incidencias</h1><p class="in-sub">Alta Velocidad, Larga y Media Distancia de Renfe</p></div>' +
      '<p class="in-vivo" id="invivo" role="status"></p></div>' +
      '<section aria-label="Ahora mismo"><dl class="in-now" id="innow"></dl></section>' +
      '<section class="in-sec" aria-labelledby="inmapa-t"><h2 id="inmapa-t">Dónde está pasando</h2>' +
      '<div class="im-stage" id="inmapa"><fieldset class="im-ley cr"><legend class="sr">Qué incidencias ver en el mapa</legend><div class="im-tipos">' +
      CAPAS.map(function (c) { return '<label><input type="checkbox" data-capa="' + c[0] + '"' + (state.capas[c[0]] ? ' checked' : '') + '><span class="im-c">' + marca(c[0]) + '<b data-n="' + c[0] + '">—</b><span class="im-l">' + c[1] + '</span></span></label>'; }).join('') +
      '</div><div class="im-acc"><button type="button" data-latido aria-pressed="false">Parar parpadeo</button><button type="button" data-casa>Ver toda España</button></div></fieldset>' +
      '<p class="im-msg" id="inmsg" role="status">Cargando el mapa…</p></div>' +
      '<p class="in-note">Pulsa una ruta o un punto para ver su historial. La posición del tren es una estimación a partir del horario y del retraso. Mapa: Renfe Operadora, INE y relieve de España derivado de MDT IGN · CC BY 4.0 scne.es.</p></section>' +
      '<section class="in-sec" id="in-rt" aria-labelledby="inhis-t"><h2 id="inhis-t">Histórico</h2>' + (hayR ?
        '<div class="in-ctl" role="group" aria-label="Periodo y territorio del histórico y del detalle"><div class="in-per"><p class="in-per-l" id="inper" role="status" aria-live="polite"></p><p class="in-note in-cob"></p></div>' +
        '<div class="in-seg" role="group" aria-label="Agrupar por">' + Object.keys(CA.GRAN).map(function (g) { return '<button type="button" data-gran="' + g + '">' + CA.GRAN[g] + '</button>'; }).join('') + '</div>' +
        '<label class="in-sel"><span>Periodo</span><select id="inpersel"></select></label>' +
        '<label class="in-sel"><span>Territorio</span><select id="interr"><option value="">Toda España</option>' + options('comunidades', 'Comunidades') + options('provincias', 'Provincias') + '</select></label></div>' +
        '<div class="in-blk-g"><div class="in-kpis" role="group" aria-label="Medida del gráfico"></div><div class="in-chart"><h3 id="in-rt-c"></h3><div class="in-bars" role="radiogroup" aria-labelledby="in-rt-c"></div><p class="in-note in-salto"></p></div></div><div class="iz" id="inzonas" role="group" aria-labelledby="iniz-t"></div>' :
        IR ? '<div class="in-empty" role="status"><p><b>Todavía no hay ningún día válido.</b> El histórico se llenará solo con el primer día de captura completa.</p></div>' :
          '<div class="in-empty" role="status"><p>No se ha podido cargar el histórico.</p><button class="btn" type="button" data-retry>Reintentar</button></div>') + '</section>' +
      '<section class="in-sec in-det" id="indet" aria-labelledby="indet-t"><h2 id="indet-t">Detalle por ruta</h2><p class="in-idea" id="inidea"></p>' +
      '<div class="in-seg in-vistas" role="group" aria-label="Qué rutas ver">' + VISTAS.map(function (v) { return '<button type="button" data-vista="' + v[0] + '">' + v[1] + ' <span class="in-n"></span></button>'; }).join('') + '</div>' +
      '<div class="xs-bar"><label class="search">' + ICON.lupa + '<span class="sr">Buscar ruta</span><input class="in-q" type="search" placeholder="Buscar estación, servicio, corredor…" autocomplete="off"></label><p class="xs-count" role="status" aria-live="polite"></p>' +
      '<button class="btn solid in-xl" type="button">' + ICON.baja + '<span>Descargar Excel</span></button></div>' +
      '<table class="it"><caption class="sr">Rutas y sus incidencias. Las cabeceras ordenan la tabla y cada ruta se abre con su ficha.</caption><thead><tr>' + COLS.map(function (c) {
        return '<th scope="col" class="c-' + c.k + '" data-k="' + c.k + '"' + (c.tip ? ' title="' + esc(c.tip) + '"' : '') + '>' + (c.nosort ? '<span>' + c.l + '</span>' : '<button type="button" data-sort="' + c.k + '">' + c.l + ICON.flecha + '</button>') + '</th>';
      }).join('') + '</tr></thead><tbody></tbody></table><p class="it-none" hidden></p><button type="button" class="btn it-mas" data-mas></button></section></div>';

    var $ = function (s) { return view.querySelector(s); }, wrap = $('.xs'), tbody = $('.it tbody'), q = $('.in-q'), stage = $('#inmapa');
    q.value = state.q; if ($('#interr')) { $('#interr').value = state.terr; if ($('#interr').value !== state.terr) state.terr = $('#interr').value = ''; }
    wrap.classList.toggle('im-quieto', state.quieto);

    /* ══ en directo ══ */
    function deRuta(m) { return vivo && m >= 0 ? vivo.trenes.filter(function (t) { return t.ruta === m; }) : []; }
    function donde(t) { var A = corto(M.estaciones[t.pos.a][0]), B = corto(M.estaciones[t.pos.b][0]); return A === B ? 'en ' + A : 'entre ' + A + ' y ' + B; }
    function drawNow() {
      var k = vivo && L.kpis(vivo), v = $('#invivo'), viejo = vivo && Date.now() - vivo.ultima > VIEJO, nada = function (x) { return k ? x : '—'; };
      v.className = 'in-vivo' + (errVivo ? ' mal' : viejo ? ' viejo' : vivo ? ' ok' : '');
      v.innerHTML = errVivo ? 'No se ha podido leer el directo. <button type="button" class="in-link" data-vivo>Reintentar</button>' : !vivo ? 'Consultando el directo…' :
        '<i aria-hidden="true"></i>' + (viejo ? 'Sin datos nuevos desde las ' : 'En directo · datos de las ') + hora.format(vivo.ultima);
      var peor = k && k.peor, bus = M ? M.autobus.length : null;
      $('#innow').innerHTML = [
        ['Circulan ahora', nada(k && nf.format(k.circulan)), 'trenes con dato de Renfe'],
        ['Con 15 min o más', nada(k && nf.format(k.tarde)), nada(k && (k.circulan ? pf0.format(k.tarde / k.circulan) + ' de los que circulan' : 'ningún tren circulando')), ''],
        ['Con 1 hora o más', nada(k && nf.format(k.grave)), nada(k && (k.grave ? 'de esos ' + nf.format(k.tarde) : 'ninguno ahora mismo')), k && k.grave ? 'grave' : ''],
        ['Mayor retraso', nada(k && (peor ? '+' + dur(peor.ret) : '0 min')), peor ? '<button type="button" class="in-link" data-mapa="' + peor.ruta + '">' + esc(porMapa[peor.ruta].nombre) + '</button>' : nada(k && 'nadie llega a 15 min')],
        ['Cancelados hoy', nada(k && nf.format(k.cancelados)), 'desde las 4:00', k && k.cancelados ? 'canc' : ''],
        ['Tramos en autobús', bus == null ? '—' : nf.format(bus), 'sin trenes por obras o daños', bus ? 'bus' : '']
      ].map(function (x) { return '<div><dt>' + (x[3] ? marca(x[3]) : '') + x[0] + '</dt><dd><b>' + x[1] + '</b><span>' + x[2] + '</span></dd></div>'; }).join('');
      each(view.querySelectorAll('[data-n]'), function (b) { var t = b.getAttribute('data-n'); b.textContent = t === 'bus' ? (bus == null ? '—' : bus) : vivo ? nf.format(vivo.trenes.filter(function (x) { return x.k === t; }).length) : '—'; });
    }
    function drawMapa() { if (mapa) mapa.pintar(vivo ? vivo.trenes.filter(function (t) { return t.k; }) : [], state.capas); }
    function leer() {
      if (!M || !opts.api) return Promise.resolve();
      return opts.api('/rest/v1/rt_capturas?feed=eq.ld&ok=is.true&select=ts,dia&order=ts.desc&limit=1').then(function (c) {
        if (!c || !c.length) throw new Error('sin capturas');
        var ts = Date.parse(c[0].ts);
        if (vivo && vivo.ultima === ts) { errVivo = false; return null; }
        var dia = c[0].dia, filas = [];
        var pag = function (d) {   // PostgREST da como mucho 1.000 filas por petición
          return opts.api('/rest/v1/rt_obs?feed=eq.ld&dia=eq.' + dia + '&select=viaje,sched,canc,ult_sched,ult_retraso&order=viaje&limit=1000&offset=' + d).then(function (a) { filas = filas.concat(a); return a.length === 1000 ? pag(d + 1000) : filas; });
        };
        return pag(0).then(function (f) {
          var V = L.estado(M, dia, f, ts);
          if (!V) throw new Error('horario caducado');
          V.trenes.forEach(function (t) { t.k = L.tipo(t); });
          vivo = V; errVivo = false;
          return true;
        });
      }).then(function (nuevo) { if (!alive) return; drawNow(); if (nuevo) { drawMapa(); drawTabla(); } }, function (e) { if (!alive) return; if (window.console) console.warn('Incidencias · directo:', e.message); errVivo = !vivo; drawNow(); });
    }
    function latir() { if (!alive) return; reloj = setTimeout(function () { (document.hidden ? Promise.resolve() : leer()).then(latir); }, CADA); }
    function alVolver() { if (!document.hidden && Date.now() - ultimaPedida > CADA) { ultimaPedida = Date.now(); leer(); } }

    /* ══ ficha de una ruta: panel del mapa y fila abierta ══ */
    function barras(s, ancho, alto, txt) {   // % de trenes afectados por día; un punto en la base si ese día no hubo datos
      var ds = dias.slice(-14), n = ds.length, w = Math.min(24, ancho / Math.max(n, 1)), h = alto - (txt ? 30 : 2), out = '', tope = txt ? 14 : 1;
      ds.forEach(function (d, i) {
        var x = s[d], cx = i * w, p = x && x[1] ? x[0] / x[1] : null, bh = p ? Math.max(2, p * h) : 0;
        out += '<g' + (txt ? ' data-pd="' + dcorto(d) + '|' + (p == null ? 'Sin datos' : x[0] + ' de ' + x[1] + ' trenes afectados|' + pct(p)) + '"' : '') + '>' + (txt ? '<rect class="hit" x="' + cx.toFixed(1) + '" y="0" width="' + w.toFixed(1) + '" height="' + alto + '"/>' : '') +
          (p ? '<rect class="b" x="' + (cx + 1).toFixed(1) + '" y="' + (tope + h - bh).toFixed(1) + '" width="' + (w - 2).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="1.5"/>' : p === 0 ? '<rect class="z" x="' + (cx + 1).toFixed(1) + '" y="' + (tope + h - 1) + '" width="' + (w - 2).toFixed(1) + '" height="1.5"/>' : '<circle class="z" cx="' + (cx + w / 2).toFixed(1) + '" cy="' + (tope + h - 1) + '" r="1"/>') +
          (txt ? (p != null && w >= 20 ? '<text x="' + (cx + w / 2).toFixed(1) + '" y="' + (tope + h - bh - 3).toFixed(1) + '">' + x[0] + '</text>' : '') + (w >= 20 ? '<text x="' + (cx + w / 2).toFixed(1) + '" y="' + (alto - 3) + '">' + (+d.slice(8)) + '</text>' : '') : '') + '</g>';
      });
      return '<svg class="it-sp" width="' + Math.ceil(n * w) + '" height="' + alto + '" viewBox="0 0 ' + Math.ceil(n * w) + ' ' + alto + '" ' + (txt ? 'role="img" aria-label="' + esc(txt) + '"' : 'aria-hidden="true"') + '>' + out + '</svg>';
    }
    var TODO = hayR ? CR.porRuta(IR, null) : [], MEDIA_T = medias(TODO);
    function medias(tot) {
      var m = {};
      rutas.forEach(function (r) { if (r.i < 0 || !tot[r.i]) return; var x = m[r.servicio] || (m[r.servicio] = [0, 0]); x[0] += afect(tot[r.i].v); x[1] += base(tot[r.i].v); });
      Object.keys(m).forEach(function (k) { m[k] = m[k][1] ? m[k][0] / m[k][1] : null; });
      return m;
    }
    function peorDia(s, p) { var m = null; Object.keys(s).forEach(function (d) { if (p && (d < p.f || d >= p.next)) return; var x = s[d]; if (x[0] && (!m || x[0] > m.a || x[0] === m.a && x[0] / x[1] > m.a / m.n)) m = { d: d, a: x[0], n: x[1] }; }); return m; }
    function puntos(d) { var n = Math.round(Math.abs(d) * 100); return n ? nf.format(n) + (n === 1 ? ' punto ' : ' puntos ') + (d > 0 ? 'más' : 'menos') : 'lo mismo'; }
    function tren(t) {
      return '<li>' + marca(t.k || 'ok') + '<div><b>Tren ' + esc(t.num) + '</b> · ' + (t.estado === 'cancelado' ? 'salida prevista a las ' + hora.format(t.salida) + '<span>Cancelado</span>' :
        'salida prevista a las ' + hora.format(t.salida) + '<span>' + (t.ret > 0 ? '+' + dur(t.ret) : 'en hora') + (t.estado === 'circula' ? ', ' + esc(donde(t)) : ' al dejar de informar') + '</span>') + '</div></li>';
    }
    function ficha(r, enTabla) {
      var R = M && r.m >= 0 ? M.rutas[r.m] : null, s = r.i >= 0 ? serie[r.i] : {}, T = r.i >= 0 && TODO[r.i], ts = deRuta(r.m).sort(function (a, b) { return (GRAVEDAD[b.k] || 0) - (GRAVEDAD[a.k] || 0) || (b.ret || 0) - (a.ret || 0) || b.salida - a.salida; });
      var malos = ts.filter(function (t) { return t.k; }), bien = ts.filter(function (t) { return t.estado === 'circula' && !t.k; }).length, h = '';
      if (!enTabla) h += '<h3 class="if-t">' + esc(r.nombre) + '</h3>';
      h += '<p class="if-s">' + [enTabla ? '' : esc(r.servicio), esc(r.regimen), R && R.sem ? plural(R.sem, 'tren a la semana', 'trenes a la semana') : '', R && R.km ? nf.format(R.km) + ' km' : '', R && R.dur ? dur(R.dur) : ''].filter(Boolean).join(' · ') + '</p>';
      h += '<div class="if-g"><div><h4>Ahora</h4>';
      if (r.bus.length) h += r.bus.map(function (i) { return '<p class="if-bus">' + marca('bus') + 'Sin trenes entre ' + esc(M.autobus[i].nombre.replace(/ – /g, ' y ')) + ': se viaja en autobús.</p>'; }).join('');
      h += malos.length ? '<ul class="if-tr">' + malos.slice(0, 5).map(tren).join('') + '</ul>' + (malos.length > 5 ? '<p class="in-note">Y ' + plural(malos.length - 5, 'tren más', 'trenes más') + '.</p>' : '') : r.bus.length ? '' : '<p>' + (!vivo ? 'Sin conexión con el directo.' : 'Ninguna incidencia' + (bien ? ' en ' + plural(bien, 'tren que circula', 'trenes que circulan') : ': no circula ningún tren con dato') + '.') + '</p>';
      h += '</div><div><h4>Historial</h4>';
      if (T && T.dias) {
        var a = afect(T.v), b = base(T.v), med = MEDIA_T[r.servicio], pd = peorDia(s);
        if (!b) h += '<p>Renfe no ha informado de ninguno de sus ' + nf.format(T.v[F.prog]) + ' trenes programados en ' + plural(T.dias, 'día', 'días') + '.</p>';
        else {
          h += '<p><b>' + nf.format(a) + ' de ' + nf.format(b) + ' trenes afectados</b> (' + pct(a / b) + ') en ' + plural(T.dias, 'día con datos', 'días con datos') + ': ' + nf.format(T.v[F.ret15]) + ' con 15 min o más y ' + plural(T.v[F.canc], 'cancelado', 'cancelados') + '.</p>' +
            barras(s, 336, 72, 'Trenes afectados por día: ' + dias.slice(-14).filter(function (d) { return s[d]; }).map(function (d) { return dcorto(d) + ', ' + s[d][0] + ' de ' + s[d][1]; }).join('; ')) +
            '<ul class="if-d">' + (b >= MIN_N && med != null ? '<li>' + (Math.round(Math.abs(a / b - med) * 100) ? 'Falla ' + puntos(a / b - med) + ' que la media de ' : 'Falla lo mismo que la media de ') + esc(r.servicio) + ' (' + pct(med) + ').</li>' : '<li>Pocos trenes para compararla con su servicio.</li>') +
            (pd ? '<li>Peor día: ' + dcorto(pd.d) + ', con ' + pd.a + ' de ' + pd.n + ' trenes afectados.</li>' : '') +
            (T.v[F.prog] > T.v[F.vistos] + T.v[F.canc] ? '<li>Renfe no informa de ' + nf.format(T.v[F.prog] - T.v[F.vistos] - T.v[F.canc]) + ' de sus ' + nf.format(T.v[F.prog]) + ' trenes programados.</li>' : '') +
            (r.corredores.length ? '<li>Corredor: ' + esc(r.corredores.join(', ')) + '.</li>' : '') + '</ul>';
        }
      } else h += '<p>Todavía no hay historial de esta ruta.</p>';
      return h + '</div></div>' + (enTabla ? (R && R.t.length ? '<button type="button" class="btn if-ir" data-mapa="' + r.m + '">Ver en el mapa</button>' : '') : '<button type="button" class="btn if-ir" data-gtabla="' + r.m + '">Ver en la tabla</button>');
    }
    function fichaBus(i) {
      var b = M.autobus[i], prog = 0, vis = 0;
      b.rutas.forEach(function (m) { var r = porMapa[m]; if (r.i >= 0 && TODO[r.i]) { prog += TODO[r.i].v[F.prog]; vis += TODO[r.i].v[F.vistos]; } });
      return '<h3 class="if-t">' + esc(b.nombre) + '</h3><p class="if-bus">' + marca('bus') + 'Sin trenes: servicio en autobús</p><p>' + esc(b.motivo) + '</p><ul class="if-d"><li>Desde el ' + fdia(b.desde) + ' (hace ' + hace(b.desde) + ')' + (b.hasta ? ', previsto hasta el ' + fdia(b.hasta) : ', sin fecha de fin publicada') + '.</li><li>' + plural(b.rutas.length, 'ruta afectada', 'rutas afectadas') + '.</li>' +
        (prog ? '<li>Renfe mantiene ' + nf.format(prog) + ' trenes en el horario de ' + plural(dias.length, 'día con datos', 'días con datos') + ': ' + (vis ? 'solo se ' + (vis === 1 ? 'ha visto 1' : 'han visto ' + nf.format(vis)) : 'no se ha visto ninguno') + ' en circulación.</li>' : '') + '</ul>' +
        '<p class="in-note"><a href="' + esc(b.url) + '" target="_blank" rel="noopener">' + esc(b.fuente) + ' ↗</a> · comprobado el ' + fdia(b.comprobado) + '</p>';
    }
    function lista(rs, bs) {
      var x = rs.map(function (m) { var a = ahora(porMapa[m]); return { m: m, a: a }; }).sort(function (a, b) { return b.a.n - a.a.n; });
      return '<h3 class="if-t">' + plural(rs.length + bs.length, 'incidencia', 'incidencias') + ' en este punto</h3><ul class="if-li">' +
        x.map(function (y) { return '<li><button type="button" data-gruta="' + y.m + '">' + marca(y.a.k) + '<span><b>' + esc(porMapa[y.m].nombre) + '</b>' + esc(porMapa[y.m].servicio) + ' · ' + esc(y.a.t) + '</span></button></li>'; }).join('') +
        bs.map(function (i) { return '<li><button type="button" data-gbus="' + i + '">' + marca('bus') + '<span><b>' + esc(M.autobus[i].nombre) + '</b>Servicio en autobús</span></button></li>'; }).join('') + '</ul>';
    }
    // Resumen de lo que pasa ahora en una ruta: k = tipo, t = texto, n = gravedad (para ordenar).
    function ahora(r) {
      var ts = deRuta(r.m), c = ts.filter(function (t) { return t.k === 'canc'; }).length, tarde = ts.filter(function (t) { return t.k && t.k !== 'canc'; }), max = tarde.reduce(function (m, t) { return Math.max(m, t.ret); }, 0), bien = ts.filter(function (t) { return t.estado === 'circula' && !t.k; }).length;
      var txt = [];
      if (tarde.length) txt.push(tarde.length === 1 ? '+' + dur(max) : nf.format(tarde.length) + ' tarde, hasta +' + dur(max));
      if (c) txt.push(plural(c, 'cancelado', 'cancelados'));
      if (txt.length) { var k = max >= L.GRAVE ? 'grave' : c ? 'canc' : max >= L.MEDIO ? 'medio' : 'leve'; return { k: k, t: txt.join(' · '), n: GRAVEDAD[k] * 1e4 + max + c * 10 }; }
      if (r.bus.length) return { k: 'bus', t: 'En autobús', n: GRAVEDAD.bus * 1e4 };
      if (bien) return { k: 'ok', t: bien === 1 ? '1 tren, sin incidencias' : bien + ' trenes, sin incidencias', n: 1 };
      return { k: '', t: vivo ? 'Sin trenes ahora' : '—', n: 0 };
    }

    /* ══ histórico ══ */
    function sel(ps) { return state.sel && (ps || periods()).filter(function (p) { return p.k === state.sel; })[0] || null; }
    function rango() { var p = sel(); return p ? p.label : 'Del ' + dcorto(seg.desde) + ' al ' + dcorto(seg.hasta); }
    function drawHist() {
      if (!hayR) return;
      var ps = periods(), p = sel(ps), keep = {}, porK = {};
      if (!p) state.sel = null;
      $('#inpersel').innerHTML = '<option value="">Todo</option>' + ps.slice().reverse().map(function (x) { return '<option value="' + x.k + '"' + (x === p ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join('');
      rutas.forEach(function (r) { if (r.i >= 0 && enTerr(r)) keep[r.i] = true; });
      var K = state.terr ? function (i) { return keep[i]; } : null;
      CR.resumen(IR, state.gran, K).forEach(function (x) { porK[x.k] = x; });
      var v = [0, 0, 0, 0, 0, 0, 0, 0], validos = 0, tot = 0;
      if (p) { v = porK[p.k].v; validos = p.validos; tot = p.dias; }
      else { Object.keys(porK).forEach(function (k) { validos += porK[k].validos; tot += porK[k].dias; porK[k].v.forEach(function (n, i) { v[i] += n; }); }); }
      var T = function (n, d) { return d ? n / d : null; }, de = function (n, d, t) { return d ? nf.format(n) + ' de ' + nf.format(d) + ' ' + t : 'sin datos'; };
      var MS = [
        { k: 'afect', l: 'Trenes afectados', n: pct(T(afect(v), base(v))), s: de(afect(v), base(v), 'con dato'), val: function (x) { return T(afect(x.v), base(x.v)); } },
        { k: 'ret15', l: 'Retraso de 15 min o más', n: pct(T(v[F.ret15], v[F.vistos])), s: de(v[F.ret15], v[F.vistos], 'vistos'), val: function (x) { return x.t.ret15; } },
        { k: 'canc', l: 'Cancelados', n: pct(T(v[F.canc], base(v))), s: de(v[F.canc], base(v), 'con dato'), val: function (x) { return x.t.canc; } },
        { k: 'vistos', l: 'Trenes vistos', n: v[F.prog] ? nf.format(v[F.vistos]) : '—', s: de(v[F.vistos], v[F.prog], 'programados'), val: function (x) { return x.v[F.prog] ? x.v[F.vistos] : null; }, fmt: function (n) { return nf.format(n); } }
      ], m = MS.filter(function (x) { return x.k === state.metric; })[0], fmt = m.fmt || (function (n) { return pct(n); });
      $('#inper').textContent = rango();
      $('.in-cob').textContent = !validos ? 'Sin datos: ningún día con captura completa.' : validos < tot ? 'Con datos de ' + validos + ' de ' + tot + ' días: los demás no tienen captura completa.' : 'Todos los días tienen captura completa.';
      each(view.querySelectorAll('[data-gran]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-gran') === state.gran)); });
      $('.in-kpis').innerHTML = MS.map(function (x) { return '<button type="button" class="in-kp" data-metric="' + x.k + '" aria-pressed="' + (x.k === m.k) + '"><span class="in-kp-l">' + x.l + '</span><span class="in-kp-n">' + x.n + '</span><span class="in-kp-s">' + x.s + '</span></button>'; }).join('');
      $('#in-rt-c').textContent = m.l + ', ' + POR[state.gran];
      // Una barra por periodo con dato de esta medida y este territorio. Donde falta alguno por medio, una marca lo dice.
      var orden = CA.periodos(state.gran, seg.desde, seg.hasta).map(function (x) { return x.k; }), xs = ps.map(function (x) { return porK[x.k]; }).filter(function (x) { return m.val(x) != null; }).slice(-MAXP[state.gran]);
      var vals = xs.map(function (x) { return m.val(x); }), max = Math.max.apply(null, vals.concat(0)) || 1, bars = $('.in-bars'), falta = 0, hay = p && xs.some(function (x) { return x.k === p.k; });
      bars.classList.toggle('denso', xs.length > 16); bars.classList.toggle('dias', state.gran === 'dia');
      bars.innerHTML = !xs.length ? '<p class="in-nada">Sin datos de esta medida' + (state.terr ? ' en ' + esc(state.terr.split('|')[1]) : '') + '.</p>' : xs.map(function (x, i) {
        var on = !!p && p.k === x.k, part = x.validos < x.dias, t = x.label + ': ' + fmt(vals[i]) + (part ? ' (' + x.validos + ' de ' + x.dias + ' días con datos)' : ''), n = i ? orden.indexOf(x.k) - orden.indexOf(xs[i - 1].k) - 1 : 0;
        falta += n;
        return '<button type="button" role="radio" aria-checked="' + on + '" tabindex="' + (on || !hay && i === xs.length - 1 ? 0 : -1) + '" class="in-bar' + (on ? ' on' : '') + (part ? ' part' : '') + (n ? ' salto' : '') + '" data-per="' + x.k + '" aria-label="' + esc(t) + '" data-pd="' + esc(x.label + '|' + m.l + ': ' + fmt(vals[i]) + '|' + detalle(m.k, x) + (part ? '|' + x.validos + ' de ' + x.dias + ' días con datos' : '')) + '"><span class="in-bv">' + (m.fmt ? fmt(vals[i]) : pf0.format(vals[i])) + '</span><span class="in-bp"><span class="in-bb"></span></span><span class="in-bl">' + (state.gran === 'dia' ? x.short.replace(' ', '<br>') : esc(x.short)) + '</span></button>';
      }).join('');
      $('.in-salto').textContent = falta ? 'La línea de puntos marca un salto: ' + (falta === 1 ? 'falta 1 ' : 'faltan ' + falta + ' ') + ({ dia: 'día', semana: 'semana', mes: 'mes', anio: 'año' })[state.gran] + (falta === 1 ? '' : state.gran === 'mes' ? 'es' : 's') + ' sin captura completa.' : '';
      if (zonas) zonas.draw({ p: p, terr: state.terr, en: enTerr });
      if (!p) bars.scrollLeft = bars.scrollWidth;   // en móvil, lo último a la vista
      each(bars.querySelectorAll('.in-bb'), function (b, i) { b.style.height = (vals[i] ? Math.max(2, 100 * vals[i] / max) : 0) + '%'; });
    }

    function detalle(k, x) { var v = x.v; return k === 'afect' ? nf.format(afect(v)) + ' de ' + nf.format(base(v)) + ' trenes con dato' : k === 'ret15' ? nf.format(v[F.ret15]) + ' de ' + nf.format(v[F.vistos]) + ' trenes vistos' : k === 'canc' ? nf.format(v[F.canc]) + ' de ' + nf.format(base(v)) + ' trenes con dato' : 'de ' + nf.format(v[F.prog]) + ' programados'; }

    /* ══ detalle ══ */
    var filas = [], visibles = [];
    function calcular() {
      var p = hayR ? sel() : null, tot = hayR ? (p ? CR.porRuta(IR, p) : TODO) : [], med = p ? medias(tot) : MEDIA_T;
      filas = rutas.filter(enTerr).map(function (r) {
        var o = r.i >= 0 && tot[r.i] && tot[r.i].dias ? tot[r.i] : null, v = o ? o.v : null, n = v ? base(v) : 0, a = v ? afect(v) : 0, A = ahora(r), x = { r: r, v: v, o: o, n: n, afect: a, pct: n ? a / n : null, canc: v ? v[F.canc] : 0, A: A, ahora: A.n, nombre: r.nombre };
        x.vs = n >= MIN_N && med[r.servicio] != null ? x.pct - med[r.servicio] : null;
        x.pd = r.i >= 0 ? peorDia(serie[r.i], p) : null; x.peor = x.pd ? x.pd.a : 0;
        return x;
      }).filter(function (x) { return x.o || x.ahora > 0; });
    }
    var EN = { todas: function () { return true; }, ahora: function (x) { return x.A.k && x.A.k !== 'ok' && x.A.k !== 'bus'; }, canc: function (x) { return x.canc > 0; }, bus: function (x) { return x.r.bus.length > 0; } };
    function drawTabla() {
      var fk = root.activeElement && root.activeElement.getAttribute && root.activeElement.getAttribute('data-ver');
      calcular();
      var ws = norm(state.q).trim().split(/\s+/).filter(Boolean), b = filas.filter(function (x) { return ws.every(function (w) { return x.r._s.indexOf(w) > -1; }); }), s = state.sort;
      each(view.querySelectorAll('[data-vista]'), function (t) { var k = t.getAttribute('data-vista'); t.setAttribute('aria-pressed', String(k === state.vista)); t.querySelector('.in-n').textContent = nf.format(b.filter(EN[k]).length); });
      visibles = b.filter(EN[state.vista]).sort(function (x, y) {
        var a = x[s.k], c = y[s.k], r = s.k === 'nombre' ? coll.compare(a, c) * s.dir : a == null || c == null ? (a == null ? 1 : 0) - (c == null ? 1 : 0) : (a - c) * s.dir;
        return r || (y.pct || 0) - (x.pct || 0) || y.n - x.n || coll.compare(x.nombre, y.nombre);
      });
      // La ruta que viene del mapa va la primera, para no buscarla entre 600.
      visibles.some(function (x, i) { if (x.r.id !== state.fija) return false; visibles.unshift(visibles.splice(i, 1)[0]); return true; });
      // La idea: cuántas rutas concentran la mitad de los trenes afectados.
      var tot = filas.reduce(function (t, x) { return t + x.afect; }, 0), conDato = filas.filter(function (x) { return x.n; }).length, ac = 0, n = 0;
      filas.slice().sort(function (x, y) { return y.afect - x.afect; }).some(function (x) { ac += x.afect; n++; return ac >= tot / 2; });
      $('#inidea').textContent = !hayR ? '' : tot ? (n === 1 ? 'Una sola ruta concentra' : nf.format(n) + ' de las ' + nf.format(conDato) + ' rutas con datos concentran') + ' la mitad de los ' + nf.format(tot) + ' trenes afectados (' + rango().replace(/^D/, 'd').replace(/^S/, 's') + ').' : 'Ningún tren afectado con datos en este periodo.';
      tbody.innerHTML = visibles.slice(0, state.n).map(function (x) {
        var r = x.r, ab = state.abierta === r.id, vs = x.vs == null ? null : Math.round(x.vs * 100);
        return '<tr class="it-r' + (ab ? ' on' : '') + '"><th scope="row" class="c-nombre"><button type="button" data-ver="' + esc(r.id) + '" aria-expanded="' + ab + '">' + ICON.abre + '<span><b>' + esc(r.nombre) + '</b><small>' + esc(r.servicio) + (r.corredores.length ? ' · ' + esc(r.corredores.join(', ')) : '') + '</small></span></button></th>' +
          '<td class="c-ahora" data-l="Ahora"><span class="it-a a-' + (x.A.k || 'no') + '">' + (x.A.k ? marca(x.A.k) : '') + esc(x.A.t) + '</span></td>' +
          '<td class="c-afect" data-l="Trenes afectados">' + (x.n ? '<span class="it-p"><b>' + nf.format(x.afect) + '</b> de ' + nf.format(x.n) + '<em>' + pf0.format(x.pct) + '</em></span><span class="it-b" aria-hidden="true"><i data-w="' + (100 * x.pct).toFixed(1) + '"></i></span>' : '<span class="it-nd">' + (x.v ? 'Renfe no informa' : 'Sin historial') + '</span>') + '</td>' +
          '<td class="c-vs" data-l="Frente a su servicio">' + (vs == null ? '<span class="it-nd">' + (x.n ? 'Pocos trenes' : '—') + '</span>' : vs === 0 ? 'Igual' : '<span class="it-v ' + (vs > 0 ? 'mas' : 'menos') + '">' + (vs > 0 ? '▲ ' : '▼ ') + nf.format(Math.abs(vs)) + ' pts ' + (vs > 0 ? 'peor' : 'mejor') + '</span>') + '</td>' +
          '<td class="c-canc" data-l="Cancelados">' + (x.n ? nf.format(x.canc) : '—') + '</td>' +
          '<td class="c-dia" data-l="Día a día">' + (x.n ? barras(serie[r.i], 112, 26) : '') + '</td>' +
          '<td class="c-peor" data-l="Peor día">' + (x.pd ? '<b>' + dcorto(x.pd.d) + '</b> · ' + x.pd.a + ' de ' + x.pd.n : '—') + '</td></tr>' +
          (ab ? '<tr class="it-f"><td colspan="' + COLS.length + '"><div class="if">' + ficha(r, true) + '</div></td></tr>' : '');
      }).join('');
      each(tbody.querySelectorAll('[data-w]'), function (i) { i.style.width = i.getAttribute('data-w') + '%'; });
      each(view.querySelectorAll('.it thead th'), function (t) { var k = t.getAttribute('data-k'); if (k === s.k) t.setAttribute('aria-sort', s.dir > 0 ? 'ascending' : 'descending'); else t.removeAttribute('aria-sort'); });
      $('.xs-count').innerHTML = '<b>' + nf.format(visibles.length) + '</b> ' + (visibles.length === 1 ? 'ruta' : 'rutas');
      var no = $('.it-none'); no.hidden = visibles.length > 0; $('.it').hidden = !visibles.length;
      no.textContent = state.vista === 'ahora' && !state.q ? (vivo ? 'Ninguna ruta tiene incidencias ahora mismo.' : 'Sin conexión con el directo.') : 'Ninguna ruta coincide con la búsqueda y los filtros.';
      var mas = visibles.length - state.n, bm = $('[data-mas]'); bm.hidden = mas <= 0; bm.textContent = 'Ver ' + nf.format(Math.min(PAG, mas)) + ' más';
      $('.in-xl').disabled = !visibles.length || !hayR;
      if (fk) each(tbody.querySelectorAll('[data-ver]'), function (e) { if (e.getAttribute('data-ver') === fk) e.focus({ preventScroll: true }); });
    }
    function draw() { drawHist(); drawTabla(); }

    /* ── eventos ── */
    function mostrar(el, bloque) { el.scrollIntoView({ block: bloque || 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
    function enMapa(m) { mostrar(stage, 'center'); if (mapa) mapa.enfocar(m); }
    function enTabla(r) {
      state.vista = 'todas'; state.q = q.value = ''; state.abierta = state.fija = r.id; if (!enTerr(r)) state.terr = $('#interr').value = '';
      state.n = PAG; draw();
      each(tbody.querySelectorAll('[data-ver]'), function (e) { if (e.getAttribute('data-ver') === r.id) { e.focus({ preventScroll: true }); mostrar(e.closest('tr'), 'center'); } });
    }
    function pick(k) { state.sel = state.sel === k ? null : k; state.n = PAG; draw(); var b = $('[data-per="' + k + '"]'); if (b) b.focus({ preventScroll: true }); }
    function onClick(e) {
      var t = e.target.closest('button'); if (!t || t.closest('.im-map')) return;
      var a = function (n) { return t.getAttribute('data-' + n); }, h = function (n) { return t.hasAttribute('data-' + n); };
      if (h('retry')) { if (opts.retry) opts.retry(); }
      else if (h('vivo')) { if (!M) { if (opts.retry) opts.retry(); } else { errVivo = false; drawNow(); leer(); } }
      else if (a('gran')) { state.gran = a('gran'); state.sel = null; draw(); }
      else if (a('metric')) { state.metric = a('metric'); drawHist(); $('[data-metric="' + state.metric + '"]').focus({ preventScroll: true }); }
      else if (a('per')) pick(a('per'));
      else if (a('vista')) { state.vista = a('vista'); state.fija = null; state.n = PAG; if (state.vista === 'ahora') state.sort = { k: 'ahora', dir: -1 }; else if (state.vista === 'canc') state.sort = { k: 'canc', dir: -1 }; else if (state.sort.k === 'ahora' || state.sort.k === 'canc') state.sort = { k: 'afect', dir: -1 }; drawTabla(); }
      else if (a('sort')) { var k = a('sort'); state.fija = null; state.sort = { k: k, dir: state.sort.k === k ? -state.sort.dir : k === 'nombre' ? 1 : -1 }; drawTabla(); }
      else if (a('ver')) { state.abierta = state.abierta === a('ver') ? null : a('ver'); drawTabla(); }
      else if (h('mas')) { state.n += PAG; drawTabla(); }
      else if (a('mapa')) enMapa(+a('mapa'));
      else if (h('casa')) { if (mapa) mapa.casa(); }
      else if (h('latido')) { state.quieto = !state.quieto; latido(); }
      else if (t.classList.contains('in-xl')) exportXlsx();
    }
    function latido() { var b = $('[data-latido]'); wrap.classList.toggle('im-quieto', state.quieto); b.textContent = state.quieto ? 'Activar parpadeo' : 'Parar parpadeo'; b.setAttribute('aria-pressed', String(state.quieto)); }
    function onKeys(e) {   // flechas entre las barras del gráfico; Intro o espacio eligen
      var per = e.target.getAttribute && e.target.getAttribute('data-per'), d = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
      if (!per || !d && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      var ks = Array.prototype.map.call(view.querySelectorAll('[data-per]'), function (b) { return b.getAttribute('data-per'); }), i = ks.indexOf(per);
      i = e.key === 'Home' ? 0 : e.key === 'End' ? ks.length - 1 : Math.max(0, Math.min(ks.length - 1, i + d));
      if (state.sel !== ks[i]) pick(ks[i]);
    }
    wrap.addEventListener('click', onClick); wrap.addEventListener('keydown', onKeys);
    wrap.addEventListener('change', function (e) {
      var c = e.target.getAttribute('data-capa');
      if (c) { state.capas[c] = e.target.checked; drawMapa(); }
      else if (e.target.id === 'inpersel') { state.sel = e.target.value || null; state.n = PAG; draw(); $('#inpersel').focus({ preventScroll: true }); }
      else if (e.target.id === 'interr') { state.terr = e.target.value; state.n = PAG; draw(); }
    });
    q.addEventListener('input', function () { state.q = q.value; state.fija = null; state.n = PAG; drawTabla(); });
    document.addEventListener('visibilitychange', alVolver);

    function exportXlsx() {
      if (!visibles.length || !window.MEEstaciones) return;
      var num = function (k) { return function (x) { return x.v ? x.v[F[k]] : null; }; }, r4 = function (x) { return x == null ? null : Math.round(x * 10000) / 10000; }, t = function (f) { return { d: f }; }, C = function (l, w, o) { return Object.assign({ l: l, w: w }, o); };
      var XC = [C('Servicio', 110, t(function (x) { return x.r.servicio; })), C('Origen', 210, t(function (x) { return x.r.origen; })), C('Destino', 210, t(function (x) { return x.r.destino; })), C('Ahora', 200, t(function (x) { return x.A.t; })),
        C('Trenes afectados', 120, { num: function (x) { return x.v ? x.afect : null; } }), C('Trenes con dato', 120, { num: function (x) { return x.v ? x.n : null; } }), C('% afectados', 100, { num: function (x) { return r4(x.pct); } }), C('Diferencia con su servicio', 160, { num: function (x) { return r4(x.vs); } }),
        C('Retraso ≥ 15 min', 120, { num: num('ret15') }), C('Retraso ≥ 5 min', 120, { num: num('ret5') }), C('Cancelados', 100, { num: num('canc') }), C('Vistos', 90, { num: num('vistos') }), C('Programados', 110, { num: num('prog') }), C('Días con datos', 110, { num: function (x) { return x.o ? x.o.dias : null; } }),
        C('Peor día', 100, t(function (x) { return x.pd ? fdia(x.pd.d) : ''; })), C('Afectados el peor día', 140, { num: function (x) { return x.pd ? x.pd.a : null; } }), C('En autobús', 220, t(function (x) { return x.r.bus.map(function (i) { return M.autobus[i].nombre; }).join(', '); })),
        C('Familia', 170, t(function (x) { return x.r.familia; })), C('Régimen', 250, t(function (x) { return x.r.regimen; })), C('Corredor', 170, t(function (x) { return x.r.corredores.join(', '); })), C('Provincias', 230, t(function (x) { return x.r.provincias.join(', '); })), C('Comunidades', 230, t(function (x) { return x.r.comunidades.join(', '); })), C('ID de ruta', 230, t(function (x) { return x.r.id; }))];
      var lines = [['Fuente', IR.fuente.label], ['Conjunto de datos', IR.fuente.catalogo], ['Feed', IR.fuente.url], ['Licencia', IR.fuente.licence], ['Periodo', rango()], ['Datos cerrados hasta', seg.hasta || ''], ['Columna «Ahora»', vivo ? 'Captura de las ' + hora.format(vivo.ultima) + ' del ' + fdia(vivo.dia) : 'Sin conexión con el directo'],
        ['Definiciones', 'Afectado = cancelado o con 15 min o más de retraso; con dato = vistos + cancelados. Un tren programado y no visto no es un tren cancelado: Renfe solo informa de una parte. El retraso es el último informado, no siempre el de llegada. No incluye iryo ni OUIGO.'],
        ['Elaboración propia', 'tools/rutas/retrasos.mjs (borjamora.es)'], ['Descargado el', new Date().toLocaleString('es-ES')], ['Filas exportadas', visibles.length + ' de ' + filas.length],
        ['Filtros aplicados', [VISTAS.filter(function (v) { return v[0] === state.vista; })[0][1], state.terr ? state.terr.split('|')[1] : '', state.q.trim() ? 'búsqueda: «' + state.q.trim() + '»' : ''].filter(Boolean).join(' · ')]];
      var blob = window.MEEstaciones._zip(book('Rutas', XC, visibles, lines)), url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = 'incidencias-' + (state.sel || 'todo') + '.xlsx'; a.hidden = true; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }

    /* ── arranque ── */
    var pista = window.MECristal.pista(wrap), zonas = hayR ? IZ.montar($('#inzonas'), {
      IR: IR, M: M, L: L, rutas: rutas, state: state, avisos: opts.avisos,
      provincia: function (n) { var t = 'provincias|' + n; $('#interr').value = state.terr === t ? '' : t; state.terr = $('#interr').value; state.n = PAG; draw(); },
      ruta: function (id) { enTabla(porId[id]); }
    }) : null;
    drawNow(); draw();
    ultimaPedida = Date.now(); leer().then(latir);
    var msg = $('#inmsg');
    if (!M) msg.textContent = 'No se ha podido cargar el mapa.';
    else opts.maplibre().then(function () {
      if (!alive) return;
      mapa = window.MEIncidenciasMapa.create(stage, { M: M, ficha: function (m) { return ficha(porMapa[m]); }, bus: fichaBus, lista: lista, tabla: function (m) { enTabla(porMapa[m]); } });
      msg.hidden = true; drawMapa();
    }).catch(function (e) { if (!alive) return; if (window.console) console.warn('Incidencias · mapa:', e && e.message); mapa = null; msg.hidden = false; msg.textContent = 'El navegador no puede dibujar el mapa. Lo mismo está en la tabla de detalle.'; });
    latido();
    // El color del mapa sigue al tema del manual.
    var retinta = function () { if (mapa) mapa.tema(); }, mo = new MutationObserver(retinta), mq = window.matchMedia('(prefers-color-scheme: dark)');
    mo.observe(root.host, { attributes: true, attributeFilter: ['data-theme'] }); mq.addEventListener('change', retinta);
    return {
      destroy: function () {
        if (!alive) return; alive = false; clearTimeout(reloj); mo.disconnect(); mq.removeEventListener('change', retinta); document.removeEventListener('visibilitychange', alVolver);
        if (mapa) { mapa.destroy(); mapa = null; } if (zonas) zonas.destroy(); pista.destroy();
      }
    };
  }

  /* ══ Excel: hoja de datos (cabecera fija, autofiltro) + hoja «Fuente» ══ */
  function xml(s) { return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function colL(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function cs(ref, v, st) { return '<c r="' + ref + '" t="inlineStr"' + (st ? ' s="' + st + '"' : '') + '><is><t xml:space="preserve">' + xml(v) + '</t></is></c>'; }
  function cn(ref, v) { return '<c r="' + ref + '"><v>' + v + '</v></c>'; }
  // Libro genérico: hoja de datos (cabecera fija, autofiltro) + hoja «Fuente». XC: columnas con l, w y num(r) o d(r).
  function book(sheet, XC, list, lines) {
    var n = list.length + 1, last = colL(XC.length - 1);
    var rows = '<row r="1">' + XC.map(function (c, i) { return cs(colL(i) + '1', c.l, 1); }).join('') + '</row>';
    list.forEach(function (r, ri) {
      var rn = ri + 2;
      rows += '<row r="' + rn + '">' + XC.map(function (c, i) { var ref = colL(i) + rn; if (c.num) { var v = c.num(r); return v == null ? '' : cn(ref, v); } var t = c.d(r); return t ? cs(ref, t, 0) : ''; }).join('') + '</row>';
    });
    var s1 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:' + last + n + '"/>' +
      '<sheetViews><sheetView workbookViewId="0" tabSelected="1"><pane ySplit="1" xSplit="2" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>' +
      '<cols>' + XC.map(function (c, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.max(8, Math.round(c.w / 7)) + '" customWidth="1"/>'; }).join('') + '</cols>' +
      '<sheetData>' + rows + '</sheetData><autoFilter ref="A1:' + last + n + '"/></worksheet>';
    var s2 = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="30" customWidth="1"/><col min="2" max="2" width="100" customWidth="1"/></cols><sheetData>' +
      lines.map(function (l, i) { return '<row r="' + (i + 1) + '">' + cs('A' + (i + 1), l[0], 1) + cs('B' + (i + 1), l[1], 0) + '</row>'; }).join('') + '</sheetData></worksheet>';
    return pkg(sheet, last, n, s1, s2);
  }
  function pkg(sheet, last, n, s1, s2) {
    return [
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + sheet + '" sheetId="1" r:id="rId1"/><sheet name="Fuente" sheetId="2" r:id="rId2"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">' + sheet + '!$A$1:$' + last + '$' + n + '</definedName></definedNames></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE6E5E0"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF87867E"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
      ['xl/worksheets/sheet1.xml', s1], ['xl/worksheets/sheet2.xml', s2]
    ];
  }
  return { mount: mount };
})();
