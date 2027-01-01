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
        ['Mascota ≤ 10 kg', 'Extra 10 €', 'Extra 10 €', 'Extra 10 €', 'Incluida']]},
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
      seatRows: [['Clase única · tren completo', '581'], ['Reparto por coche', 'No publicado para esta configuración']],
      seatNote: '581 corresponde a la versión Avlo de alta capacidad del S-106. Otras series y configuraciones pueden prestar el mismo servicio. La velocidad efectiva depende de la línea y de la autorización de circulación.',
      fares: {cols: ['Clase única'], rows: [
        ['Asiento', 'Estándar · clase única'],
        ['Equipaje incluido', '1 bolso o mochila (36 × 27 × 25 cm) + 1 maleta de cabina (55 × 35 × 25 cm)'],
        ['Equipaje adicional', 'De pago: 1 pieza de hasta 85 × 60 × 35 cm'],
        ['Cambios y extras', 'De pago, aparte de la tarifa básica']]},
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
      seatNote: '63 + 236 = 299 plazas por tren. Las plazas de cada coche, en la tarjeta de la serie 130. Alvia se integra en Intercity con la nueva organización de Renfe.',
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
      seatNote: 'Referencia de 4 viajeros de pie por m². Renfe también cita 757 plazas con 480 de pie, por lo que 997 no debe tratarse como una capacidad universal. Las plazas de cada coche, en la tarjeta de la serie 465.',
      technical: [['Ancho de vía', '1.668 mm · ibérico'], ['Alimentación', '3 kV CC'], ['Accesibilidad', 'Coche intermedio de piso bajo y aseo'], ['Frenado', 'Regenerativo y reostático']],
      sources: [['Renfe · Civia S-465', 'https://www.renfe.com/es/es/cercanias/cercanias-madrid/rodajes/unidad-465'], ['Rodalies · datos Civia', 'https://rodalies.gencat.cat/es/sobre-rodalies/tipus_de_trens/servei_rodalia_barcelona/civia/']]
    },
    {
      id: 'mercancias', name: 'Mercancías', family: 'Transporte de carga', model: 'S-253 · Bombardier Traxx', offer: false, logo: false, art: 'mercancias-transparent.png', artName: 'Locomotora S-253 de Renfe Mercancías',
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
      seatRows: [['Al Ándalus', '32 suites · 64 plazas'], ['El Expreso de La Robla', '28 compartimentos de 2 literas · 56 plazas (cálculo)'], ['Transcantábrico Gran Lujo', '14 suites · 28 plazas (cálculo)'], ['Costa Verde Express', '24 suites · 48 plazas (cálculo)']],
      seatNote: 'Renfe solo publica las plazas de Al Ándalus. Las demás son un cálculo a dos viajeros por suite o compartimento: 14 suites en el Transcantábrico, 24 en el Costa Verde Express y 28 compartimentos en La Robla.',
      technical: [['Operación', 'Renfe Trenes Turísticos de Lujo (antigua Feve)'], ['Producto', 'Paquete con alojamiento, comidas, visitas y autocar']],
      members: [
        {name: 'Transcantábrico Gran Lujo', image: 'turisticos/transcantabrico-transparent.png', facts: [['Desde', 'Hace más de 30 años · el más veterano de España'], ['Coches salón', 'Pullman originales de 1923'], ['Alojamiento', 'Suites Gran Lujo (salón, dormitorio y baño) y Junior'], ['Ruta', 'Cornisa cantábrica']], src: renfe + 'tren-transcantabrico', profile: 'tur-transcantabrico'},
        {name: 'Costa Verde Express', image: 'turisticos/costa-verde-express-transparent.png', facts: [['Duración', '6 días y 5 noches'], ['Coches salón', '4, uno con bar y pista de baile; coche pub y restaurante'], ['Alojamiento', 'Suites Gran Clase con baño'], ['Ruta', 'País Vasco, Cantabria, Asturias y Galicia']], src: renfe + 'costa-verde-express', profile: 'tur-costa-verde'},
        {name: 'El Expreso de La Robla', image: 'turisticos/expreso-la-robla-transparent.png', facts: [['Duración', '4 días (3 noches) o 2 días'], ['Composición', '3 coches salón y 4 coches cama de 7 compartimentos'], ['Alojamiento', 'Literas con baño en cada compartimento'], ['Rutas', 'Bilbao–León (línea de La Robla), Gijón–Santiago y Gijón–Ribadeo']], profile: 'tur-robla', src: renfe + 'expreso-de-la-robla'},
        {name: 'Al Ándalus', image: 'turisticos/al-andalus-transparent.png', facts: [['Capacidad', '64 plazas en 32 suites (12 estándar y 20 superiores)'], ['Composición', '4 coches salón (1928 y 1930) y 7 coches suite'], ['Origen', '5 coches suite construidos en Francia a finales de los años 20'], ['Ruta', 'Andalucía']], src: renfe + 'tren-al-andalus', profile: 'tur-al-andalus'}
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
  // mostrado de la API.
  var seriesUpdates = {
    1: {set: {10: '329 / 332', 13: '22'}},
    3: {set: {13: '25'}},
    5: {set: {13: '5'}},
    // 3300: la fila de 2020 repite la de la 3500 (45,72 m y 72 plazas); Wikipedia: 2 coches, 30,48 m y 76 sentadas.
    33: {set: {9: '30,48 m', 10: '76'}},
    // 3800: la fila de 2020 es de la versión de 2 coches; con el remolque intermedio mide 48 m (Wikipedia).
    36: {set: {9: '48 m', 10: '134 con 2 coches · sin dato publicado con 3'}}
  };
  // Series nuevas, posteriores al conjunto de 2020. Sin _id: no están en la API.
  var seriesNew = {
    s106: {row: ['nueva', 'Serie 106 · Talgo Avril', 'Pasajeros - Alta Velocidad (AVE y Avlo)', '1.435 mm fijo (15) · 1.435/1.668 mm variable (15)', '330 km/h', '', '8.000 kW a 25 kV · 6.500 kW a 3 kV · 4.300 kW a 1,5 kV', '25 kV CA · 3 kV CC · 1,5 kV CC', '325 t (ancho fijo)', '202 m', '507 / 581', 'ERTMS · ASFA', 'Talgo', '30']},
    s453: {row: ['nueva', 'Serie 453 · Stadler T100 y T200', 'Pasajeros - Cercanías (Madrid)', '1.668 mm', '', '', '', '3 kV CC', '', '100 m (T100) · 200 m (T200)', '916 / 1.883', '', 'Stadler', '79']}
  };
  seriesNew.s251 = {row: ['nueva', 'Mercancías S-251', 'Mercancías', '1.668 mm', '140 km/h', '', '', '3 kV CC', '', '', '', 'ASFA', 'Mitsubishi (MELCO) · CAF · Macosa', '']};
  // Ficha de Renfe («Nuestros trenes», consultada el 15 de diciembre de 2026) con lo que importa al analizar la
  // oferta: capacidad, composición y acoplamiento (una doble composición duplica las plazas), velocidad, flota,
  // antigüedad e interoperabilidad (ancho y tensión dicen por dónde puede circular). El resto va en «full».
  // Las cifras que no cuadran entre fuentes están en docs/renfe-fichas-tecnicas.md; en la ficha no se muestran.
  // group: agrupación de la web de Renfe (av, variable, cercanias, mercancias).
  var sheets = {
    1: {group: 'av', since: '1992', comp: '8 coches + 2 cabezas motrices', mult: 'Doble composición (16 coches)', seats: '329 (332 tras la reforma de Club)', speed: '300 km/h', units: '22 en servicio', gauge: '1.435 mm · 25 kV CA y 3 kV CC', pmr: 'Aseo adaptado; apoyabrazos abatibles',
      full: [['Potencia', '8.800 kW a 25 kV · 5.400 kW a 3 kV'], ['Motores', '8 trifásicos síncronos autopilotados de 1.100 kW'], ['Masa', '392,6 t en vacío · 421,5 t con carga normal'], ['Longitud', '200,15 m'], ['Carga por eje', '17,2 t'], ['Señalización', 'LZB y ASFA'], ['Constructor', 'Alstom'], ['Clases', 'Preferente, Turista y cafetería']]},
    2: {group: 'av', since: '2005', comp: '12 coches Talgo + 2 cabezas motrices', seats: '316', speed: '330 km/h', units: '16', gauge: '1.435 mm · 25 kV CA', full: [['Potencia', '2 × 4.000 kW'], ['Masa', '322 t'], ['Longitud', '200 m'], ['Peso por eje', '17 t'], ['Altura del piso', '0,756 m'], ['Señalización', 'ERTMS N1 y N2 · LZB · ASFA'], ['Constructor', 'Talgo · Bombardier'], ['Primer servicio', '26 feb 2005, Madrid–Zaragoza–Lleida']]},
    3: {group: 'av', since: '2008', comp: '12 coches Talgo + 2 cabezas motrices', seats: '353', speed: '330 km/h', units: '30 encargadas · 25 en AVE', gauge: '1.435 mm · 25 kV CA', full: [['Diferencias con la 102', 'Más plazas Turista, mejor acceso PMR y menos peso'], ['Señalización', 'ERTMS N1 y N2 · LZB · ASFA'], ['Constructor', 'Talgo · Bombardier']]},
    4: {group: 'av', since: '2007', comp: '8 coches · tracción distribuida', mult: 'Doble composición', seats: '404 / 405', speed: '350 km/h', units: '26 (conjunto de 2020)', gauge: '1.435 mm · 25 kV CA', pmr: '2 plazas para silla de ruedas y aseo adaptado',
      full: [['Potencia', '8.800 kW en llanta · 16 motores de 550 kW'], ['Aceleración', '0 a 320 km/h en 380 s'], ['Frenado', 'Regenerativo, reostático y neumático'], ['Masa', '425 t en vacío · 15 t por eje'], ['Longitud', '200 m'], ['Caja', 'Aluminio'], ['Señalización', 'ERTMS N1 y N2 · ASFA · STM de LZB'], ['Aseos', '11, uno adaptado']]},
    9: {group: 'av', since: '2004', comp: '4 coches autopropulsados', mult: 'Hasta 3 composiciones', seats: '236 + 1 PMR', speed: '250 km/h (270 técnica)', units: '20', gauge: '1.435 mm · 25 kV CA', pmr: '1 plaza PMR en el coche 2',
      full: [['Potencia', '4.000 kW · 8 bogies motores asíncronos'], ['Plazas por coche', '31 · 67 + 1 PMR · 74 · 64'], ['Freno dinámico', 'Eléctrico regenerativo'], ['Constructor', 'Alstom · CAF'], ['Contrato', '25 de mayo de 2001']]},
    10: {group: 'av', since: '2008', comp: '4 coches autopropulsados', mult: 'Hasta 3 composiciones', seats: '236 + 1 PMR (ficha de Renfe) · 238 (conjunto de 2020)', speed: '250 km/h (270 técnica)', units: '13', gauge: '1.435 mm · 25 kV CA',
      full: [['Diferencias con la 104', 'Mejoras en tracción, freno y eficiencia; clase única'], ['Longitud', '107,1 m'], ['Masa', '221,5 t en vacío · 242 t con carga máxima'], ['Altura del piso', '1,25 m'], ['Constructor', 'Alstom · CAF'], ['Pedido', '30 trenes en 2004, reducidos a 13 en noviembre de 2005']]},
    6: {group: 'variable', since: '2006', comp: '4 coches motores (Mc-M-M-Mc)', mult: 'Doble composición (8 coches)', seats: '238 (156 Turista + 81 Preferente + 1 PMR)', speed: '250 km/h UIC · 220 km/h ibérico', units: '28 (12 + 16)', gauge: '1.435 / 1.668 mm · 25 kV CA y 3 kV CC',
      full: [['Cambio de ancho', 'Bogies Brava de CAF, sin detenerse; unos 3 s y 15 minutos menos que el cambio tradicional'], ['Potencia', '4.000 kW UIC · 2.500 kW ibérico'], ['Motores', '8 asíncronos Alstom MTA 550 H'], ['Masa', '247 t'], ['Longitud', '107,36 m'], ['Señalización', 'ASFA · ERTMS · LZB'], ['Constructor', 'CAF, con equipos Alstom'], ['Primer servicio', '17 de mayo de 2006, Madrid–Barcelona (Alvia)']]},
    11: {group: 'variable', since: '2009', comp: '4 coches motores (Mc-M-M-Mc)', mult: 'Doble composición', seats: '281 (280 + 1 PMR) · clase única', speed: '250 km/h UIC · 220 km/h ibérico', units: '29', gauge: '1.435 / 1.668 mm · 25 kV CA y 3 kV CC', pmr: 'Coche adaptado con anclaje automático de silla y aseo PMR',
      full: [['Potencia', '4.000 kW UIC · 2.500 kW ibérico'], ['Masa', '251,3 t'], ['Longitud', '107,36 m'], ['Constructor', 'CAF, con equipos Alstom'], ['Servicios', 'Avant e Intercity (antes Alvia)']]},
    7: {group: 'variable', since: '2007', comp: '11 coches Talgo + 2 cabezas motrices', seats: '299 (63 Preferente + 236 Turista)', speed: '250 km/h UIC · 220 km/h ibérico', units: '45 (conjunto de 2020)', gauge: '1.435 / 1.668 mm · 25 kV CA y 3 kV CC', pmr: '1 plaza PMR en Preferente',
      full: [['Potencia', '4.800 kW CA · 4.000 kW CC'], ['Masa', '312 t · 343 t a plena carga'], ['Longitud', '184,158 m'], ['Peso por eje motor', '18 t'], ['Señalización', 'ERTMS N1 y N2 · LZB · Ebicab · ASFA'], ['Constructor', 'Talgo · Bombardier']]},
    8: {group: 'variable', since: '2012', comp: '9 coches Talgo + 2 cabezas motrices + 2 furgones generadores diésel', seats: '262 (46 Preferente + 216 Turista)', speed: '250 AV · 220 electrificada · 180 km/h sin electrificar', units: '15 previstas · 13 (conjunto de 2020)', gauge: '1.435 / 1.668 mm · eléctrico y diésel',
      full: [['Qué es', 'S-130 con dos furgones diésel de 1.800 kW, depósitos de 2.000 l y bogies de ancho variable'], ['Inversión', '78 millones de euros para 15 trenes'], ['Señalización', 'ERTMS · LZB · ASFA digital'], ['Uso', 'Madrid–Galicia y otras relaciones sin electrificar']]},
    25: {group: 'cercanias', since: '1989', comp: '3 coches (M-R-M)', mult: 'Hasta 3 unidades', seats: '≈ 700 viajeros sentados y de pie', speed: '100 km/h', units: '167 (170 compradas; 3 bajas tras el 11-M)', gauge: '1.668 mm · 3 kV CC',
      full: [['Tecnología', 'Chopper y motores de corriente continua'], ['Aceleración', 'Más de 1 m/s²'], ['Puertas', '3 por costado y coche'], ['Modernización', '2005–2010 en el TCR de Valladolid'], ['Primer servicio', 'Noviembre de 1989, Madrid–Parla y Fuenlabrada']]},
    26: {group: 'cercanias', since: '1993', comp: '3 coches (M-R-M)', mult: 'Hasta 4 unidades; acopla con la 446', seats: '234 (conjunto de 2020); las 072–117 en filas 2+2 y 12 estrapontines por coche', speed: '120 km/h', units: '183', gauge: '1.668 mm · 3 kV CC',
      full: [['Tecnología', 'Primera trifásica de Renfe: más aceleración, más de un 5 % menos de consumo'], ['Lotes', '71 (1991) · 46 (1995–96) · 20 (1998–99) · 46 (1998)'], ['Núcleos', 'Madrid, Barcelona, Valencia y Murcia/Alicante'], ['Constructor', 'CAF · Siemens · ADtranz']]},
    13: {group: 'cercanias', since: '2008', comp: '5 coches (A1-A4-A3-A5-A2)', mult: 'Hasta 3 unidades (15 coches)', seats: '260 + 1 PMR por coche · 258 + 1 en el resumen', speed: '160 km/h ibérico · 200 km/h UIC', units: '57 (23 ibérico + 34 preparadas para UIC)', gauge: '1.668 mm · 3 kV CC (25 kV en versión UIC)', pmr: 'Coche central A3 de piso bajo con rampa y aseo',
      full: [['Plataforma', 'Versión de media distancia del Civia'], ['Caja', 'Aluminio con absorción de energía'], ['Control', 'Sistema Cosmos (TCN)'], ['Bicicletas', '3 plazas'], ['Constructor', 'CAF']]},
    27: {group: 'cercanias', since: '1994', comp: '6 coches de dos pisos (2 motores + 4 remolques)', seats: '1.008 sentadas (128 por coche motor y 188 por remolque)', speed: '140 km/h', units: '24', gauge: '1.668 mm · 3 kV CC',
      full: [['Asientos por coche', 'Remolque: 100 abajo + 96 arriba · motor: 50'], ['Uso', 'Líneas largas, más de 30 minutos de recorrido']]},
    28: {group: 'cercanias', since: '1994', comp: '3 coches de dos pisos (motor + remolque + remolque con cabina)', seats: '498 sentadas', speed: '140 km/h', units: '12', gauge: '1.668 mm · 3 kV CC',
      full: [['Asientos por coche', 'Remolque: 100 abajo + 96 arriba · motor: 50']]},
    20: {group: 'cercanias', since: '2003', comp: '2 coches con cabina', mult: 'Acopla con cualquier Civia', seats: '126 sentadas · 414 con viajeros de pie', speed: '120 km/h', units: '14', gauge: '1.668 mm · 3 kV CC', full: [['Familia', 'Civia: 2 a 5 coches con las mismas prestaciones; solo cambia la capacidad']]},
    21: {group: 'cercanias', since: '2006', comp: '3 coches (2 con cabina + piso bajo)', mult: 'Acopla con cualquier Civia', seats: '169 sentadas · 184 (conjunto de 2020)', speed: '120 km/h', units: '83', gauge: '1.668 mm · 3 kV CC', pmr: 'Coche intermedio de piso bajo con aseo'},
    22: {group: 'cercanias', since: '2008', comp: '4 coches', mult: 'Acopla con cualquier Civia', seats: '223 (conjunto de 2020)', speed: '120 km/h', units: '80', gauge: '1.668 mm · 3 kV CC', pmr: 'Coche intermedio de piso bajo con aseo'},
    23: {group: 'cercanias', since: '2008', comp: '5 coches', mult: 'Acopla con cualquier Civia', seats: '277 sentadas · 997 con viajeros de pie', speed: '120 km/h', units: '60', gauge: '1.668 mm · 3 kV CC', pmr: 'Coche intermedio de piso bajo con aseo',
      full: [['Tracción', 'IGBT de 6,5 kV, los primeros del mundo; motores de 320 kW refrigerados por aire'], ['Freno', 'Recuperación y reostático, con apoyo neumático'], ['Auxiliares', '2 convertidores de 160 kW'], ['Familia Civia', '237 trenes entre las series 462 a 465']]},
    17: {group: 'cercanias', since: '1997', comp: '2 coches motores', mult: 'Hasta 5 unidades (10 coches)', seats: '126 + 1 PMR', speed: '160 km/h', units: '23 (16 + 7)', gauge: '1.668 mm · diésel (la 594.2, ancho variable)',
      full: [['Subseries', '594.1 con basculación SIBI · 594.2 con bogies Brava de ancho variable'], ['Aceleración', '0,8 m/s²; hasta un 20 % menos de tiempo de viaje'], ['Constructor', 'CAF · Bombardier']]},
    15: {group: 'cercanias', since: '1981', comp: '3 coches (M-R-M)', mult: 'Hasta 3 unidades', seats: '200', speed: '120 km/h · 140 km/h la 592.2', units: '70 construidas · 27 remodeladas como 592.2', gauge: '1.668 mm · diésel',
      full: [['Motores', 'MAN D 2866 LUE (remotorización de 1994)'], ['Reparto en 2007', '45 en Media Distancia y 23 en Cercanías'], ['Constructor', 'Macosa · Ateinsa (Alstom)']]},
    12: {group: 'cercanias', since: '1987', comp: '3 coches', seats: '236 + 1 PMR + 8 trasportines', speed: '160 km/h', units: '31 (27 MD + 4 LD en 2007)', gauge: '1.668 mm · 3 kV CC',
      full: [['Origen', 'Subserie 444.500, Intercity de los años 80; renumerada 448 desde 1992'], ['Constructor', 'CAF · Macosa · Ateinsa; equipos Cenemesa']]},
    14: {group: 'cercanias', since: '1993', comp: '3 coches', seats: '220, 224 o 234, según versión', speed: '140 km/h', units: '57', gauge: '1.668 mm · 3 kV CC',
      full: [['Origen', 'Remodelación de la serie 440 (1974–1985) desde 1993'], ['Cambios', 'Aire acondicionado, salón diáfano y frontal de una pieza']]},
    19: {group: 'cercanias', since: '2009', comp: '3 coches (2 motores + 1 remolque)', mult: 'Hasta 3 unidades (9 coches)', seats: '184 + 1 PMR', speed: '160 km/h', units: '50', gauge: '1.668 mm · diésel (preparada para Brava)',
      full: [['Origen', 'Evolución de la 598'], ['Constructor', 'CAF']]},
    18: {group: 'cercanias', since: '2004', comp: '3 coches (2 motores + 1 remolque)', seats: '189 + 1 PMR · 186 en el resumen', speed: '160 km/h', units: '21', gauge: '1.668 mm · diésel',
      full: [['Basculación', 'SIBI con posicionamiento GPS'], ['Capacidad', '32 % más que la 594'], ['Constructor', 'CAF']]},
    38: {group: 'mercancias', since: '2008', comp: 'Locomotora Bo-Bo', seats: 'Sin plazas · arrastre de carga', speed: '140 km/h', units: '100 compradas en 2006', gauge: '1.668 mm (preparada para UIC) · 3 kV CC',
      full: [['Potencia', '5.400 kW · IGBT y control Mitrac'], ['Familia', 'Bombardier Traxx (95 % de componentes comunes)'], ['Frente a la flota anterior', 'Un 30 % más de carga en las mismas rampas; una incidencia cada 250.000 km frente a 33.000'], ['Disponibilidad', '95 % prevista, frente al 25 % del material anterior'], ['Montaje', 'Vado Ligure (Italia) y talleres de Renfe']]},
    s251: {group: 'mercancias', since: '1982', comp: 'Locomotora de tres bogies', seats: 'Sin plazas · arrastre de carga', speed: '140 km/h (160 de origen)', units: 'No publicado', gauge: '1.668 mm · 3 kV CC',
      full: [['Origen', 'EF66 japonesa; dos primeras de Mitsubishi y el resto, de CAF y Macosa'], ['Prueba', 'Subió 1.300 t por Pajares en rampa de 20 milésimas'], ['Adscripción', 'Renfe Mercancías desde los años 90']]}
  };
  // Plazas por coche de cada serie y tren turístico (plano en planta de su tarjeta y de su perfil). Una entrada por coche, plazas físicas:
  // incluyen las butacas que no salen a la venta y las plazas PMR. Fuentes y certeza en cada plano y en docs/renfe-fichas-tecnicas.md.
  var seat61 = 'https://www.seat61.com/reference/trainseatplans/';
  // Las fichas de estas series están vacías en grupo.renfe.com; la web internacional de Renfe conserva el mismo texto.
  var renfeAlt = 'https://renfeofamerica.com/es/es/renfe-world-wide/flota-de-trenes/';
  // Civia: solo hay tres tipos de coche, así que las plazas de cada uno se despejan de los totales de las cuatro composiciones.
  var civia = {A1: {n: 'A1', k: 't', l: 'Extremo', s: 63, f: [2, 2]}, A2: {n: 'A2', k: 't', l: 'Extremo', s: 63, f: [2, 2]}, A3: {n: 'A3', k: 't', l: 'Piso bajo · accesible', s: 43, f: [2, 2], x: 'aseo, zona PMR y bicicletas'},
    A4: {n: 'A4', k: 't', l: 'Intermedio', s: 54, f: [2, 2]}, A5: {n: 'A5', k: 't', l: 'Intermedio', s: 54, f: [2, 2]}};
  var civiaCert = 'Deducido: el Civia solo tiene tres tipos de coche (Renfe), y 63 plazas en los extremos, 43 en el de piso bajo y 54 en los intermedios dan los totales publicados de 2, 3, 4 y 5 coches: 126, 169, 223 y 277. Supuesto: el orden de los coches.';
  var civiaSrc = [['Renfe · Civia', renfe + 'civia'], ['Vía Libre · ficha de la serie 465', 'https://vialibre-ffe.com/ficha_mate.asp?cod=218&cat=ms01']];
  var feveSrc = [['Feve · material motor y remolcado (2009)', 'https://www.scribd.com/document/243321148/FEVE-090327-Material-motor-y-remolcado-pdf'], ['Renfe · datos abiertos', 'https://data.renfe.com/dataset/fichas-nuestros-trenes']];
  // Trenes turísticos: coches con suites o compartimentos (rooms) y coches salón, iguales dentro de cada tipo.
  function sleepers(from, to, base) { for (var r = [], i = from; i <= to; i++) r.push(Object.assign({n: String(i), k: 'p'}, base)); return r; }
  function lounges(names, base) { return names.map(function (n) { return Object.assign({n: n, k: 'caf'}, base); }); }
  var seatPlans = {
    // lv: 'ded' = plazas por coche deducidas de cifras publicadas; 'est' = solo está publicado el total y el reparto es estimado.
    5: {year: 'Configuración Avlo de 2021 (438 plazas)', cert: 'Contado butaca a butaca en un plano numerado, que no es de Renfe; la suma coincide con el total oficial.', heads: true, cars: [
      {n: '1', k: 't', l: 'Clase única', s: 36, f: [2, 2]}, {n: '2', k: 't', l: 'Clase única', s: 32, f: [2, 2]}, {n: '3', k: 't', l: 'Clase única', s: 40, f: [2, 2]}, {n: '4', k: 't', l: 'Clase única', s: 40, f: [2, 2]},
      {n: '5', k: 't', l: 'Clase única', s: 34, f: [2, 2]}, {n: '6', k: 't', l: 'Clase única', s: 36, f: [2, 2], x: 'ocupa la antigua cafetería'}, {n: '7', k: 't', l: 'Clase única · accesible', s: 22, pmr: 2, f: [2, 2]},
      {n: '8', k: 't', l: 'Clase única', s: 40, f: [2, 2]}, {n: '9', k: 't', l: 'Clase única', s: 40, f: [2, 2]}, {n: '10', k: 't', l: 'Clase única', s: 40, f: [2, 2]}, {n: '11', k: 't', l: 'Clase única', s: 40, f: [2, 2]}, {n: '12', k: 't', l: 'Clase única', s: 36, f: [2, 2]}],
      note: 'Suma 438 plazas en clase única, sin cafetería: el total que publica Renfe para la 112 de Avlo.',
      src: [['Plano numerado de Avlo (Guía Low Cost)', 'https://www.guialowcost.es/avlo-viajar-experiencia/'], ['Renfe · datos abiertos', 'https://data.renfe.com/dataset/fichas-nuestros-trenes']]},
    10: {year: 'Configuración publicada por Renfe (236 + 1 PMR)', cert: 'Una sola fuente (ficha de Renfe). El coche 1 figura como Preferente, con filas 2+1; el tren se vende en clase única.', cars: [
      {n: '1', k: 'b', l: 'Antigua Preferente', s: 31, f: [2, 1]}, {n: '2', k: 't', l: 'Clase única · accesible', s: 67, pmr: 1, f: [2, 2], x: 'aseo adaptado'}, {n: '3', k: 't', l: 'Clase única', s: 74, f: [2, 2]}, {n: '4', k: 't', l: 'Clase única', s: 64, f: [2, 2]}],
      note: 'Suma 237 plazas (236 + 1 PMR), el total que publica Renfe. Es el mismo reparto que el de la 104.',
      src: [['Renfe · S-114', renfe + 's-114']]},
    11: {year: 'Configuración de origen (280 + 1 PMR)', cert: 'Plazas por coche de Vía Libre; la suma coincide con Renfe. Supuesto: el orden de los dos coches intermedios.', cars: [
      {n: '1', k: 't', l: 'Clase única', s: 76, f: [2, 2]}, {n: '2', k: 't', l: 'Clase única · accesible', s: 48, pmr: 1, f: [2, 2], x: 'aseo adaptado, bicicletas y máquinas de venta'}, {n: '3', k: 't', l: 'Clase única', s: 80, f: [2, 2]}, {n: '4', k: 't', l: 'Clase única', s: 76, f: [2, 2]}],
      note: 'Suma 281 plazas (280 + 1 PMR), el total de la ficha de Renfe. Vía Libre cuenta 2 PMR en lugar de 1.',
      src: [['Vía Libre, mayo de 2008', 'https://vialibre-ffe.com/pdf/11629_pdf_01.pdf'], ['Renfe · S-121', renfe + 's-121']]},
    6: {year: 'Configuración publicada por Renfe (238 plazas)', cert: 'Verificado: la ficha de Renfe y la de Vía Libre coinciden.', cars: [
      {n: '1', k: 'b', l: 'Preferente', s: 55, f: [2, 1]}, {n: '2', k: 'b', l: 'Preferente y cafetería', s: 26, pmr: 1, f: [2, 1], bar: 1, x: 'la cafetería ocupa la otra sala del coche'}, {n: '3', k: 't', l: 'Turista', s: 76, f: [2, 2]}, {n: '4', k: 't', l: 'Turista', s: 80, f: [2, 2]}],
      note: 'Suma 238 plazas (81 Preferente + 156 Turista + 1 PMR). Es el reparto de origen; Preferente y Turista se venden hoy como Confort y Estándar.',
      src: [['Renfe · S-120', renfe + 's-120'], ['Vía Libre · ficha de la serie 120', 'https://vialibre-ffe.com/noticias.asp?not=226']]},
    7: {year: 'Configuración publicada por Renfe (299 plazas)', cert: 'Plazas por coche de Vía Libre; la suma coincide con Renfe. Supuesto: el orden de los tres coches Preferente, el de la tabla.', heads: true, cars: [
      {n: '1', k: 'b', l: 'Preferente', s: 14, f: [2, 1]}, {n: '2', k: 'b', l: 'Preferente · accesible', s: 22, pmr: 1, f: [2, 1]}, {n: '3', k: 'b', l: 'Preferente', s: 26, f: [2, 1]}, {n: '4', k: 'caf', l: 'Cafetería'},
      {n: '5', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '6', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '7', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '8', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '9', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '10', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '11', k: 't', l: 'Turista', s: 20, f: [2, 2]}],
      note: 'Suma 299 plazas (63 Preferente, con 1 PMR, + 236 Turista), el total de la ficha de Renfe.',
      src: [['Vía Libre · material de viajeros', 'https://vialibre-ffe.com/pdf/Material07.pdf'], ['Renfe · S-130', renfe + 's-130']]},
    8: {year: 'La 130 sin sus dos coches extremos (265 plazas)', lv: 'ded', cert: 'Deducido: la 730 sustituye los coches extremos de la 130 (14 y 20 plazas) por los furgones generadores y conserva los otros nueve.', heads: true, cars: [
      {n: '1', k: 'b', l: 'Preferente · accesible', s: 22, pmr: 1, f: [2, 1]}, {n: '2', k: 'b', l: 'Preferente', s: 26, f: [2, 1]}, {n: '3', k: 'caf', l: 'Cafetería'},
      {n: '4', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '5', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '6', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '7', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '8', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '9', k: 't', l: 'Turista', s: 36, f: [2, 2]}],
      note: 'Suma 265 plazas (49 Preferente, con 1 PMR, + 216 Turista), como en Wikipedia en inglés. Renfe publica 262: 3 menos en Preferente, sin decir en qué coche.',
      src: [['Vía Libre · coches de la 130', 'https://vialibre-ffe.com/pdf/Material07.pdf'], ['Wikipedia (en) · Renfe Class 730', 'https://en.wikipedia.org/wiki/Renfe_Class_730']]},
    12: {year: 'Tras la reforma regional (236 + 1 PMR)', lv: 'est', cert: 'Estimado: Renfe solo publica el total; aquí se reparte en partes casi iguales. Supuesto: la plaza PMR, en el remolque con cabina.', cars: [
      {n: 'M', k: 't', l: 'Coche motor', s: 78, f: [2, 2]}, {n: 'Ri', k: 't', l: 'Remolque intermedio', s: 80, f: [2, 2]}, {n: 'Rc', k: 't', l: 'Remolque con cabina · accesible', s: 78, pmr: 1, f: [2, 2]}],
      note: 'Suma 237 plazas (236 + 1 PMR), sin los 8 trasportines que Renfe cuenta aparte.',
      src: [['Renfe · S-448', renfe + 'r448'], ['Vía Libre · ficha de la serie 448', 'https://vialibre-ffe.com/ficha_mate.asp?cod=212&cat=ms01']]},
    13: {year: 'Configuración publicada por Renfe (260 + 1 PMR)', cert: 'Una sola fuente (ficha de Renfe).', cars: [
      {n: 'A1', k: 't', l: 'Extremo', s: 60, f: [2, 2]}, {n: 'A4', k: 't', l: 'Intermedio', s: 56, f: [2, 2]}, {n: 'A3', k: 't', l: 'Central accesible', s: 28, pmr: 1, f: [2, 2], x: 'piso bajo, rampa y aseo adaptado'}, {n: 'A5', k: 't', l: 'Intermedio', s: 56, f: [2, 2]}, {n: 'A2', k: 't', l: 'Extremo', s: 60, f: [2, 2]}],
      note: 'Suma 261 plazas (260 + 1 PMR), sin los estrapontines. El resumen de la misma ficha dice 258 + 1.',
      src: [['Renfe · S-449', renfe + 'r449']]},
    14: {year: 'Versión de 220 plazas', cert: 'Plazas por coche de la ficha de Renfe; filas 2+2, de Vía Libre.', cars: [
      {n: 'M', k: 't', l: 'Coche motor', s: 60, f: [2, 2], x: '64 o 74 en otras versiones'}, {n: 'Ri', k: 't', l: 'Remolque intermedio', s: 80, f: [2, 2]}, {n: 'Rc', k: 't', l: 'Remolque con cabina', s: 80, f: [2, 2]}],
      note: 'Suma 220 plazas; con 64 o 74 en el coche motor, 224 o 234. Los remolques no cambian.',
      src: [['Renfe · S-470', renfe + 'r470'], ['Vía Libre · ficha de la serie 470', 'https://vialibre-ffe.com/ficha_mate.asp?cod=219&cat=ms01']]},
    15: {year: 'Unidades reformadas (200 plazas)', cert: 'Plazas por coche de la ficha de Renfe; filas 2+2 y total de 200, también en Vía Libre.', cars: [
      {n: 'M1', k: 't', l: 'Coche motor', s: 62, f: [2, 2]}, {n: 'R', k: 't', l: 'Remolque', s: 76, f: [2, 2]}, {n: 'M2', k: 't', l: 'Coche motor', s: 62, f: [2, 2]}],
      note: 'Suma 200 plazas. De origen eran 228: 72 en cada motor y 84 en el remolque.',
      src: [['Renfe · S-592', renfeAlt + 'r-592'], ['Vía Libre · ficha de la serie 592', 'https://vialibre-ffe.com/ficha_mate.asp?cod=221&cat=ms01']]},
    17: {year: 'Configuración publicada por Renfe (126 + 1 PMR)', lv: 'ded', cert: 'Deducido: Renfe publica el total y que un motor lleva la zona PMR; con butacas de dos en dos, ese coche pierde un par frente al otro.', cars: [
      {n: '1', k: 't', l: 'Coche motor · accesible', s: 62, pmr: 1, f: [2, 2], x: 'dos trasportines si no viaja una silla de ruedas'}, {n: '2', k: 't', l: 'Coche motor', s: 64, f: [2, 2]}],
      note: 'Suma 127 plazas (126 + 1 PMR). Vía Libre da 124 + 1.',
      src: [['Renfe · S-594', renfeAlt + 'r-594'], ['Vía Libre · ficha de la serie 594', 'https://vialibre-ffe.com/ficha_mate.asp?cod=224&cat=ms01']]},
    18: {year: 'Configuración publicada por Renfe (188 + 1 PMR)', lv: 'est', cert: 'Estimado: solo está publicado el total; aquí se reparte en partes casi iguales. La plaza PMR sí va en un coche motor.', cars: [
      {n: 'M1', k: 't', l: 'Coche motor · accesible', s: 62, pmr: 1, f: [2, 2], x: 'aseo adaptado'}, {n: 'R', k: 't', l: 'Remolque', s: 64, f: [2, 2]}, {n: 'M2', k: 't', l: 'Coche motor', s: 62, f: [2, 2]}],
      note: 'Suma 189 plazas (188 + 1 PMR). Otras fuentes dan 186 o 189 + 1.',
      src: [['Renfe · S-598', renfeAlt + 'r-598'], ['Vía Libre · ficha de la serie 598', 'https://vialibre-ffe.com/ficha_mate.asp?cod=228&cat=ms01']]},
    19: {year: 'Configuración publicada por Renfe (184 + 1 PMR)', cert: 'Una sola fuente (ficha de Renfe).', cars: [
      {n: 'M1', k: 't', l: 'Coche motor', s: 68, f: [2, 2]}, {n: 'R', k: 't', l: 'Remolque · accesible', s: 52, pmr: 1, f: [2, 2], x: 'aseo adaptado y zona multifuncional'}, {n: 'M2', k: 't', l: 'Coche motor', s: 64, f: [2, 2]}],
      note: 'Suma 185 plazas (184 + 1 PMR).',
      src: [['Renfe · S-599', renfeAlt + 'r-599']]},
    20: {year: 'Civia de 2 coches (126 sentadas)', lv: 'ded', cert: civiaCert, cars: [civia.A1, civia.A2], note: 'Suma 126 plazas sentadas; con viajeros de pie, 414.', src: civiaSrc},
    21: {year: 'Civia de 3 coches (169 sentadas)', lv: 'ded', cert: civiaCert, cars: [civia.A1, civia.A3, civia.A2], note: 'Suma 169 plazas sentadas, las de la ficha de Vía Libre. Los datos abiertos de Renfe daban 184 en 2020, una cifra que no encaja con las otras tres composiciones.', src: civiaSrc},
    22: {year: 'Civia de 4 coches (223 sentadas)', lv: 'ded', cert: civiaCert, cars: [civia.A1, civia.A4, civia.A3, civia.A2], note: 'Suma 223 plazas sentadas, el total de Renfe.', src: civiaSrc},
    23: {year: 'Civia de 5 coches (277 sentadas)', lv: 'ded', cert: civiaCert, cars: [civia.A1, civia.A4, civia.A3, civia.A5, civia.A2], note: 'Suma 277 plazas sentadas; con viajeros de pie, 997.', src: civiaSrc},
    24: {year: 'Dos coches (88 plazas)', cert: 'Verificado: Vía Libre y Wikipedia coinciden con el total de Renfe.', cars: [
      {n: 'Mc', k: 't', l: 'Coche motor', s: 40, f: [2, 2]}, {n: 'Rc', k: 't', l: 'Remolque con cabina', s: 48, f: [2, 2]}],
      note: 'Suma 88 plazas.',
      src: [['Vía Libre · ficha de la serie 442', 'https://vialibre-ffe.com/ficha_mate.asp?cod=208&cat=ms01'], ['Wikipedia · Serie 442 de Renfe', 'https://es.wikipedia.org/wiki/Serie_442_de_Renfe']]},
    25: {year: 'Configuración publicada por Renfe (204 sentadas)', cert: 'Plazas por coche de la ficha de Renfe; filas 2+2, de Vía Libre.', cars: [
      {n: 'M1', k: 't', l: 'Coche motor', s: 66, f: [2, 2]}, {n: 'R', k: 't', l: 'Remolque', s: 72, f: [2, 2], x: 'con los dos pantógrafos'}, {n: 'M2', k: 't', l: 'Coche motor', s: 66, f: [2, 2]}],
      note: 'Suma 204 plazas, contando asientos fijos y abatibles; los datos abiertos de Renfe dan 202.',
      src: [['Renfe · S-446', renfe + 'r446'], ['Vía Libre · ficha de la serie 446', 'https://vialibre-ffe.com/ficha_mate.asp?cod=210&cat=ms01']]},
    26: {year: 'Composición A (234 sentadas)', cert: 'Plazas por coche de la ficha de Renfe; filas 2+2, de Vía Libre.', cars: [
      {n: 'M1', k: 't', l: 'Coche motor', s: 78, f: [2, 2]}, {n: 'R', k: 't', l: 'Remolque', s: 78, f: [2, 2], x: 'con los dos pantógrafos'}, {n: 'M2', k: 't', l: 'Coche motor', s: 78, f: [2, 2]}],
      note: 'Suma 234 plazas. La composición B lleva 90 por coche, 270 en total.',
      src: [['Renfe · S-447', renfe + 'r447'], ['Vía Libre · ficha de la serie 447', 'https://vialibre-ffe.com/ficha_mate.asp?cod=211&cat=ms01']]},
    27: {year: 'Seis coches de dos pisos (1.008 sentadas)', cert: 'Verificado: Renfe y Vía Libre dan 128 y 188 por coche, en filas 2+3; el detalle por piso, de Wikipedia.', cars: [
      {n: 'M1', k: 't', l: 'Motor · dos pisos', s: 128, f: [2, 3], decks: [52, 76]}, {n: 'R1', k: 't', l: 'Remolque · dos pisos', s: 188, f: [2, 3], decks: [92, 96]}, {n: 'R2', k: 't', l: 'Remolque · dos pisos', s: 188, f: [2, 3], decks: [92, 96]}, {n: 'R3', k: 't', l: 'Remolque · dos pisos', s: 188, f: [2, 3], decks: [92, 96]}, {n: 'R4', k: 't', l: 'Remolque · dos pisos', s: 188, f: [2, 3], decks: [92, 96]}, {n: 'M2', k: 't', l: 'Motor · dos pisos', s: 128, f: [2, 3], decks: [52, 76]}],
      note: 'Suma 1008 plazas sentadas.',
      src: [['Renfe · S-450 y S-451', renfeAlt + '450-451'], ['Vía Libre · ficha de la serie 450', 'https://vialibre-ffe.com/ficha_mate.asp?cod=213&cat=ms01'], ['Wikipedia · Serie 450 de Renfe', 'https://es.wikipedia.org/wiki/Serie_450_de_Renfe']]},
    28: {year: 'Tres coches de dos pisos (498 sentadas)', lv: 'ded', cert: 'Motor y remolque, como en la 450. Deducido: el remolque con cabina, lo que falta hasta 498; su reparto por piso es estimado.', cars: [
      {n: 'M', k: 't', l: 'Motor · dos pisos', s: 128, f: [2, 3], decks: [52, 76]}, {n: 'R', k: 't', l: 'Remolque · dos pisos', s: 188, f: [2, 3], decks: [92, 96]}, {n: 'Rc', k: 't', l: 'Remolque con cabina · dos pisos', s: 182, f: [2, 3], decks: [89, 93]}],
      note: 'Suma 498 plazas sentadas, el total de Renfe.',
      src: [['Renfe · S-450 y S-451', renfeAlt + '450-451'], ['Vía Libre · ficha de la serie 451', 'https://vialibre-ffe.com/ficha_mate.asp?cod=214&cat=ms01']]},
    29: {year: 'Dos coches (64 plazas)', lv: 'est', cert: 'Estimado: Renfe publica el total. Feve daba 28 y 32 plazas en 2009; aquí se mantiene esa diferencia de 4 hasta sumar 64. Supuesto: filas 2+2.', cars: [
      {n: '1', k: 't', l: 'Coche A', s: 30, f: [2, 2]}, {n: '2', k: 't', l: 'Coche B', s: 34, f: [2, 2]}],
      note: 'Suma 64 plazas, el total de los datos abiertos de Renfe.', src: feveSrc},
    30: {year: 'Dos coches (99 plazas)', cert: 'Plazas por coche de Feve; la suma coincide con el total de Renfe. Supuesto: filas 2+2.', cars: [
      {n: '1', k: 't', l: 'Coche par', s: 51, f: [2, 2], x: '3 de ellas, transportines'}, {n: '2', k: 't', l: 'Coche impar', s: 48, f: [2, 2]}],
      note: 'Suma 99 plazas (96 asientos y 3 transportines).', src: feveSrc},
    31: {year: 'Dos coches (80 plazas)', lv: 'est', cert: 'Estimado: solo está publicado el total; aquí se reparte a partes iguales. Supuesto: filas 2+2.', cars: [
      {n: '1', k: 't', l: 'Coche', s: 40, f: [2, 2]}, {n: '2', k: 't', l: 'Coche', s: 40, f: [2, 2]}],
      note: 'Suma 80 plazas, el total de los datos abiertos de Renfe. El anuario de Vía Libre de 2010 da 89 + 1 PMR.', src: [feveSrc[1], ['Wikipedia · Serie 2700 de FEVE', 'https://es.wikipedia.org/wiki/Serie_527_de_Renfe']]},
    32: {year: 'Un solo coche (33 + 1 PMR)', cert: 'Una sola fuente. Supuesto: filas 2+2.', cars: [
      {n: '1', k: 't', l: 'Automotor', s: 33, pmr: 1, f: [2, 2], x: 'unas 16 plazas más de pie'}],
      note: 'Suma 34 plazas (33 + 1 PMR); los datos abiertos de Renfe dan 30.', src: [['Wikipedia · Serie 2900 de FEVE', 'https://es.wikipedia.org/wiki/Serie_529_de_Renfe']]},
    33: {year: 'Dos coches motores (76 sentadas)', lv: 'ded', cert: 'Deducido: 76 plazas entre dos coches motores iguales, 38 en cada uno, las mismas que Feve da a los extremos de la 3500, de la que procede. Supuesto: filas 2+2.', cars: [
      {n: 'M1', k: 't', l: 'Coche motor', s: 38, f: [2, 2]}, {n: 'M2', k: 't', l: 'Coche motor', s: 38, f: [2, 2]}],
      note: 'Suma 76 plazas sentadas.', src: [['Wikipedia · Serie 3300 de FEVE', 'https://es.wikipedia.org/wiki/Serie_433_de_Renfe'], feveSrc[0]]},
    34: {year: 'Tres coches (120 sentadas)', cert: 'Plazas por coche de Feve (2009), una sola fuente. Supuesto: filas 2+2.', cars: [
      {n: '1', k: 't', l: 'Coche motor', s: 38, f: [2, 2]}, {n: '2', k: 't', l: 'Remolque', s: 44, f: [2, 2]}, {n: '3', k: 't', l: 'Remolque con cabina', s: 38, f: [2, 2]}],
      note: 'Suma 120 plazas. Los datos abiertos de Renfe dan 72 para el mismo largo de tren: esa cifra se acerca a la de solo dos coches (76) y no se ha podido reconciliar.', src: feveSrc},
    35: {year: 'Dos coches motores (99 plazas)', cert: 'Verificado: Feve y Vía Libre dan las mismas plazas por coche y la suma coincide con Renfe. Supuesto: filas 2+2.', cars: [
      {n: 'M1', k: 't', l: 'Coche motor · accesible', s: 48, f: [2, 2], x: 'rampa para silla de ruedas'}, {n: 'M2', k: 't', l: 'Coche motor', s: 51, f: [2, 2], x: '3 de ellas, transportines; con aseo'}],
      note: 'Suma 99 plazas (96 asientos y 3 transportines).', src: [feveSrc[0], ['Vía Libre · ficha de la serie 3600', 'https://vialibre-ffe.com/noticias.asp?not=552']]},
    36: {year: 'Tres coches (124 sentadas)', lv: 'est', cert: 'Feve da 46 plazas al motor y 39 a un remolque (2009). Estimado: las mismas 39 en el segundo remolque, incorporado después.', cars: [
      {n: 'M', k: 't', l: 'Coche motor', s: 46, f: [2, 2]}, {n: 'Ri', k: 't', l: 'Remolque intermedio', s: 39, f: [2, 2]}, {n: 'Rc', k: 't', l: 'Remolque con cabina', s: 39, f: [2, 2]}],
      note: 'Suma 124 plazas, sin los estrapontines. Los datos abiertos de Renfe daban 134 con solo dos coches: no cuadra con las 85 de Feve.', src: [feveSrc[0], ['Wikipedia · Serie 3800 de FEVE', 'https://es.wikipedia.org/wiki/Serie_438_de_Renfe']]},
    s453: {year: 'T100, de cuatro coches (250 + 2 PMR)', lv: 'est', cert: 'Estimado: solo está publicado el total; aquí se reparte en partes casi iguales. Supuesto: filas 2+2 y las plazas PMR en los motores, de piso bajo.', cars: [
      {n: 'Mc1', k: 't', l: 'Motor · un piso, piso bajo', s: 62, pmr: 1, f: [2, 2]}, {n: 'R1', k: 't', l: 'Remolque · dos pisos', s: 63, f: [2, 2]}, {n: 'R2', k: 't', l: 'Remolque · dos pisos', s: 63, f: [2, 2]}, {n: 'Mc2', k: 't', l: 'Motor · un piso, piso bajo', s: 62, pmr: 1, f: [2, 2]}],
      note: 'Suma 252 plazas sentadas; de pie caben otras 664.', src: [['Wikipedia · Serie 453 de Renfe', 'https://es.wikipedia.org/wiki/Serie_453_de_Renfe']]},
    'tur-transcantabrico': {year: '14 suites en siete coches', cert: 'Cálculo: 7 coches × 2 suites × 2 viajeros; Renfe no publica la cifra. Supuesto: el orden de los coches.', cars: [
      {n: 'F', k: 'van', l: 'Furgón generador', t: 'Sin plazas: genera la electricidad del tren'}, {n: 'T', k: 'van', l: 'Coche de tripulación', t: 'Sin plazas de viajero: alojamiento del personal'}].concat(sleepers(1, 7, {l: 'Coche de suites', s: 4, rooms: 2, bed: 'suite', x: '2 suites con dormitorio, salón con sofá cama y baño'}), [
      {n: 'C', k: 'van', l: 'Coche cocina', t: 'Sin plazas: cocina del tren'}], lounges(['S1', 'S2', 'S3', 'S4'], {l: 'Coche salón', t: 'Zona común, sin plazas a la venta · Pullman de 1923', bar: 1})),
      note: 'Suma 28 plazas en ocupación doble.', src: [['Renfe · Transcantábrico', renfe + 'tren-transcantabrico'], ['Wikipedia · Transcantábrico', 'https://es.wikipedia.org/wiki/Transcantábrico']]},
    'tur-costa-verde': {year: '24 suites en seis coches', cert: 'Cálculo: 24 suites × 2 viajeros. Las 24 suites son de Renfe; los 6 coches de 4, de un blog de viajeros. Supuesto: el orden de los coches.', cars: sleepers(1, 6, {l: 'Coche de suites', s: 8, rooms: 4, bed: 'doble', x: '4 suites Gran Clase con cama de matrimonio y baño'}).concat([
      {n: 'S1', k: 'caf', l: 'Salón con bar y pista de baile', bar: 1, t: 'Zona común, sin plazas a la venta: bar, pista de baile y actuaciones por la noche'}, {n: 'S2', k: 'caf', l: 'Salón con bar', bar: 1, t: 'Zona común, sin plazas a la venta: un segundo bar'}], lounges(['S3', 'S4'], {l: 'Salón de lectura', t: 'Zona común, sin plazas a la venta: lectura, juegos de mesa y vistas'})),
      note: 'Suma 48 plazas en ocupación doble.', src: [['Renfe · Costa Verde Express (folleto 2024)', 'https://www.renfe.com/content/dam/renfe/es/Viajeros/Secciones/Experiencias/Viajes-de-lujo/pdf/2024/costa_verde_express_ingles.pdf'], ['Salta Conmigo · opinión de un viaje (no oficial)', 'https://saltaconmigo.com/blog/2023/08/tren-costa-verde-express-transcantabrico-opiniones/']]},
    'tur-robla': {year: '28 compartimentos en cuatro coches', cert: 'Coches y compartimentos, de Renfe; el total es cálculo (4 × 7 × 2). Supuesto: el orden de los coches.', cars: lounges(['S1', 'S2', 'S3'], {l: 'Coche salón', t: 'Zona común con bar, sin plazas a la venta', bar: 1}).concat(sleepers(1, 4, {l: 'Coche cama', s: 14, rooms: 7, bed: 'literas', x: '7 compartimentos de 2 literas, cada uno con baño'})),
      note: 'Suma 56 plazas.', src: [['Renfe · El Expreso de La Robla', renfe + 'expreso-de-la-robla']]},
    'tur-al-andalus': {year: '32 suites en siete coches', cert: 'Suites, plazas y número de coches, de Renfe. Supuesto: las suites repartidas por igual entre los coches de cada tipo y el orden de los coches.', cars: [
      {n: 'F', k: 'van', l: 'Furgón generador', t: 'Sin plazas: genera la electricidad del tren'}, {n: 'P', k: 'van', l: 'Coche de personal', t: 'Sin plazas de viajero: alojamiento de la tripulación'}].concat(sleepers(1, 2, {l: 'Suites estándar', s: 12, rooms: 6, bed: 'gemelas', x: '6 suites de dos camas bajas con baño'}), sleepers(3, 7, {l: 'Suites superiores', s: 8, rooms: 4, bed: 'doble', x: '4 suites con cama de matrimonio y baño'}), [
      {n: 'B', k: 'caf', l: 'Coche bar', bar: 1, t: 'Zona común, sin plazas a la venta'}, {n: 'J', k: 'caf', l: 'Salón y juegos', t: 'Zona común, sin plazas a la venta'}], lounges(['R1', 'R2'], {l: 'Coche restaurante', t: 'Zona común, sin plazas a la venta'}), [{n: 'C', k: 'van', l: 'Coche cocina', t: 'Sin plazas: cocina y almacén'}]),
      note: 'Suma 64 plazas (24 en suites estándar y 40 en superiores), el total que publica Renfe.', src: [['Renfe · Al Ándalus', renfe + 'tren-al-andalus'], ['Wikipedia · Tren Al-Ándalus', 'https://es.wikipedia.org/wiki/Tren_Al-%C3%81ndalus']]},
    1: {year: 'Plano vigente (folleto Renfe-SNCF y plano doméstico)', cert: 'Verificado: dos planos coinciden coche a coche.', heads: true, cars: [
      {n: 'R1', k: 'a', l: 'Confort (antes Club)', s: 41, f: [2, 1], x: '33 butacas y una sala de 8; 29 a la venta'}, {n: 'R2', k: 'b', l: 'Confort (antes Preferente)', s: 39, f: [2, 1]},
      {n: 'R3', k: 't', l: 'Estándar', s: 54, f: [2, 2]}, {n: 'R4', k: 'caf', l: 'Cafetería'}, {n: 'R5', k: 't', l: 'Estándar', s: 56, f: [2, 2]}, {n: 'R6', k: 't', l: 'Estándar', s: 56, f: [2, 2]},
      {n: 'R7', k: 't', l: 'Estándar', s: 56, f: [2, 2]}, {n: 'R8', k: 't', l: 'Estándar · accesible', s: 43, pmr: 2, f: [2, 2], x: 'aseo adaptado; 41 a la venta'}],
      note: 'Suma 347 plazas físicas (80 Confort + 267 Estándar; 331 a la venta). Renfe publica 329, y 332 tras la reforma de Club: no se ha encontrado el reparto por coche de esas cifras.',
      src: [['Folleto Renfe-SNCF (plano S-100)', seat61 + 'AVE%20S100%20international.pdf'], ['Plano S-100 doméstico', seat61 + 'Renfe-AVE-S100-domestic.pdf']]},
    2: {year: 'Composición de origen (2008)', cert: 'Una sola fuente. La numeración de los coches se deduce del plano de la 112.', heads: true, cars: [
      {n: '1', k: 'a', l: 'Club', s: 24, f: [2, 1]}, {n: '2', k: 'a', l: 'Club', s: 21, f: [2, 1]}, {n: '3', k: 'b', l: 'Preferente', s: 26, f: [2, 1]}, {n: '4', k: 'b', l: 'Preferente', s: 26, f: [2, 1]},
      {n: '5', k: 'b', l: 'Preferente', s: 24, f: [2, 1], x: 'con office'}, {n: '6', k: 'caf', l: 'Cafetería'}, {n: '7', k: 't', l: 'Turista · accesible', s: 19, pmr: 2, f: [2, 2]},
      {n: '8', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '9', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '10', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '11', k: 't', l: 'Turista', s: 36, f: [2, 2]}, {n: '12', k: 't', l: 'Turista', s: 30, f: [2, 2]}],
      note: 'Suma 316 plazas, como la ficha de Renfe (45 Club + 76 Preferente + 195 Turista). Algunas unidades llevan hoy los coches 4 y 5 en Estándar, así que el reparto actual puede ser otro.',
      src: [['Vía Libre, febrero de 2008', 'https://vialibre-ffe.com/pdf/11626_pdf_04.pdf']]},
    3: {year: 'Composición de 2010', cert: 'Verificado: el reportaje y el plano coinciden coche a coche.', heads: true, cars: [
      {n: '1', k: 'a', l: 'Confort', s: 24, f: [2, 1], x: '18 a la venta'}, {n: '2', k: 'a', l: 'Confort', s: 21, f: [2, 1], x: 'con office; 16 a la venta'}, {n: '3', k: 'a', l: 'Confort', s: 26, f: [2, 1], x: '22 a la venta'},
      {n: '4', k: 't', l: 'Estándar', s: 40, f: [2, 2]}, {n: '5', k: 't', l: 'Estándar', s: 34, f: [2, 2], x: 'con office'}, {n: '6', k: 'caf', l: 'Cafetería'},
      {n: '7', k: 't', l: 'Estándar · accesible', s: 22, pmr: 2, f: [2, 2], x: '20 a la venta'}, {n: '8', k: 't', l: 'Estándar', s: 40, f: [2, 2]}, {n: '9', k: 't', l: 'Estándar', s: 40, f: [2, 2]},
      {n: '10', k: 't', l: 'Estándar', s: 40, f: [2, 2]}, {n: '11', k: 't', l: 'Estándar', s: 40, f: [2, 2]}, {n: '12', k: 't', l: 'Estándar', s: 36, f: [2, 2]}],
      note: 'Suma 365 plazas físicas (71 Confort + 294 Estándar; 346 a la venta). No cuadra con las 353 que publica Renfe y no se ha encontrado el reparto de esa cifra.',
      src: [['Vía Libre, junio de 2010', 'https://vialibre-ffe.com/pdf/VL_542_112.pdf'], ['Plano S-112', seat61 + 'Renfe-AVE-S112-seat-plan.pdf']]},
    4: {year: 'Composición de origen (404 plazas)', cert: 'Coches 1, 2 y 5–8 de un plano; el coche 3 es cálculo propio (103 de Preferente − 50 del coche 2).', cars: [
      {n: '1', k: 'a', l: 'Club', s: 37, f: [2, 1], x: 'incluye una sala de 7'}, {n: '2', k: 'b', l: 'Preferente', s: 50, f: [2, 1]}, {n: '3', k: 'b', l: 'Preferente', s: 53, f: [2, 1], x: 'deducido'},
      {n: '4', k: 'caf', l: 'Cafetería'}, {n: '5', k: 't', l: 'Turista · accesible', s: 64, pmr: 2, f: [2, 2]}, {n: '6', k: 't', l: 'Turista', s: 70, f: [2, 2]}, {n: '7', k: 't', l: 'Turista', s: 72, f: [2, 2]}, {n: '8', k: 't', l: 'Turista', s: 56, f: [2, 2]}],
      note: 'Suma 404 (37 + 103 + 264), el reparto que documenta Siemens. En el plano actual el coche 3 aparece en Estándar con 70 plazas; con él saldrían 421 y no hay un total publicado de esa versión.',
      src: [['Siemens · reparto original (p. 109)', 'https://adfersit.pt/site/revista-fer-xxi/ferxxi28.pdf#page=111'], ['Plano S-103', seat61 + 'Renfe-AVE-S103-seat-plan.pdf']]},
    9: {year: 'Configuración publicada por Renfe (236 + 1 PMR)', cert: 'Una sola fuente (ficha de Renfe). El coche 1 figura como Preferente; hoy el tren se vende en clase única.', cars: [
      {n: '1', k: 'b', l: 'Antigua Preferente', s: 31, f: [2, 1]}, {n: '2', k: 't', l: 'Clase única · accesible', s: 67, pmr: 1, f: [2, 2], x: 'aseo adaptado'}, {n: '3', k: 't', l: 'Clase única', s: 74, f: [2, 2]}, {n: '4', k: 't', l: 'Clase única', s: 64, f: [2, 2]}],
      note: 'Suma 237 plazas (236 + 1 PMR), el total que publica Renfe.',
      src: [['Renfe · S-104', renfe + 's-104']]},
    s106: {year: 'Configuración AVE (507 plazas)', cert: 'Una sola fuente para el reparto por coche; Renfe confirma el total, la cafetería y las dos plazas PMR.', heads: true, cars: [
      {n: '1', k: 'a', l: 'Confort', s: 44, f: [2, 2], x: '32 a la venta'}, {n: '2', k: 'a', l: 'Confort', s: 36, f: [2, 2], x: '34 a la venta'}, {n: '3', k: 't', l: 'Estándar', s: 49, f: [3, 2]}, {n: '4', k: 't', l: 'Estándar', s: 49, f: [3, 2]},
      {n: '5', k: 't', l: 'Estándar · accesible', s: 28, pmr: 2, f: [3, 2], x: 'aseo adaptado; 26 a la venta'}, {n: '6', k: 'caf', l: 'Cafetería'},
      {n: '7', k: 't', l: 'Estándar', s: 49, f: [3, 2]}, {n: '8', k: 't', l: 'Estándar', s: 49, f: [3, 2]}, {n: '9', k: 't', l: 'Estándar', s: 49, f: [3, 2]}, {n: '10', k: 't', l: 'Estándar', s: 49, f: [3, 2]}, {n: '11', k: 't', l: 'Estándar', s: 49, f: [3, 2]}, {n: '12', k: 't', l: 'Estándar', s: 54, f: [3, 2]}],
      note: 'Suma 507 (80 Confort + 427 Estándar; 489 a la venta). La configuración Avlo, de 581 plazas en clase única, no tiene reparto por coche publicado: este plano es el de AVE.',
      src: [['Renfe · S-106', renfe + 's-106'], ['Plano S-106', seat61 + 'Renfe-AVE-S106-seat-plan.pdf']]}
  };
  // Perfil lateral de la composición a escala (metros), con una etiqueta por coche. Las clases y plazas salen de seatPlans.
  // u: vehículos en orden; h = cabeza motriz (1 izquierda, 2 derecha), c = índice del coche en seatPlans, cab = coche con cabina.
  // run = rodadura: talgo (un eje entre coches), jacobs (bogie compartido entre coches) o bogie (dos por coche).
  // height = alto de cabezas y coches; ch = alto de los coches si es otro; nose = largo del morro. Certeza de cada medida en note.
  seatPlans[16] = seatPlans[15];
  function profileCars(from, to, len) { for (var r = [], i = from; i <= to; i++) r.push({c: i, len: len}); return r; }
  var wikiEs = 'https://es.wikipedia.org/wiki/', wikiEn = 'https://en.wikipedia.org/wiki/';
  var talgo350 = [{h: 1, len: 20}, {c: 0, len: 13.89}].concat(profileCars(1, 10, 13.14), [{c: 11, len: 13.89}, {h: 2, len: 20}]);
  var profiles = {
    1: {total: 200.15, height: 4, ch: 3.45, nose: 6, run: 'jacobs', u: [{h: 1, len: 22.13}, {c: 0, len: 21.845}].concat(profileCars(1, 6, 18.7), [{c: 7, len: 21.845}, {h: 2, len: 22.13}]),
      head: 'Cabeza motriz · 4.400 kW, sin viajeros',
      note: 'Verificado: 200,15 m de longitud total, cabezas motrices de 22,13 m y 8 remolques que comparten bogie entre coche y coche (Wikipedia). Estimado: el reparto de los 155,89 m restantes, 21,845 m los remolques extremos y 18,7 m los intermedios, como en la familia TGV de la que deriva: cuadra con el total, pero no se ha contrastado con una ficha de la 100. Altos, aproximados. Silueta esquemática: el morro, las puertas y la posición de los bogies no están contrastados con planos. R1 a R8 de izquierda a derecha, como en el plano de plazas.',
      src: [['Wikipedia · Serie 100 de Renfe', wikiEs + 'Serie_100_de_Renfe'], ['Wikipedia (en) · Renfe Class 100', wikiEn + 'Renfe_Class_100']]},
    2: {total: 200, height: 4, ch: 3.36, nose: 9.5, run: 'talgo', u: talgo350,
      head: 'Cabeza motriz · 4.000 kW, sin viajeros',
      note: 'Verificado: 2 cabezas motrices de 20 m y 12 coches Talgo, 10 de 13,14 m y los 2 extremos de 13,89 m (Wikipedia), y 200 m de longitud total (ficha de Renfe). Las piezas suman 199,2 m; la diferencia serían enganches y fuelles, sin contrastar. Estimado: los altos (3,36 m los coches, según Wikipedia; las cabezas, aproximado). Silueta esquemática: el morro alargado, las puertas y los ejes no están contrastados con planos. El orden de los coches 1 a 12 se supone de izquierda a derecha.',
      src: [['Wikipedia (en) · Renfe Class 102', wikiEn + 'Renfe_Class_102'], ['Wikipedia · Serie 102 de Renfe', wikiEs + 'Serie_102_de_Renfe']]},
    3: {total: 200.24, height: 4, ch: 3.36, nose: 9.5, run: 'talgo', u: talgo350,
      head: 'Cabeza motriz · 4.000 kW, sin viajeros',
      note: 'Verificado: 2 cabezas motrices y 12 coches Talgo, 200,24 m de longitud total (Wikipedia). Supuesto: las mismas medidas por vehículo que la 102, de la que es evolución (cabezas de 20 m, coches de 13,14 m y extremos de 13,89 m); no se ha encontrado un desglose propio de la 112. Altos, aproximados. Silueta esquemática: el morro, las puertas y los ejes no están contrastados con planos. El orden de los coches 1 a 12 se supone de izquierda a derecha.',
      src: [['Wikipedia · Serie 112 de Renfe', wikiEs + 'Serie_112_de_Renfe'], ['Wikipedia (en) · Renfe Class 102', wikiEn + 'Renfe_Class_102']]},
    5: {total: 200.24, height: 4, ch: 3.36, nose: 9.5, run: 'talgo', u: talgo350,
      head: 'Cabeza motriz · 4.000 kW, sin viajeros',
      note: 'Verificado: es una 112 adaptada para Avlo, con 2 cabezas motrices y 12 coches Talgo (Wikipedia) y 438 plazas (datos abiertos de Renfe). Supuesto: las medidas de la 112, 200,24 m de longitud total, y por vehículo las de la 102 (cabezas de 20 m, coches de 13,14 m y extremos de 13,89 m). Altos, aproximados. Silueta esquemática: el morro, las puertas y los ejes no están contrastados con planos. El orden de los coches 1 a 12 se supone de izquierda a derecha.',
      src: [['Wikipedia · Serie 112 de Renfe', wikiEs + 'Serie_112_de_Renfe'], ['Wikipedia (en) · Renfe Class 102', wikiEn + 'Renfe_Class_102']]},
    4: {total: 200, height: 3.89, nose: 7.5, run: 'bogie', u: [{c: 0, len: 25.675, cab: 1}].concat(profileCars(1, 6, 24.775), [{c: 7, len: 25.675, cab: 2}]),
      note: 'Verificado: 8 coches con tracción distribuida, sin cabezas motrices (los extremos llevan cabina y viajeros); coches extremos de 25,675 m e intermedios de 24,775 m, que suman 200 m (Wikipedia). Wikipedia en español da 200,32 m de longitud total; la diferencia serían los enganches, sin contrastar. Estimado: el alto y la posición de los bogies. Silueta esquemática: el morro y las puertas no están contrastados con planos. Coches 1 a 8 de izquierda a derecha.',
      src: [['Wikipedia (en) · Renfe Class 103', wikiEn + 'Renfe_Class_103'], ['Wikipedia · Serie 103 de Renfe', wikiEs + 'Serie_103_de_Renfe'], ['Renfe · S-103', renfe + 's-103']]},
    9: {total: 107.1, height: 4.2, nose: 5, run: 'bogie', u: [{c: 0, len: 27.6, cab: 1}, {c: 1, len: 25.9}, {c: 2, len: 25.9}, {c: 3, len: 27.6, cab: 2}],
      note: 'Verificado: 4 coches autopropulsados, los extremos con cabina, y 107,1 m de longitud (Wikipedia); plazas por coche, de la ficha de Renfe. Estimado: coches extremos de 27,6 m e intermedios de 25,9 m, que suman 107 m; salen de la ficha técnica que Renfe publica en la página de la 114, que repite los datos de la 104. Alto, aproximado (4,2 m según Wikipedia). Silueta esquemática: el morro, las puertas y la posición de los bogies no están contrastados con planos. Coches 1 a 4 de izquierda a derecha.',
      src: [['Renfe · S-104', renfe + 's-104'], ['Wikipedia · Serie 104 de Renfe', wikiEs + 'Serie_104_de_Renfe']]},
    10: {total: 107.9, height: 4.123, nose: 5, run: 'bogie', u: [{c: 0, len: 27.6, cab: 1}, {c: 1, len: 25.9}, {c: 2, len: 25.9}, {c: 3, len: 27.6, cab: 2}],
      note: 'Verificado: 4 coches, 236 plazas + 1 PMR en clase única (Renfe) y 107,9 m de longitud (Wikipedia). Supuesto: coches de las mismas medidas que la 104 (27,6 m los extremos y 25,9 m los intermedios), que suman 107 m. Alto, aproximado. Silueta esquemática. Coches 1 a 4 de izquierda a derecha.',
      src: [['Renfe · S-114', renfe + 's-114'], ['Wikipedia · Serie 114 de Renfe', wikiEs + 'Serie_114_de_Renfe']]},
    11: {total: 107.36, height: 4.23, nose: 5.5, run: 'bogie', u: [{c: 0, len: 27.9, cab: 1}, {c: 1, len: 25.78}, {c: 2, len: 25.78}, {c: 3, len: 27.9, cab: 2}],
      note: 'Verificado: 4 coches motores, los extremos con cabina, de 27,90 m y los intermedios de 25,78 m, que suman los 107,36 m del tren, y 281 plazas en clase única (Renfe). Estimado: el alto (4,23 m según Wikipedia) y la posición de los bogies. Silueta esquemática: el morro y las puertas no están contrastados con planos. Coches 1 a 4 de izquierda a derecha.',
      src: [['Renfe · S-121', renfe + 's-121'], ['Wikipedia · Serie 121 de Renfe', wikiEs + 'Serie_121_de_Renfe']]},
    6: {total: 107.36, height: 4.23, nose: 5.5, run: 'bogie', u: [{c: 0, len: 27.9, cab: 1}, {c: 1, len: 25.78}, {c: 2, len: 25.78}, {c: 3, len: 27.9, cab: 2}],
      note: 'Verificado: 4 coches motores, los extremos con cabina, de 27,90 m y los intermedios de 25,78 m, que suman los 107,36 m del tren, todo de la ficha de Renfe, que también da el orden de los coches. Estimado: el alto (4,23 m según Wikipedia) y la posición de los bogies. Silueta esquemática.',
      src: [['Renfe · S-120', renfe + 's-120'], ['Wikipedia · Serie 120 de Renfe', wikiEs + 'Serie_120_de_Renfe']]},
    7: {total: 184.158, height: 4.03, ch: 3.365, nose: 5, run: 'talgo', u: [{h: 1, len: 20.749}, {c: 0, len: 12.14}].concat(profileCars(1, 9, 13.14), [{c: 10, len: 12.14}, {h: 2, len: 20.749}]),
      head: 'Cabeza tractora · 2.400 kW en alterna, sin viajeros',
      note: 'Verificado: 2 cabezas tractoras de 20,749 m y 4,03 m de alto, 11 coches Talgo de 13,14 m (los extremos, 12,14 m) y 3,365 m de alto, que suman 184,04 m de los 184,158 m del tren (ficha de Renfe). Estimado: la posición de los ejes. Silueta esquemática.',
      src: [['Renfe · S-130', renfe + 's-130'], ['Wikipedia (en) · Renfe Class 130', wikiEn + 'Renfe_Class_130']]},
    8: {total: 185.6, height: 4.03, ch: 3.365, nose: 5, run: 'talgo', u: [{h: 1, len: 20.749}, {f: 1, len: 12.921}].concat(profileCars(0, 8, 13.14), [{f: 2, len: 12.921}, {h: 2, len: 20.749}]),
      head: 'Cabeza tractora · tracción eléctrica, sin viajeros',
      van: 'Furgón generador (coche extremo técnico) · grupo diésel para circular sin catenaria, sin viajeros',
      note: 'Verificado: es una 130 en la que los coches extremos se sustituyen por dos furgones con grupo generador diésel, con bogie convencional en el lado de la cabeza (Wikipedia); 185,6 m de longitud total (Wikipedia en inglés), que cuadra con los 186 m de los datos abiertos de Renfe; con 11 coches y 2 furgones pasaría de 210 m, así que son 9 coches de viajeros. Supuesto: cabezas y coches con las medidas de la 130 (20,749 m y 13,14 m). Estimado: cada furgón, 12,92 m, lo que falta hasta 185,6 m. Silueta esquemática.',
      src: [['Wikipedia · Serie 730 de Renfe', wikiEs + 'Serie_730_de_Renfe'], ['Wikipedia (en) · Renfe Class 730', wikiEn + 'Renfe_Class_730'], ['Renfe · S-130', renfe + 's-130']]},
    12: {total: 78.53, height: 4.18, nose: 2.5, run: 'bogie', u: [{c: 0, len: 25.945, cab: 1}, {c: 1, len: 26.2}, {c: 2, len: 26.385, cab: 2}],
      note: 'Verificado: composición M–Ri–Rc, coche motor de 25,945 m, remolque intermedio de 26,2 m y remolque con cabina de 26,385 m, que suman los 78,53 m del tren y 4,18 m de alto (ficha de Renfe). Estimado: la posición de los bogies. Silueta esquemática: el frontal y las puertas no están contrastados con planos.',
      src: [['Renfe · S-448', renfe + 'r448']]},
    13: {total: 98.97, height: 4.3, nose: 4, run: 'jacobs', endBogie: 5.3, u: [{c: 0, len: 22.7, cab: 1}, {c: 1, len: 17.75}, {c: 2, len: 17.75}, {c: 3, len: 17.75}, {c: 4, len: 22.7, cab: 2}],
      note: 'Verificado: 5 coches en el orden A1-A4-A3-A5-A2, articulados con bogies compartidos; extremos de 22,7 m entre enganches y centrales de 17,75 m entre rótulas, que suman 98,65 m de los 98,97 m del tren; 4,30 m de alto; plazas de cada coche (260 + 1 PMR), todo de la ficha de Renfe. Estimado: el bogie de cabina a 5,3 m del frontal (lo que dejan los 17,4 m entre centros de bogies). Silueta esquemática.',
      src: [['Renfe · S-449', renfe + 'r449']]},
    14: {total: 79.59, height: 4.26, ch: 3.682, nose: 2, run: 'bogie', u: [{c: 0, len: 26.205, cab: 1}, {c: 1, len: 26.16, low: 1}, {c: 2, len: 26.205, cab: 2, low: 1}],
      note: 'Verificado: composición M–Ri–Rc, coche motor de 26,205 m y 4,26 m de alto, remolques de 26,16 y 26,205 m y 3,682 m de alto, todo de la ficha de Renfe. Los coches suman 78,57 m frente a los 79,59 m del tren; la diferencia serían los enganches, sin contrastar. Estimado: la posición de los bogies. Silueta esquemática.',
      src: [['Renfe · S-470', renfe + 'r470']]},
    15: {total: 70.214, height: 3.965, nose: 1.5, run: 'bogie', u: [{c: 0, len: 23.08, cab: 1}, {c: 1, len: 22.62}, {c: 2, len: 23.08, cab: 2}],
      note: 'Verificado: 3 coches, dos motores con cabina y un remolque intermedio con el generador auxiliar (Wikipedia); coches motores de 23,08 m y remolque de 22,62 m (Wikipedia en inglés), que suman 68,78 m, y 3,965 m de alto. Wikipedia en español da 70,214 m de longitud total: la diferencia no está explicada. Estimado: la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 592 de Renfe', wikiEs + 'Serie_592_de_Renfe'], ['Wikipedia (en) · Renfe Class 592', wikiEn + 'Renfe_Class_592']]},
    17: {total: 47.348, height: 3.888, nose: 2.5, run: 'bogie', u: [{c: 0, len: 23.674, cab: 1}, {c: 1, len: 23.674, cab: 2}],
      note: 'Verificado: 2 coches motores con cabina, 47,348 m de longitud y 3,888 m de alto (Wikipedia); deriva del IC3 danés. Estimado: cada coche, la mitad del tren (23,67 m), y la posición de los bogies. Silueta esquemática: el frontal y las puertas no están contrastados con planos.',
      src: [['Wikipedia · Serie 594 de Renfe', wikiEs + 'Serie_594_de_Renfe']]},
    18: {total: 75.93, height: 4.168, nose: 4, run: 'bogie', u: [{c: 0, len: 25.31, cab: 1}, {c: 1, len: 25.31}, {c: 2, len: 25.31, cab: 2}],
      note: 'Verificado: 3 coches, dos motores extremos y un remolque intermedio, 75,93 m de longitud y 4,168 m de alto (Wikipedia). Estimado: los tres coches de igual largo (25,31 m) y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 598 de Renfe', wikiEs + 'Serie_598_de_Renfe']]},
    19: {total: 75.93, height: 4.168, nose: 4, run: 'bogie', u: [{c: 0, len: 25.31, cab: 1}, {c: 1, len: 25.31}, {c: 2, len: 25.31, cab: 2}],
      note: 'Verificado: 3 coches, dos motores y un remolque intermedio con la zona PMR, 75,93 m de longitud y 185 plazas (Wikipedia). Supuesto: el alto de la 598, de la que es evolución. Estimado: los tres coches de igual largo (25,31 m) y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 599 de Renfe', wikiEs + 'Serie_599_de_Renfe']]},
    20: {total: 44.8, height: 4.265, nose: 4, run: 'jacobs', u: [{c: 0, len: 22.4, cab: 1}, {c: 1, len: 22.4, cab: 2}],
      endBogie: 5.3,
      note: 'Verificado: familia Civia, 2 coches, 44,8 m de longitud (ficha de Renfe en el manual); coches extremos con cabina y piso alto (Renfe). Estimado: el largo de cada coche, repartido en proporción a las medidas de la 449, versión de media distancia del Civia (extremos de 22,7 m y centrales de 17,75 m), hasta sumar el total; bogies compartidos entre coches, como en la 449, y su posición. Silueta esquemática.',
      src: [['Renfe · Civia', renfe + 'civia'], ['Wikipedia · Civia', wikiEs + 'Civia']]},
    21: {total: 65.55, height: 4.265, nose: 4, run: 'jacobs', u: [{c: 0, len: 23.563, cab: 1}, {c: 1, len: 18.425}, {c: 2, len: 23.563, cab: 2}],
      endBogie: 5.3,
      note: 'Verificado: familia Civia, 3 coches, 65,55 m de longitud (ficha de Renfe en el manual); coches extremos con cabina y piso alto y un intermedio de piso bajo con aseo (Renfe). Estimado: el largo de cada coche, repartido en proporción a las medidas de la 449, versión de media distancia del Civia (extremos de 22,7 m y centrales de 17,75 m), hasta sumar el total; bogies compartidos entre coches, como en la 449, y su posición. Silueta esquemática.',
      src: [['Renfe · Civia', renfe + 'civia'], ['Wikipedia · Civia', wikiEs + 'Civia']]},
    22: {total: 80.3, height: 4.265, nose: 4, run: 'jacobs', u: [{c: 0, len: 22.532, cab: 1}, {c: 1, len: 17.618}, {c: 2, len: 17.618}, {c: 3, len: 22.532, cab: 2}],
      endBogie: 5.3,
      note: 'Verificado: familia Civia, 4 coches, 80,3 m de longitud (ficha de Renfe en el manual); coches extremos con cabina y piso alto, un intermedio de piso bajo con aseo y otro de piso alto (Renfe). Estimado: el largo de cada coche, repartido en proporción a las medidas de la 449, versión de media distancia del Civia (extremos de 22,7 m y centrales de 17,75 m), hasta sumar el total; bogies compartidos entre coches, como en la 449, y su posición. Silueta esquemática.',
      src: [['Renfe · Civia', renfe + 'civia'], ['Wikipedia · Civia', wikiEs + 'Civia']]},
    23: {total: 98.05, height: 4.265, nose: 4, run: 'jacobs', u: [{c: 0, len: 22.562, cab: 1}, {c: 1, len: 17.642}, {c: 2, len: 17.642}, {c: 3, len: 17.642}, {c: 4, len: 22.562, cab: 2}],
      endBogie: 5.3,
      note: 'Verificado: familia Civia, 5 coches, 98,05 m de longitud (ficha de Renfe en el manual); coches extremos con cabina y piso alto, un intermedio de piso bajo con aseo y dos de piso alto (Renfe). Estimado: el largo de cada coche, repartido en proporción a las medidas de la 449, versión de media distancia del Civia (extremos de 22,7 m y centrales de 17,75 m), hasta sumar el total; bogies compartidos entre coches, como en la 449, y su posición. Silueta esquemática.',
      src: [['Renfe · Civia', renfe + 'civia'], ['Wikipedia · Civia', wikiEs + 'Civia']]},
    24: {total: 36.14, height: 3.46, nose: 1.5, run: 'bogie', u: [{c: 0, len: 18.07, cab: 1}, {c: 1, len: 18.07, cab: 2}],
      note: 'Verificado: 2 coches, motor y remolque con cabina (Mc+Rc), 36,14 m de longitud y 3,46 m de alto; el remolque tiene 48 asientos, 8 más que el motor, que no lleva cámara de alta tensión (Wikipedia); 88 plazas en total (ficha de Renfe en el manual). Ancho métrico. Estimado: los dos coches de igual largo y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 442 de Renfe', wikiEs + 'Serie_442_de_Renfe']]},
    25: {total: 75.993, height: 4.185, nose: 2, run: 'bogie', u: [{c: 0, len: 25.331, cab: 1}, {c: 1, len: 25.331}, {c: 2, len: 25.331, cab: 2}],
      note: 'Verificado: composición M-R-M con los pantógrafos en el remolque, 66 plazas sentadas en cada motor y 72 en el remolque (ficha de Renfe), 75,993 m de longitud y 4,185 m de alto (Wikipedia). Las plazas suman 204, la cifra con estrapontines (202 sin ellos). Estimado: los tres coches de igual largo y la posición de los bogies. Silueta esquemática.',
      src: [['Renfe · S-446', renfe + 'r446'], ['Wikipedia · Serie 446 de Renfe', wikiEs + 'Serie_446_de_Renfe']]},
    26: {total: 75.993, height: 4.185, nose: 2, run: 'bogie', u: [{c: 0, len: 25.331, cab: 1}, {c: 1, len: 25.331}, {c: 2, len: 25.331, cab: 2}],
      note: 'Verificado: composición M-R-M con los pantógrafos en el remolque y 78 plazas sentadas por coche en la composición A, 234 en total (90 por coche y 270 en la B), según la ficha de Renfe; 75,993 m de longitud y 4,185 m de alto (Wikipedia). Las unidades reformadas tienen otras cifras. Estimado: los tres coches de igual largo y la posición de los bogies. Silueta esquemática.',
      src: [['Renfe · S-447', renfe + 'r447'], ['Wikipedia · Serie 447 de Renfe', wikiEs + 'Serie_447_de_Renfe']]},
    27: {total: 159.4, height: 4.3, nose: 2.5, run: 'bogie', u: [{c: 0, len: 26.567, cab: 1, deck: 2}, {c: 1, len: 26.567, deck: 2}, {c: 2, len: 26.567, deck: 2}, {c: 3, len: 26.567, deck: 2}, {c: 4, len: 26.567, deck: 2}, {c: 5, len: 26.567, cab: 2, deck: 2}],
      note: 'Verificado: 6 coches de dos pisos, 2 motores y 4 remolques, 159,4 m de longitud, 4,30 m de alto y salas de 1,905 m de alto por piso con filas 2+3 (Wikipedia). Plazas: 128 sentadas en cada motor (52 arriba y 76 abajo) y 188 en cada remolque (92 y 96), según Wikipedia citando la página de Cercanías de Renfe; suman las 1.008 de los datos abiertos de Renfe. Supuesto: los motores en los extremos. Estimado: los seis coches de igual largo y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 450 de Renfe', wikiEs + 'Serie_450_de_Renfe']]},
    28: {total: 80.58, height: 4.3, nose: 2.5, run: 'bogie', u: [{c: 0, len: 26.86, cab: 1, deck: 2}, {c: 1, len: 26.86, deck: 2}, {c: 2, len: 26.86, cab: 2, deck: 2}],
      note: 'Verificado: 3 coches de dos pisos, motor, remolque y remolque con cabina (ficha del manual), y 80,58 m de longitud (datos abiertos de Renfe); misma familia que la 450 (Wikipedia). Plazas: 498 sentadas (datos abiertos de Renfe); motor y remolque, como en la 450 (128 y 188). Deducido: 182 en el remolque con cabina, lo que falta hasta 498. Estimado: los tres coches de igual largo, el alto (el de la 450) y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Series 450 y 451 de Renfe', wikiEs + 'Serie_450_de_Renfe']]},
    29: {total: 34.3, height: 3.6, nose: 2, run: 'bogie', u: [{c: 0, len: 17.15, cab: 1}, {c: 1, len: 17.15, cab: 2}],
      note: 'Verificado: 34,3 m de longitud y 64 plazas (datos abiertos de Renfe), la versión corta («Miniapolo») de la serie 2400, de 2 coches y 3,6 m de alto (Wikipedia). Ancho métrico. Estimado: los dos coches de igual largo y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 2400 de FEVE', wikiEs + 'Serie_524_de_Renfe']]},
    30: {total: 35.29, height: 3.74, nose: 2, run: 'bogie', u: [{c: 0, len: 17.645, cab: 1}, {c: 1, len: 17.645, cab: 2}],
      note: 'Verificado: 35,29 m de longitud y 99 plazas (datos abiertos de Renfe). Ancho métrico. Supuesto: 2 coches y el alto de la serie 2700, de la misma familia; Wikipedia no da la composición. Estimado: los dos coches de igual largo y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 2600 de FEVE', wikiEs + 'Serie_526_de_Renfe']]},
    31: {total: 35, height: 3.74, nose: 2, run: 'bogie', u: [{c: 0, len: 17.5, cab: 1}, {c: 1, len: 17.5, cab: 2}],
      note: 'Verificado: 2 coches unidos por un pasillo de intercirculación, 35 m de longitud y 3,74 m de alto (Wikipedia); 80 plazas según los datos abiertos de Renfe y 90 con 33 sentadas según Wikipedia. Ancho métrico. Estimado: los dos coches de igual largo y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 2700 de FEVE', wikiEs + 'Serie_527_de_Renfe']]},
    32: {total: 17, height: 3.74, nose: 2, run: 'bogie', u: [{c: 0, len: 17, cab: 1}],
      twin: 1,
      note: 'Verificado: un solo coche con cabina en los dos extremos, 17 m de longitud (17,7 m según el propio texto de Wikipedia), 3,74 m de alto y 33 plazas + 1 PMR (Wikipedia); los datos abiertos de Renfe dan 30. Ancho métrico. Estimado: la posición de los bogies. Silueta esquemática: una cabina dibujada a cada lado.',
      src: [['Wikipedia · Serie 2900 de FEVE', wikiEs + 'Serie_529_de_Renfe']]},
    33: {total: 30.48, height: 3.47, nose: 2, run: 'bogie', u: [{c: 0, len: 15.24, cab: 1}, {c: 1, len: 15.24, cab: 2}],
      note: 'Verificado: 2 coches motores (el remolque original se motorizó), 30,48 m de longitud, 3,47 m de alto y 225 plazas, 76 de ellas sentadas (Wikipedia). Los datos abiertos de Renfe de 2020 daban 45,72 m y 72 plazas, las mismas cifras que la 3500: se corrigen con las de Wikipedia. Ancho métrico. Estimado: los dos coches de igual largo y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 3300 de FEVE', wikiEs + 'Serie_433_de_Renfe']]},
    34: {total: 45.72, height: 3.475, nose: 2, run: 'bogie', u: [{c: 0, len: 15.24, cab: 1}, {c: 1, len: 15.24}, {c: 2, len: 15.24, cab: 2}],
      note: 'Verificado: 45,72 m de longitud y 72 plazas (datos abiertos de Renfe). Supuesto: 3 coches, porque Wikipedia da 47,71 m para la composición de tres coches de la serie, y el alto de esa ficha (3,475 m); la página de Wikipedia mezcla unidades ya retiradas, así que la composición está pendiente de contrastar. Ancho métrico. Estimado: los coches de igual largo y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 3500 de FEVE', wikiEs + 'Serie_435_de_Renfe']]},
    35: {total: 35.3, height: 3.5, nose: 2.5, run: 'bogie', u: [{c: 0, len: 17.65, cab: 1}, {c: 1, len: 17.65, cab: 2}],
      note: 'Verificado: 2 coches motores con cabina, ocho puertas y rampa extensible en uno de ellos, y 99 plazas (Wikipedia); 35,3 m de longitud (datos abiertos de Renfe). Ancho métrico. Supuesto: la rampa, en el primer coche. Estimado: los dos coches de igual largo, el alto y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 3600 de FEVE', wikiEs + 'Serie_436_de_Renfe']]},
    36: {total: 48, height: 3.65, nose: 2, run: 'bogie', u: [{c: 0, len: 16.0, cab: 1}, {c: 1, len: 16.0}, {c: 2, len: 16.0, cab: 2}],
      note: 'Verificado: composición M-Ri-Rc (antes M-Rc), 48 m de longitud, 3,65 m de alto y 376 viajeros, 128 en el motor, 115 en el remolque intermedio y 133 en el remolque con cabina (Wikipedia). Los datos abiertos de Renfe de 2020 (32 m y 134 plazas sentadas) son de la versión antigua de 2 coches; la longitud se corrige a 48 m y no hay dato de plazas sentadas con 3 coches. Ancho métrico. Estimado: los tres coches de igual largo y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 3800 de FEVE', wikiEs + 'Serie_438_de_Renfe']]},
    s453: {total: 97.72, height: 4.297, nose: 4, run: 'bogie', u: [{c: 0, len: 24.43, cab: 1}, {c: 1, len: 24.43, deck: 2}, {c: 2, len: 24.43, deck: 2}, {c: 3, len: 24.43, cab: 2}],
      note: 'Verificado: la T100 tiene 4 coches (Mc-R-R-Mc), motores de un piso con piso bajo continuo (familia FLIRT) y remolques de dos pisos (familia KISS), 97,72 m de longitud, 4,297 m de alto y 252 asientos y 664 plazas de pie; la T200 son 8 coches y 191,16 m (Wikipedia). Se dibuja la T100. Estimado: los cuatro coches de igual largo y la posición de los bogies. Silueta esquemática.',
      src: [['Wikipedia · Serie 453 de Renfe', wikiEs + 'Serie_453_de_Renfe']]},
    38: {total: 18.9, height: 4.225, nose: 1.6, run: 'bogie', u: [{l: 1, len: 18.9, axles: [4.23, 14.67]}], cars: [],
      loco: "Eléctrica, Bo'Bo', de 5.400 kW (familia Bombardier Traxx); sin plazas: arrastra los trenes de carga",
      note: "Verificado: locomotora de dos bogies de dos ejes (Bo'Bo'), 18,90 m de longitud y 4,225 m de alto (Wikipedia), 5.400 kW y familia Bombardier Traxx (ficha del manual). Supuesto: los bogies a 10,44 m entre centros, la medida de la familia Traxx, sin contrastar para la serie española. Estimado: el resto de la silueta (cabinas, rejillas y pantógrafos sin dibujar). Se dibuja la locomotora sola: la composición del tren de carga cambia en cada servicio.",
      src: [['Wikipedia · Serie 253 de Renfe', wikiEs + 'Serie_253_de_Renfe']]},
    s251: {total: 20.7, height: 4.28, nose: 1.6, run: 'bogie', u: [{l: 1, len: 20.7, axles: [3.75, 10.35, 16.95]}], cars: [],
      loco: 'Eléctrica, de tres bogies, derivada de la EF66 japonesa; sin plazas: arrastra los trenes de carga',
      note: 'Verificado: locomotora de tres bogies (ficha del manual), 20,7 m de longitud y 4,28 m de alto (Wikipedia). Estimado: la posición de los bogies, repartidos de forma simétrica, y el resto de la silueta (cabinas y rejillas; pantógrafos sin dibujar). Se dibuja la locomotora sola: la composición del tren de carga cambia en cada servicio.',
      src: [['Wikipedia · Serie 251 de Renfe', wikiEs + 'Serie_251_de_Renfe']]},
    'tur-transcantabrico': {schematic: 1, total: 238, height: 4, nose: 2, run: 'bogie', u: [{c: 0, len: 17}, {c: 1, len: 17}, {c: 2, len: 17}, {c: 3, len: 17}, {c: 4, len: 17}, {c: 5, len: 17}, {c: 6, len: 17}, {c: 7, len: 17}, {c: 8, len: 17}, {c: 9, len: 17}, {c: 10, len: 17}, {c: 11, len: 17}, {c: 12, len: 17}, {c: 13, len: 17}],
      note: 'Verificado: composición actual de 4 coches salón (Pullman de 1923), 7 coches cama con dos suites cada uno, un coche cocina, un furgón generador y un furgón para la tripulación (Wikipedia; Renfe confirma los Pullman y las suites Gran Lujo y Junior). Sin publicar: la longitud de los coches, así que el dibujo es esquemático, con todos los coches iguales y sin escala. Supuesto: el orden de los coches. La locomotora no se dibuja.',
      src: [['Renfe · Transcantábrico', renfe + 'tren-transcantabrico'], ['Wikipedia · Transcantábrico', wikiEs + 'Transcantábrico']]},
    'tur-costa-verde': {schematic: 1, total: 170, height: 4, nose: 2, run: 'bogie', u: [{c: 0, len: 17}, {c: 1, len: 17}, {c: 2, len: 17}, {c: 3, len: 17}, {c: 4, len: 17}, {c: 5, len: 17}, {c: 6, len: 17}, {c: 7, len: 17}, {c: 8, len: 17}, {c: 9, len: 17}],
      note: 'Verificado: 24 suites Gran Clase con cama de matrimonio y baño y 4 coches salón, uno con bar y pista de baile, otro con un segundo bar y dos para leer y jugar (Renfe, folleto de 2024). El número de coches de suites no es oficial: un blog de viajeros cuenta 6 coches de 4 suites, que dan las 24 de Renfe (el mismo blog dice 3 salones y 23 suites; aquí manda Renfe). Sin publicar: furgón generador, cocina y coche de tripulación, que el Transcantábrico, su gemelo, sí lleva; no se dibujan. Sin publicar tampoco la longitud de los coches: dibujo esquemático, sin escala. Supuesto: el orden de los coches. La locomotora no se dibuja.',
      src: [['Renfe · Costa Verde Express (folleto 2024)', 'https://www.renfe.com/content/dam/renfe/es/Viajeros/Secciones/Experiencias/Viajes-de-lujo/pdf/2024/costa_verde_express_ingles.pdf'], ['Salta Conmigo · opinión de un viaje (no oficial)', 'https://saltaconmigo.com/blog/2023/08/tren-costa-verde-express-transcantabrico-opiniones/']]},
    'tur-robla': {schematic: 1, total: 119, height: 4, nose: 2, run: 'bogie', u: [{c: 0, len: 17}, {c: 1, len: 17}, {c: 2, len: 17}, {c: 3, len: 17}, {c: 4, len: 17}, {c: 5, len: 17}, {c: 6, len: 17}],
      note: 'Verificado: 3 coches salón con bar y 4 coches cama de 7 compartimentos con 2 literas y baño propio cada uno, 56 plazas en total (Renfe). Sin publicar: la longitud de los coches, así que el dibujo es esquemático, con todos los coches iguales y sin escala. Supuesto: el orden de los coches. La locomotora no se dibuja.',
      src: [['Renfe · El Expreso de La Robla', renfe + 'expreso-de-la-robla']]},
    'tur-al-andalus': {schematic: 1, total: 238, height: 4, nose: 2, run: 'bogie', u: [{c: 0, len: 17}, {c: 1, len: 17}, {c: 2, len: 17}, {c: 3, len: 17}, {c: 4, len: 17}, {c: 5, len: 17}, {c: 6, len: 17}, {c: 7, len: 17}, {c: 8, len: 17}, {c: 9, len: 17}, {c: 10, len: 17}, {c: 11, len: 17}, {c: 12, len: 17}, {c: 13, len: 17}],
      note: 'Verificado: 4 coches salón de 1928 y 1930, 2 coches de suites estándar (12 suites, 24 plazas) y 5 de suites superiores (20 suites, 40 plazas), coche cocina y almacén, furgón de energía y coche de la tripulación (Renfe); los salones son bar, salón y juegos y dos restaurantes (Wikipedia). Renfe habla de «furgones de energía» y Wikipedia de uno: se dibuja uno. Supuesto: las suites repartidas a partes iguales entre los coches de cada tipo y el orden de los coches. Sin publicar: la longitud de los coches, así que el dibujo es esquemático, sin escala. La locomotora no se dibuja.',
      src: [['Renfe · Al Ándalus', renfe + 'tren-al-andalus'], ['Wikipedia · Tren Al-Ándalus', wikiEs + 'Tren_Al-%C3%81ndalus']]},
    s106: {total: 202, height: 3.7, nose: 6.5, run: 'talgo', u: [{h: 1, len: 19.373}, {c: 0, len: 15.87}].concat(profileCars(1, 10, 13.14), [{c: 11, len: 15.87}, {h: 2, len: 19.373}]),
      head: 'Cabeza motriz · tracción concentrada, sin viajeros',
      note: 'Verificado: 202 m de longitud total, 2 cabezas motrices y 12 coches (Renfe); caja de 3,20 m de ancho y piso a 760 mm (Trenvista). Estimado: la longitud de cada vehículo (cabeza de 19,37 m, dato del prototipo; coches extremos de 15,87 m y centrales de 13,14 m, ficha general del Avril), que suma 201,9 m. Alto de la caja, aproximado. Silueta esquemática: la forma exacta del morro y la posición de las puertas no están contrastadas con planos. El orden de los coches 1 a 12 se supone de izquierda a derecha.',
      src: [['Renfe · S-106', renfe + 's-106'], ['Trenvista · la serie 106 en servicio', 'https://www.trenvista.net/revista/numero-4/serie-106-en-servicio/'], ['Ferropedia · Talgo AVRIL', 'https://www.ferropedia.es/wiki/Talgo_AVRIL']]}
  };
  profiles[16] = profiles[15];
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
    38: ['s253', 'S-253'], s251: ['s251', 'S-251'],
    25: ['s446', 'S-446'], 26: ['s447', 'S-447'], 27: ['s450-451', 'S-450', 'Ilustración común a las series 450 y 451'], 28: ['s450-451', 'S-451', 'Ilustración común a las series 450 y 451']
  };
  var seriesArtBase = 'img/manuales/trenes-renfe';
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
  function seriesCardHTML(key, trainId) {
    var s = seriesEntry(key), row = s.row.slice(), upd = s.upd;
    var shown = function (i) { return upd && upd.set && upd.set[i] != null ? upd.set[i] : seriesValue(i, row[i], s.id); };
    var origin = typeof s.id === 'number' ? '_id ' + s.id : 'sin _id · posterior a 2020';
    var sh = sheets[s.id] || null;
    var plazasLabel = s.id === 's453' ? 'Capacidad total (T100 / T200)' : s.id === 's106' ? 'Plazas (AVE / Avlo)' : 'Plazas';
    // Seis datos que más pesan al analizar la oferta; si la serie no tiene ficha propia, los del conjunto abierto.
    var key = sh ? [[plazasLabel, sh.seats], ['Composición', sh.comp + (sh.mult ? ' · ' + sh.mult : '')], ['Velocidad máxima', sh.speed], ['Unidades', sh.units], ['En servicio desde', sh.since], ['Ancho · energía', sh.gauge]]
      : [[plazasLabel, shown(10)], ['Velocidad máxima', shown(4)], ['Unidades', shown(13)], ['Ancho · tensión', shown(3) + ' · ' + shown(7)]];
    var full = [3, 5, 6, 7, 8, 9, 11].map(function (i) { return [seriesLabels[i] + (upd && upd.set && upd.set[i] != null ? ' (revisado)' : ' (2020)'), shown(i)]; }).filter(function (r) { return r[1] !== '—'; })
      .concat(sh && sh.full ? sh.full : []).concat(sh && sh.pmr ? [['Accesibilidad', sh.pmr]] : []);
    var group = sh ? '<span class="ferro-home__series-group">' + esc(sheetGroups[sh.group]) + '</span>' : '';
    var face = '<div class="ferro-home__series-head"><h5>' + esc(row[1]) + '</h5>' + '</div>' +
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
    return '<li class="ferro-home__series-card' + (art ? ' has-art' : '') + '">' + face +
      routesHTML(s.id, trainId) +
      profileHTML(s.id) +
      seatPlanHTML(s.id) +
      '<details class="ferro-home__series-full"><summary>Ficha técnica completa</summary><dl class="ferro-home__series-specs">' + full.map(function (r) { return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl></details>' +
      '</li>';
  }
  // Rutas por serie. Lo observado sale del tiempo real de Renfe, que publica la unidad de cada tren, y lo escribe
  // tools/inicio/series-rutas.mjs: [extremo, extremo, trenes vistos, [lon, lat], [lon, lat]]. No se edita a mano.
  var seriesSeen = /* series-rutas:inicio */ {dias: ["2026-12-19","2026-12-31",13], min: 1, series: {
    "100": {"n":130,"ca":["Andalucía","Aragón","Castilla-La Mancha","Cataluña","Comunidad de Madrid","Comunitat Valenciana","Francia"],"r":[["Madrid","Sevilla",39,[-3.69,40.41],[-5.97,37.39]],["Madrid","Puertollano",25,[-3.69,40.41],[-4.11,38.69]],["Madrid","Marsella",21,[-3.69,40.41],[5.38,43.3]],["Castelló de la Plana","Madrid",18,[-0.05,39.99],[-3.69,40.41]],["Barcelona","Lyon",9,[2.14,41.38],[4.86,45.76]],["Barcelona","Figueres",7,[2.14,41.38],[2.94,42.26]],["Figueres","Madrid",5,[2.94,42.26],[-3.69,40.41]],["Barcelona","Madrid",4,[2.14,41.38],[-3.69,40.41]],["Madrid","Toledo",2,[-3.69,40.41],[-4.01,39.86]]]},
    "102": {"n":115,"ca":["Andalucía","Aragón","Castilla-La Mancha","Comunidad de Madrid","Comunitat Valenciana","Región de Murcia"],"r":[["Madrid","Málaga",43,[-3.69,40.41],[-4.43,36.71]],["Madrid","Sevilla",20,[-3.69,40.41],[-5.97,37.39]],["Madrid","Murcia",19,[-3.69,40.41],[-1.13,37.97]],["Granada","Madrid",18,[-3.61,37.18],[-3.69,40.41]],["Huesca","Madrid",11,[-0.41,42.13],[-3.69,40.41]],["Antequera-Santa Ana","Granada",3,[-4.72,37.07],[-3.61,37.18]],["Madrid","Zaragoza",1,[-3.69,40.41],[-0.91,41.66]]]},
    "103": {"n":243,"ca":["Andalucía","Aragón","Castilla-La Mancha","Cataluña","Comunidad de Madrid"],"r":[["Barcelona","Madrid",151,[2.14,41.38],[-3.69,40.41]],["Figueres","Madrid",56,[2.94,42.26],[-3.69,40.41]],["Madrid","Sevilla",21,[-3.69,40.41],[-5.97,37.39]],["Barcelona","Figueres",8,[2.14,41.38],[2.94,42.26]],["Madrid","Málaga",7,[-3.69,40.41],[-4.43,36.71]]]},
    "104": {"n":134,"ca":["Andalucía","Castilla-La Mancha","Comunidad de Madrid","Comunitat Valenciana","Región de Murcia"],"r":[["Granada","Sevilla",36,[-3.61,37.18],[-5.97,37.39]],["Málaga","Sevilla",36,[-4.43,36.71],[-5.97,37.39]],["Alicante","Murcia",21,[-0.5,38.34],[-1.13,37.97]],["Granada","Málaga",16,[-3.61,37.18],[-4.43,36.71]],["Madrid","Puertollano",15,[-3.69,40.41],[-4.11,38.69]],["Madrid","Toledo",6,[-3.69,40.41],[-4.01,39.86]],["Albacete","Madrid",4,[-1.85,39],[-3.69,40.41]]]},
    "106": {"n":92,"ca":["Castilla y León","Comunidad de Madrid","Galicia","Principado de Asturias"],"r":[["A Coruña","Madrid",30,[-8.42,43.35],[-3.68,40.47]],["Madrid","Vigo",30,[-3.68,40.47],[-8.71,42.23]],["Gijón","Madrid",19,[-5.68,43.54],[-3.68,40.47]],["A Coruña","Vigo",10,[-8.42,43.35],[-8.71,42.23]],["Madrid","Valladolid",3,[-3.68,40.47],[-4.73,41.64]]]},
    "112": {"n":228,"ca":["Andalucía","Aragón","Castilla y León","Castilla-La Mancha","Comunidad de Madrid","Comunitat Valenciana","Galicia","Región de Murcia"],"r":[["Alicante","Madrid",50,[-0.5,38.34],[-3.68,40.47]],["Madrid","Valencia",37,[-3.68,40.47],[-0.38,39.46]],["Madrid","Málaga",28,[-3.69,40.41],[-4.43,36.71]],["León","Valencia",19,[-5.58,42.6],[-0.38,39.46]],["Alicante","León",15,[-0.5,38.34],[-5.58,42.6]],["Madrid","Murcia",15,[-3.68,40.47],[-1.13,37.97]],["Alicante","Ourense",13,[-0.5,38.34],[-7.87,42.35]],["Burgos-Rosa Manzano","Murcia",13,[-3.67,42.37],[-1.13,37.97]],["Madrid","Sevilla",13,[-3.69,40.41],[-5.97,37.39]],["Burgos-Rosa Manzano","Valencia",9,[-3.67,42.37],[-0.38,39.46]],["Granada","Madrid",8,[-3.61,37.18],[-3.69,40.41]],["León","Madrid",4,[-5.58,42.6],[-3.68,40.47]],["Antequera-Santa Ana","Madrid",1,[-4.72,37.07],[-3.69,40.41]],["Antequera-Santa Ana","Málaga",1,[-4.72,37.07],[-4.43,36.71]],["Cuenca-Fernando Zóbel","Valencia",1,[-2.14,40.04],[-0.38,39.46]],["Huesca","Madrid",1,[-0.41,42.13],[-3.69,40.41]]]},
    "114": {"n":43,"ca":["Castilla y León","Castilla-La Mancha","Comunidad de Madrid"],"r":[["Madrid","Valladolid",32,[-3.68,40.47],[-4.73,41.64]],["Madrid","Toledo",11,[-3.69,40.41],[-4.01,39.86]]]},
    "120": {"n":163,"ca":["Aragón","Castilla y León","Castilla-La Mancha","Cataluña","Comunidad de Madrid","Comunidad Foral de Navarra","Comunitat Valenciana","La Rioja","País Vasco"],"r":[["Madrid","Pamplona/Iruña",43,[-3.69,40.41],[-1.66,42.82]],["Barcelona","Irun",23,[2.14,41.38],[-1.8,43.34]],["Barcelona","Bilbao",22,[2.14,41.38],[-2.93,43.26]],["Irun","Madrid",20,[-1.8,43.34],[-3.68,40.47]],["Bilbao","Madrid",18,[-2.93,43.26],[-3.68,40.47]],["Barcelona","Lleida-Pirineus",13,[2.14,41.38],[0.63,41.62]],["Irun","Miranda de Ebro",8,[-1.8,43.34],[-2.94,42.69]],["Barcelona","Pamplona/Iruña",4,[2.14,41.38],[-1.66,42.82]],["Barcelona","Valencia",3,[2.14,41.38],[-0.38,39.47]],["Camp de Tarragona","Tortosa",3,[1.27,41.19],[0.52,40.81]],["Madrid","Miranda de Ebro",3,[-3.68,40.47],[-2.94,42.69]],["Logroño","Tudela de Navarra",2,[-2.44,42.46],[-1.6,42.06]],["Barcelona","Figueres",1,[2.14,41.38],[2.94,42.26]],["Barcelona","Camp de Tarragona",1,[2.14,41.38],[1.27,41.19]],["Bilbao","Miranda de Ebro",1,[-2.93,43.26],[-2.94,42.69]]]},
    "121": {"n":192,"ca":["Andalucía","Aragón","Cantabria","Castilla y León","Castilla-La Mancha","Comunidad de Madrid","Comunidad Foral de Navarra","Galicia","La Rioja","País Vasco"],"r":[["A Coruña","Vigo",50,[-8.42,43.35],[-8.71,42.23]],["A Coruña","Ourense",28,[-8.42,43.35],[-7.87,42.35]],["Salamanca","Zaragoza",24,[-5.65,40.97],[-0.91,41.66]],["Madrid","Salamanca",21,[-3.68,40.47],[-5.65,40.97]],["Irun","Madrid",13,[-1.8,43.34],[-3.68,40.47]],["Logroño","Madrid",13,[-2.44,42.46],[-3.68,40.47]],["Madrid","Sevilla",13,[-3.69,40.41],[-5.97,37.39]],["Madrid","Ponferrada",10,[-3.68,40.47],[-6.6,42.55]],["Madrid","Toledo",9,[-3.69,40.41],[-4.01,39.86]],["Huelva","Sevilla",7,[-6.94,37.25],[-5.97,37.39]],["Madrid","Santander",3,[-3.68,40.47],[-3.81,43.46]],["Madrid","Pamplona/Iruña",1,[-3.69,40.41],[-1.66,42.82]]]},
    "130": {"n":293,"ca":["Andalucía","Aragón","Cantabria","Castilla y León","Castilla-La Mancha","Cataluña","Comunidad de Madrid","Comunidad Foral de Navarra","Comunitat Valenciana","Galicia","País Vasco","Principado de Asturias"],"r":[["Alicante","Barcelona",54,[-0.5,38.34],[2.14,41.38]],["Cádiz","Madrid",51,[-6.29,36.53],[-3.69,40.41]],["Madrid","Santander",29,[-3.68,40.47],[-3.81,43.46]],["Barcelona","Vigo",26,[2.14,41.38],[-8.71,42.23]],["Almuradiel-Viso del Marqués","Barcelona",25,[-3.5,38.51],[2.14,41.38]],["Alicante","Santander",21,[-0.5,38.34],[-3.81,43.46]],["Alicante","Figueres",19,[-0.5,38.34],[2.94,42.26]],["Barcelona","Valencia",19,[2.14,41.38],[-0.38,39.47]],["Alicante","Gijón",16,[-0.5,38.34],[-5.68,43.54]],["Avilés","Madrid",10,[-5.92,43.56],[-3.68,40.47]],["Figueres","Valencia",10,[2.94,42.26],[-0.38,39.47]],["Gijón","Madrid",10,[-5.68,43.54],[-3.68,40.47]],["Alicante","Madrid",1,[-0.5,38.34],[-3.68,40.47]],["Barcelona","Figueres",1,[2.14,41.38],[2.94,42.26]],["Lugo","Madrid",1,[-7.55,43.02],[-3.68,40.47]]]},
    "252": {"n":13,"ca":["Cataluña","Comunitat Valenciana","Región de Murcia"],"r":[["Cartagena","Valencia",11,[-0.98,37.6],[-0.38,39.47]],["Barcelona","Valencia",2,[2.14,41.38],[-0.38,39.47]]]},
    "334": {"n":13,"ca":["Comunitat Valenciana","Región de Murcia"],"r":[["Cartagena","Valencia",13,[-0.98,37.6],[-0.38,39.47]]]},
    "433": {"n":8,"ca":["Cantabria","Galicia","Principado de Asturias"],"r":[["Llanes","Oviedo",2,[-4.76,43.42],[-5.85,43.37]],["Oviedo","Santander",2,[-5.85,43.37],[-3.81,43.46]],["Candás","Gijón",1,[-5.77,43.58],[-5.68,43.54]],["El Berrón","Sama los Llerones",1,[-5.7,43.38],[-5.68,43.3]],["Ferrol","Oviedo",1,[-8.23,43.49],[-5.85,43.37]],["Oviedo","Pravia",1,[-5.85,43.37],[-6.11,43.49]]]},
    "435": {"n":1,"ca":["Galicia","Principado de Asturias"],"r":[["Ferrol","Oviedo",1,[-8.23,43.49],[-5.85,43.37]]]},
    "436": {"n":7,"ca":["Cantabria","Castilla y León","País Vasco","Principado de Asturias"],"r":[["Bilbao","La Asunción Universidad",6,[-2.93,43.26],[-5.57,42.62]],["Oviedo","Santander",1,[-5.85,43.37],[-3.81,43.46]]]},
    "438": {"n":2,"ca":["Cantabria","Principado de Asturias"],"r":[["Oviedo","Santander",2,[-5.85,43.37],[-3.81,43.46]]]},
    "440": {"n":69,"ca":["Cantabria","Castilla y León","Comunidad Foral de Navarra","Galicia","País Vasco","Principado de Asturias"],"r":[["Santander","Valladolid",23,[-3.81,43.46],[-4.73,41.64]],["Guillarei","Ponferrada",14,[-8.62,42.07],[-6.6,42.55]],["Gijón","Valladolid",11,[-5.68,43.54],[-4.73,41.64]],["Bilbao","Miranda de Ebro",5,[-2.93,43.26],[-2.94,42.69]],["Ávila","Valladolid",4,[-4.68,40.66],[-4.73,41.64]],["Guillarei","Ourense",2,[-8.62,42.07],[-7.87,42.35]],["León","Ponferrada",2,[-5.58,42.6],[-6.6,42.55]],["Miranda de Ebro","Vitoria-Gasteiz",2,[-2.94,42.69],[-2.67,42.84]],["Ponferrada","Valladolid",2,[-6.6,42.55],[-4.73,41.64]],["Altsasu","Miranda de Ebro",1,[-2.18,42.89],[-2.94,42.69]],["Burgos-Rosa Manzano","Pamplona/Iruña",1,[-3.67,42.37],[-1.66,42.82]],["Ourense","Ponferrada",1,[-7.87,42.35],[-6.6,42.55]],["Palencia","Valladolid",1,[-4.53,42.02],[-4.73,41.64]]]},
    "446": {"n":27,"ca":["Andalucía"],"r":[["Alcolea de Córdoba","Palma del Río",12,[-4.68,37.93],[-5.29,37.72]],["Córdoba","Palma del Río",7,[-4.79,37.89],[-5.29,37.72]],["Alcolea de Córdoba","Villarrubia de Córdoba",4,[-4.68,37.93],[-4.92,37.85]],["Campus Universitario de Rabanales","Córdoba",2,[-4.72,37.91],[-4.79,37.89]],["Alcolea de Córdoba","Córdoba",1,[-4.68,37.93],[-4.79,37.89]],["Córdoba","Villarrubia de Córdoba",1,[-4.79,37.89],[-4.92,37.85]]]},
    "447": {"n":282,"ca":["Cantabria","Castilla-La Mancha","Cataluña","Comunitat Valenciana","Francia","País Vasco"],"r":[["Barcelona","Portbou",57,[2.14,41.38],[3.16,42.42]],["Barcelona","Tortosa",32,[2.19,41.38],[0.52,40.81]],["Lleida-Pirineus","Manresa",29,[0.63,41.62],[1.83,41.72]],["Tortosa","Valencia",25,[0.52,40.81],[-0.38,39.47]],["Barcelona","Reus",23,[2.19,41.38],[1.1,41.16]],["Cervera","Lleida-Pirineus",19,[1.27,41.67],[0.63,41.62]],["Barcelona","La Plana-Picamoixons",15,[2.19,41.38],[1.19,41.31]],["Castelló de la Plana","Vinaròs",12,[-0.05,39.99],[0.46,40.47]],["Barcelona","Salou-Port Aventura",9,[2.19,41.38],[1.15,41.09]],["Barcelona","Móra la Nova",9,[2.19,41.38],[0.65,41.11]],["Sant Vicent Centre","Villena",8,[-0.53,38.39],[-0.87,38.63]],["Alicante","Valencia",7,[-0.5,38.34],[-0.38,39.47]],["La Plana-Picamoixons","Sant Vicenç de Calders",6,[1.19,41.31],[1.52,41.19]],["Les Borges Blanques","Lleida-Pirineus",5,[0.88,41.52],[0.63,41.62]],["Barcelona","Flix",4,[2.19,41.38],[0.54,41.23]],["Sant Vicenç de Calders","Tortosa",4,[1.52,41.19],[0.52,40.81]],["La Plana-Picamoixons","Tarragona",3,[1.19,41.31],[1.25,41.11]],["Albacete","Valencia",2,[-1.85,39],[-0.38,39.47]],["Flix","Sant Vicenç de Calders",2,[0.54,41.23],[1.52,41.19]],["La Garriga","Ripoll",2,[2.29,41.68],[2.2,42.2]],["Móra la Nova","Sant Vicenç de Calders",2,[0.65,41.11],[1.52,41.19]],["Alcázar de San Juan","Valencia",1,[-3.21,39.4],[-0.38,39.47]],["Barcelona","Girona",1,[2.14,41.38],[2.82,41.98]],["Barcelona","Figueres",1,[2.14,41.38],[2.97,42.27]],["Blanes","L'Hospitalet de Llobregat",1,[2.77,41.67],[2.1,41.36]],["Blanes","Maçanet-Massanes",1,[2.77,41.67],[2.67,41.77]],["Ciudad Real","Valencia",1,[-3.91,38.99],[-0.38,39.47]],["Irun","Vitoria-Gasteiz",1,[-1.8,43.34],[-2.67,42.84]],["Los Corrales de Buelna","Santander",1,[-4.06,43.26],[-3.81,43.46]],["Salou-Port Aventura","Tarragona",1,[1.15,41.09],[1.25,41.11]],["Ulldecona-Alcanar-La Sénia","Vinaròs",1,[0.45,40.6],[0.46,40.47]]]},
    "448": {"n":99,"ca":["Aragón","Cataluña","Comunidad Foral de Navarra","La Rioja"],"r":[["Barcelona","Zaragoza",22,[2.19,41.38],[-0.91,41.66]],["Barcelona","Reus",14,[2.19,41.38],[1.1,41.16]],["Barcelona","Tortosa",10,[2.19,41.38],[0.52,40.81]],["Barcelona","Riba-roja d'Ebre",8,[2.19,41.38],[0.48,41.25]],["Lleida-Pirineus","Zaragoza",8,[0.63,41.62],[-0.91,41.66]],["Logroño","Zaragoza",7,[-2.44,42.46],[-0.87,41.63]],["Barcelona","La Plana-Picamoixons",5,[2.19,41.38],[1.19,41.31]],["Móra la Nova","Zaragoza",5,[0.65,41.11],[-0.91,41.66]],["Sant Vicenç de Calders","Tortosa",5,[1.52,41.19],[0.52,40.81]],["Barcelona","Móra la Nova",3,[2.19,41.38],[0.65,41.11]],["Binéfar","Zaragoza",3,[0.29,41.85],[-0.91,41.66]],["Barcelona","Salou-Port Aventura",2,[2.19,41.38],[1.15,41.09]],["Reus","Sant Vicenç de Calders",2,[1.1,41.16],[1.52,41.19]],["Barcelona","Flix",1,[2.19,41.38],[0.54,41.23]],["Caspe","Riba-roja d'Ebre",1,[-0.04,41.24],[0.48,41.25]],["Castejón de Ebro","Zaragoza",1,[-1.69,42.17],[-0.87,41.63]],["Móra la Nova","Sant Vicenç de Calders",1,[0.65,41.11],[1.52,41.19]],["Salou-Port Aventura","Tarragona",1,[1.15,41.09],[1.25,41.11]]]},
    "449": {"n":550,"ca":["Andalucía","Aragón","Castilla y León","Castilla-La Mancha","Cataluña","Comunidad de Madrid","Comunidad Foral de Navarra","Comunitat Valenciana","País Vasco","Principado de Asturias"],"r":[["Cádiz","Sevilla",76,[-6.29,36.53],[-5.97,37.39]],["Barcelona","Figueres",53,[2.14,41.38],[2.97,42.27]],["Madrid","San Sebastián",48,[-3.72,40.42],[-1.98,43.32]],["Barcelona","Portbou",42,[2.14,41.38],[3.16,42.42]],["Córdoba","Sevilla",40,[-4.79,37.89],[-5.97,37.39]],["Almuradiel-Viso del Marqués","Madrid",38,[-3.5,38.51],[-3.68,40.47]],["León","Madrid",36,[-5.58,42.6],[-3.72,40.42]],["Alicante","Ciudad Real",29,[-0.5,38.34],[-3.91,38.99]],["Albacete","Madrid",25,[-1.85,39],[-3.68,40.47]],["Huelva","Sevilla",23,[-6.94,37.25],[-5.97,37.39]],["Barcelona","Tortosa",17,[2.19,41.38],[0.52,40.81]],["Madrid","Vitoria-Gasteiz",15,[-3.72,40.42],[-2.67,42.84]],["Ciudad Real","Madrid",11,[-3.91,38.99],[-3.68,40.47]],["Alcázar de San Juan","Madrid",9,[-3.21,39.4],[-3.68,40.47]],["Barcelona","Reus",9,[2.19,41.38],[1.1,41.16]],["Madrid","Valladolid",9,[-3.72,40.42],[-4.73,41.64]],["Barcelona","Girona",8,[2.14,41.38],[2.82,41.98]],["Madrid","Palencia",8,[-3.72,40.42],[-4.53,42.02]],["Reus","Sant Vicenç de Calders",8,[1.1,41.16],[1.52,41.19]],["León","Ponferrada",7,[-5.58,42.6],[-6.6,42.55]],["Miranda de Ebro","San Sebastián",7,[-2.94,42.69],[-1.98,43.32]],["Sant Vicenç de Calders","Tortosa",6,[1.52,41.19],[0.52,40.81]],["Alcázar de San Juan","Ciudad Real",4,[-3.21,39.4],[-3.91,38.99]],["Barcelona","Salou-Port Aventura",3,[2.19,41.38],[1.15,41.09]],["Castejón de Ebro","Zaragoza",3,[-1.69,42.17],[-0.87,41.63]],["León","Palencia",3,[-5.58,42.6],[-4.53,42.02]],["Pamplona/Iruña","Zaragoza",3,[-1.66,42.82],[-0.87,41.63]],["Salou-Port Aventura","Tarragona",3,[1.15,41.09],[1.25,41.11]],["Altsasu","Miranda de Ebro",2,[-2.18,42.89],[-2.94,42.69]],["Barcelona","La Plana-Picamoixons",2,[2.19,41.38],[1.19,41.31]],["Altsasu","Vitoria-Gasteiz",1,[-2.18,42.89],[-2.67,42.84]],["Gijón","Valladolid",1,[-5.68,43.54],[-4.73,41.64]],["Gijón","León",1,[-5.68,43.54],[-5.58,42.6]],["Móra la Nova","Sant Vicenç de Calders",1,[0.65,41.11],[1.52,41.19]]]},
    "463": {"n":1,"ca":["Principado de Asturias"],"r":[["Gijón","Puente de los Fierros",1,[-5.68,43.54],[-5.77,43.07]]]},
    "464": {"n":17,"ca":["Andalucía","Aragón","Comunidad Foral de Navarra","Comunitat Valenciana","La Rioja"],"r":[["Logroño","Zaragoza",6,[-2.44,42.46],[-0.87,41.63]],["Pamplona/Iruña","Zaragoza",6,[-1.66,42.82],[-0.87,41.63]],["Álora","El Chorro-Caminito del Rey",4,[-4.7,36.82],[-4.76,36.91]],["Castelló de la Plana","Vinaròs",1,[-0.05,39.99],[0.46,40.47]]]},
    "465": {"n":38,"ca":["Castilla y León","Cataluña","Comunidad de Madrid","Comunitat Valenciana"],"r":[["Cercedilla","Segovia",20,[-4.07,40.74],[-4.11,40.93]],["Ávila","El Escorial",12,[-4.68,40.66],[-4.13,40.59]],["Castelló de la Plana","Vinaròs",5,[-0.05,39.99],[0.46,40.47]],["Granollers Centre","L'Hospitalet de Llobregat",1,[2.29,41.6],[2.1,41.36]]]},
    "470": {"n":229,"ca":["Aragón","Cantabria","Castilla y León","Castilla-La Mancha","Cataluña","Comunidad de Madrid","Comunidad Foral de Navarra","Comunitat Valenciana","Galicia","La Rioja","País Vasco","Principado de Asturias"],"r":[["Barcelona","Tortosa",22,[2.19,41.38],[0.52,40.81]],["Miranda de Ebro","Zaragoza",21,[-2.94,42.69],[-0.87,41.63]],["Barcelona","Zaragoza",19,[2.19,41.38],[-0.91,41.66]],["Tortosa","Valencia",17,[0.52,40.81],[-0.38,39.47]],["Barcelona","Reus",16,[2.19,41.38],[1.1,41.16]],["Logroño","Zaragoza",13,[-2.44,42.46],[-0.87,41.63]],["Barcelona","La Plana-Picamoixons",11,[2.19,41.38],[1.19,41.31]],["Guillarei","Ponferrada",11,[-8.62,42.07],[-6.6,42.55]],["Santander","Valladolid",10,[-3.81,43.46],[-4.73,41.64]],["Alcázar de San Juan","Valencia",9,[-3.21,39.4],[-0.38,39.47]],["Altsasu","Miranda de Ebro",8,[-2.18,42.89],[-2.94,42.69]],["Barcelona","Flix",6,[2.19,41.38],[0.54,41.23]],["León","Ponferrada",6,[-5.58,42.6],[-6.6,42.55]],["Albacete","Valencia",4,[-1.85,39],[-0.38,39.47]],["Ávila","Valladolid",4,[-4.68,40.66],[-4.73,41.64]],["Barcelona","Riba-roja d'Ebre",4,[2.19,41.38],[0.48,41.25]],["Barcelona","Móra la Nova",4,[2.19,41.38],[0.65,41.11]],["Lleida-Pirineus","Zaragoza",4,[0.63,41.62],[-0.91,41.66]],["Madrid","Vitoria-Gasteiz",4,[-3.72,40.42],[-2.67,42.84]],["Palencia","Valladolid",4,[-4.53,42.02],[-4.73,41.64]],["Burgos-Rosa Manzano","Pamplona/Iruña",3,[-3.67,42.37],[-1.66,42.82]],["Gijón","Valladolid",3,[-5.68,43.54],[-4.73,41.64]],["Medina del Campo","Palencia",3,[-4.91,41.32],[-4.53,42.02]],["Pamplona/Iruña","Zaragoza",3,[-1.66,42.82],[-0.87,41.63]],["Castejón de Ebro","Miranda de Ebro",2,[-1.69,42.17],[-2.94,42.69]],["Ciudad Real","Valencia",2,[-3.91,38.99],[-0.38,39.47]],["Ourense","Ponferrada",2,[-7.87,42.35],[-6.6,42.55]],["Pamplona/Iruña","Vitoria-Gasteiz",2,[-1.66,42.82],[-2.67,42.84]],["Reus","Sant Vicenç de Calders",2,[1.1,41.16],[1.52,41.19]],["Salou-Port Aventura","Tarragona",2,[1.15,41.09],[1.25,41.11]],["Vitoria-Gasteiz","Zaragoza",2,[-2.67,42.84],[-0.87,41.63]],["Burgos-Rosa Manzano","Miranda de Ebro",1,[-3.67,42.37],[-2.94,42.69]],["Castejón de Ebro","Logroño",1,[-1.69,42.17],[-2.44,42.46]],["León","Palencia",1,[-5.58,42.6],[-4.53,42.02]],["Miranda de Ebro","Vitoria-Gasteiz",1,[-2.94,42.69],[-2.67,42.84]],["Móra la Nova","Zaragoza",1,[0.65,41.11],[-0.91,41.66]],["Sant Vicenç de Calders","Tortosa",1,[1.52,41.19],[0.52,40.81]],["Tortosa","Ulldecona-Alcanar-La Sénia",1,[0.52,40.81],[0.45,40.6]]]},
    "524": {"n":21,"ca":["Cantabria","País Vasco","Principado de Asturias"],"r":[["Bilbao","Santander",16,[-2.93,43.26],[-3.81,43.46]],["Oviedo","Santander",3,[-5.85,43.37],[-3.81,43.46]],["Bilbao","Karrantza",1,[-2.93,43.26],[-3.36,43.24]],["Marrón","Santander",1,[-3.42,43.35],[-3.81,43.46]]]},
    "526": {"n":13,"ca":["Cantabria","Castilla y León","País Vasco"],"r":[["Bilbao","La Asunción Universidad",13,[-2.93,43.26],[-5.57,42.62]]]},
    "527": {"n":75,"ca":["Cantabria","Castilla y León","Galicia","País Vasco","Principado de Asturias"],"r":[["Ferrol","Oviedo",34,[-8.23,43.49],[-5.85,43.37]],["Oviedo","Santander",14,[-5.85,43.37],[-3.81,43.46]],["Ferrol","Ribadeo",12,[-8.23,43.49],[-7.06,43.54]],["Llanes","Oviedo",10,[-4.76,43.42],[-5.85,43.37]],["Bilbao","La Asunción Universidad",5,[-2.93,43.26],[-5.57,42.62]]]},
    "529": {"n":16,"ca":["Cantabria","Galicia","Principado de Asturias"],"r":[["Ferrol","Ribadeo",9,[-8.23,43.49],[-7.06,43.54]],["Llanes","Oviedo",4,[-4.76,43.42],[-5.85,43.37]],["Ferrol","Oviedo",2,[-8.23,43.49],[-5.85,43.37]],["Oviedo","Santander",1,[-5.85,43.37],[-3.81,43.46]]]},
    "592": {"n":25,"ca":["Comunitat Valenciana","Región de Murcia"],"r":[["Cartagena","Murcia",18,[-0.98,37.6],[-1.13,37.97]],["Sant Vicent Centre","Villena",7,[-0.53,38.39],[-0.87,38.63]]]},
    "594": {"n":121,"ca":["Aragón","Castilla y León","Galicia"],"r":[["Canfranc","Zaragoza",20,[-0.51,42.75],[-0.91,41.66]],["A Coruña","Ferrol",19,[-8.42,43.35],[-8.23,43.49]],["A Coruña","Ourense",19,[-8.42,43.35],[-7.87,42.35]],["Huesca","Zaragoza",14,[-0.41,42.13],[-0.91,41.66]],["A Coruña","Monforte de Lemos",12,[-8.42,43.35],[-7.5,42.53]],["Lugo","Ourense",8,[-7.55,43.02],[-7.87,42.35]],["Salamanca","Valladolid",8,[-5.66,40.97],[-4.73,41.64]],["O Carballiño","Ourense",6,[-8.07,42.43],[-7.87,42.35]],["Ourense","Santiago de Compostela-Daniel Castelao",4,[-7.87,42.35],[-8.54,42.87]],["Santiago de Compostela-Daniel Castelao","Vigo",4,[-8.54,42.87],[-8.71,42.24]],["Santiago de Compostela-Daniel Castelao","Vilagarcía de Arousa",2,[-8.54,42.87],[-8.76,42.6]],["Ávila","Valladolid",1,[-4.68,40.66],[-4.73,41.64]],["Guillarei","Ourense",1,[-8.62,42.07],[-7.87,42.35]],["Guillarei","Ponferrada",1,[-8.62,42.07],[-6.6,42.55]],["Medina del Campo","Valladolid",1,[-4.91,41.32],[-4.73,41.64]],["Palencia","Valladolid",1,[-4.53,42.02],[-4.73,41.64]]]},
    "598": {"n":67,"ca":["Andalucía","Castilla-La Mancha","Comunidad de Madrid"],"r":[["Málaga","Sevilla",55,[-4.43,36.71],[-5.97,37.39]],["Madrid","Talavera de la Reina",5,[-3.69,40.41],[-4.83,39.97]],["Huelva","Jabugo-Galaroza",4,[-6.94,37.25],[-6.77,37.93]],["Huelva","Sevilla",2,[-6.94,37.25],[-5.97,37.39]],["Fuenlabrada","Talavera de la Reina",1,[-3.8,40.28],[-4.83,39.97]]]},
    "599": {"n":391,"ca":["Andalucía","Aragón","Castilla y León","Castilla-La Mancha","Comunidad de Madrid","Comunitat Valenciana","Extremadura","Galicia","Región de Murcia"],"r":[["Madrid","Salamanca",67,[-3.72,40.42],[-5.66,40.97]],["A Coruña","Vigo",40,[-8.42,43.35],[-8.71,42.23]],["Almería (Huércal-Viator)","Granada",35,[-2.44,36.89],[-3.61,37.18]],["Cartagena","Valencia",27,[-0.98,37.6],[-0.38,39.47]],["Alcázar de San Juan","Badajoz",18,[-3.21,39.4],[-6.98,38.89]],["Madrid","Zafra",18,[-3.69,40.41],[-6.41,38.41]],["Málaga","Sevilla",17,[-4.43,36.71],[-5.97,37.39]],["Salamanca","Valladolid",17,[-5.66,40.97],[-4.73,41.64]],["Santiago de Compostela-Daniel Castelao","Vigo",17,[-8.54,42.87],[-8.71,42.24]],["Badajoz","Ciudad Real",16,[-6.98,38.89],[-3.91,38.99]],["Albacete","Valencia",14,[-1.85,39],[-0.38,39.47]],["Plasencia","Sevilla",13,[-6.1,40.02],[-5.97,37.39]],["Madrid","Mérida",11,[-3.69,40.41],[-6.34,38.92]],["Puebla de Sanabria","Valladolid",10,[-6.63,42.05],[-4.73,41.64]],["Murcia","Valencia",9,[-1.13,37.97],[-0.38,39.47]],["Palencia","Salamanca",9,[-4.53,42.02],[-5.66,40.97]],["Badajoz","Cabeza del Buey",8,[-6.98,38.89],[-5.23,38.72]],["Cáceres","Madrid",7,[-6.39,39.46],[-3.69,40.41]],["Badajoz","Villanueva de la Serena",6,[-6.98,38.89],[-5.8,38.97]],["Huesca","Zaragoza",6,[-0.41,42.13],[-0.91,41.66]],["Madrid","Talavera de la Reina",4,[-3.69,40.41],[-4.83,39.97]],["Santiago de Compostela-Daniel Castelao","Vilagarcía de Arousa",4,[-8.54,42.87],[-8.76,42.6]],["Alcázar de San Juan","Mérida",3,[-3.21,39.4],[-6.34,38.92]],["Ourense","Santiago de Compostela-Daniel Castelao",3,[-7.87,42.35],[-8.54,42.87]],["Palencia","Valladolid",3,[-4.53,42.02],[-4.73,41.64]],["Cáceres","Sevilla",2,[-6.39,39.46],[-5.97,37.39]],["Canfranc","Zaragoza",2,[-0.51,42.75],[-0.91,41.66]],["Cartagena","Murcia",2,[-0.98,37.6],[-1.13,37.97]],["Badajoz","Mérida",1,[-6.98,38.89],[-6.34,38.92]],["Cáceres","Valencia de Alcántara",1,[-6.39,39.46],[-7.23,39.43]],["Mérida","Zafra",1,[-6.34,38.92],[-6.41,38.41]]]},
    "730": {"n":73,"ca":["Andalucía","Castilla y León","Castilla-La Mancha","Comunidad de Madrid","Extremadura","Galicia"],"r":[["Badajoz","Madrid",44,[-6.98,38.89],[-3.68,40.47]],["Almería (Huércal-Viator)","Madrid",18,[-2.44,36.89],[-3.69,40.41]],["Lugo","Madrid",8,[-7.55,43.02],[-3.68,40.47]],["Badajoz","Cáceres",3,[-6.98,38.89],[-6.39,39.46]]]},
    "106·avlo": {"n":98,"ca":["Castilla y León","Castilla-La Mancha","Comunidad de Madrid","Comunitat Valenciana","Galicia","Principado de Asturias","Región de Murcia"],"r":[["Madrid","Valencia",23,[-3.68,40.47],[-0.38,39.46]],["A Coruña","Madrid",20,[-8.42,43.35],[-3.68,40.47]],["Madrid","Vigo",17,[-3.68,40.47],[-8.71,42.23]],["Gijón","Madrid",14,[-5.68,43.54],[-3.68,40.47]],["Murcia","Valladolid",9,[-1.13,37.97],[-4.73,41.64]],["Alicante","Valladolid",8,[-0.5,38.34],[-4.73,41.64]],["Alicante","Madrid",4,[-0.5,38.34],[-3.68,40.47]],["Madrid","Murcia",3,[-3.68,40.47],[-1.13,37.97]]]},
    "112·avlo": {"n":2,"ca":["Castilla y León","Castilla-La Mancha","Comunidad de Madrid","Comunitat Valenciana","Región de Murcia"],"r":[["Alicante","Madrid",1,[-0.5,38.34],[-3.68,40.47]],["Murcia","Valladolid",1,[-1.13,37.97],[-4.73,41.64]]]}
  }} /* series-rutas:fin */;
  var seriesLand = 'M222,28L225,31L227,29L229,29L236,36L272,35L280,33L284,36L291,36L317,42L330,42L342,38L341,41L342,40L349,38L352,41L365,44L369,40L389,46L403,42L409,47L412,46L416,47L414,53L417,56L419,52L420,55L436,59L436,61L441,65L448,63L453,65L457,68L463,67L467,69L476,68L479,68L479,63L481,63L501,68L503,77L505,79L510,76L517,78L519,80L522,81L525,79L529,79L535,82L540,82L540,80L550,77L555,78L556,81L559,84L558,85L554,86L557,97L552,103L530,114L523,122L489,131L481,139L481,141L482,141L485,144L474,151L459,171L448,189L454,210L465,218L456,225L447,230L442,239L439,240L433,259L437,260L433,262L424,264L421,262L416,264L403,277L397,290L391,295L384,291L380,291L377,296L368,294L354,295L333,294L322,296L317,301L302,305L298,308L289,321L283,320L271,312L268,307L265,302L267,305L269,303L267,303L267,300L262,298L260,287L243,277L231,278L228,263L237,246L243,245L245,238L240,240L234,229L237,218L241,215L245,207L236,201L233,190L227,183L239,184L244,181L247,169L243,166L244,162L248,161L249,156L249,139L246,133L249,131L254,123L257,124L264,117L267,113L266,109L258,107L257,96L252,97L249,95L247,97L239,96L238,98L231,101L228,100L225,101L225,99L222,98L208,102L207,97L209,92L205,90L195,93L186,100L185,91L194,82L188,85L186,84L192,79L187,80L184,78L185,76L188,77L187,74L190,70L187,70L186,72L185,71L181,75L180,73L182,67L186,63L179,67L178,64L178,60L175,59L174,61L174,55L176,53L176,52L184,48L183,46L186,45L195,45L201,42L202,44L203,42L206,44L207,41L203,40L208,38L203,39L203,36L216,28L216,31L222,28ZM556,172L553,175L554,176L557,175L554,177L555,179L558,181L561,179L565,181L557,195L553,198L549,195L544,195L542,190L543,189L541,188L536,189L536,191L534,188L531,188L531,185L544,176L556,172ZM584,168L589,171L591,175L589,175L590,178L581,173L576,173L576,169L584,168ZM506,204L508,207L502,212L501,215L496,213L496,210L498,209L498,207L506,204ZM503,219L507,221L503,220L501,222L501,219L503,219ZM294,326L296,326L294,327L294,326ZM520,78L518,77L519,76L520,78Z';
  // _id de la ficha → serie de la unidad. La S-106 separa AVE y Avlo.
  var seriesUnit = {1: '100', 2: '102', 3: '112', 4: '103', 5: '112·avlo', s106: '106', 6: '120', 7: '130', 8: '730', 9: '104', 10: '114', 11: '121', 12: '448', 13: '449', 14: '470', 15: '592', 16: '592', 17: '594', 18: '598', 19: '599',
    20: '462', 21: '463', 22: '464', 23: '465', 24: '442', 25: '446', 26: '447', 27: '450', 28: '451', 29: '524', 30: '526', 31: '527', 32: '529', 33: '433', 34: '435', 35: '436', 36: '438', s453: '453'};
  function wiki(title) { return ['Wikipedia', 'https://es.wikipedia.org/wiki/' + encodeURIComponent(title.replace(/ /g, '_'))]; }
  var moncloa453 = ['La Moncloa · 31/08/2026', 'https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/transportes-movilidad-sostenible/paginas/2026/310826-transportes-trenes-cercanias-madrid.aspx'];
  var civiaRoutes = {t: 'Cercanías de Madrid, donde se estrenó la familia en 2003, y Rodalies de Catalunya. No consta qué núcleos usa cada serie Civia.', at: ['Madrid', 'Barcelona'], src: [['Renfe · Civia', renfe + 'civia'], ['Rodalies', 'https://rodalies.gencat.cat/es/sobre-rodalies/tipus_de_trens/servei_rodalia_barcelona/civia/']]};
  // Lo documentado completa lo observado: Cercanías no publica la unidad en tiempo real.
  var seriesDocs = {
    1: {t: 'Madrid–Sevilla es su línea principal; también Madrid–Marsella, Barcelona–Lyon, Madrid–Huesca y Madrid–Castellón.', src: [wiki('Serie 100 de Renfe')]},
    2: {t: 'Madrid con Málaga, Granada, Ourense, Burgos y León, y Ourense–Alicante.', src: [wiki('Serie 102 de Renfe')]},
    3: {t: 'Madrid–Valencia, Madrid–Sevilla, Madrid–Málaga y Sevilla–Valencia; Madrid–Barcelona, de forma ocasional.', src: [wiki('Serie 112 de Renfe')]},
    4: {t: 'Sobre todo Madrid–Barcelona, con trenes hasta Girona y Figueres; también Madrid–Sevilla, Madrid–Málaga, Barcelona–Sevilla y Barcelona–Málaga.', src: [wiki('Serie 103 de Renfe')]},
    6: {t: 'Madrid–Logroño, Madrid–Pamplona, Barcelona–San Sebastián y Barcelona–Bilbao.', src: [wiki('Serie 120 de Renfe')]},
    7: {t: 'Madrid con Asturias y Cantabria, Alicante con el norte por Madrid, el corredor mediterráneo (Figueres–Barcelona–Valencia–Alicante) y Barcelona–Cádiz.', src: [wiki('Serie 130 de Renfe')]},
    8: {t: 'Madrid–Extremadura, Madrid–Lugo, Madrid–Algeciras y Madrid–Almería.', src: [wiki('Serie 730 de Renfe')]},
    10: {t: 'Madrid–Segovia–Valladolid y Madrid–Puertollano.', src: [wiki('Serie 114 de Renfe')]},
    11: {t: 'Avant A Coruña–Ourense y Zaragoza–Calatayud; media distancia A Coruña–Vigo y Vigo–León; Intercity de Madrid a Ponferrada, Logroño, Salamanca o Irun y de Barcelona a Pamplona y Valencia.', src: [wiki('Serie 121 de Renfe')]},
    12: {t: 'Media distancia en Cataluña y Aragón.', src: [wiki('Serie 448 de Renfe')]},
    15: {t: 'Valencia–Alcoi y Cercanías de Valencia (C-3 y C-5) y de Murcia/Alicante (C-1 y C-2).', src: [wiki('Serie 592 de Renfe')]},
    18: {t: 'Media distancia en Andalucía y línea C-3 de Cercanías de Sevilla.', src: [wiki('Serie 598 de Renfe')]},
    19: {t: 'Madrid con Salamanca, Soria y Extremadura; Zaragoza y Huesca con Valencia por Teruel; Antequera–Algeciras, Málaga–Sevilla y el eje A Coruña–Vigo.', src: [wiki('Serie 599 de Renfe')]},
    20: civiaRoutes, 21: civiaRoutes, 22: civiaRoutes, 23: civiaRoutes,
    24: {t: 'Línea C-9 de Cercanías Madrid, Cercedilla–Cotos, hasta su retirada en mayo de 2024.', at: ['Cercedilla'], src: [wiki('Serie 442 de Renfe')]},
    25: {t: 'Cercanías de Madrid, Sevilla, Bilbao y San Sebastián, en líneas con estaciones muy próximas.', at: ['Madrid', 'Sevilla', 'Bilbao', 'San Sebastián'], src: [wiki('Serie 446 de Renfe')]},
    26: {t: 'Cercanías de Barcelona, Girona, Tarragona, Valencia, Alicante, Bilbao, San Sebastián y Cantabria, y regionales en Cataluña.', at: ['Barcelona', 'Girona', 'Tarragona', 'Valencia', 'Alicante', 'Bilbao', 'San Sebastián', 'Santander'], src: [wiki('Serie 447 de Renfe')]},
    27: {t: 'Cercanías de Madrid y Rodalies de Barcelona.', at: ['Madrid', 'Barcelona'], src: [wiki('Serie 450 de Renfe')]},
    28: {t: 'Solo Rodalies de Barcelona, en las líneas R2 y R2 Sud.', at: ['Barcelona'], src: [wiki('Serie 450 de Renfe')]},
    30: {t: 'Red de ancho métrico del norte de España.', src: [wiki('Serie 2600 de FEVE')]},
    31: {t: 'Regionales y Cercanías de ancho métrico en Asturias, Cantabria, Galicia, Castilla y León, Bizkaia y Murcia.', at: ['Oviedo', 'Santander', 'Ferrol', 'León', 'Bilbao', 'Cartagena'], src: [wiki('Serie 2700 de FEVE')]},
    33: {t: 'Cercanías de Asturias, en la red de ancho métrico.', at: ['Oviedo'], src: [wiki('Serie 3300 de FEVE')]},
    34: {t: 'Cercanías de Asturias, en la red de ancho métrico.', at: ['Oviedo'], src: [wiki('Serie 3500 de FEVE')]},
    35: {t: 'Cercanías de ancho métrico de Bilbao, Cantabria y Asturias.', at: ['Bilbao', 'Santander', 'Oviedo'], src: [wiki('Serie 3600 de FEVE')]},
    s453: {t: 'Línea C-7 de Cercanías Madrid, donde entró en servicio el 31 de agosto de 2026.', at: ['Madrid'], src: [moncloa453]},
    38: {t: 'Red de ancho ibérico electrificada a 3 kV. No consta una lista pública de los recorridos de sus trenes de mercancías.', src: [['Renfe · nuestros trenes', renfeTrains]]},
    s251: {t: 'Tráficos siderúrgicos entre Asturias y la Meseta por Pajares, y Avilés–Sagunto. En retirada progresiva desde 2025.', at: ['Avilés', 'León', 'Sagunto'], src: [wiki('Serie 251 de Renfe')]}
  };
  seriesDocs[16] = seriesDocs[15];
  var places = {Madrid: [-3.69, 40.41], Barcelona: [2.14, 41.38], Sevilla: [-5.98, 37.39], Bilbao: [-2.93, 43.26], 'San Sebastián': [-1.98, 43.32], Girona: [2.82, 41.98], Tarragona: [1.25, 41.11], Valencia: [-.38, 39.47], Alicante: [-.49, 38.34], Santander: [-3.81, 43.46], Oviedo: [-5.85, 43.37], Ferrol: [-8.23, 43.49], 'León': [-5.58, 42.6], Cartagena: [-.98, 37.61], Cercedilla: [-4.07, 40.74], 'Avilés': [-5.92, 43.56], Sagunto: [-.27, 39.68]};
  // Misma proyección que el mapa de las fichas de estación. Los extremos fuera de España se recortan en el borde.
  function mapPoint(c) { return [(157.5 + (c[0] + 9.8) / 14.5 * 445).toFixed(1), ((44.5 - c[1]) / 9.5 * 360).toFixed(1)]; }
  function routesMap(seen, at) {
    var most = seen.reduce(function (m, r) { return Math.max(m, r[2]); }, 1), lines = '', dots = {}, add = function (c) { var p = mapPoint(c); dots[p.join(',')] = p; };
    seen.forEach(function (r) {
      add(r[3]); add(r[4]);
      lines += '<path d="M' + mapPoint(r[3]).join(',') + 'L' + mapPoint(r[4]).join(',') + '" stroke-width="' + (1.5 + r[2] / most * 3).toFixed(1) + '"/>';
    });
    at.forEach(function (name) { add(places[name]); });
    return '<svg class="ferro-home__routes-map" viewBox="160 20 450 335" aria-hidden="true" focusable="false"><path class="is-land" d="' + seriesLand + '"/><g class="is-line">' + lines + '</g><g class="is-dot">' +
      Object.keys(dots).map(function (k) { return '<circle cx="' + dots[k][0] + '" cy="' + dots[k][1] + '" r="5"/>'; }).join('') + '</g></svg>';
  }
  function shortDay(iso) { return Number(iso.slice(8)) + ' ' + MONTH_NAMES[Number(iso.slice(5, 7)) - 1] + ' ' + iso.slice(0, 4); }
  function routesHTML(id, trainId) {
    var unit = seriesUnit[id], doc = seriesDocs[id];
    if (id === 's106' && trainId === 'avlo') unit += '·avlo';
    var seen = seriesSeen.series[unit], list = seen ? seen.r : [], at = doc && doc.at || [];
    if (!seen && !doc) return id === 37 ? '' : '<div class="ferro-home__routes"><h6>Rutas y zonas</h6><p>Sin datos: no se ha visto ningún tren de esta serie en el tiempo real de Renfe.</p></div>';
    var top = list.slice(0, 8), days = seriesSeen.dias;
    return '<div class="ferro-home__routes"><h6>Rutas y zonas</h6>' +
      (seen ? '<p class="ferro-home__routes-zones">' + seen.ca.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join(' ') + '</p>' : '') +
      (doc ? '<p>' + esc(doc.t) + ' <span class="ferro-home__routes-src">' + doc.src.map(function (x) { return '<a href="' + esc(x[1]) + '" target="_blank" rel="noopener">' + esc(x[0]) + '</a>'; }).join(' · ') + '</span></p>' : '') +
      (list.length || at.length ? '<details class="ferro-home__series-full"><summary>Mapa' + (list.length ? ' y trenes vistos en circulación' : '') + '</summary>' + routesMap(list, at) +
        (list.length ? '<ul>' + top.map(function (r) { return '<li><span>' + esc(r[0]) + ' – ' + esc(r[1]) + '</span><span>' + r[2] + (r[2] === 1 ? ' tren' : ' trenes') + '</span></li>'; }).join('') + '</ul>' +
          (list.length > top.length ? '<p class="ferro-home__routes-src">Y ' + (list.length - top.length) + ' más, dibujadas en el mapa.</p>' : '') +
          '<p class="ferro-home__routes-src">Tiempo real de Renfe, ' + (days[2] > 1 ? days[2] + ' días entre el ' + shortDay(days[0]) + ' y el ' + shortDay(days[1]) : shortDay(days[0])) + '. ' + (seriesSeen.min > 1 ? 'Solo rutas vistas al menos ' + seriesSeen.min + ' días. ' : '') + 'Es una muestra: la serie puede hacer otras rutas. Las líneas unen origen y destino, no siguen la vía.</p>' : '') + '</details>' : '') + '</div>';
  }
  // Vista en planta de cada coche en la tarjeta: cada cuadro es una plaza; en los trenes turísticos, cada recuadro es una suite o un compartimento.
  function coachSVG(car, width) {
    var height = 46, inner = '', end = 0;
    if (car.rooms) {
      for (var r = 0, w = (width - 12) / car.rooms; r < car.rooms; r++) inner += '<rect class="is-room" x="' + (6 + r * w + 1).toFixed(1) + '" y="6" width="' + (w - 2).toFixed(1) + '" height="22" rx="2"/>';
    } else if (car.s) {
      var rows = car.f[0] + car.f[1], d = '', p = '';
      for (var k = 0; k < car.s + (car.pmr || 0); k++) {
        var row = k % rows, x = 8 + Math.floor(k / rows) * 9, y = 5 + row * 7 + (row >= car.f[0] ? 36 - rows * 7 : 0), sq = 'M' + x + ',' + y + 'h6v5h-6z';
        if (k < car.s) d += sq; else p += sq;
        end = x + 12;
      }
      inner = '<path class="is-seat" d="' + d + '"/>' + (p ? '<path class="is-pmr" d="' + p + '"/>' : '');
    } else if (car.k !== 'caf') {
      [.14, .26, .74, .86].forEach(function (a) { inner += '<rect class="is-axle" x="' + (width * a - 2).toFixed(1) + '" y="7" width="4" height="32" rx="1"/>'; });
    }
    if (car.k === 'caf' || car.bar && !car.rooms) {
      var free = width - end;
      if (car.bar || car.l === 'Cafetería') inner += '<rect class="is-bar" x="' + (end + free * .3).toFixed(1) + '" y="6" width="' + (free * .4).toFixed(1) + '" height="9" rx="2"/>';
      for (var t = 0, n = end ? 3 : 5; t < n; t++) inner += '<circle class="is-table" cx="' + (end + free * (t + 1) / (n + 1)).toFixed(1) + '" cy="32" r="4"/>';
    }
    return '<svg class="ferro-home__coach is-' + car.k + '" viewBox="0 0 ' + width + ' ' + height + '" aria-hidden="true" focusable="false"><rect class="is-shell" x="1" y="1" width="' + (width - 2) + '" height="' + (height - 2) + '" rx="6"/>' + inner + '</svg>';
  }
  // Un coche de dos pisos se dibuja como dos plantas, primero la de arriba.
  function carFloors(car) { return car.decks ? car.decks.map(function (s) { return Object.assign({}, car, {s: s}); }) : [car]; }
  var planLevels = {ded: 'deducido', est: 'estimado'};
  function carInfo(car, lv) {
    if (!car.s) return car.t || 'Sin plazas de viajero';
    return car.s + (car.pmr ? ' + ' + car.pmr + ' PMR' : '') + ' plazas' + (car.f ? ' · filas ' + car.f.join('+') : '') + (car.decks ? ' · ' + car.decks[0] + ' arriba y ' + car.decks[1] + ' abajo' : '') + (car.x ? ' · ' + car.x : '') + (lv ? ' · ' + planLevels[lv] : '');
  }
  // Plano en planta de un coche para el panel del perfil: vestíbulos con puertas, ventanas por fila, asientos con respaldo y pasillo.
  // Las plazas y filas son las de seatPlans; puertas, ventanas, orientación de los asientos e interior de las suites son ilustrativos.
  function coachPlan(car, u) {
    var cab = u && u.cab, caf = car.k === 'caf', rooms = car.rooms || 0, f = car.f || [2, 2], cross = f[0] + f[1];
    var total = caf || rooms ? 0 : car.s + (car.pmr || 0), seatCols = Math.ceil(total / cross), cols = rooms ? 16 : caf ? 12 : Math.max(6, seatCols + (car.bar ? 7 : 0));
    var P = 22, S = 20, A = 22, wall = 5, vest = 40, nose = 58, pad = 8;
    var inner = f[0] * S + A + f[1] * S, y0 = 14, yi = y0 + wall, yb = yi + inner, y1 = yb + wall, H = y1 + 14;
    var left = vest + (cab === 1 ? nose : 0), right = vest + (cab === 2 ? nose : 0);
    var xs = 16 + left, xe = xs + pad * 2 + cols * P, x0 = 16, x1 = xe + right, W = x1 + 16;
    var n = function (v) { return Math.round(v * 10) / 10; }, out = [], r = 10;
    // Caja: extremos redondeados; el lado de la cabina, en punta.
    var d = 'M' + (cab === 1 ? n(x0 + nose * .7) : x0 + r) + ',' + y0 + 'H' + (cab === 2 ? n(x1 - nose * .7) : x1 - r) +
      (cab === 2 ? 'C' + n(x1 - nose * .2) + ',' + y0 + ' ' + x1 + ',' + n(y0 + (y1 - y0) * .3) + ' ' + x1 + ',' + n((y0 + y1) / 2) + 'C' + x1 + ',' + n(y1 - (y1 - y0) * .3) + ' ' + n(x1 - nose * .2) + ',' + y1 + ' ' + n(x1 - nose * .7) + ',' + y1
        : 'Q' + x1 + ',' + y0 + ' ' + x1 + ',' + (y0 + r) + 'V' + (y1 - r) + 'Q' + x1 + ',' + y1 + ' ' + (x1 - r) + ',' + y1) +
      'H' + (cab === 1 ? n(x0 + nose * .7) : x0 + r) +
      (cab === 1 ? 'C' + n(x0 + nose * .2) + ',' + y1 + ' ' + x0 + ',' + n(y1 - (y1 - y0) * .3) + ' ' + x0 + ',' + n((y0 + y1) / 2) + 'C' + x0 + ',' + n(y0 + (y1 - y0) * .3) + ' ' + n(x0 + nose * .2) + ',' + y0 + ' ' + n(x0 + nose * .7) + ',' + y0
        : 'Q' + x0 + ',' + y1 + ' ' + x0 + ',' + (y1 - r) + 'V' + (y0 + r) + 'Q' + x0 + ',' + y0 + ' ' + (x0 + r) + ',' + y0) + 'Z';
    // Fuelles de intercirculación en los extremos sin cabina.
    if (cab !== 1) out.push('<rect class="is-gang" x="2" y="' + n((y0 + y1) / 2 - 18) + '" width="16" height="36" rx="3"/>');
    if (cab !== 2) out.push('<rect class="is-gang" x="' + (x1 - 2) + '" y="' + n((y0 + y1) / 2 - 18) + '" width="16" height="36" rx="3"/>');
    out.push('<path class="is-shell" d="' + d + '"/>');
    out.push('<rect class="is-floor" x="' + xs + '" y="' + yi + '" width="' + (xe - xs) + '" height="' + inner + '"/>');
    // Pasillo central entre asientos o lateral junto a las suites.
    out.push('<rect class="is-aisle" x="' + xs + '" y="' + (rooms ? yb - A : yi + f[0] * S) + '" width="' + (xe - xs) + '" height="' + A + '"/>');
    // Vestíbulos: tabique con paso central y una puerta de acceso en cada costado.
    var my = (yi + yb) / 2;
    [[xs - vest, xs, xs], [xe, xe + vest, xe]].forEach(function (v) {
      var mid = (v[0] + v[1]) / 2;
      out.push('<rect class="is-vest" x="' + v[0] + '" y="' + yi + '" width="' + vest + '" height="' + inner + '"/>');
      out.push('<path class="is-part" d="M' + v[2] + ',' + yi + 'V' + n(my - 12) + 'M' + v[2] + ',' + n(my + 12) + 'V' + yb + '"/>');
      out.push('<rect class="is-door" x="' + n(mid - 12) + '" y="' + (y0 - 1) + '" width="24" height="' + (wall + 2) + '" rx="1"/><rect class="is-door" x="' + n(mid - 12) + '" y="' + (yb - 1) + '" width="24" height="' + (wall + 2) + '" rx="1"/>');
    });
    // Cabina de conducción: tabique y pupitre en el morro.
    if (cab) {
      var cp = cab === 1 ? xs - vest : xe + vest, desk = cab === 1 ? cp - 34 : cp + 12;
      out.push('<path class="is-part is-cab" d="M' + cp + ',' + yi + 'V' + yb + '"/><rect class="is-desk" x="' + desk + '" y="' + n(my - 20) + '" width="22" height="40" rx="6"/>');
    }
    // Ventanas: una por fila de asientos, en los dos costados.
    for (var c = 0, glass = ''; c < cols; c++) {
      var wx = xs + pad + c * P + 3;
      glass += 'M' + wx + ',' + (y0 + 1.5) + 'h16v2.4h-16zM' + wx + ',' + n(yb + 1.1) + 'h16v2.4h-16z';
    }
    out.push('<path class="is-glass" d="' + glass + '"/>');
    // Suites y compartimentos: tabiques, camas, baño y, si lo tienen, salón con sofá.
    for (var q = 0, rw = (xe - xs) / (rooms || 1), rh = inner - A; q < rooms; q++) {
      var rx = xs + q * rw, bw = Math.min(26, rw * .3), suite = car.bed === 'suite';
      out.push('<rect class="is-room" x="' + n(rx) + '" y="' + yi + '" width="' + n(rw) + '" height="' + rh + '"/><rect class="is-bath" x="' + n(rx + rw - bw) + '" y="' + yi + '" width="' + n(bw) + '" height="' + n(rh * .5) + '"/><circle class="is-table" cx="' + n(rx + rw - bw / 2) + '" cy="' + n(yi + rh * .25) + '" r="4"/>');
      // Cama doble, dos camas o dos literas superpuestas (la de arriba, desplazada).
      (car.bed === 'gemelas' ? [[4, 5, 15, rh * .62], [22, 5, 15, rh * .62]] : car.bed === 'literas' ? [[4, 5, 15, rh * .62], [9, 11, 15, rh * .62]] : [[4, 6, suite ? 54 : 40, suite ? 40 : rh * .62]]).forEach(function (z) {
        out.push('<rect class="is-bed" x="' + n(rx + z[0]) + '" y="' + n(yi + z[1]) + '" width="' + z[2] + '" height="' + n(z[3]) + '" rx="3"/><rect class="is-back" x="' + n(rx + z[0] + 2) + '" y="' + n(yi + z[1] + 2) + '" width="' + (z[2] - 4) + '" height="7" rx="2"/>');
      });
      if (suite) out.push('<path class="is-part" d="M' + n(rx + rw * .45) + ',' + yi + 'V' + n(yi + rh * .6) + '"/><rect class="is-bed" x="' + n(rx + rw * .52) + '" y="' + n(yi + 5) + '" width="44" height="16" rx="4"/><circle class="is-table" cx="' + n(rx + rw * .52 + 22) + '" cy="' + n(yi + 40) + '" r="7"/>');
    }
    // Cafetería y salones: mesas y, si la hay, barra; en un coche mixto, a continuación de los asientos.
    if (caf || car.bar) {
      var bx = xs + pad + seatCols * P + (total ? P / 2 : 0), bwide = xe - pad - bx, tables = total ? 3 : 4;
      if (car.bar || car.l === 'Cafetería') out.push('<rect class="is-bar" x="' + n(bx) + '" y="' + (yi + 2) + '" width="' + n(bwide * (total ? .7 : .45)) + '" height="16" rx="3"/>');
      if (total) out.push('<path class="is-part" d="M' + n(bx - P / 4) + ',' + yi + 'V' + n(my - 12) + 'M' + n(bx - P / 4) + ',' + n(my + 12) + 'V' + yb + '"/>');
      for (var t = 0; t < tables; t++) out.push('<circle class="is-table" cx="' + n(bx + bwide * (t + .5) / tables) + '" cy="' + n(yb - 16) + '" r="7"/>');
    }
    if (total) {
      // Asientos: la mitad mira hacia el centro del coche desde cada lado (como en la mayoría de trenes de Renfe).
      var seats = '', backs = '', pmr = '';
      for (var k = 0; k < total; k++) {
        var col = Math.floor(k / cross), row = k % cross, cx = xs + pad + col * P;
        var cy = yi + 1 + row * S + (row >= f[0] ? A : 0), fwd = col < seatCols / 2;
        if (k >= car.s) { pmr += '<g class="is-pmr"><rect x="' + (cx + 1) + '" y="' + cy + '" width="' + (P - 2) + '" height="' + (S - 2) + '" rx="3"/><circle cx="' + (cx + 11) + '" cy="' + (cy + 9) + '" r="4.2"/></g>'; continue; }
        seats += 'M' + (fwd ? cx + 7 : cx + 2) + ',' + (cy + 1) + 'h13v16h-13z';
        backs += 'M' + (fwd ? cx + 2 : cx + 15) + ',' + cy + 'h5v18h-5z';
      }
      out.push('<path class="is-seat" d="' + seats + '"/><path class="is-back" d="' + backs + '"/>' + pmr);
    }
    return '<svg class="ferro-home__cplan is-' + car.k + '" viewBox="0 0 ' + n(W) + ' ' + H + '" aria-hidden="true" focusable="false">' + out.join('') + '</svg>';
  }
  // Plano en planta de una serie: un coche por fila, con su clase y sus plazas (seatPlans).
  function seatPlanHTML(id) {
    var p = seatPlans[id];
    if (!p) return '';
    var cols = 14, total = 0;
    p.cars.forEach(function (c) {
      total += (c.s || 0) + (c.pmr || 0);
      if (c.f) carFloors(c).forEach(function (z) { cols = Math.max(cols, Math.ceil((z.s + (z.pmr || 0)) / (z.f[0] + z.f[1])) + (z.bar ? 6 : 0)); });
    });
    var suites = p.cars.some(function (c) { return c.rooms; }), pmr = p.cars.some(function (c) { return c.pmr; });
    var head = function (side) { return p.heads ? '<span class="is-head is-' + side + '"></span>' : ''; };
    var rows = p.cars.map(function (c) {
      return '<li><p><strong>Coche ' + esc(c.n) + ' · ' + esc(c.l) + '</strong> <span>' + esc(carInfo(c)) + '</span></p><div class="ferro-home__plan-coaches">' + carFloors(c).map(function (z) { return coachSVG(z, cols * 9 + 14); }).join('') + '</div></li>';
    }).join('');
    return '<details class="ferro-home__series-full ferro-home__seatplan"><summary>Plazas por coche · ' + total + (p.lv ? ' · reparto ' + planLevels[p.lv] : '') + '</summary>' +
      '<figure class="ferro-home__plan is-series"><figcaption>' + esc(p.year) + '</figcaption>' +
      '<div class="ferro-home__plan-strip" aria-hidden="true">' + head('first') + p.cars.map(function (c) { return '<span class="is-' + c.k + '">' + esc(c.n) + '</span>'; }).join('') + head('last') + '</div>' +
      '<ul class="ferro-home__plan-groups">' + rows + '</ul>' +
      '<p class="ferro-home__train-note">' + esc(p.note) + ' ' + esc(p.cert) + (suites ? ' Cada recuadro es una suite o un compartimento.' : ' Cada cuadro es una plaza física' + (pmr ? '; el de otro color, la PMR.' : '.')) + ' Es un esquema: no sitúa ' + (suites ? 'baños' : 'mesas, aseos') + ' ni puertas, y no es el plano del billete. Fuentes: ' +
      p.src.map(function (x) { return '<a href="' + esc(x[1]) + '" target="_blank" rel="noopener">' + esc(x[0]) + '</a>'; }).join(' · ') + '.</p></figure></details>';
  }
  // Perfil lateral: SVG a escala con los vehículos, una etiqueta por coche (arriba y abajo, alternas) y la cota total.
  // Cada vehículo es un botón: al pasar, enfocar o pulsar, el panel de debajo enseña su clase, plazas y plano.
  function profileHTML(id) {
    var pr = profiles[id], sp = seatPlans[id] || (pr && pr.loco ? {cars: []} : null);
    if (!pr || !sp) return '';
    var k = 7, x0 = 30, rail = 190, len = pr.u.reduce(function (t, u) { return t + u.len; }, 0), W = Math.round(x0 * 2 + len * k), x = x0;
    var top = rail - pr.height * k, ctop = rail - (pr.ch || pr.height) * k, floor = rail - 0.45 * k, nose = pr.nose * k;
    var num = function (v) { return v.toFixed(1); }, m = function (v) { return String(+v.toFixed(3)).replace('.', ','); };
    var wheel = function (c) { return '<circle class="is-wheel" cx="' + num(c) + '" cy="' + num(rail - 3) + '" r="3"/>'; };
    var bogie = function (c, base) { return wheel(c - base * k / 2) + wheel(c + base * k / 2); };
    // Caja: rectángulo redondeado o, en el lado de la cabina, morro que baja hasta la vía.
    var body = function (a, b, t, side) {
      if (!side) return 'M' + num(a + 1) + ',' + num(t + 3) + 'Q' + num(a + 1) + ',' + num(t) + ' ' + num(a + 4) + ',' + num(t) + 'H' + num(b - 4) + 'Q' + num(b - 1) + ',' + num(t) + ' ' + num(b - 1) + ',' + num(t + 3) + 'V' + num(floor) + 'H' + num(a + 1) + 'Z';
      var s = side === 1 ? 1 : -1, tip = side === 1 ? a : b, end = side === 1 ? b : a, P = function (dx) { return num(tip + s * dx); };
      return 'M' + P(0) + ',' + num(floor - 6) + 'C' + P(0) + ',' + num(floor - 15) + ' ' + P(nose * .55) + ',' + num(t + 1) + ' ' + P(nose + 8) + ',' + num(t) + 'H' + num(end - s * 2) + 'V' + num(floor) + 'H' + P(4) + 'Q' + P(0) + ',' + num(floor) + ' ' + P(0) + ',' + num(floor - 6) + 'Z';
    };
    // Automotor de un solo coche con cabina en los dos extremos.
    var twinBody = function (a, b, t) {
      var n2 = nose, Q = function (x, y) { return num(x) + ',' + num(y); };
      return 'M' + Q(a, floor - 6) + 'C' + Q(a, floor - 15) + ' ' + Q(a + n2 * .55, t + 1) + ' ' + Q(a + n2 + 8, t) + 'H' + num(b - n2 - 8) + 'C' + Q(b - n2 * .55, t + 1) + ' ' + Q(b, floor - 15) + ' ' + Q(b, floor - 6) + 'Q' + Q(b, floor) + ' ' + Q(b - 4, floor) + 'H' + num(a + 4) + 'Q' + Q(a, floor) + ' ' + Q(a, floor - 6) + 'Z';
    };
    var cabGlass = function (a, b, t, side) {
      var s = side === 1 ? 1 : -1, tip = side === 1 ? a : b, P = function (dx) { return num(tip + s * dx); };
      return '<path class="is-glass" d="M' + P(nose * .42) + ',' + num(t + 9) + 'L' + P(nose * .78) + ',' + num(t + 3.2) + 'H' + P(nose * 1.02) + 'V' + num(t + 9) + 'Z"/>';
    };
    var parts = [], mini = [], labels = [], details = [], up = true, last = pr.u.length - 1;
    pr.u.forEach(function (u, i) {
      var w = u.len * k, a = x, b = x + w, car = u.c != null ? sp.cars[u.c] : null, cls = car ? car.k : 'head', d, win = '', name, info;
      var side = u.h || u.cab || 0, t = u.h || u.f || u.l ? top : u.low ? ctop : u.cab ? top : ctop, prev = pr.u[i - 1], next = pr.u[i + 1];
      if (u.f) cls = 'van';
      d = body(a, b, t, side);
      if (pr.twin && u.cab) d = twinBody(a, b, t);
      if (u.l) {
        // Locomotora: caja de cabinas planas en los dos extremos, ventanas de cabina, rejillas en el centro y un bogie en cada posición.
        var ch = 1.1 * k, Q = function (xx, yy) { return num(xx) + ',' + num(yy); };
        d = 'M' + Q(a, floor) + 'V' + num(t + 9) + 'L' + Q(a + ch, t) + 'H' + num(b - ch) + 'L' + Q(b, t + 9) + 'V' + num(floor) + 'Z';
        win = '<rect class="is-glass" x="' + num(a + 1.2 * k) + '" y="' + num(t + 4) + '" width="' + num(1.6 * k) + '" height="6" rx="1"/><rect class="is-glass" x="' + num(b - 2.8 * k) + '" y="' + num(t + 4) + '" width="' + num(1.6 * k) + '" height="6" rx="1"/>';
        win += '<rect class="is-door" x="' + num(a + 3.3 * k) + '" y="' + num(t + 4) + '" width="' + num(0.8 * k) + '" height="' + num(floor - t - 6) + '" rx="1"/><rect class="is-door" x="' + num(b - 4.1 * k) + '" y="' + num(t + 4) + '" width="' + num(0.8 * k) + '" height="' + num(floor - t - 6) + '" rx="1"/>';
        var gl = (b - a) - 9.6 * k, gn = Math.max(3, Math.round(gl / (2.2 * k)));
        for (var gi = 0; gi < gn; gi++) win += '<rect class="is-door" x="' + num(a + 4.8 * k + gi * gl / gn) + '" y="' + num(t + 5) + '" width="' + num(gl / gn - 0.4 * k) + '" height="7" rx="1"/>';
        u.axles.forEach(function (c) { win += bogie(a + c * k, 2.6); });
        cls = 'head'; name = 'Locomotora'; info = pr.loco;
      } else if (u.h) {
        win = cabGlass(a, b, t, side);
        var far = side === 1 ? b : a, s = side === 1 ? -1 : 1;
        win += bogie(far + s * 4.2 * k, 2.6) + bogie(far + s * (u.len - pr.nose - 1.5) * k, 2.6);
        name = 'Cabeza motriz ' + u.h; info = pr.head;
      } else if (u.f) {
        // Furgón generador: caja ciega con rejillas, bogie en el lado de la cabeza y eje compartido con el coche siguiente.
        for (var g0 = 0; g0 < 3; g0++) win += '<rect class="is-door" x="' + num(a + (2.2 + g0 * 3.2) * k) + '" y="' + num(t + 6) + '" width="' + num(2.4 * k) + '" height="6" rx="1"/>';
        win += prev && prev.h ? bogie(a + 2.6 * k, 2.6) + wheel(b) : bogie(b - 2.6 * k, 2.6);
        name = 'Furgón generador ' + u.f; info = pr.van;
      } else {
        // Ventanas corridas (en la cafetería, una franja más ancha) y una puerta por coche, alterna.
        var from = a + (u.cab === 1 ? nose * 1.2 : 1.2 * k), to = b - (u.cab === 2 ? nose * 1.2 : 1.2 * k), door = u.cab === 1 ? b - 3.2 * k : u.cab === 2 ? a + 2.2 * k : i % 2 ? a + 2.2 * k : b - 3.2 * k;
        if (!u.cab && i % 2) from += 2.8 * k; else if (!u.cab) to -= 2.8 * k; else if (u.cab === 1) to -= 2.8 * k; else from += 2.8 * k;
        win = u.cab ? cabGlass(a, b, t, side) : '';
        win += '<rect class="is-glass" x="' + num(from) + '" y="' + num(t + (car.k === 'caf' ? 6 : 7)) + '" width="' + num(to - from) + '" height="6" rx="1"/>';
        if (u.deck) win += '<rect class="is-glass" x="' + num(from) + '" y="' + num((t + floor) / 2 + 2) + '" width="' + num(to - from) + '" height="5" rx="1"/>';
        win += '<rect class="is-door" x="' + num(door) + '" y="' + num(t + 5) + '" width="' + num(1.0 * k) + '" height="' + num(floor - t - 7) + '" rx="1"/>';
        if (pr.run === 'talgo') {
          if (next && !next.h) win += wheel(b);
          if (prev && prev.h) win += wheel(a + 1.2 * k);
          if (next && next.h) win += wheel(b - 1.2 * k);
        } else if (pr.run === 'jacobs') {
          if (next && !next.h) win += bogie(b, 3);
          if (prev && prev.h) win += bogie(a + 2.6 * k, 3);
          if (next && next.h) win += bogie(b - 2.6 * k, 3);
          if (u.cab === 1) win += bogie(a + (pr.endBogie || pr.nose + 1.5) * k, 2.5);
          if (u.cab === 2) win += bogie(b - (pr.endBogie || pr.nose + 1.5) * k, 2.5);
        } else {
          win += bogie(a + (u.cab === 1 ? pr.nose + 1.5 : 3.7) * k, 2.5) + bogie(b - (u.cab === 2 ? pr.nose + 1.5 : 3.7) * k, 2.5);
        }
        name = 'Coche ' + car.n + ' · ' + car.l + (u.cab ? ' · con cabina' : '');
        info = carInfo(car, sp.lv);
      }
      var mid = (a + b) / 2, ly = up ? 34 : 244, lt = up ? t - 4 : rail + 6;
      var shape = '<path class="is-body" d="' + d + '"/>' + win;
      parts.push('<g class="ferro-home__prof-unit is-' + cls + '" data-prof-unit="' + i + '" tabindex="0" role="button" aria-label="' + esc(name + '. ' + info + '. ' + (pr.schematic ? 'Longitud no publicada' : 'Longitud ' + m(u.len) + ' m') + '') + '"><rect class="is-hit" x="' + num(a) + '" y="' + num(top - 2) + '" width="' + num(w) + '" height="' + num(rail - top + 2) + '"/>' + shape + '</g>');
      mini.push('<g class="ferro-home__prof-unit is-' + cls + '">' + shape + '</g>');
      labels.push('<g class="ferro-home__prof-label" data-prof-label="' + i + '"><path d="M' + num(mid) + ',' + num(up ? ly + 16 : lt) + 'V' + num(up ? lt : ly - 26) + '"/><circle cx="' + num(mid) + '" cy="' + num(lt) + '" r="2.5"/>' +
        '<text x="' + num(mid) + '" y="' + num(up ? ly : ly - 12) + '">' + esc(u.h ? 'Cabeza motriz' : u.l ? 'Locomotora' : u.f ? 'Furgón' : 'Coche ' + car.n) + '</text><text class="is-sub" x="' + num(mid) + '" y="' + num(up ? ly + 11 : ly) + '">' + esc(u.h || u.l ? 'Sin plazas' : u.f ? 'Generador diésel' : !car.s ? car.l : car.l.replace(' · accesible', ' · PMR').replace(/ \(antes [^)]*\)/, '') + ' · ' + car.s) + '</text></g>');
      var drawn = car && (car.f || car.rooms || car.k === 'caf');
      var g = drawn ? carFloors(car).map(function (z, j) { return (car.decks ? '<p class="ferro-home__routes-src">' + (j ? 'Piso de abajo' : 'Piso de arriba') + '</p>' : '') + '<div class="ferro-home__cplan-wrap">' + coachPlan(z, u) + '</div>'; }).join('') : '';
      details.push('<div class="ferro-home__prof-detail" data-prof-detail="' + i + '" hidden><p><strong>' + esc(name) + '</strong> <span>' + esc(info) + '</span></p>' + g +
        '<p class="ferro-home__routes-src">' + (pr.schematic ? 'Longitud no publicada: dibujo esquemático, sin escala' : 'Longitud: ' + esc(m(u.len)) + ' m (certeza en la nota)') + (!g ? '' : car.rooms ? '. Plano en planta: el número de suites o compartimentos es el de la ficha; su interior es ilustrativo' : !car.s ? '. Plano en planta ilustrativo' : '. Plano en planta: plazas ' + (sp.lv === 'est' ? 'estimadas a partir del total del tren' : sp.lv === 'ded' ? 'deducidas de cifras publicadas' : 'y filas de las fuentes') + '; puertas, ventanas y hacia dónde miran los asientos son ilustrativos') + '</p></div>');
      x = b; up = !up;
    });
    var dim = 272, xe = x;
    // Un tren corto no se amplía hasta llenar el diálogo: como mucho, 1,4 veces su tamaño natural.
    var svg = '<svg class="ferro-home__prof-svg' + (W * 1.4 < 896 ? ' is-short" width="' + Math.round(W * 1.4) + '"' : '"') + ' viewBox="0 0 ' + W + ' 290" role="group" aria-label="' + esc('Perfil lateral de la composición, ' + pr.u.length + (pr.u.length === 1 ? ' vehículo' : ' vehículos') + (pr.schematic ? ', sin escala' : ' y ' + m(pr.total) + ' m')) + '">' +
      '<path class="ferro-home__prof-rail" d="M' + (x0 - 10) + ',' + rail + 'H' + (W - x0 + 10) + '"/>' + parts.join('') + labels.join('') +
      '<g class="ferro-home__prof-dim"><path d="M' + x0 + ',' + (dim - 5) + 'v10M' + num(xe) + ',' + (dim - 5) + 'v10M' + x0 + ',' + dim + 'H' + num((x0 + xe) / 2 - 34) + 'M' + num((x0 + xe) / 2 + 34) + ',' + dim + 'H' + num(xe) + '"/><text x="' + num((x0 + xe) / 2) + '" y="' + (dim + 4) + '">' + esc(pr.schematic ? 'Sin escala' : m(pr.total) + ' m') + '</text></g></svg>';
    var railPath = '<path class="ferro-home__prof-rail" d="M' + (x0 - 10) + ',' + rail + 'H' + (W - x0 + 10) + '"/>';
    var thumb = '<svg class="ferro-home__prof-mini" viewBox="0 ' + num(top - 6) + ' ' + W + ' ' + num(rail - top + 10) + '" aria-hidden="true" focusable="false">' + railPath + mini.join('') + '</svg>';
    var title = 'Perfil de la composición · ' + pr.u.length + (pr.u.length === 1 ? ' vehículo' : ' vehículos') + (pr.schematic ? ' · sin escala' : ' · ' + m(pr.total) + ' m');
    return '<div class="ferro-home__profile"><h6>Perfil de la composición</h6>' +
      '<button type="button" class="ferro-home__prof-open" data-prof-open aria-haspopup="dialog">' + thumb + '<span>Ver el perfil · ' + (pr.u.length === 1 ? '1 vehículo' : pr.u.length + ' vehículos, coche a coche') + '</span></button>' +
      '<dialog class="ferro-home__prof-dialog" aria-label="' + esc(title) + '"><div class="ferro-home__prof-head"><h5>' + esc(title) + '</h5><button type="button" class="ferro-home__prof-close" data-prof-close>Cerrar</button></div>' +
      '<figure class="ferro-home__prof"><div class="ferro-home__prof-scroll" tabindex="0" role="region" aria-label="Perfil lateral, desplazable">' + svg + '</div>' +
      '<div class="ferro-home__prof-panel" aria-live="polite"><p class="ferro-home__prof-hint" data-prof-hint>Pasa por un coche o tócalo para ver su clase, sus plazas y su plano. Con el teclado, las flechas recorren el tren.</p>' + details.join('') + '</div>' +
      '<figcaption class="ferro-home__train-note">' + esc(pr.note) + ' Fuentes: ' + pr.src.map(function (x) { return '<a href="' + esc(x[1]) + '" target="_blank" rel="noopener">' + esc(x[0]) + '</a>'; }).join(' · ') + '.</figcaption></figure></dialog></div>';
  }
  function seriesSummary(keys) { return keys.length + (keys.length === 1 ? ' serie' : ' series'); }
  function seriesHTML(train) {
    var keys = seriesByService[train.id];
    if (!keys) return '';
    return '<section class="ferro-home__series" aria-label="Series de ' + esc(train.name) + '"><h4>Series de la flota · ' + esc(seriesSummary(keys)) + '</h4>' +
      '<ul class="ferro-home__series-list">' + keys.map(function (k) { return seriesCardHTML(k, train.id); }).join('') + '</ul></section>';
  }
  // Qué incluye cada tipo de plaza (alta velocidad): tabla con una columna por billete o clase.
  function faresHTML(f) {
    if (!f) return '';
    return '<div class="ferro-home__fares-wrap" tabindex="0" role="region" aria-label="Qué incluye cada tipo de plaza"><table class="ferro-home__fares"><caption>Qué incluye cada tipo de plaza</caption><thead><tr><th scope="col">Servicio</th>' + f.cols.map(function (c) { return '<th scope="col">' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      f.rows.map(function (r) { return '<tr><th scope="row">' + esc(r[0]) + '</th>' + r.slice(1).map(function (v) { var no = /^No$/.test(v), yes = /^Incluid[ao]|^Ilimitados|^Hasta 100/.test(v); return '<td' + (no ? ' class="is-no"' : yes ? ' class="is-yes"' : '') + '>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
      (!f.note ? '' : '<p class="ferro-home__train-note">' + esc(f.note) + ' Fuentes: ' + f.sources.map(function (x) { return '<a href="' + esc(x[1]) + '" target="_blank" rel="noopener">' + esc(x[0]) + '</a>'; }).join(' · ') + '.</p>');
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
        (m.profile ? profileHTML(m.profile) + seatPlanHTML(m.profile) : '') +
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
      '<div class="ferro-home__trains">' + trains.map(function (train) { return trainHTML(train, options || {}); }).join('') + '</div></section>';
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
      '<a class="ferro-home__button ferro-home__button--primary" href="' + esc(opts.viewerUrl) + '">Explorar el visor</a>' +
      '<a class="ferro-home__button" href="' + esc(opts.cabinaUrl) + '">Abrir cabina</a>' +
      '<a class="ferro-home__button" href="' + esc(opts.routesUrl) + '">Tabla de rutas</a>' +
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
        if (alive) stations = global.FerroStations.mount(stationSlot, global.FerroStationsData, {viewerUrl:opts.viewerUrl, logosUrl:(opts.stationsDataUrl || 'estaciones/catalogo.js').replace(/[^/]*$/, 'redes/'), routesData:opts.routesDataUrl ? routesData : null});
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
    // Las ocho fichas miden lo mismo cerradas; al abrir una, solo crece esa.
    var trainsGrid = container.querySelector('.ferro-home__trains'), sizeWatch = null;
    function equalize() {
      var max = 0;
      trainsGrid.style.removeProperty('--train-min');
      Array.prototype.forEach.call(trainsGrid.children, function (card) {
        var body = card.querySelector('.ferro-home__train-details[open] > .ferro-home__train-detail-body');
        max = Math.max(max, card.offsetHeight - (body ? body.offsetHeight : 0));
      });
      if (max) trainsGrid.style.setProperty('--train-min', max + 'px');
    }
    if (trainsGrid) {
      var trainsWidth = 0;
      equalize();
      if (global.ResizeObserver) {
        sizeWatch = new ResizeObserver(function () { if (trainsGrid.offsetWidth !== trainsWidth) { trainsWidth = trainsGrid.offsetWidth; equalize(); } });
        sizeWatch.observe(trainsGrid);
      }
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (alive) equalize(); });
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
    // Perfil de la composición: el vehículo señalado (ratón, foco o toque) enseña su ficha en el panel.
    function showUnit(unit) {
      var fig = unit.closest('.ferro-home__prof'), i = unit.getAttribute('data-prof-unit');
      fig.querySelectorAll('[data-prof-unit]').forEach(function (u) { u.classList.toggle('is-on', u === unit); });
      fig.querySelectorAll('[data-prof-label]').forEach(function (l) { l.classList.toggle('is-on', l.getAttribute('data-prof-label') === i); });
      fig.querySelectorAll('[data-prof-detail]').forEach(function (d) { d.hidden = d.getAttribute('data-prof-detail') !== i; });
      var hint = fig.querySelector('[data-prof-hint]'); if (hint) hint.hidden = true;
    }
    ['mouseover', 'focusin', 'click'].forEach(function (type) {
      container.addEventListener(type, function (event) {
        var unit = event.target.closest && event.target.closest('[data-prof-unit]');
        if (unit) showUnit(unit);
      });
    });
    container.addEventListener('click', function (event) {
      var open = event.target.closest && event.target.closest('[data-prof-open]'), close = event.target.closest && event.target.closest('[data-prof-close]');
      if (open) open.parentNode.querySelector('dialog').showModal();
      else if (close) close.closest('dialog').close();
      else if (event.target.matches && event.target.matches('.ferro-home__prof-dialog')) event.target.close();
    });
    container.addEventListener('keydown', function (event) {
      var unit = event.target.closest && event.target.closest('[data-prof-unit]');
      if (!unit) return;
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); showUnit(unit); }
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        var next = event.key === 'ArrowRight' ? unit.nextElementSibling : unit.previousElementSibling;
        if (next && next.hasAttribute('data-prof-unit')) { event.preventDefault(); next.focus(); }
      }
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
      if (sizeWatch) sizeWatch.disconnect();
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
