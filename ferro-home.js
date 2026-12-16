/* Inicio ferroviario compartido. Fuente canónica: este archivo; sincronizar con
   tools/sync-inicio.mjs. No contiene datos del libro ni calcula indicadores. */
(function (global) {
  'use strict';

  var number = new Intl.NumberFormat('es-ES', { useGrouping: 'always', maximumFractionDigits: 0 });
  var decimal = new Intl.NumberFormat('es-ES', { useGrouping: 'always', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var sharedScripts = {};
  function loadScript(url) {
    if (sharedScripts[url]) return sharedScripts[url];
    sharedScripts[url] = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = url; script.async = true;
      var timeout = setTimeout(fail, 15000);
      function fail() { clearTimeout(timeout); delete sharedScripts[url]; script.remove(); reject(new Error('No se pudo cargar ' + url)); }
      script.onload = function () { clearTimeout(timeout); resolve(); };
      script.onerror = fail;
      document.head.appendChild(script);
    });
    return sharedScripts[url];
  }
  function esc(value) { return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function validValue(value) { return typeof value === 'number' && Number.isFinite(value); }
  function formatMetric(metric) {
    if (!validValue(metric.value)) return { value: '—', unit: metric.unit || '', missing: true };
    if (metric.id === 'viajeros') return { value: decimal.format(metric.value / 1000000), unit: 'millones de viajes', missing: false };
    if (metric.id === 'cuota') return { value: decimal.format(metric.value), unit: '% de viajeros', missing: false };
    return { value: number.format(metric.value), unit: metric.unit || '', missing: false };
  }
  var signed = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1, signDisplay: 'exceptZero', useGrouping: 'always' });
  var MONTH_NAMES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  function monthLabel(key) { return MONTH_NAMES[Number(key.slice(5)) - 1] + ' ' + key.slice(0, 4); }
  function addMonths(key, n) { var d = new Date(key + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); }
  function pctChange(a, b) { return validValue(a) && validValue(b) && b ? (a - b) / Math.abs(b) * 100 : null; }
  // Variación con signo y color: verde si sube, rojo si baja (texto + signo, no solo color).
  function trend(value, text) { return '<span class="ferro-home__trend' + (value > 0 ? ' is-up' : value < 0 ? ' is-down' : '') + '">' + esc(text) + '</span>'; }
  function compareRow(label, now, nowLabel, before, beforeLabel, fmtValue, fmtDiff) {
    var ok = validValue(now) && validValue(before), d = ok ? now - before : null, p = ok ? pctChange(now, before) : null;
    return '<tr><th scope="row">' + esc(label) + '<small>' + esc(nowLabel) + '</small></th><td>' + (validValue(now) ? esc(fmtValue(now)) : '—') + '</td><td>' + (validValue(before) ? esc(fmtValue(before)) : '—') + '<small>' + esc(beforeLabel) + '</small></td>' +
      '<td>' + (ok ? trend(d, (fmtDiff || signed.format)(d)) : '—') + '</td><td>' + (ok && validValue(p) ? trend(p, signed.format(p) + ' %') : '—') + '</td></tr>';
  }
  function splashTable(head, rows) { return '<table class="ferro-home__splash-table"><thead><tr>' + head.map(function (h, i) { return '<th scope="col"' + (i ? '' : ' class="is-label"') + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>'; }
  var DAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  function dayName(iso) { var d = new Date(iso + 'T12:00:00Z'); return DAY_NAMES[(d.getUTCDay() + 6) % 7] + ' ' + d.getUTCDate(); }
  // Semana tipo de un recuento diario (estaciones o pares): cada día frente a la media de la semana y, si el archivo
  // semanal tiene más semanas, medias de 4 y 52 semanas reales (no semana × 52).
  function weekSplash(detail, unit) {
    if (!detail || !Array.isArray(detail.days) || detail.days.length !== 7) return '';
    var values = detail.days.map(function (d) { return d[1]; }), mean = values.reduce(function (a, v) { return a + v; }, 0) / 7;
    var history = (detail.history || []).slice(), last = history[history.length - 1];
    var avg = function (n) { var h = history.slice(-n); return h.length ? h.reduce(function (a, r) { return a + r[1]; }, 0) / h.length : null; };
    var prev = history.length > 1 ? history[history.length - 2] : null;
    var rows = [
      '<tr><th scope="row">Media diaria · semana<small>' + esc(dayName(detail.days[0][0]) + ' – ' + dayName(detail.days[6][0])) + '</small></th><td>' + number.format(Math.round(mean)) + '</td><td>' + (prev ? trend(mean - prev[1], signed.format(Math.round(mean - prev[1]))) + '<small>vs semana anterior</small>' : '—<small>sin semana anterior archivada</small>') + '</td></tr>',
      '<tr><th scope="row">Media diaria · mes<small>' + (history.length >= 4 ? 'últimas 4 semanas' : history.length + ' de 4 semanas archivadas') + '</small></th><td>' + number.format(Math.round(avg(4))) + '</td><td>—</td></tr>',
      '<tr><th scope="row">Media diaria · año<small>' + (history.length >= 52 ? 'últimas 52 semanas' : history.length + ' de 52 semanas archivadas') + '</small></th><td>' + number.format(Math.round(avg(52))) + '</td><td>—</td></tr>',
      '<tr><th scope="row">En algún día de la semana<small>al menos un tren en los 7 días</small></th><td>' + number.format(detail.week) + '</td><td>—</td></tr>'];
    var days = detail.days.map(function (d) { var diff = d[1] - mean; return '<tr' + (d[0] === detail.reference ? ' class="is-ref"' : '') + '><th scope="row">' + esc(dayName(d[0])) + (d[0] === detail.reference ? '<small>laborable de referencia</small>' : '') + '</th><td>' + number.format(d[1]) + '</td><td>' + trend(diff, signed.format(diff / mean * 100) + ' %') + '</td></tr>'; });
    return '<p class="ferro-home__category">Medias · ' + esc(unit) + '</p>' + splashTable(['Periodo', 'Valor', 'Variación'], rows) +
      '<p class="ferro-home__category">Cada día de la semana · frente a la media</p>' + splashTable(['Día', 'Valor', 'vs media'], days) +
      (history.length < 52 ? '<p class="ferro-home__splash-note">El archivo empezó la semana del ' + esc(dayName(history[0] ? history[0][0] : detail.days[0][0])) + ': las medias mensual y anual se completan con cada semana publicada; hasta entonces se indica cuántas semanas las forman.</p>' : '');
  }
  // «Conexiones directas» con filtro por operador encima de las tablas. Cada vista es la misma ficha semanal
  // con los pares de ese operador y, debajo, su reparto por tipo de servicio en el laborable de referencia.
  function odSplash(detail) {
    var ops = detail && detail.operators ? Object.keys(detail.operators) : [];
    if (!ops.length) return weekSplash(detail, 'pares origen–destino');
    var views = [['Todos', detail]].concat(ops.map(function (op) { return [op, detail.operators[op]]; }));
    var refOf = function (d) { var r = (d.days || []).find(function (x) { return x[0] === detail.reference; }); return r ? r[1] : null; };
    var tabs = '<div class="ferro-home__od-filter" role="group" aria-label="Filtrar conexiones por operador">' + views.map(function (v, i) {
      return '<button type="button" data-od-op="' + i + '" aria-pressed="' + (i ? 'false' : 'true') + '">' + esc(v[0]) + '<span>' + (validValue(refOf(v[1])) ? number.format(refOf(v[1])) : '—') + '</span></button>'; }).join('') + '</div>';
    var panels = views.map(function (v, i) {
      var types = v[1].types ? '<p class="ferro-home__category">Por tipo de servicio · laborable de referencia</p>' + splashTable(['Tipo', 'Pares'], v[1].types.map(function (t) { return '<tr><th scope="row">' + esc(t[0]) + '</th><td>' + number.format(t[1]) + '</td></tr>'; })) +
        '<p class="ferro-home__splash-note">Un par servido por dos tipos (p. ej. Regional e Intercity) cuenta en los dos.</p>' : '';
      return '<div data-od-view="' + i + '"' + (i ? ' hidden' : '') + '>' + weekSplash(v[1], 'pares origen–destino · ' + v[0]) + types + '</div>';
    }).join('');
    return tabs + panels + '<p class="ferro-home__splash-note">Un par que ofrecen varios operadores cuenta en cada uno: la suma de operadores supera el total, que lo cuenta una sola vez.</p>';
  }
  var GAUGES = {'1668': 'Ibérico (1.668 mm)', '1435': 'Estándar (1.435 mm)', mixed: 'Mixto (tercer carril)', '1000': 'Métrico (1.000 mm)', unknown: 'Sin dato de ancho'};
  function gaugeSplash(detail) {
    if (!detail || !Array.isArray(detail.gauges)) return '';
    var total = detail.gauges.reduce(function (a, g) { return a + g[1]; }, 0);
    return '<p class="ferro-home__category">Kilómetros por ancho de vía</p>' + splashTable(['Ancho', 'km', '% del total'], detail.gauges.map(function (g) { return '<tr><th scope="row">' + esc(GAUGES[g[0]] || g[0]) + '</th><td>' + number.format(g[1]) + '</td><td>' + decimal.format(g[1] / total * 100) + ' %</td></tr>'; }).concat('<tr class="is-total"><th scope="row">Total</th><td>' + number.format(total) + '</td><td>100 %</td></tr>')) +
      '<p class="ferro-home__splash-note">Mixto: tramos con tres carriles que admiten los dos anchos. Longitud de ejes, no de vías.</p>' + unknownGaugeHTML(detail.unknown);
  }
  // Qué hay dentro de «Sin dato de ancho»: el estrecho que el IGN no mide frente al hueco real, por titular y tipo.
  var NETS = {none: 'Sin titular en el IGN', fgv: 'FGV (Valencia)', ets: 'Euskotren / ETS', fgc: 'FGC (Cataluña)', urban: 'Otras redes urbanas', sfm: 'SFM (Mallorca)', 'metro-bilbao': 'Metro Bilbao', soller: 'Ferrocarril de Sóller', aopja: 'Metro de Málaga y Granada (AOPJA)', tenerife: 'Tranvía de Tenerife', adif: 'Adif', crtm: 'Consorcio de Madrid', adifav: 'Adif AV'};
  var KINDS = {unknown: 'Sin tipo', rail: 'Ferrocarril', metro: 'Metro', tram: 'Tranvía'};
  function unknownGaugeHTML(u) {
    if (!u || !u.km) return '';
    var cause = {}; (u.cause || []).forEach(function (c) { cause[c[0]] = c[1]; });
    var rows = function (list, names) { return list.filter(function (r) { return r[1] > 0; }).map(function (r) { return '<tr><th scope="row">' + esc(names[r[0]] || r[0]) + '</th><td>' + number.format(r[1]) + '</td><td>' + decimal.format(r[1] / u.km * 100) + ' %</td></tr>'; }); };
    return '<p class="ferro-home__category">Qué hay en «Sin dato de ancho» · ' + number.format(u.km) + ' km</p>' +
      splashTable(['Causa', 'km', '%'], rows(u.cause || [], {narrow: 'Vía estrecha sin medida (IGN)', missing: 'Sin valor de ancho'})) +
      splashTable(['Titular', 'km', '%'], rows(u.net || [], NETS)) +
      splashTable(['Tipo de red', 'km', '%'], rows(u.kind || [], KINDS)) +
      '<p class="ferro-home__splash-note">Son sobre todo metros, tranvías y redes de vía estrecha que no son de Adif: el IGN las clasifica como estrechas sin dar los milímetros. El hueco real son los ' + number.format(cause.missing || 0) + ' km sin valor: dos tercios no tienen titular ni estado en el IGN y el resto son redes urbanas. Ninguna fuente del repositorio (tampoco las líneas de Adif) permite completarlos.</p>';
  }
  // Ficha ampliada de «Viajeros»: periodos equivalentes y completos. Solo hay serie mensual del INE.
  function passengersSplash(detail) {
    var months = detail.months.filter(function (r) { return r.slice(1).every(validValue); });
    if (months.length < 25) return '';
    var total = new Map(months.map(function (r) { return [r[0], r.slice(1).reduce(function (a, v) { return a + v; }, 0) / 1000]; }));
    var last = months[months.length - 1][0], sum12 = function (end) { var t = 0; for (var i = 0; i < 12; i++) { var v = total.get(addMonths(end, -i)); if (!validValue(v)) return null; t += v; } return t; };
    var m = function (v) { return decimal.format(v) + ' M'; }, md = function (v) { return signed.format(Math.round(v * 10) / 10) + ' M'; };
    var rows = [compareRow('Anual', sum12(last), monthLabel(addMonths(last, -11)) + '–' + monthLabel(last), sum12(addMonths(last, -12)), '12 meses anteriores', m, md),
      compareRow('Mensual', total.get(last), monthLabel(last), total.get(addMonths(last, -1)), monthLabel(addMonths(last, -1)), m, md),
      compareRow('Mismo mes', total.get(last), monthLabel(last), total.get(addMonths(last, -12)), monthLabel(addMonths(last, -12)), m, md)];
    // Por tipo de servicio: últimos 12 meses frente a los 12 anteriores, misma tabla que la comparación de periodos.
    var n = months.length, byService = detail.series.map(function (name, i) {
      var now = 0, before = 0; for (var k = 0; k < 12; k++) { now += months[n - 1 - k][i + 1]; before += months[n - 13 - k][i + 1]; }
      return compareRow(name, now / 1000, 'últimos 12 meses', before / 1000, '12 meses anteriores', m, md);
    });
    return '<p class="ferro-home__category">Comparación de periodos · millones de viajes</p>' +
      splashTable(['Periodo', 'Viajeros', 'Anterior', 'Var.', 'Var. %'], rows) +
      '<p class="ferro-home__category">Por tipo de servicio · ' + esc(monthLabel(addMonths(last, -11)) + '–' + monthLabel(last)) + '</p>' +
      splashTable(['Servicio', 'Viajeros', 'Anterior', 'Var.', 'Var. %'], byService) +
      '<p class="ferro-home__splash-note">Anterior: los 12 meses previos (' + esc(monthLabel(addMonths(last, -23)) + '–' + monthLabel(addMonths(last, -12))) + '). El INE publica la serie mensual; no hay datos semanales ni diarios.</p>';
  }
  // Ficha ampliada de la cuota: trimestres equivalentes de la CNMC y, aparte, cada corredor. No mezcla denominadores.
  function shareSplash(detail, pax) {
    var q = detail.quarters.filter(function (r) { return validValue(r[2]); });
    if (q.length < 5) return '';
    var at = function (i) { return q[q.length - 1 - i]; }, p = function (v) { return decimal.format(v) + ' %'; }, pp = function (v) { return signed.format(v) + ' p. p.'; };
    var yearAgo = q.find(function (r) { return r[0] === (Number(at(0)[0].slice(0, 4)) - 1) + at(0)[0].slice(4); });
    var rows = [compareRow('Trimestral', at(0)[2], at(0)[0], at(1)[2], at(1)[0], p, pp), compareRow('Interanual', at(0)[2], at(0)[0], yearAgo && yearAgo[2], yearAgo ? yearAgo[0] : 'sin dato', p, pp),
      compareRow('Viajeros AV', at(0)[1], at(0)[0], yearAgo && yearAgo[1], yearAgo ? yearAgo[0] : 'sin dato', function (v) { return decimal.format(v) + ' M'; }, function (v) { return signed.format(v) + ' M'; })];
    return '<p class="ferro-home__category">Cuota de Renfe · variación en puntos</p>' + splashTable(['Periodo', 'Actual', 'Anterior', 'Var.', 'Var. %'], rows) +
      '<p class="ferro-home__category">Por corredor · últimos 4 trimestres</p>' + splashTable(['Corredor', 'Viaj. (M)', 'Renfe', 'iryo', 'OUIGO'], detail.corridors.map(function (c) { return '<tr><th scope="row">' + esc(c[0]) + '</th><td>' + decimal.format(c[1]) + '</td>' + c.slice(2).map(function (v) { return '<td>' + (validValue(v) ? decimal.format(v) + ' %' : '—') + '</td>'; }).join('') + '</tr>'; })) +
      trainContext(pax);
  }
  // Contexto para la cuota: qué peso tiene la alta velocidad en el tren (INE, últimos 12 meses completos).
  function trainContext(pax) {
    if (!pax || !pax.months || !pax.series) return '';
    var months = pax.months.filter(function (r) { return r.slice(1).every(validValue); }).slice(-12);
    if (months.length < 12) return '';
    var idx = function (name) { return pax.series.indexOf(name) + 1; }, sum = function (i) { return months.reduce(function (a, r) { return a + r[i]; }, 0) / 1000; };
    var av = sum(idx('Alta velocidad')), ld = sum(idx('Resto de larga distancia')), md = sum(idx('Media distancia')), ce = sum(idx('Cercanías')), total = av + ld + md + ce;
    if (!(total > 0) || idx('Alta velocidad') < 1) return '';
    var pct = function (v, d) { return decimal.format(v / d * 100) + ' %'; }, m = function (v) { return decimal.format(v) + ' M'; };
    var period = monthLabel(months[0][0]) + '–' + monthLabel(months[11][0]);
    var row = function (label, v, a, b) { return '<tr><th scope="row">' + esc(label) + '</th><td>' + m(v) + '</td><td>' + a + '</td><td>' + b + '</td></tr>'; };
    return '<p class="ferro-home__category">El tren en España · ' + esc(period) + ' (INE)</p>' +
      splashTable(['Servicio', 'Viajeros', '% del total', '% de larga dist.'], [
        row('Alta velocidad', av, pct(av, total), pct(av, av + ld)),
        row('Resto de larga distancia', ld, pct(ld, total), pct(ld, av + ld)),
        row('Media distancia', md, pct(md, total), '—'),
        row('Cercanías', ce, pct(ce, total), '—'),
        '<tr class="is-total"><th scope="row">Total</th><td>' + m(total) + '</td><td>100 %</td><td>—</td></tr>']);
  }
  // Líneas de contexto de la «i»: se omiten las que repiten lo que ya dicen las tablas de la ficha.
  var HIDE_INFO = {red: ['reference'], viajeros: ['context', 'scope'], cuota: ['context']};
  // Tarjeta compacta: etiqueta y cifra con su unidad en una línea. El contexto (categoría,
  // periodo, alcance) va en la ficha de la «i», que se abre al pasar el ratón o con el foco.
  function metricHTML(metric, all) {
    var formatted = formatMetric(metric), tipId = 'ferro-metric-info-' + String(metric.id).replace(/[^\w-]/g, '');
    var percent = /^%(?:\s|$)/.test(formatted.unit), unit = percent ? formatted.unit.slice(1).trim() : formatted.unit;
    var hide = HIDE_INFO[metric.id] || [];
    var info = [metric.category, hide.indexOf('reference') < 0 && (metric.referenceShort || metric.reference), hide.indexOf('context') < 0 && metric.contextShort, hide.indexOf('scope') < 0 && (metric.scopeShort || metric.universe)].filter(Boolean);
    if (metric.id === 'od' && validValue(metric.value)) info.splice(1, 0, number.format(metric.value) + ' pares origen–destino sin transbordo');
    var d = metric.detail, splash = d ? (metric.id === 'viajeros' ? passengersSplash(d) : metric.id === 'cuota' ? shareSplash(d, ((all || []).find(function (x) { return x.id === 'viajeros'; }) || {}).detail) :
      metric.id === 'red' ? gaugeSplash(d) : metric.id === 'estaciones' ? weekSplash(d, 'estaciones con al menos una parada') : metric.id === 'od' ? odSplash(d) : '') : '';
    var jump = metric.id === 'od' ? '<p><a class="ferro-home__splash-link" href="#fa-oferta" data-home-jump="fa-oferta">Explorar la matriz origen–destino ↓</a></p>' : metric.id === 'viajeros' ? '<p><a class="ferro-home__splash-link" href="#fa-title-viajeros" data-home-jump="fa-title-viajeros">Abrir el análisis de viajeros ↓</a></p>' : '';
    // Etiquetas largas: tamaño reducido para que quepan en una línea (clase por longitud; la CSP no admite estilos en línea).
    var len = String(metric.label).length, size = len > 28 ? ' ferro-home__label--xl' : len > 21 ? ' ferro-home__label--l' : '';
    return '<article class="ferro-home__metric" data-metric="' + esc(metric.id) + '">' +
      '<h3 class="ferro-home__label' + size + '">' + esc(metric.label) + '</h3>' +
      '<p class="ferro-home__number"><span class="ferro-home__value">' + formatted.value + '</span>' +
      '<span class="ferro-home__unit">' + (percent ? '% ' : '') + esc(unit) + '</span></p>' +
      (formatted.missing ? '<p class="ferro-home__reference">Sin dato para este periodo</p>' : '') +
      (info.length ? '<div class="ferro-home__info"><button class="ferro-home__info-button" type="button" aria-label="' + esc('Información: ' + metric.label) + '" aria-describedby="' + tipId + '">i</button>' +
        '<div class="ferro-home__info-panel' + (splash ? ' ferro-home__info-panel--splash' : '') + '" role="tooltip" id="' + tipId + '">' + info.map(function (line, i) { return '<p' + (i ? '' : ' class="ferro-home__category"') + '>' + esc(line) + '</p>'; }).join('') + splash + jump + '</div></div>' : '') +
      '</article>';
  }
  function statusHTML(message, retry) {
    return '<div class="ferro-home__status" role="status"><p>' + esc(message) + '</p>' +
      (retry ? '<button class="ferro-home__button" type="button" data-home-retry>Reintentar</button>' : '') + '</div>';
  }
  function renderMetrics(summary, options) {
    if (!summary || summary.version !== 1 || !Array.isArray(summary.metrics)) throw new Error('Resumen no compatible');
    if (!summary.metrics.length) return statusHTML('No hay indicadores disponibles en este resumen.', false);
    return '<div class="ferro-home__grid">' + summary.metrics.map(function (metric) { return metricHTML(metric, summary.metrics); }).join('') + '</div>';
  }

  // Configuraciones documentadas, no inventario de unidades asignadas a cada ruta.
  // Fuentes y decisiones de cómputo: docs/renfe-fichas-tecnicas.md.
  var renfe = 'https://grupo.renfe.com/es/es/conoce-renfe/nuestros-trenes/';
  var seatTypes = 'https://www.renfe.com/es/es/viajar/el-viaje/a-bordo/tipos-asiento';
  var trains = [
    {
      id: 'ave', name: 'AVE', family: 'Alta velocidad', model: 'S-103 · Siemens Velaro',
      about: {includes: 'AVE y los antiguos Euromed (corredor mediterráneo), que la nueva organización de Renfe integra en AVE.', differs: 'Para Renfe, es su alta velocidad con más servicios a bordo y más confort; Avlo y Avant comparten la red y el color de familia.', scope: 'Corredores de alta velocidad desde Madrid y el corredor mediterráneo; compite con OUIGO (desde 2021) e iryo (desde 2022) en los corredores abiertos a la competencia.'},
      description: 'Larga distancia de alta velocidad. La tracción se reparte bajo los coches para aprovechar el espacio interior.',
      coaches: '8', coachUnit: 'coches', seats: '404', seatUnit: 'plazas sentadas', speed: '350', speedUnit: 'km/h de diseño',
      composition: '8 coches con tracción distribuida; sin cabezas motrices independientes. Uno de los coches es cafetería.',
      classes: 'Estándar y Confort en la oferta actual. El reparto técnico de referencia conserva las denominaciones originales Club, Preferente y Turista.',
      seatRows: [['Coche 1 · Club', '37'], ['Coches 2–3 · Preferente', '103 en conjunto'], ['Coche 4 · Cafetería', 'Sin plazas de viajero en este reparto'], ['Coches 5–8 · Turista', '264 en conjunto']],
      seatNote: 'Configuración original de 404 plazas: 37 + 103 + 264. Incluye dos plazas adaptadas en Turista. Las reformas pueden modificar el reparto; no equivale al plano de un billete actual.',
      fares: {cols: ['Básico', 'Elige Estándar', 'Elige Confort', 'Prémium'], rows: [
        ['Asiento', 'Estándar (2+2)', 'Estándar (2+2)', 'XL Confort (2+1)', 'XL Confort (2+1)'],
        ['Equipaje', '3 bultos · 25 kg', '3 bultos · 25 kg', '3 bultos · 25 kg', '3 bultos · 25 kg'],
        ['Restauración', 'Extra · recogida en cafetería', 'Extra · recogida en cafetería', 'Extra · servida en el asiento', 'Incluida · servida en el asiento'],
        ['Elegir asiento', 'Extra 5 €', 'Extra 5 €', 'Extra 5 €', 'Incluido'],
        ['Cambios', 'Extra 10 €', '1.º gratis', '1.º gratis', 'Ilimitados'],
        ['Anulación', 'No', '70 %', '70 %', 'Hasta 100 %'],
        ['Sala Club', 'No', 'No', 'No', 'Incluida'],
        ['Mascota ≤ 10 kg', 'Extra 10 €', 'Extra 10 €', 'Extra 10 €', 'Incluida']],
        note: 'Billetes de AVE y Larga Distancia para viajar hasta el 24 de enero de 2027; desde el 25 de enero Renfe cambia condiciones y extras. Equipaje de mano: hasta 3 bultos que no superen 25 kg ni 290 cm en total (máximo 85 × 55 × 35 cm cada uno). En el S-106 la disposición es 3+2 (Estándar) y 2+2 (Confort). Con todos los asientos: butaca reclinable, luz de lectura, enchufe y wifi PlayRenfe.',
        sources: [['Renfe · todos los billetes', 'https://www.renfe.com/es/es/viajar/prepara-tu-viaje/billetes-ave-y-largadistancia/todos-los-billetes.html'], ['Renfe · equipaje', 'https://www.renfe.com/es/es/viajar/informacion-util/equipajes']]},
      technical: [['Velocidad comercial de referencia', '300 km/h (Nertus)'], ['Longitud', '200 m'], ['Ancho de vía', '1.435 mm · fijo'], ['Alimentación y potencia', '25 kV CA · 8.800 kW'], ['Accesibilidad', '2 plazas para silla de ruedas y aseo adaptado']],
      sources: [['Renfe · S-103', renfe + 's-103'], ['Siemens · reparto original (p. 109)', 'https://adfersit.pt/site/revista-fer-xxi/ferxxi28.pdf#page=111'], ['Nertus · velocidad comercial', 'https://www.nertus.es/es/node/2'], ['Renfe · tipos de asiento', seatTypes]]
    },
    {
      id: 'avlo', name: 'Avlo', family: 'Alta velocidad', model: 'S-106 · Talgo Avril',
      about: {includes: 'Avlo.', differs: 'La alta velocidad de Renfe a precio más asequible, con lo esencial: tarifa básica y clase única; cambios y extras se pagan aparte.', scope: 'Algunos corredores de alta velocidad con competencia; mismo tipo de línea que AVE.'},
      description: 'Alta velocidad de precio reducido. La configuración de alta capacidad reúne todas las plazas en una sola clase.',
      coaches: '12', coachUnit: 'coches + 2 motrices', seats: '581', seatUnit: 'plazas sentadas', speed: '330', speedUnit: 'km/h máx. técnica',
      composition: '12 coches de viajeros entre dos cabezas motrices. Las motrices no se cuentan como coches de viajeros.',
      classes: 'Clase única. La ficha técnica de Renfe describe la versión Avlo como monoclase.',
      seatRows: [['Clase única · tren completo', '581'], ['Reparto por coche', 'No publicado en la ficha consultada']],
      seatNote: '581 corresponde a la versión Avlo de alta capacidad del S-106. Otras series y configuraciones pueden prestar el mismo servicio. La velocidad efectiva depende de la línea y de la autorización de circulación.',
      fares: {cols: ['Clase única'], rows: [
        ['Asiento', 'Estándar · clase única'],
        ['Equipaje incluido', '1 bolso o mochila (36 × 27 × 25 cm) + 1 maleta de cabina (55 × 35 × 25 cm)'],
        ['Equipaje adicional', 'De pago: 1 pieza de hasta 85 × 60 × 35 cm'],
        ['Cambios y extras', 'De pago, aparte de la tarifa básica']],
        note: 'Política de equipaje más restrictiva que AVE. Consultado en renfe.com el 10 de diciembre de 2026.',
        sources: [['Renfe · equipaje (Avlo)', 'https://www.renfe.com/es/es/viajar/informacion-util/equipajes']]},
      technical: [['Longitud', '202 m'], ['Ancho de vía', '1.435 mm fijo o 1.435/1.668 mm variable, según versión'], ['Tracción', 'Eléctrica · dos cabezas motrices'], ['Accesibilidad', 'Coche accesible con 2 plazas y aseo PMR']],
      sources: [['Renfe · S-106', renfe + 's-106']]
    },
    {
      id: 'avant', name: 'Avant', family: 'Alta velocidad', model: 'S-104 · Alstom–CAF',
      about: {includes: 'Avant.', differs: 'Alta velocidad para trayectos cortos entre ciudades cercanas: frecuentes y con abonos para quien viaja a diario.', scope: 'Relaciones regionales sobre la red de alta velocidad (por ejemplo, Madrid–Toledo o Barcelona–Lleida). Servicio de obligación de servicio público (OSP).'},
      description: 'Alta velocidad para trayectos de media distancia. Un tren compacto pensado para conectar ciudades cercanas.',
      coaches: '4', coachUnit: 'coches', seats: '237', seatUnit: 'plazas, incluida 1 PMR', speed: '250', speedUnit: 'km/h comerciales máx.',
      composition: '4 coches autopropulsados. La ficha técnica admite hasta tres unidades acopladas.',
      classes: 'El servicio Avant se comercializa en clase única. El reparto por coche procede de la configuración técnica publicada del S-104.',
      seatRows: [['Coche 1', '31'], ['Coche 2', '67 + 1 PMR'], ['Coche 3', '74'], ['Coche 4', '64']],
      seatNote: '236 asientos + 1 plaza PMR = 237. La ficha original utiliza las denominaciones Preferente y Turista para este reparto; no son las clases de venta actuales de Avant.',
      fares: {cols: ['Clase única'], rows: [
        ['Asiento', 'Clase única'],
        ['Equipaje', '3 bultos · 25 kg y 290 cm en total'],
        ['Para quien viaja a diario', 'Abonos y bonos de trayecto']],
        note: 'Avant no tiene billetes Básico, Elige ni Prémium: es un servicio de clase única pensado para trayectos cortos y frecuentes.',
        sources: [['Renfe · equipaje', 'https://www.renfe.com/es/es/viajar/informacion-util/equipajes']]},
      technical: [['Velocidad máxima técnica', '270 km/h; comercial: 250 km/h'], ['Ancho de vía', '1.435 mm · fijo'], ['Alimentación y potencia', '25 kV CA · 4.000 kW'], ['Tracción', 'Distribuida · 8 motores']],
      sources: [['Renfe · S-104', 'https://grupo.renfe.com/es/eu/conoce-renfe/gure-trenak/s-104'], ['Renfe · Avant en clase única', 'https://embed-rech-01.dialog.cm/clubrenfe/docs/club_renfe_119']]
    },
    {
      id: 'intercity', name: 'Intercity', family: 'Larga y media distancia', model: 'S-130 · Talgo–Bombardier',
      about: {includes: 'Intercity y Alvia: en la nueva organización de Renfe (desde el 13 de noviembre de 2026) Alvia se integra en Intercity; los billetes con el nuevo nombre son para viajar desde el 25 de enero de 2027.', differs: 'Viajes entre ciudades con recorridos más directos y menos paradas que un regional. Muchos combinan red convencional y de alta velocidad.', scope: 'Largas distancias entre ciudades, de ámbito estatal.'},
      description: 'Conexiones entre ciudades con pocas paradas. El cambio de ancho permite enlazar la alta velocidad con la red convencional.',
      coaches: '11', coachUnit: 'coches + 2 motrices', seats: '299', seatUnit: 'plazas sentadas', speed: '250', speedUnit: 'km/h máx. en ancho UIC',
      composition: '11 coches Talgo: 3 Preferente, 1 cafetería y 7 Turista, entre dos cabezas motrices.',
      classes: 'Estándar y Confort en la oferta actual. Renfe publica el reparto técnico como Turista y Preferente.',
      seatRows: [['3 coches Preferente', '63 en conjunto, incluida 1 PMR'], ['7 coches Turista', '236 en conjunto'], ['1 coche Cafetería', 'Sin plazas de viajero en este reparto']],
      seatNote: '63 + 236 = 299 plazas por tren. El reparto por cada coche individual no se detalla en la fuente. Alvia se integra en Intercity con la nueva organización de Renfe.',
      technical: [['Velocidad máxima técnica en ancho ibérico', '220 km/h según la tabla técnica de Renfe'], ['Longitud', '184,158 m'], ['Ancho de vía', 'Variable · 1.435/1.668 mm'], ['Alimentación', '25 kV CA / 3 kV CC'], ['Potencia', '4.800 kW CA / 4.000 kW CC']],
      sources: [['Renfe · S-130', renfe + 's-130'], ['Renfe · tipos de asiento', seatTypes]]
    },
    {
      id: 'regional', name: 'Regional', family: 'Larga y media distancia', model: 'S-449 · CAF',
      about: {includes: 'Media Distancia, Regional, Regional Exprés y Proximidad, que la nueva organización de Renfe agrupa bajo «Regional», y los regionales de Rodalies de Catalunya (R11–R16).', differs: 'Red más capilar y más paradas: conecta ciudades con las localidades intermedias.', scope: 'Ámbito autonómico o entre comunidades vecinas. Servicio OSP, financiado por el Estado o por las comunidades.'},
      description: 'Más paradas para conectar ciudades y localidades. Este ejemplo eléctrico de media distancia incorpora un coche central de piso bajo.',
      coaches: '5', coachUnit: 'coches', seats: '260', seatUnit: 'asientos + 1 plaza PMR', speed: '160', speedUnit: 'km/h máx. en ancho ibérico',
      composition: '5 coches articulados: A1–A4–A3–A5–A2. A3 es el coche central accesible.',
      classes: 'Clase única, con asientos reclinables, mesas y enchufes.',
      seatRows: [['A1 · Extremo', '60'], ['A4 · Intermedio', '56'], ['A3 · Central accesible', '28 + 1 PMR'], ['A5 · Intermedio', '56'], ['A2 · Extremo', '60']],
      seatNote: 'El reparto detallado suma 260 asientos + 1 PMR; no se añaden los dos estrapontines citados por Renfe. El resumen de esa misma página indica 258 + 1 PMR: aquí se usa el desglose por coche, sin ocultar la discrepancia.',
      technical: [['Ancho de vía', '1.668 mm · ibérico'], ['Alimentación y potencia', '3 kV CC · 2.400 kW'], ['Composición múltiple', 'Hasta 3 unidades · 15 coches'], ['Accesibilidad', 'Coche central de piso bajo y aseo adaptado']],
      sources: [['Renfe · S-449 y reparto por coche', renfe + 'r449']]
    },
    {
      id: 'cercanias', name: 'Cercanías', family: 'Movilidad metropolitana', model: 'S-465 · Civia de 5 coches',
      about: {includes: 'Cercanías y Rodalies, por núcleos metropolitanos con líneas numeradas (C1, R2…).', differs: 'Une cada gran ciudad con su área metropolitana: alta frecuencia y estaciones cerca de casa, del trabajo y del centro.', scope: 'Movilidad cotidiana dentro de cada área metropolitana. Servicio OSP.'},
      description: 'Movilidad cotidiana con paradas frecuentes. Combina asientos y espacios para viajar de pie en recorridos metropolitanos.',
      coaches: '5', coachUnit: 'coches', seats: '997', seatUnit: 'plazas totales de referencia', speed: '120', speedUnit: 'km/h máx.',
      composition: 'Civia de 5 coches. La familia también dispone de composiciones de distinta longitud.',
      classes: 'Clase única. La capacidad total incluye viajeros sentados y de pie.',
      seatRows: [['Plazas sentadas · tren completo', '277'], ['Plazas de pie · tren completo', '720'], ['Capacidad total de referencia', '997']],
      seatNote: 'Referencia de 4 viajeros de pie por m². Renfe también cita 757 plazas con 480 de pie, por lo que 997 no debe tratarse como una capacidad universal. No se publica aquí un reparto individual por coche.',
      technical: [['Ancho de vía', '1.668 mm · ibérico'], ['Alimentación', '3 kV CC'], ['Accesibilidad', 'Coche intermedio de piso bajo y aseo'], ['Frenado', 'Regenerativo y reostático']],
      sources: [['Renfe · Civia S-465', 'https://www.renfe.com/es/es/cercanias/cercanias-madrid/rodajes/unidad-465'], ['Rodalies · datos Civia', 'https://rodalies.gencat.cat/es/sobre-rodalies/tipus_de_trens/servei_rodalia_barcelona/civia/']]
    },
    {
      id: 'mercancias', name: 'Mercancías', family: 'Transporte de carga', model: 'S-253 · Bombardier Traxx', offer: false, logo: false, image: false,
      about: {includes: 'Locomotoras de Renfe Mercancías: la S-253, la más moderna, y la veterana S-251.', differs: 'No llevan viajeros: lo que cuenta es la potencia, la carga que arrastran en rampa y la disponibilidad de la flota.', scope: 'Red de ancho ibérico electrificada a 3 kV; sector abierto a la competencia.'},
      description: 'Locomotoras eléctricas para trenes de carga. La S-253 renovó el parque en 2008: más potencia, más carga por tren y menos averías.',
      metrics: [['100', 'locomotoras S-253'], ['5.400', 'kW por locomotora'], ['140', 'km/h máx.']],
      composition: 'Locomotora aislada de cuatro ejes (S-253) que arrastra composiciones de vagones; puede circular en mando múltiple.',
      classes: 'Sin plazas de viajero.',
      seatRows: [['Disponibilidad prevista', '95 % (25 % el material anterior)'], ['Kilómetros entre incidencias', '250.000 (33.000 antes)'], ['Carga en la misma rampa', '+30 % frente a la flota anterior']],
      seatNote: 'Objetivos de la compra de 2006 según Renfe, no mediciones publicadas de la explotación actual.',
      technical: [['Ancho de vía', '1.668 mm · preparada para bogies UIC'], ['Alimentación', '3 kV CC · monotensión'], ['Tracción', 'IGBT · control Mitrac'], ['Familia', 'Bombardier Traxx, 3.ª generación']],
      sources: [['Renfe · nuestros trenes', renfe]]
    },
    {
      id: 'turisticos', name: 'Trenes turísticos', family: 'Turismo de lujo', model: '4 trenes · red de ancho métrico y Andalucía', offer: false, logo: false, art: 'turisticos/transcantabrico-transparent.png', artName: 'Transcantábrico Gran Lujo',
      about: {includes: 'Transcantábrico Gran Lujo, Costa Verde Express, El Expreso de La Robla y Al Ándalus.', differs: 'Cruceros en tren de varios días: el billete incluye alojamiento a bordo, comidas, visitas y autocar de apoyo.', scope: 'Cornisa cantábrica y León por la antigua red de Feve; Al Ándalus, por Andalucía.'},
      description: 'Hoteles sobre raíles para viajes de varios días. Pocas plazas, precio por paquete y temporada: no se miden en trenes al día.',
      metrics: [['4', 'trenes'], ['64', 'plazas máx. (Al Ándalus)'], ['2–6', 'días por crucero']],
      composition: 'Coches salón, restaurante y pub, coches suite o de literas y furgones de energía. El tren duerme detenido en estación.',
      classes: 'Suites y compartimentos, no asientos. Cada tren tiene sus propios tipos de alojamiento.',
      seatRows: [['Al Ándalus', '32 suites · 64 plazas'], ['El Expreso de La Robla', '28 compartimentos de 2 literas · 56 plazas (cálculo)'], ['Transcantábrico Gran Lujo', 'Suites Gran Lujo y Junior · plazas no publicadas'], ['Costa Verde Express', 'Suites Gran Clase · plazas no publicadas']],
      seatNote: 'Las 56 plazas de La Robla salen de multiplicar 4 coches × 7 compartimentos × 2 literas; Renfe no publica la cifra. Del Transcantábrico y del Costa Verde Express no publica la capacidad.',
      technical: [['Operación', 'Renfe Trenes Turísticos de Lujo (antigua Feve)'], ['Producto', 'Paquete con alojamiento, comidas, visitas y autocar']],
      members: [
        {name: 'Transcantábrico Gran Lujo', image: 'turisticos/transcantabrico-transparent.png', facts: [['Desde', 'Hace más de 30 años · el más veterano de España'], ['Coches salón', 'Pullman originales de 1923'], ['Alojamiento', 'Suites Gran Lujo (salón, dormitorio y baño) y Junior'], ['Ruta', 'Cornisa cantábrica']], src: renfe + 'tren-transcantabrico'},
        {name: 'Costa Verde Express', image: 'turisticos/costa-verde-express-transparent.png', facts: [['Duración', '6 días y 5 noches'], ['Coches salón', '4, uno con bar y pista de baile; coche pub y restaurante'], ['Alojamiento', 'Suites Gran Clase con baño'], ['Ruta', 'País Vasco, Cantabria, Asturias y Galicia']], src: renfe + 'costa-verde-express'},
        {name: 'El Expreso de La Robla', image: 'turisticos/expreso-la-robla-transparent.png', facts: [['Duración', '4 días (3 noches) o 2 días'], ['Composición', '3 coches salón y 4 coches cama de 7 compartimentos'], ['Alojamiento', 'Literas con baño en cada compartimento'], ['Rutas', 'Bilbao–León (línea de La Robla), Gijón–Santiago y Gijón–Ribadeo']], src: renfe + 'expreso-de-la-robla'},
        {name: 'Al Ándalus', image: 'turisticos/al-andalus-transparent.png', facts: [['Capacidad', '64 plazas en 32 suites (12 estándar y 20 superiores)'], ['Composición', '4 coches salón (1928 y 1930) y 7 coches suite'], ['Origen', '5 coches suite construidos en Francia a finales de los años 20'], ['Ruta', 'Andalucía']], src: renfe + 'tren-al-andalus'}
      ],
      sources: [['Renfe · nuestros trenes', renfe]]
    }
  ];
  // Series de la flota: conjunto abierto «Fichas de nuestros trenes» de Renfe (data.renfe.com,
  // recurso 4877096a-160f-4fb2-925d-d261b51a065f, publicado en abril de 2020). Cada fila conserva
  // el valor tal como lo devuelve la API, en este orden: _id, modelo, propósito, ancho, velocidad,
  // motores, potencia, tensión, masa, longitud, plazas sentadas, señalización, constructor y
  // unidades construidas. El formato se normaliza al pintar (seriesValue).
  // Revisión a 11 de diciembre de 2026 en seriesUpdates y seriesNew; criterios en
  // docs/renfe-fichas-tecnicas.md. Lo no contrastado conserva el dato de 2020 y lo dice.
  var seriesSource = 'https://data.renfe.com/dataset/fichas-nuestros-trenes';
  var seriesRows = [
    [1, 'AVE Serie 100', 'Pasajeros - Alta Velocidad', '1,435 m', '300 Km/h', '8 asíncronos', '8800 KW', '25 KV', '329,6 T', '200,15 m', '347', 'LZB - ASFA', 'Alstom', '22'],
    [2, 'AVE Serie 102', 'Pasajeros - Alta Velocidad', '1,435 m', '330 Km/h', '8 asíncronos', '8800 KW', '25 KV', '322 T', '200 m', '334', 'ERTMS - LZB - ASFA', 'Talgo - Bombardier', '16'],
    [3, 'AVE Serie 112', 'Pasajeros - Alta Velocidad', '1,435 m', '330 Km/h', '8 asíncronos', '8800 KW', '25 KV', '322 T', '200 m', '365', 'ERTMS - LZB - ASFA', 'Talgo - Bombardier', '30'],
    [4, 'AVE Serie 103', 'Pasajeros - Alta Velocidad', '1,435 m', '350 Km/h', '16 asíncronos', '8800 KW', '25 KV', '425 T', '200 m', '405', 'ERTMS - LZB - ASFA', 'Siemens', '26'],
    [5, 'AVLO Serie 112M', 'Pasajeros - Alta Velocidad', '1,435 m', '300 Km/h', '8 asíncronos', '8800 KW', '25 KV', '322 T', '200 m', '438', 'ERTMS - LZB - ASFA', 'Talgo - Bombardier', '3'],
    [6, 'Alvia Serie 120', 'Pasajeros - Larga distancia', '1,435 m - 1,668 m', '250 Km/h - 220 Km/h', '8 asíncronos', '4400 KW', '25 KV - 3 KV', '247 T', '107,36 m', '238', 'ASFA - ERTMS - AVE', 'CAF - Alstom', '28'],
    [7, 'Alvia Serie 130', 'Pasajeros - Larga distancia', '1,435 m - 1,668 m', '250 Km/h - 220 Km/h', '8 asíncronos', '4800 KW', '25 KV - 3 KV', '312 T', '184,16 m', '299', 'ERTMS - LZB - ASFA - ATP', 'Talgo - Bombardier', '45'],
    [8, 'Alvia Serie 730 (híbrido)', 'Pasajeros - Larga distancia', '1,435 m - 1,668 m', '250 Km/h - 220 Km/h - 180 Km /h', '8 asíncronos + 2 MTU 12V 4000R43L', '4800 KW - 4000 KW - 3600 KW', '25 KV - 3 KV', '384 T', '186 m', '262', 'ERTMS - LZB - ASFA-EBICAB', 'Talgo - Bombardier', '13'],
    [9, 'Avant Serie 104', 'Pasajeros - Media distancia - Alta Velocidad', '1,435 m', '250 Km /h', '8 asíncronos', '4000 KW', '25 KV', '221,5 T', '107,10 m', '237', 'ERTMS - LZB - ASFA', 'CAF - Alstom', '20'],
    [10, 'Avant Serie 114', 'Pasajeros - Media distancia - Alta Velocidad', '1,435 m', '250 Km /h', '8 asíncronos', '4000 KW', '25 KV', '228,8 T', '105,52 m', '238', 'ERTMS - LZB - ASFA', 'CAF - Alstom', '13'],
    [11, 'Avant Serie 121', 'Pasajeros - Media distancia - Alta Velocidad', '1,435 m - 1,668 m', '250 Km/h - 220 Km/h', '8 asíncronos', '4000 KW - 2500 KW', '25 KV - 3 KV', '251,3 T', '107,36 m', '282', 'ASFA - ERTMS - AVE', 'CAF - Alstom', '29'],
    [12, 'Media Distancia R-448', 'Pasajeros - Media distancia', '1,668 m', '160 Km/h', '4 MB 3165 C', '1160 KW', '3 KV', '151 T', '78,53 m', '238', 'ASFA', 'CAF - Alstom', '31'],
    [13, 'Media Distancia R-449', 'Pasajeros - Media distancia', '1,668 m', '160 Km/h', '6 asíncronos', '2400 KW', '3 KV', '172,2 T', '98,97 m', '257', 'ASFA, comunicación tren tierra y GSM-R', 'CAF - Alstom', '57'],
    [14, 'Media Distancia R-470', 'Pasajeros - Media distancia', '1,668 m', '140 Km/h', '4 MB 3165 C', '1160 KW', '3 KV', '156 T', '79,59 m', '221', 'ASFA', 'CAF - Alstom - Bombardier', '57'],
    [15, 'Media Distancia R-592', 'Pasajeros - Media distancia', '1,668 m', '120 Km/h - 140 Km/h', '4 Man BTXUE 3256', '840 KW - 1000 KW', '', '131 T', '70, 21 m', '228', 'ASFA', 'Macosa - Alstom', '45'],
    [16, 'Media Distancia R-592', 'Pasajeros - Cercanías', '1,668 m', '120 Km/h', '4 Man D 2866 LUE', '1000 KW', '', '131 T', '70, 21 m', '200', 'ASFA', 'TCR Valladolid', '23'],
    [17, 'Media Distancia R-594', 'Pasajeros - Media distancia', '1,668 m', '160 Km/h', '4 Man D 2866 LUE 602', '1200 KW', '', '90,47 T', '47,74 m', '123/105', 'ASFA', 'CAF - Bombardier', '23'],
    [18, 'Media Distancia R-598', 'Pasajeros - Media distancia', '1,668 m', '160 Km/h', '4 Man D 2876 LUE 605', '1352 KW', '', '151,8 T', '75,93 m', '169', 'ASFA', 'CAF', '21'],
    [19, 'Media Distancia R-599', 'Pasajeros - Media distancia', '1,668 m', '160 Km/h', '4 Man D 2876 LUE 623', '1400 KW', '', '157 T', '75,98 m', '181', 'ASFA, comunicación tren tierra y GSM-R', 'CAF', '50'],
    [20, 'Civia Serie 462', 'Pasajeros - Cercanías', '1,668 m', '120 Km/h', '4 asíncronos', '1270 KW', '3 KV', '80 T', '44,80 m', '126', 'ERTMS - LZB - ASFA', 'CAF - Siemens - Alstom - Bombardier', '14'],
    [21, 'Civia Serie 463', 'Pasajeros - Cercanías', '1,668 m', '120 Km/h', '4 asíncronos', '1400 KW', '3 KV', '105,8 T', '65,55 m', '184', 'ERTMS - LZB - ASFA', 'CAF - Siemens - Alstom', '83'],
    [22, 'Civia Serie 464', 'Pasajeros - Cercanías', '1,668 m', '120 Km/h', '6 asíncronos', '2100 KW', '3 KV', '131,5 T', '80,30 m', '223', 'ERTMS - LZB - ASFA', 'CAF - Siemens - Alstom', '80'],
    [23, 'Civia Serie 465', 'Pasajeros - Cercanías', '1,668 m', '120 Km/h', '8 asíncronos', '2200 KW', '3 KV', '157,3 T', '98,05 m', '277', 'ERTMS - LZB - ASFA', 'CAF - Siemens - Alstom', '60'],
    [24, 'Cercanías 442', 'Pasajeros - Cercanías', '1,000 m', '60 Km/h', '4 FRG 3033', '620 KW', '1,5 KV', '63 T', '36,14 m', '88', 'ASFA', 'MTM - Brown Boveri - Schlieren', '6'],
    [25, 'Cercanías 446', 'Pasajeros - Cercanías', '1,668 m', '100 Km/h', '8 asíncronos', '2400 KW', '3 KV', '166,6 T', '75,99 m', '202', 'ASFA y LZB', 'MTM - CAF - GEE - Macosa - WESA', '170'],
    [26, 'Cercanías 447', 'Pasajeros - Cercanías', '1,668 m', '120 Km/h', '8 asíncronos', '2400 KW', '3 KV', '162,5 T', '75,99 m', '234', 'ASFA', 'CAF - Alstom - Siemens - ABB - Adtranz', '183'],
    [27, 'Cercanías 450', 'Pasajeros - Cercanías', '1,668 m', '140 Km/h', '8 asíncronos', '2960 KW', '3 KV', '350,8 T', '159,40 m', '1008', 'ASFA', 'CAF - Alstom', '24'],
    [28, 'Cercanías 451', 'Pasajeros - Cercanías', '1,668 m', '140 Km/h', '4 asíncronos', '1480 KW', '3 KV', '177,6 T', '80,58 m', '498', 'ASFA', 'CAF - Alstom', '12'],
    [29, 'Feve - Serie UTDE-2400', 'Pasajeros - Cercanías - Media distancia', '1,000 m', '80 Km/h', '2 Volvo A.H10A-360', '537 KW', '', '67,75 T', '34,3 m', '64', 'ASFA', 'MTM', '8'],
    [30, 'Feve - Serie UTDH-2600', 'Pasajeros - Cercanías', '1,000 m', '80 Km/h', '1 Volvo THD 101 GB', '166 KW', '', '53,46 T', '35,29 m', '99', 'ASFA', 'Sunsundegui - CAF', '12'],
    [31, 'Feve - Serie UTDH-2700', 'Pasajeros - Cercanías - Media distancia', '1,000 m', '100 Km/h', '1 MTU 0M 460 HLA-6H1800.R84', '390 KW', '', '66,85 T', '35 m', '80', 'ASFA', 'Sunsundegui - CAF', '17'],
    [32, 'Feve - Serie UTDH-2900', 'Pasajeros - Cercanías', '1,000 m', '100 Km/h', '1 MTU 0M 460 HLA-6H1800.R84', '390 KW', '', '33,78 T', '17 m', '30', 'ASFA', 'Sunsundegui - CAF', '12'],
    [33, 'Feve - Serie UTE 3300', 'Pasajeros - Cercanías', '1,000 m', '100 Km/h', '4 asíncronos', '660 KW', '1,5 KV', '56,6 T', '45,72 m', '72', 'ASFA', 'Sunsundegui - CAF', '12'],
    [34, 'Feve - Serie UTE 3500', 'Pasajeros - Cercanías', '1,000 m', '80 Km/h', '4 TA 6788-H', '660 KW', '1,5 KV', '56,6 T', '45,72 m', '72', 'ASFA', 'Sunsundegui - CAF', '9'],
    [35, 'Feve - Serie UTE 3600', 'Pasajeros - Cercanías', '1,000 m', '100 Km/h', '2 Siemens TB 2223-0GB03', '420 KW', '1,5 KV', '56,5 T', '35,3 m', '99', 'ASFA', 'Sunsundegui - Siemens', '21'],
    [36, 'Feve - Serie UTE 3800', 'Pasajeros - Cercanías', '1,000 m', '100 Km/h', '4 TA 6788-R 1', '588 KW', '1,5 KV', '54 T', '32 m', '134', 'ASFA', 'CAF', '16'],
    [37, 'Trenhotel', 'Pasajeros - Larga distancia', '1,435 m - 1,668 m', '220 Km/h', '', '', '3 KV - 1,5 KV', '359 T', '260,92 m', 'Variable', 'ASFA', 'Talgo - Renfe', '10'],
    [38, 'Mercancías S253', 'Mercancías', '1,668 m', '140 Km/h', '4 asíncronos', '5400 KW', '3 KV', '87 T', '18,90 m', '', 'ASFA - ERTMS', 'Bombardier', '100']
  ];
  var seriesDiesel = [15, 16, 17, 18, 19, 29, 30, 31, 32];
  var renfeTrains = 'https://grupo.renfe.com/es/es/conoce-renfe/nuestros-trenes';
  // Cambios contrastados entre abril de 2020 y el 11 de diciembre de 2026. set sustituye el valor
  // mostrado (el de la API queda en la nota); status: actualizada (cambia un valor), novedad
  // (hecho nuevo sin cambiar valores), renovacion o baja.
  var seriesUpdates = {
    1: {status: 'actualizada', set: {10: '329 / 332', 13: '22'}, note: 'La ficha vigente de Renfe da 329 plazas (332 tras añadir tres en Club) y 22 unidades en servicio de las 24 construidas; el conjunto abierto indicaba 347 plazas.', src: [['Renfe · S-100', renfeTrains + '/s-100']]},
    3: {status: 'actualizada', set: {13: '25'}, note: 'Renfe ha remodelado 5 de las 30 unidades construidas para Avlo (serie 112M); quedan 25 en AVE.', src: [['Renfe · nuestros trenes', renfeTrains]]},
    5: {status: 'actualizada', set: {13: '5'}, note: 'En 2020 había 3 unidades remodeladas; Renfe cita ahora 5, en clase única y sin cafetería.', src: [['Renfe · nuestros trenes', renfeTrains]]},
    25: {status: 'renovacion', note: 'Los Stadler de gran capacidad empezaron a sustituir flota en Madrid el 31 de agosto de 2026. El calendario de bajas por serie no es oficial: un documento sindical sitúa la retirada de las series 446 y 450 entre 2026 y 2031.', src: [['La Moncloa · 31/08/2026', 'https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/transportes-movilidad-sostenible/paginas/2026/310826-transportes-trenes-cercanias-madrid.aspx']]},
    27: {status: 'renovacion', note: 'Afectada por la renovación de Cercanías Madrid iniciada el 31 de agosto de 2026; su retirada (2026–2031) solo consta en un documento sindical, no en una fuente oficial.', src: [['La Moncloa · 31/08/2026', 'https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/transportes-movilidad-sostenible/paginas/2026/310826-transportes-trenes-cercanias-madrid.aspx']]},
    37: {status: 'baja', set: {13: 'Sin servicio'}, note: 'Renfe suspendió los Trenhotel en marzo de 2020 y no los ha recuperado; no figura entre los seis servicios de la nueva organización de Renfe.', src: [['Trenhotel · historia del servicio', 'https://en.wikipedia.org/wiki/Trenhotel'], ['Renfe · nueva organización', 'https://trenes.renfe.com/']]},
    38: {status: 'novedad', note: 'Renfe Mercancías adjudicó a Alstom la instalación de ERTMS Baseline 3 en 28 locomotoras de la serie. No consta una cifra oficial de unidades en servicio a diciembre de 2026.', src: [['Eurailpress · ERTMS en la 253', 'https://eurailpress.de/en/railimpacts/train-operators/detail/news/ertms-for-class-253-locomotives.html']]}
  };
  // Series nuevas, posteriores al conjunto de 2020. Sin _id: no están en la API.
  var seriesNew = {
    s106: {row: ['nueva', 'Serie 106 · Talgo Avril', 'Pasajeros - Alta Velocidad (AVE y Avlo)', '1.435 mm fijo (15) · 1.435/1.668 mm variable (15)', '330 km/h', '', '8.000 kW a 25 kV · 6.500 kW a 3 kV · 4.300 kW a 1,5 kV', '25 kV CA · 3 kV CC · 1,5 kV CC', '325 t (ancho fijo)', '202 m', '507 / 581', 'ERTMS · ASFA', 'Talgo', '30'],
      status: 'nueva', note: 'En servicio desde mayo de 2024: 2 cabezas motrices y 12 coches, con 507 plazas como AVE o 581 como Avlo; 30 unidades, 15 de ancho fijo y 15 de ancho variable. En julio de 2026 Renfe y Talgo acordaron pasar a ancho variable las 15 unidades de ancho fijo. Tras detectar fisuras en bogies, Renfe retiró en septiembre de 2026 seis de las doce de ancho fijo que circulaban (dato de prensa). Motores: no publicado en la ficha de Renfe; señalización según fuentes secundarias.',
      src: [['Renfe · S-106', renfeTrains + '/s-106'], ['Acuerdo Renfe–Talgo', 'https://vialibre-ffe.com/noticias.asp?not=49146&cs=empr']]},
    s453: {row: ['nueva', 'Serie 453 · Stadler T100 y T200', 'Pasajeros - Cercanías (Madrid)', '1.668 mm', '', '', '', '3 kV CC', '', '100 m (T100) · 200 m (T200)', '916 / 1.883', '', 'Stadler', '79'],
      status: 'nueva', note: '79 trenes contratados; los 2 primeros entraron en servicio el 31 de agosto de 2026 en la C-7. Capacidad total: 916 viajeros la T100 y 1.883 la T200. Coches de uno y dos pisos: 4 en la T100 y 8 en la T200, el tren de composición única más grande de Renfe. Las plazas son capacidad total con viajeros de pie; las sentadas no se han publicado. Renfe prevé 9 T100 y 8 T200 en 2026. Ancho y tensión son los de la red de Cercanías Madrid por la que circula; velocidad, motores, potencia, masa y señalización no constan en la fuente oficial.',
      src: [['La Moncloa · 31/08/2026', 'https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/transportes-movilidad-sostenible/paginas/2026/310826-transportes-trenes-cercanias-madrid.aspx']]}
  };
  seriesNew.s251 = {row: ['nueva', 'Mercancías S-251', 'Mercancías', '1.668 mm', '140 km/h', '', '', '3 kV CC', '', '', '', 'ASFA', 'Mitsubishi (MELCO) · CAF · Macosa', ''],
    status: 'nueva', note: 'No figura en el conjunto abierto de 2020. Deriva de la EF66 de los ferrocarriles nacionales japoneses; se recibió entre 1982 y 1984. La velocidad máxima se limitó de 160 a 140 km/h por problemas de estabilidad del bogie central. Renfe no publica en su ficha cuántas siguen en servicio.',
    src: [['Renfe · nuestros trenes', renfeTrains]]};
  // Ficha de Renfe («Nuestros trenes», consultada el 15 de diciembre de 2026) con lo que importa al analizar la
  // oferta: capacidad, composición y acoplamiento (una doble composición duplica las plazas), velocidad, flota,
  // antigüedad e interoperabilidad (ancho y tensión dicen por dónde puede circular). El resto va en «full».
  // «warn» recoge cifras que no cuadran dentro de la propia fuente o con el conjunto abierto: se muestran, no se corrigen.
  // group: agrupación de la web de Renfe (av, variable, cercanias, mercancias).
  var sheets = {
    1: {group: 'av', since: '1992', comp: '8 coches + 2 cabezas motrices', mult: 'Doble composición (16 coches)', seats: '329 (332 tras la reforma de Club)', speed: '300 km/h', units: '22 en servicio', gauge: '1.435 mm · 25 kV CA y 3 kV CC', pmr: 'Aseo adaptado; apoyabrazos abatibles',
      full: [['Potencia', '8.800 kW a 25 kV · 5.400 kW a 3 kV'], ['Motores', '8 trifásicos síncronos autopilotados de 1.100 kW'], ['Masa', '392,6 t en vacío · 421,5 t con carga normal'], ['Longitud', '200,15 m'], ['Carga por eje', '17,2 t'], ['Señalización', 'LZB y ASFA'], ['Constructor', 'Alstom'], ['Clases', 'Preferente, Turista y cafetería']],
      warn: ['La ficha da 8 motores síncronos; el conjunto abierto de 2020, 8 asíncronos.']},
    2: {group: 'av', since: '2005', comp: '12 coches Talgo + 2 cabezas motrices', seats: '316', speed: '330 km/h', units: '16', gauge: '1.435 mm · 25 kV CA', full: [['Potencia', '2 × 4.000 kW'], ['Masa', '322 t'], ['Longitud', '200 m'], ['Peso por eje', '17 t'], ['Altura del piso', '0,756 m'], ['Señalización', 'ERTMS N1 y N2 · LZB · ASFA'], ['Constructor', 'Talgo · Bombardier'], ['Primer servicio', '26 feb 2005, Madrid–Zaragoza–Lleida']],
      warn: ['Plazas: 316 en la ficha frente a 334 en el conjunto de 2020.', 'Potencia: 2 × 4.000 kW (8.000 kW) en la ficha frente a 8.800 kW en el conjunto de 2020; 8.800 kW es la potencia de su freno de recuperación.']},
    3: {group: 'av', since: '2008', comp: '12 coches Talgo + 2 cabezas motrices', seats: '353', speed: '330 km/h', units: '30 encargadas · 25 en AVE', gauge: '1.435 mm · 25 kV CA', full: [['Diferencias con la 102', 'Más plazas Turista, mejor acceso PMR y menos peso'], ['Señalización', 'ERTMS N1 y N2 · LZB · ASFA'], ['Constructor', 'Talgo · Bombardier']],
      warn: ['Plazas: 353 en la ficha frente a 365 en el conjunto de 2020.']},
    4: {group: 'av', since: '2007', comp: '8 coches · tracción distribuida', mult: 'Doble composición', seats: '404 / 405', speed: '350 km/h', units: '26 (conjunto de 2020)', gauge: '1.435 mm · 25 kV CA', pmr: '2 plazas para silla de ruedas y aseo adaptado',
      full: [['Potencia', '8.800 kW en llanta · 16 motores de 550 kW'], ['Aceleración', '0 a 320 km/h en 380 s'], ['Frenado', 'Regenerativo, reostático y neumático'], ['Masa', '425 t en vacío · 15 t por eje'], ['Longitud', '200 m'], ['Caja', 'Aluminio'], ['Señalización', 'ERTMS N1 y N2 · ASFA · STM de LZB'], ['Aseos', '11, uno adaptado']],
      warn: ['La ficha da 404/405 plazas; el conjunto de 2020, 405.', 'Distancia de frenado de 320 a 0 km/h: la ficha escribe «3.900 mm»; por magnitud son metros.']},
    9: {group: 'av', since: '2004', comp: '4 coches autopropulsados', mult: 'Hasta 3 composiciones', seats: '236 + 1 PMR', speed: '250 km/h (270 técnica)', units: '20', gauge: '1.435 mm · 25 kV CA', pmr: '1 plaza PMR en el coche 2',
      full: [['Potencia', '4.000 kW · 8 bogies motores asíncronos'], ['Plazas por coche', '31 · 67 + 1 PMR · 74 · 64'], ['Freno dinámico', 'Eléctrico regenerativo'], ['Constructor', 'Alstom · CAF'], ['Contrato', '25 de mayo de 2001']]},
    10: {group: 'av', since: '2008', comp: '4 coches autopropulsados', mult: 'Hasta 3 composiciones', seats: '238 (conjunto de 2020)', speed: '250 km/h (270 técnica)', units: '13', gauge: '1.435 mm · 25 kV CA',
      full: [['Diferencias con la 104', 'Mejoras en tracción, freno y eficiencia; clase única'], ['Longitud', '107,1 m'], ['Masa', '221,5 t en vacío · 242 t con carga máxima'], ['Altura del piso', '1,25 m'], ['Constructor', 'Alstom · CAF'], ['Pedido', '30 trenes en 2004, reducidos a 13 en noviembre de 2005']],
      warn: ['La ficha de la 114 repite la tabla de la 104 (20 unidades, 236 + 1 plazas en dos clases); el propio texto dice 13 trenes y clase única.', 'Longitud y masa: 107,1 m y 221,5 t en la ficha frente a 105,52 m y 228,8 t en el conjunto de 2020.']},
    6: {group: 'variable', since: '2006', comp: '4 coches motores (Mc-M-M-Mc)', mult: 'Doble composición (8 coches)', seats: '238 (156 Turista + 81 Preferente + 1 PMR)', speed: '250 km/h UIC · 220 km/h ibérico', units: '28 (12 + 16)', gauge: '1.435 / 1.668 mm · 25 kV CA y 3 kV CC',
      full: [['Cambio de ancho', 'Bogies Brava de CAF, sin detenerse; unos 3 s y 15 minutos menos que el cambio tradicional'], ['Potencia', '4.000 kW UIC · 2.500 kW ibérico'], ['Motores', '8 asíncronos Alstom MTA 550 H'], ['Masa', '247 t'], ['Longitud', '107,36 m'], ['Señalización', 'ASFA · ERTMS · LZB'], ['Constructor', 'CAF, con equipos Alstom'], ['Primer servicio', '17 de mayo de 2006, Madrid–Barcelona (Alvia)']],
      warn: ['Potencia: 4.000 / 2.500 kW en la ficha frente a 4.400 kW en el conjunto de 2020.']},
    11: {group: 'variable', since: '2009', comp: '4 coches motores (Mc-M-M-Mc)', mult: 'Doble composición', seats: '281 (280 + 1 PMR) · clase única', speed: '250 km/h UIC · 220 km/h ibérico', units: '29', gauge: '1.435 / 1.668 mm · 25 kV CA y 3 kV CC', pmr: 'Coche adaptado con anclaje automático de silla y aseo PMR',
      full: [['Potencia', '4.000 kW UIC · 2.500 kW ibérico'], ['Masa', '251,3 t'], ['Longitud', '107,36 m'], ['Constructor', 'CAF, con equipos Alstom'], ['Servicios', 'Avant e Intercity (antes Alvia)']],
      warn: ['Plazas: 281 en la ficha frente a 282 en el conjunto de 2020.']},
    7: {group: 'variable', since: '2007', comp: '11 coches Talgo + 2 cabezas motrices', seats: '299 (63 Preferente + 236 Turista)', speed: '250 km/h UIC · 220 km/h ibérico', units: '45 (conjunto de 2020)', gauge: '1.435 / 1.668 mm · 25 kV CA y 3 kV CC', pmr: '1 plaza PMR en Preferente',
      full: [['Potencia', '4.800 kW CA · 4.000 kW CC'], ['Masa', '312 t · 343 t a plena carga'], ['Longitud', '184,158 m'], ['Peso por eje motor', '18 t'], ['Señalización', 'ERTMS N1 y N2 · LZB · Ebicab · ASFA'], ['Constructor', 'Talgo · Bombardier']]},
    8: {group: 'variable', since: '2012', comp: '11 coches Talgo + 2 cabezas motrices + 2 furgones diésel', seats: '262 (46 Preferente + 216 Turista)', speed: '250 AV · 220 electrificada · 180 km/h sin electrificar', units: '15 previstas · 13 (conjunto de 2020)', gauge: '1.435 / 1.668 mm · eléctrico y diésel',
      full: [['Qué es', 'S-130 con dos furgones diésel de 1.800 kW, depósitos de 2.000 l y bogies de ancho variable'], ['Inversión', '78 millones de euros para 15 trenes'], ['Señalización', 'ERTMS · LZB · ASFA digital'], ['Uso', 'Madrid–Galicia y otras relaciones sin electrificar']],
      warn: ['Preferente: 46 plazas (una PMR) en el texto, 47 + 1 PMR en la lista de servicios: 262 o 264 en total. El conjunto de 2020 da 262.', 'Unidades: el proyecto habla de 15; el conjunto de 2020, de 13.']},
    25: {group: 'cercanias', since: '1989', comp: '3 coches (M-R-M)', mult: 'Hasta 3 unidades', seats: '≈ 700 viajeros sentados y de pie', speed: '100 km/h', units: '167 (170 compradas; 3 bajas tras el 11-M)', gauge: '1.668 mm · 3 kV CC',
      full: [['Tecnología', 'Chopper y motores de corriente continua'], ['Aceleración', 'Más de 1 m/s²'], ['Puertas', '3 por costado y coche'], ['Modernización', '2005–2010 en el TCR de Valladolid'], ['Primer servicio', 'Noviembre de 1989, Madrid–Parla y Fuenlabrada']]},
    26: {group: 'cercanias', since: '1993', comp: '3 coches (M-R-M)', mult: 'Hasta 4 unidades; acopla con la 446', seats: '234 (conjunto de 2020); las 072–117 en filas 2+2 y 12 estrapontines por coche', speed: '120 km/h', units: '183', gauge: '1.668 mm · 3 kV CC',
      full: [['Tecnología', 'Primera trifásica de Renfe: más aceleración, más de un 5 % menos de consumo'], ['Lotes', '71 (1991) · 46 (1995–96) · 20 (1998–99) · 46 (1998)'], ['Núcleos', 'Madrid, Barcelona, Valencia y Murcia/Alicante'], ['Constructor', 'CAF · Siemens · ADtranz']]},
    13: {group: 'cercanias', since: '2008', comp: '5 coches (A1-A4-A3-A5-A2)', mult: 'Hasta 3 unidades (15 coches)', seats: '260 + 1 PMR por coche · 258 + 1 en el resumen', speed: '160 km/h ibérico · 200 km/h UIC', units: '57 (23 ibérico + 34 preparadas para UIC)', gauge: '1.668 mm · 3 kV CC (25 kV en versión UIC)', pmr: 'Coche central A3 de piso bajo con rampa y aseo',
      full: [['Plataforma', 'Versión de media distancia del Civia'], ['Caja', 'Aluminio con absorción de energía'], ['Control', 'Sistema Cosmos (TCN)'], ['Bicicletas', '3 plazas'], ['Constructor', 'CAF']],
      warn: ['La ficha da 258 + 1 PMR en el resumen y 260 + 1 sumando coche a coche; el conjunto de 2020, 257.']},
    27: {group: 'cercanias', since: '1994', comp: '6 coches de dos pisos (2 motores + 4 remolques)', seats: '884 sentadas según la ficha', speed: '140 km/h', units: '24', gauge: '1.668 mm · 3 kV CC',
      full: [['Asientos por coche', 'Remolque: 100 abajo + 96 arriba · motor: 50'], ['Uso', 'Líneas largas, más de 30 minutos de recorrido']],
      warn: ['Con los asientos por coche de la ficha (2 × 50 + 4 × 196) salen 884 plazas; el conjunto de 2020 da 1.008.']},
    28: {group: 'cercanias', since: '1994', comp: '3 coches de dos pisos (motor + remolque + remolque con cabina)', seats: '≈ 442 sentadas según la ficha', speed: '140 km/h', units: '12', gauge: '1.668 mm · 3 kV CC',
      full: [['Asientos por coche', 'Remolque: 100 abajo + 96 arriba · motor: 50']],
      warn: ['Con los asientos por coche de la ficha salen unas 442 plazas; el conjunto de 2020 da 498.']},
    20: {group: 'cercanias', since: '2003', comp: '2 coches con cabina', mult: 'Acopla con cualquier Civia', seats: '126 sentadas · 414 con viajeros de pie', speed: '120 km/h', units: '14', gauge: '1.668 mm · 3 kV CC', full: [['Familia', 'Civia: 2 a 5 coches con las mismas prestaciones; solo cambia la capacidad']]},
    21: {group: 'cercanias', since: '2006', comp: '3 coches (2 con cabina + piso bajo)', mult: 'Acopla con cualquier Civia', seats: '184 (conjunto de 2020)', speed: '120 km/h', units: '83', gauge: '1.668 mm · 3 kV CC', pmr: 'Coche intermedio de piso bajo con aseo'},
    22: {group: 'cercanias', since: '2008', comp: '4 coches', mult: 'Acopla con cualquier Civia', seats: '223 (conjunto de 2020)', speed: '120 km/h', units: '80', gauge: '1.668 mm · 3 kV CC', pmr: 'Coche intermedio de piso bajo con aseo'},
    23: {group: 'cercanias', since: '2008', comp: '5 coches', mult: 'Acopla con cualquier Civia', seats: '277 sentadas · 997 con viajeros de pie', speed: '120 km/h', units: '60', gauge: '1.668 mm · 3 kV CC', pmr: 'Coche intermedio de piso bajo con aseo',
      full: [['Tracción', 'IGBT de 6,5 kV, los primeros del mundo; motores de 320 kW refrigerados por aire'], ['Freno', 'Recuperación y reostático, con apoyo neumático'], ['Auxiliares', '2 convertidores de 160 kW'], ['Familia Civia', '237 trenes entre las series 462 a 465']]},
    17: {group: 'cercanias', since: '1997', comp: '2 coches motores', mult: 'Hasta 5 unidades (10 coches)', seats: '124', speed: '160 km/h', units: '23 (16 + 7)', gauge: '1.668 mm · diésel (la 594.2, ancho variable)',
      full: [['Subseries', '594.1 con basculación SIBI · 594.2 con bogies Brava de ancho variable'], ['Aceleración', '0,8 m/s²; hasta un 20 % menos de tiempo de viaje'], ['Constructor', 'CAF · Bombardier']],
      warn: ['Asientos: 124 en la ficha frente a 123/105 en el conjunto de 2020.']},
    15: {group: 'cercanias', since: '1981', comp: '3 coches (M-R-M)', mult: 'Hasta 3 unidades', seats: '200', speed: '120 km/h · 140 km/h la 592.2', units: '70 construidas · 27 remodeladas como 592.2', gauge: '1.668 mm · diésel',
      full: [['Motores', 'MAN D 2866 LUE (remotorización de 1994)'], ['Reparto en 2007', '45 en Media Distancia y 23 en Cercanías'], ['Constructor', 'Macosa · Ateinsa (Alstom)']],
      warn: ['Asientos: 200 en la ficha frente a 228 en el conjunto de 2020.']},
    12: {group: 'cercanias', since: '1987', comp: '3 coches', seats: '236 + 1 PMR + 8 trasportines', speed: '160 km/h', units: '31 (27 MD + 4 LD en 2007)', gauge: '1.668 mm · 3 kV CC',
      full: [['Origen', 'Subserie 444.500, Intercity de los años 80; renumerada 448 desde 1992'], ['Constructor', 'CAF · Macosa · Ateinsa; equipos Cenemesa']],
      warn: ['Plazas: 236 + 1 en la ficha frente a 238 en el conjunto de 2020.']},
    14: {group: 'cercanias', since: '1993', comp: '3 coches', seats: '220 o 270, según versión', speed: '140 km/h', units: '57', gauge: '1.668 mm · 3 kV CC',
      full: [['Origen', 'Remodelación de la serie 440 (1974–1985) desde 1993'], ['Cambios', 'Aire acondicionado, salón diáfano y frontal de una pieza']],
      warn: ['Asientos: 220 o 270 en la ficha frente a 221 en el conjunto de 2020.']},
    19: {group: 'cercanias', since: '2009', comp: '3 coches (2 motores + 1 remolque)', mult: 'Hasta 3 unidades (9 coches)', seats: '184 o 187 + 1 PMR', speed: '160 km/h', units: '50', gauge: '1.668 mm · diésel (preparada para Brava)',
      full: [['Origen', 'Evolución de la 598'], ['Constructor', 'CAF']],
      warn: ['La misma ficha da 184 y 187 plazas; el conjunto de 2020, 181.']},
    18: {group: 'cercanias', since: '2004', comp: '3 coches (2 motores + 1 remolque)', seats: '189 + 1 PMR · 186 en el resumen', speed: '160 km/h', units: '21', gauge: '1.668 mm · diésel',
      full: [['Basculación', 'SIBI con posicionamiento GPS'], ['Capacidad', '32 % más que la 594'], ['Constructor', 'CAF']],
      warn: ['La misma ficha da 189 + 1 y 186 plazas; el conjunto de 2020, 169.']},
    38: {group: 'mercancias', since: '2008', comp: 'Locomotora Bo-Bo', seats: 'Sin plazas · arrastre de carga', speed: '140 km/h', units: '100 compradas en 2006', gauge: '1.668 mm (preparada para UIC) · 3 kV CC',
      full: [['Potencia', '5.400 kW · IGBT y control Mitrac'], ['Familia', 'Bombardier Traxx (95 % de componentes comunes)'], ['Frente a la flota anterior', 'Un 30 % más de carga en las mismas rampas; una incidencia cada 250.000 km frente a 33.000'], ['Disponibilidad', '95 % prevista, frente al 25 % del material anterior'], ['Montaje', 'Vado Ligure (Italia) y talleres de Renfe']]},
    s251: {group: 'mercancias', since: '1982', comp: 'Locomotora de tres bogies', seats: 'Sin plazas · arrastre de carga', speed: '140 km/h (160 de origen)', units: 'No publicado', gauge: '1.668 mm · 3 kV CC',
      full: [['Origen', 'EF66 japonesa; dos primeras de Mitsubishi y el resto, de CAF y Macosa'], ['Prueba', 'Subió 1.300 t por Pajares en rampa de 20 milésimas'], ['Adscripción', 'Renfe Mercancías desde los años 90']]}
  };
  var sheetGroups = {av: 'Alta velocidad y larga distancia', variable: 'Ancho variable', cercanias: 'Cercanías y regional', mercancias: 'Mercancías'};
  // Reparto por servicio comercial. Cada _id aparece una sola vez; S-106 presta AVE y Avlo.
  var seriesByService = {
    ave: [1, 2, 3, 4, 's106'],
    avlo: [5, 's106'],
    avant: [9, 10, 11],
    intercity: [6, 7, 8],
    regional: [12, 13, 14, 15, 17, 18, 19],
    cercanias: ['s453', 20, 21, 22, 23, 25, 26, 27, 28, 16, 24, 29, 30, 31, 32, 33, 34, 35, 36],
    mercancias: [38, 's251']
  };
  var seriesOutside = [37];
  // Ilustraciones de Renfe por serie (img/manuales/trenes-renfe/series/): reverso de cada ficha.
  // [archivo, rótulo, nota]. Solo las series con ilustración facilitada; el resto no gira.
  var seriesArt = {
    1: ['s100', 'S-100'], 2: ['s102-112', 'S-102', 'Ilustración común a las series 102 y 112'], 3: ['s102-112', 'S-112', 'Ilustración común a las series 102 y 112'],
    4: ['s103', 'S-103'], s106: ['s106', 'S-106'], 9: ['s104', 'S-104'], 10: ['s114', 'S-114'], 11: ['s121', 'S-121'],
    6: ['s120', 'S-120'], 7: ['s130', 'S-130'], 8: ['s730', 'S-730'],
    12: ['r448', 'R-448'], 13: ['r449', 'R-449'], 14: ['r470', 'R-470'], 15: ['r592', 'R-592', 'Ilustración común a las R-592 y 592.2'], 16: ['r592', 'R-592', 'Ilustración común a las R-592 y 592.2'],
    17: ['r594', 'R-594'], 19: ['r599', 'R-599'],
    20: ['civia', 'S-462', 'Ilustración común a la familia Civia'], 21: ['civia', 'S-463', 'Ilustración común a la familia Civia'],
    22: ['civia', 'S-464', 'Ilustración común a la familia Civia'], 23: ['civia', 'S-465', 'Ilustración común a la familia Civia'],
    25: ['s446', 'S-446'], 26: ['s447', 'S-447'], 27: ['s450-451', 'S-450', 'Ilustración común a las series 450 y 451'], 28: ['s450-451', 'S-451', 'Ilustración común a las series 450 y 451']
  };
  var seriesArtBase = 'img/manuales/trenes-renfe';
  var seriesNotes = {
    intercity: 'Alvia se integra en Intercity con la nueva organización de Renfe; el conjunto de 2020 conserva el nombre Alvia.',
    cercanias: 'Incluye el ancho métrico (antigua Feve, series 24 y 29–36 del conjunto). Las nuevas series 412 y 413 de CAF para Asturias y Cantabria están en pruebas desde diciembre de 2026, con servicio previsto en 2027; aún no se añaden.'
  };
  var seriesStatus = {revisada: 'Revisada 2026', nueva: 'Nueva serie', actualizada: 'Actualizada 2026', novedad: 'Novedad 2026', renovacion: 'En renovación', baja: 'Sin servicio'};
  var seriesLabels = ['', 'Modelo', 'Propósito', 'Ancho de vía', 'Velocidad máxima', 'Motores', 'Potencia total', 'Tensión', 'Masa sin carga', 'Longitud total', 'Plazas sentadas', 'Señalización', 'Constructor', 'Unidades construidas'];
  var thousands = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
  function seriesValue(i, raw, id) {
    var v = String(raw == null ? '' : raw).trim();
    if (!v) return i === 7 && seriesDiesel.indexOf(id) >= 0 ? 'No aplica · diésel' : '—';
    if (typeof id !== 'number') return v;
    if (i === 3) v = v.replace(/(\d),(\d{3}) m/g, '$1.$2 mm');
    if (i === 4) v = v.replace(/\s*Km\s*\/h/gi, ' km/h');
    if (i === 6) v = v.replace(/(\d+) KW/g, function (_, n) { return thousands.format(+n) + ' kW'; });
    if (i === 7) v = v.replace(/KV/g, 'kV');
    if (i === 8) v = v.replace(/ T$/, ' t');
    if (i === 9) v = v.replace(/, (\d)/, ',$1');
    if (i === 10 && /^\d{4,}$/.test(v)) v = thousands.format(+v);
    if (i === 13 && /^\d+$/.test(v)) v = thousands.format(+v);
    if ([3, 4, 6, 7].indexOf(i) >= 0) v = v.replace(/ - /g, ' / ');
    if ([2, 11, 12].indexOf(i) >= 0) v = v.replace(/\s*-\s*/g, ' · ');
    return v;
  }
  function seriesEntry(key) {
    if (typeof key === 'string') return { id: key, row: seriesNew[key].row, upd: seriesNew[key] };
    return { id: key, row: seriesRows[key - 1], upd: seriesUpdates[key] || null };
  }
  function seriesCardHTML(key) {
    var s = seriesEntry(key), row = s.row.slice(), upd = s.upd;
    var shown = function (i) { return upd && upd.set && upd.set[i] != null ? upd.set[i] : seriesValue(i, row[i], s.id); };
    var status = upd ? upd.status : sheets[s.id] ? 'revisada' : 'ficha';
    var tag = '<span class="ferro-home__series-tag ferro-home__series-tag--' + status + '">' + (seriesStatus[status] || 'Ficha 2020') + '</span>';
    var origin = typeof s.id === 'number' ? '_id ' + s.id : 'sin _id · posterior a 2020';
    var sh = sheets[s.id] || null;
    var plazasLabel = s.id === 's453' ? 'Capacidad total (T100 / T200)' : s.id === 's106' ? 'Plazas (AVE / Avlo)' : 'Plazas';
    // Seis datos que más pesan al analizar la oferta; si la serie no tiene ficha propia, los del conjunto abierto.
    var key = sh ? [[plazasLabel, sh.seats], ['Composición', sh.comp + (sh.mult ? ' · ' + sh.mult : '')], ['Velocidad máxima', sh.speed], ['Unidades', sh.units], ['En servicio desde', sh.since], ['Ancho · energía', sh.gauge]]
      : [[plazasLabel, shown(10)], ['Velocidad máxima', shown(4)], ['Unidades', shown(13)], ['Ancho · tensión', shown(3) + ' · ' + shown(7)]];
    var full = [3, 5, 6, 7, 8, 9, 11].map(function (i) { return [seriesLabels[i] + ' (2020)', shown(i)]; }).filter(function (r) { return r[1] !== '—'; })
      .concat(sh && sh.full ? sh.full : []).concat(sh && sh.pmr ? [['Accesibilidad', sh.pmr]] : []);
    var group = sh ? '<span class="ferro-home__series-group">' + esc(sheetGroups[sh.group]) + '</span>' : '';
    var face = '<div class="ferro-home__series-head"><h5>' + esc(row[1]) + '</h5>' + tag + '</div>' +
      '<p class="ferro-home__series-meta">' + group + esc(shown(2)) + ' · ' + esc(shown(12)) + ' · <span class="ferro-home__series-id">' + esc(origin) + '</span></p>' +
      '<dl class="ferro-home__series-key">' + key.map(function (k) { return '<div><dt>' + esc(k[0]) + '</dt><dd>' + esc(k[1]) + '</dd></div>'; }).join('') + '</dl>';
    // Flashcard: anverso con los datos y reverso con la ilustración; gira al pasar el ratón o al pulsar.
    var art = seriesArt[s.id];
    if (art) face = '<div class="ferro-home__flip" data-series-flip><div class="ferro-home__flip-inner">' +
      '<div class="ferro-home__flip-face ferro-home__flip-front">' + face + '</div>' +
      '<figure class="ferro-home__flip-face ferro-home__flip-back"><p class="ferro-home__flip-title"><span class="ferro-home__flip-kicker">Serie</span><span class="ferro-home__flip-code">' + esc(art[1]) + '</span><span class="ferro-home__flip-maker">' + esc(shown(12)) + '</span></p>' +
      '<div class="ferro-home__flip-art"><img src="' + esc(seriesArtBase + '/series/' + art[0] + '.png') + '" alt="Serie ' + esc(art[1].replace(/^[SR]-/, '')) + ', ilustración de Renfe" loading="lazy" decoding="async"></div>' +
      '<figcaption>' + esc(art[2] || 'Ilustración de Renfe') + '</figcaption></figure></div></div>' +
      '<button type="button" class="ferro-home__flip-toggle" data-series-flip-toggle><span aria-hidden="true">↻</span> <span data-flip-label>Ver el tren</span></button>';
    return '<li class="ferro-home__series-card' + (status === 'baja' ? ' is-retired' : '') + (art ? ' has-art' : '') + '">' + face +
      (sh && sh.warn ? '<div class="ferro-home__series-warn"><p>Cifras que no cuadran en la fuente</p><ul>' + sh.warn.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<details class="ferro-home__series-full"><summary>Ficha técnica completa</summary><dl class="ferro-home__series-specs">' + full.map(function (r) { return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl></details>' +
      (upd && upd.note ? '<p class="ferro-home__series-update">' + esc(upd.note) + (upd.set ? ' Valor en la API: ' + Object.keys(upd.set).map(function (i) { return seriesLabels[i].toLowerCase() + ' ' + esc(seriesValue(+i, row[i], s.id)); }).join(', ') + '.' : '') + ' Fuente: ' + upd.src.map(function (x) { return '<a href="' + esc(x[1]) + '" target="_blank" rel="noopener">' + esc(x[0]) + '</a>'; }).join(' · ') + '.</p>' : '') +
      '</li>';
  }
  function seriesSummary(keys) {
    var nuevas = keys.filter(function (k) { return typeof k === 'string'; }).length;
    var cambios = keys.filter(function (k) { return typeof k === 'number' && seriesUpdates[k]; }).length;
    return keys.length + (keys.length === 1 ? ' serie' : ' series') + (nuevas ? ' · ' + nuevas + (nuevas === 1 ? ' nueva' : ' nuevas') : '') + (cambios ? ' · ' + cambios + ' con novedades' : '');
  }
  function seriesHTML(train) {
    var keys = seriesByService[train.id];
    if (!keys) return '';
    return '<section class="ferro-home__series" aria-label="Series de ' + esc(train.name) + '"><h4>Series de la flota · ' + esc(seriesSummary(keys)) + '</h4>' +
      '<p class="ferro-home__train-note">Ficha de Renfe en <a href="' + seriesSource + '" target="_blank" rel="noopener">datos abiertos</a> (2020), revisada a 11 de diciembre de 2026. Lo que ha cambiado lleva etiqueta y fuente; «Revisada 2026» indica que se ha contrastado con la ficha vigente de Renfe (15 de diciembre de 2026) y «Ficha 2020», que no se ha localizado ninguna novedad.' + (seriesNotes[train.id] ? ' ' + esc(seriesNotes[train.id]) : '') + '</p>' +
      '<ul class="ferro-home__series-list">' + keys.map(seriesCardHTML).join('') + '</ul></section>';
  }
  // Qué incluye cada tipo de plaza (alta velocidad): tabla con una columna por billete o clase.
  function faresHTML(f) {
    if (!f) return '';
    return '<div class="ferro-home__fares-wrap" tabindex="0" role="region" aria-label="Qué incluye cada tipo de plaza"><table class="ferro-home__fares"><caption>Qué incluye cada tipo de plaza</caption><thead><tr><th scope="col">Servicio</th>' + f.cols.map(function (c) { return '<th scope="col">' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      f.rows.map(function (r) { return '<tr><th scope="row">' + esc(r[0]) + '</th>' + r.slice(1).map(function (v) { var no = /^No$/.test(v), yes = /^Incluid[ao]|^Ilimitados|^Hasta 100/.test(v); return '<td' + (no ? ' class="is-no"' : yes ? ' class="is-yes"' : '') + '>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
      '<p class="ferro-home__train-note">' + esc(f.note) + ' Fuentes: ' + f.sources.map(function (x) { return '<a href="' + esc(x[1]) + '" target="_blank" rel="noopener">' + esc(x[0]) + '</a>'; }).join(' · ') + '.</p>';
  }
  // Miembros de una categoría que agrupa trenes distintos (turísticos): foto, nombre y sus datos publicados.
  function membersHTML(train, assetBase) {
    if (!train.members) return '';
    return '<h4>Los trenes</h4><ul class="ferro-home__members">' + train.members.map(function (m) {
      // Misma flashcard que las series: datos delante, ilustración detrás.
      var route = m.facts.filter(function (f) { return /^Rutas?$/.test(f[0]); })[0];
      return '<li class="ferro-home__member">' +
        '<div class="ferro-home__flip" data-series-flip><div class="ferro-home__flip-inner">' +
        '<div class="ferro-home__flip-face ferro-home__flip-front"><h5>' + esc(m.name) + '</h5><dl>' + m.facts.map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl></div>' +
        '<figure class="ferro-home__flip-face ferro-home__flip-back"><p class="ferro-home__flip-title"><span class="ferro-home__flip-kicker">Tren turístico</span><span class="ferro-home__flip-code ferro-home__flip-code--name">' + esc(m.name) + '</span>' + (route ? '<span class="ferro-home__flip-maker">' + esc(route[1]) + '</span>' : '') + '</p>' +
        '<div class="ferro-home__flip-art"><img src="' + esc(assetBase + '/' + m.image) + '" alt="' + esc(m.name) + ', ilustración a partir de la imagen de Renfe" loading="lazy" decoding="async"></div>' +
        '<figcaption>Ilustración de Renfe</figcaption></figure></div></div>' +
        '<button type="button" class="ferro-home__flip-toggle" data-series-flip-toggle><span aria-hidden="true">↻</span> <span data-flip-label>Ver el tren</span></button>' +
        '<p class="ferro-home__train-note"><a href="' + esc(m.src) + '" target="_blank" rel="noopener">Ficha de Renfe</a></p></li>';
    }).join('') + '</ul>';
  }
  // Tarjeta de categoría. Jerarquía: qué es → cifras para analizar (tren de referencia y oferta) → contexto → detalle plegado.
  function trainHTML(train, options) {
    var assetBase = options.trainAssetsUrl || 'img/manuales/trenes-renfe';
    var logoExtension = train.id === 'avant' ? 'png' : 'svg';
    var metrics = train.metrics || [[train.coaches, train.coachUnit], [train.seats, train.seatUnit], [train.speed, train.speedUnit]];
    var image = train.image === false ? '' : train.art
      ? '<div class="ferro-home__train-image" data-train-art="' + train.id + '"><img src="' + esc(assetBase + '/' + train.art) + '" alt="' + esc(train.artName || train.name) + ', ilustración a partir de la imagen de Renfe" loading="lazy" decoding="async"></div>'
      : '<div class="ferro-home__train-image" data-train-art="' + train.id + '"><img src="' + esc(assetBase + '/' + train.id + '-transparent.png') + '" alt="Nueva librea de ' + esc(train.name) + ', a partir de la imagen de Renfe" loading="lazy" decoding="async"></div>';
    var logo = train.logo === false ? '' : '<img class="ferro-home__train-logo' + (logoExtension === 'png' ? ' ferro-home__train-logo--raster' : '') + '" data-train-logo="' + train.id + '" src="' + esc(assetBase + '/logo-' + train.id + '.' + logoExtension) + '" alt="" aria-hidden="true" loading="lazy" decoding="async">';
    var offer = train.offer === false ? '' : '<p class="ferro-home__kpi-title">Oferta de la categoría · semana tipo</p><dl class="ferro-home__train-offer" data-fleet="' + train.id + '"><div><dt>rutas</dt><dd>—</dd></div><div><dt>trenes en un laborable</dt><dd>—</dd></div>' + (train.id === 'cercanias' ? '<div><dt>líneas · núcleos</dt><dd>—</dd></div>' : '') + '</dl>';
    return '<article class="ferro-home__train' + (image ? '' : ' ferro-home__train--noimage') + '" data-train="' + train.id + '" aria-labelledby="train-' + train.id + '">' + image +
      '<div class="ferro-home__train-body"><div class="ferro-home__train-heading"><div class="ferro-home__train-heading-copy"><p class="ferro-home__category">' + esc(train.family) + '</p>' +
      '<h3 id="train-' + train.id + '">' + esc(train.name) + '</h3></div>' + logo + '</div>' +
      '<p class="ferro-home__train-model">Referencia · ' + esc(train.model) + '</p>' +
      (seriesByService[train.id] ? '<p class="ferro-home__train-fleetline"><span aria-hidden="true"></span>Flota: ' + esc(seriesSummary(seriesByService[train.id])) + '</p>' : '') +
      '<p class="ferro-home__train-description">' + esc(train.description) + '</p>' +
      '<div class="ferro-home__train-kpis"><p class="ferro-home__kpi-title">' + (train.metrics ? 'En cifras' : 'Tren de referencia') + '</p>' +
      '<dl class="ferro-home__train-metrics">' + metrics.map(function (metric) { return '<div><dt>' + esc(metric[1]) + '</dt><dd>' + esc(metric[0]) + '</dd></div>'; }).join('') + '</dl>' + offer + '</div>' +
      (train.about ? '<dl class="ferro-home__train-about"><div><dt>Incluye</dt><dd>' + esc(train.about.includes) + '</dd></div><div><dt>Qué la distingue</dt><dd>' + esc(train.about.differs) + '</dd></div><div><dt>Ámbito</dt><dd>' + esc(train.about.scope) + '</dd></div></dl>' : '') +
      '<details class="ferro-home__train-details"><summary>' + (train.members ? 'Los cuatro trenes, plazas y ficha' : train.fares ? 'Tipos de plaza, plazas, ficha técnica y series' : 'Plazas, ficha técnica y series') + '<span aria-hidden="true">+</span></summary>' +
      '<div class="ferro-home__train-detail-body">' + membersHTML(train, assetBase) + '<h4>Composición</h4><p>' + esc(train.composition) + '</p>' +
      '<h4>' + (train.id === 'mercancias' ? 'Carga' : 'Clases y tipos de plaza') + '</h4><p>' + esc(train.classes) + '</p>' + faresHTML(train.fares) +
      '<table class="ferro-home__seats"><caption>' + (train.id === 'mercancias' ? 'Objetivos de la compra de la S-253' : 'Distribución de plazas · configuración de referencia') + '</caption><thead><tr><th scope="col">' + (train.id === 'mercancias' ? 'Indicador' : 'Coche o tipo de plaza') + '</th><th scope="col">' + (train.id === 'mercancias' ? 'Valor' : 'Plazas') + '</th></tr></thead><tbody>' +
      train.seatRows.map(function (row) { return '<tr><th scope="row">' + esc(row[0]) + '</th><td>' + esc(row[1]) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<p class="ferro-home__train-note">' + esc(train.seatNote) + '</p>' +
      '<dl class="ferro-home__train-specs">' + train.technical.map(function (row) { return '<div><dt>' + esc(row[0]) + '</dt><dd>' + esc(row[1]) + '</dd></div>'; }).join('') + '</dl>' +
      seriesHTML(train) +
      '</div></details>' +
      '</div></article>';
  }
  function renderTrains(options) {
    seriesArtBase = (options && options.trainAssetsUrl) || 'img/manuales/trenes-renfe';
    return '<section class="ferro-home__fleet" aria-labelledby="ferro-fleet-title"><div class="ferro-home__section-head">' +
      '<h2 id="ferro-fleet-title">Fichas técnicas · Renfe</h2>' +
      '<p>Coches, plazas y prestaciones para entender qué hay detrás de cada servicio.</p></div>' +
      '<div class="ferro-home__fleet-context"><p>AVE, Avlo, Avant, Intercity, Regional y Cercanías son <strong>categorías comerciales</strong> de Renfe que pueden utilizar distintas series; Mercancías y Turísticos completan la flota. Cada ficha toma una configuración de referencia: coches, plazas y velocidad son de esa serie, no de toda la marca, mientras que rutas y trenes cuentan toda la categoría. Dentro de cada ficha, las series llevan el grupo en que las clasifica Renfe (alta velocidad y larga distancia, ancho variable, cercanías y regional, mercancías) y, delante, los seis datos que más pesan al analizar la oferta: plazas, composición, velocidad, unidades, antigüedad y por qué red pueden circular.</p>' +
      '</div>' +
      '<div class="ferro-home__trains">' + trains.map(function (train) { return trainHTML(train, options || {}); }).join('') + '</div>' +
      '<section class="ferro-home__series ferro-home__series--outside" aria-labelledby="ferro-series-outside"><h3 id="ferro-series-outside">Sin servicio hoy</h3>' +
      '<p class="ferro-home__train-note">Series del conjunto abierto que no prestan hoy ningún servicio de Renfe.</p>' +
      '<ul class="ferro-home__series-list">' + seriesOutside.map(seriesCardHTML).join('') + '</ul></section></section>';
  }
  function fillFleet(container, fleet) {
    if (!fleet) return;
    container.querySelectorAll('[data-fleet]').forEach(function (dl) {
      var f = fleet[dl.dataset.fleet], dd = dl.querySelectorAll('dd');
      if (!f) return;
      dd[0].textContent = number.format(f.routes);
      dd[1].textContent = number.format(f.trains);
      if (dd[2]) dd[2].textContent = number.format(f.lines) + ' · ' + number.format(f.nuclei);
    });
  }
  function mount(container, options) {
    if (container.__ferroHome) return container.__ferroHome;
    var alive = true, abort = null, opts = options, board = null, stations = null, stationObserver = null, stationsLoading = false;
    var analysis = null, analysisObserver = null, analysisLoading = false;
    var withBoard = !!(opts.teleindicador && opts.teleindicador.url);
    // Tabla de rutas compartida (≈ 0,8 MB): una sola descarga para estaciones, oferta e histórico de retrasos.
    var routesPromise = null;
    function routesData() {
      if (!opts.routesDataUrl) return Promise.reject(new Error('Sin tabla de rutas'));
      routesPromise = routesPromise || fetch(opts.routesDataUrl, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).catch(function (e) { routesPromise = null; throw e; });
      return routesPromise;
    }
    container.innerHTML = '<div class="ferro-home">' +
      '<section class="ferro-home__hero' + (withBoard ? ' ferro-home__hero--board' : '') + '" aria-labelledby="ferro-home-title">' +
      (opts.heroImageUrl ? '<img class="ferro-home__backdrop" src="' + esc(opts.heroImageUrl) + '" alt="" aria-hidden="true" decoding="async" fetchpriority="high">' : '') +
      '<div class="ferro-home__intro">' +
      '<h1 id="ferro-home-title">El ferrocarril,<br>de la red al dato.</h1>' +
      '<p class="ferro-home__lead">Explora la red, consulta la oferta y conecta cada cifra con el sistema ferroviario.</p>' +
      '<div class="ferro-home__hero-actions">' +
      '<a class="ferro-home__button ferro-home__button--primary" href="' + esc(opts.viewerUrl) + '" target="_blank" rel="noopener" aria-label="Explorar el visor (otra pestaña)">Explorar el visor</a>' +
      '<a class="ferro-home__button" href="' + esc(opts.cabinaUrl) + '" target="_blank" rel="noopener" aria-label="Abrir Cabina (otra pestaña)">Abrir cabina</a>' +
      '<a class="ferro-home__button" href="' + esc(opts.routesUrl) + '" target="_blank" rel="noopener" aria-label="Tabla de rutas (otra pestaña)">Tabla de rutas</a>' +
      '</div></div>' +
      // Hueco del teleindicador (teleindicador/panel.js): columna derecha del hook, solo en el área privada.
      (withBoard ? '<div class="ferro-home__board" data-home-board></div>' : '') + '</section>' +
      '<section class="ferro-home__metrics" aria-labelledby="ferro-metrics-title"><div class="ferro-home__section-head"><h2 id="ferro-metrics-title">Indicadores</h2></div>' +
      '<div data-home-metrics aria-busy="true">' + statusHTML('Cargando indicadores…', false) + '</div></section>' + renderTrains(opts) +
      '<section class="ferro-home__stations" aria-labelledby="ferro-stations-title"><div class="ferro-home__section-head"><h2 id="ferro-stations-title">Estaciones de España</h2><p>Busca un lugar, descubre su ficha y explora todos sus destinos directos.</p></div><div data-home-stations aria-busy="true">' + statusHTML('Preparando el catálogo de estaciones…', false) + '</div></section>' +
      '<section class="ferro-home__analysis" aria-labelledby="ferro-analysis-title"><div class="ferro-home__section-head"><h2 id="ferro-analysis-title">Movilidad</h2><p>Uso, infraestructura, conexiones, puntualidad y hábitos de viaje en las ciudades.</p></div><div data-home-analysis aria-busy="true">' + statusHTML('Preparando los indicadores de movilidad…', false) + '</div></section></div>';
    var stationSlot = container.querySelector('[data-home-stations]');
    function loadStations() {
      if (!alive || stations || stationsLoading) return;
      stationsLoading = true;
      if (stationObserver) stationObserver.disconnect();
      stationSlot.setAttribute('aria-busy', 'true');
      stationSlot.innerHTML = statusHTML('Cargando estaciones…', false);
      Promise.all([
        global.FerroStations ? Promise.resolve() : loadScript(opts.stationsModuleUrl || 'ferro-stations.js'),
        global.FerroStationsData ? Promise.resolve() : loadScript(opts.stationsDataUrl || 'estaciones/catalogo.js')
      ]).then(function () {
        if (alive) stations = global.FerroStations.mount(stationSlot, global.FerroStationsData, {viewerUrl:opts.viewerUrl, routesData:opts.routesDataUrl ? routesData : null});
      }).catch(function () {
        if (!alive) return;
        stationSlot.setAttribute('aria-busy', 'false');
        stationSlot.innerHTML = '<div class="ferro-home__status" role="status"><p>No se ha podido cargar el catálogo de estaciones.</p><button class="ferro-home__button" type="button" data-stations-retry>Reintentar catálogo</button></div>';
        stationSlot.querySelector('[data-stations-retry]').addEventListener('click', loadStations);
      }).finally(function () { stationsLoading = false; });
    }
    if (typeof IntersectionObserver !== 'undefined') {
      stationObserver = new IntersectionObserver(function (entries) { if (entries.some(function (entry) { return entry.isIntersecting; })) loadStations(); }, {rootMargin:'400px'});
      stationObserver.observe(stationSlot);
    } else loadStations();
    var analysisSlot = container.querySelector('[data-home-analysis]');
    var analysisReady = null;
    function loadAnalysis() {
      if (!alive || analysis) return Promise.resolve();
      if (analysisLoading) return analysisReady;
      analysisLoading = true;
      if (analysisObserver) analysisObserver.disconnect();
      analysisSlot.setAttribute('aria-busy', 'true');
      analysisSlot.innerHTML = statusHTML('Cargando estadísticas y tablas…', false);
      return analysisReady = Promise.all([
        global.FerroAnalysis ? Promise.resolve() : loadScript(opts.analysisModuleUrl || 'ferro-analysis.js'),
        global.FerroAnalysisData ? Promise.resolve() : loadScript(opts.analysisDataUrl || 'inicio-analisis/datos.js')
      ]).then(function () {
        if (alive) analysis = global.FerroAnalysis.mount(analysisSlot, global.FerroAnalysisData, {request:opts.analysisRequest, routesData:opts.routesDataUrl ? routesData : null, delaysUrl:opts.delaysUrl});
      }).catch(function () {
        if (!alive) return;
        analysisSlot.setAttribute('aria-busy', 'false');
        analysisSlot.innerHTML = '<div class="ferro-home__status" role="status"><p>No se han podido cargar los indicadores de movilidad.</p><button class="ferro-home__button" type="button" data-analysis-retry>Reintentar indicadores</button></div>';
        analysisSlot.querySelector('[data-analysis-retry]').addEventListener('click', loadAnalysis);
      }).finally(function () { analysisLoading = false; });
    }
    if (typeof IntersectionObserver !== 'undefined') {
      analysisObserver = new IntersectionObserver(function (entries) { if (entries.some(function (entry) { return entry.isIntersecting; })) loadAnalysis(); }, {rootMargin:'400px'});
      analysisObserver.observe(analysisSlot);
    } else loadAnalysis();
    var slot = container.querySelector('[data-home-metrics]');
    // Escape cierra la ficha de la «i» sin mover el foco (WCAG 1.4.13); vuelve a abrirse al salir y entrar.
    slot.addEventListener('keydown', function (event) {
      var info = event.key === 'Escape' && event.target.closest && event.target.closest('.ferro-home__info');
      if (info) info.classList.add('is-dismissed');
    });
    function reopen(event) { var info = event.target.closest && event.target.closest('.ferro-home__info'); if (info) info.classList.remove('is-dismissed'); }
    // Filtro por operador de «Conexiones directas»: muestra una vista y marca el botón pulsado.
    slot.addEventListener('click', function (event) {
      var b = event.target.closest && event.target.closest('[data-od-op]');
      if (!b) return;
      var panel = b.closest('.ferro-home__info-panel');
      panel.querySelectorAll('[data-od-op]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      panel.querySelectorAll('[data-od-view]').forEach(function (v) { v.hidden = v.dataset.odView !== b.dataset.odOp; });
    });
    slot.addEventListener('focusout', reopen);
    slot.addEventListener('mouseout', reopen);
    function present(summary) {
      if (!alive) return;
      slot.innerHTML = renderMetrics(summary, opts);
      slot.setAttribute('aria-busy', 'false');
      fillFleet(container, summary.fleet);
    }
    // Flashcards de las series: el botón fija el reverso; un clic en la tarjeta invierte lo que se ve
    // (también si el giro venía del ratón encima) y deja el ratón sin efecto hasta que sale.
    function setFlip(flip, on) {
      flip.classList.toggle('is-flipped', on);
      var label = flip.parentNode.querySelector('[data-flip-label]');
      if (label) label.textContent = on ? 'Ver los datos' : 'Ver el tren';
    }
    container.addEventListener('click', function (event) {
      if (!event.target.closest) return;
      var toggle = event.target.closest('[data-series-flip-toggle]');
      var flip = toggle ? toggle.parentNode.querySelector('[data-series-flip]') : event.target.closest('[data-series-flip]');
      if (!flip) return;
      var showing = flip.classList.contains('is-flipped') || (!toggle && !flip.classList.contains('is-held') && flip.matches(':hover') && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
      if (!toggle) flip.classList.add('is-held');
      setFlip(flip, !showing);
    });
    container.addEventListener('mouseout', function (event) {
      var flip = event.target.closest && event.target.closest('[data-series-flip]');
      if (flip && !flip.contains(event.relatedTarget)) flip.classList.remove('is-held');
    });
    // Enlaces de las fichas a otras secciones: desplazan sin tocar la ruta del hash (#/…) del área privada.
    container.addEventListener('click', function (event) {
      var a = event.target.closest && event.target.closest('[data-home-jump]');
      if (!a) return;
      event.preventDefault();
      var id = a.dataset.homeJump, go = function () { var target = container.querySelector('#' + id); if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      // Movilidad se carga al acercarse: si el destino aún no existe, se carga antes de desplazar.
      if (container.querySelector('#' + id)) go(); else loadAnalysis().then(go);
    });
    function loadSummary() {
      if (abort) abort.abort();
      slot.setAttribute('aria-busy', 'true');
      slot.innerHTML = statusHTML('Cargando indicadores…', false);
      if (opts.summary) {
        try { present(opts.summary); return; } catch (e) { /* vuelve a la fuente JSON */ }
      }
      abort = new AbortController();
      var timer = setTimeout(function () { abort.abort(); }, 12000);
      fetch(opts.summaryUrl, { credentials: 'same-origin', cache: 'no-cache', signal: abort.signal })
        .then(function (response) { if (!response.ok) throw new Error('HTTP ' + response.status); return response.json(); })
        .then(present).catch(function () {
          if (!alive) return;
          slot.setAttribute('aria-busy', 'false');
          slot.innerHTML = statusHTML('No se han podido cargar los indicadores.', true);
          slot.querySelector('[data-home-retry]').addEventListener('click', loadSummary);
        }).finally(function () { clearTimeout(timer); });
    }
    loadSummary();
    if (withBoard) {
      import(opts.teleindicador.url).then(function (m) {
        if (alive) board = m.mount(container.querySelector('[data-home-board]'), { api: opts.teleindicador.api });
      }).catch(function () { /* sin panel: el hook queda solo con el texto */ });
    }
    var controller = { destroy: function () {
      alive = false;
      if (board) { board.destroy(); board = null; }
      if (stationObserver) stationObserver.disconnect();
      if (stations) { stations.destroy(); stations = null; }
      if (analysisObserver) analysisObserver.disconnect();
      if (analysis) { analysis.destroy(); analysis = null; }
      if (abort) abort.abort();
      delete container.__ferroHome;
    } };
    container.__ferroHome = controller;
    return controller;
  }

  var api = { mount: mount, formatMetric: formatMetric, renderMetrics: renderMetrics, renderTrains: renderTrains, passengersSplash: passengersSplash, shareSplash: shareSplash };
  global.FerroHome = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
