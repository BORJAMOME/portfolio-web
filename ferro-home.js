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
  function compareRow(label, now, nowLabel, before, beforeLabel, fmtValue) {
    var ok = validValue(now) && validValue(before);
    return '<tr><th scope="row">' + esc(label) + '<small>' + esc(nowLabel) + '</small></th><td>' + (validValue(now) ? esc(fmtValue(now)) : '—') + '</td><td>' + (validValue(before) ? esc(fmtValue(before)) : '—') + '<small>' + esc(beforeLabel) + '</small></td>' +
      '<td>' + (ok ? esc(signed.format(now - before)) : '—') + '</td><td>' + (ok ? esc(signed.format(pctChange(now, before))) + ' %' : '—') + '</td></tr>';
  }
  function splashTable(head, rows) { return '<table class="ferro-home__splash-table"><thead><tr>' + head.map(function (h, i) { return '<th scope="col"' + (i ? '' : ' class="is-label"') + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>'; }
  // Ficha ampliada de «Viajeros»: periodos equivalentes y completos. Solo hay serie mensual del INE.
  function passengersSplash(detail) {
    var months = detail.months.filter(function (r) { return r.slice(1).every(validValue); });
    if (months.length < 25) return '';
    var total = new Map(months.map(function (r) { return [r[0], r.slice(1).reduce(function (a, v) { return a + v; }, 0) / 1000]; }));
    var last = months[months.length - 1][0], sum12 = function (end) { var t = 0; for (var i = 0; i < 12; i++) { var v = total.get(addMonths(end, -i)); if (!validValue(v)) return null; t += v; } return t; };
    var m = function (v) { return decimal.format(v) + ' M'; };
    var rows = [compareRow('Anual', sum12(last), monthLabel(addMonths(last, -11)) + '–' + monthLabel(last), sum12(addMonths(last, -12)), '12 meses anteriores', m),
      compareRow('Mensual', total.get(last), monthLabel(last), total.get(addMonths(last, -1)), monthLabel(addMonths(last, -1)), m),
      compareRow('Mismo mes', total.get(last), monthLabel(last), total.get(addMonths(last, -12)), monthLabel(addMonths(last, -12)), m)];
    var share = detail.series.map(function (name, i) { var v = 0; for (var k = 0; k < 12; k++) v += months[months.length - 1 - k][i + 1]; return [name, v / 1000]; }), all = share.reduce(function (a, r) { return a + r[1]; }, 0);
    return '<p class="ferro-home__category">Comparación de periodos · millones de viajes</p>' +
      splashTable(['Periodo', 'Viajeros', 'Anterior', 'Var.', 'Var. %'], rows) +
      '<p class="ferro-home__splash-note">Semanal y diario: el INE no los publica; su serie es mensual. No se estiman.</p>' +
      '<p class="ferro-home__category">Por tipo de servicio · últimos 12 meses</p><ul class="ferro-home__splash-list">' + share.map(function (r) { return '<li><span>' + esc(r[0]) + '</span><strong>' + decimal.format(r[1]) + ' M · ' + decimal.format(r[1] / all * 100) + ' %</strong></li>'; }).join('') + '</ul>';
  }
  // Ficha ampliada de la cuota: trimestres equivalentes de la CNMC y, aparte, cada corredor. No mezcla denominadores.
  function shareSplash(detail, pax) {
    var q = detail.quarters.filter(function (r) { return validValue(r[2]); });
    if (q.length < 5) return '';
    var at = function (i) { return q[q.length - 1 - i]; }, p = function (v) { return decimal.format(v) + ' %'; };
    var yearAgo = q.find(function (r) { return r[0] === (Number(at(0)[0].slice(0, 4)) - 1) + at(0)[0].slice(4); });
    var rows = [compareRow('Trimestral', at(0)[2], at(0)[0], at(1)[2], at(1)[0], p), compareRow('Interanual', at(0)[2], at(0)[0], yearAgo && yearAgo[2], yearAgo ? yearAgo[0] : 'sin dato', p),
      compareRow('Viajeros AV', at(0)[1], at(0)[0], yearAgo && yearAgo[1], yearAgo ? yearAgo[0] : 'sin dato', function (v) { return decimal.format(v) + ' M'; })];
    return '<p class="ferro-home__category">Cuota de Renfe · variación en puntos</p>' + splashTable(['Periodo', 'Actual', 'Anterior', 'Var.', 'Var. %'], rows) +
      '<p class="ferro-home__category">Por corredor · últimos 4 trimestres</p>' + splashTable(['Corredor', 'Viaj. (M)', 'Renfe', 'iryo', 'OUIGO'], detail.corridors.map(function (c) { return '<tr><th scope="row">' + esc(c[0]) + '</th><td>' + decimal.format(c[1]) + '</td>' + c.slice(2).map(function (v) { return '<td>' + (validValue(v) ? decimal.format(v) + ' %' : '—') + '</td>'; }).join('') + '</tr>'; })) +
      trainContext(pax) +
      '<p class="ferro-home__splash-note">Cuota relativa: sobre los viajeros de alta velocidad de estos corredores (CNMC), no sobre todo el tren. El contexto del INE usa otra fuente y otra cobertura: se lee al lado, no se multiplica por la cuota.</p>';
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
        '<tr><th scope="row">Total</th><td>' + m(total) + '</td><td>100 %</td><td>—</td></tr>']) +
      '<p class="ferro-home__splash-note">iryo y OUIGO compiten en alta velocidad: ' + pct(av, total) + ' de los viajes en tren, pero ' + pct(av, av + ld) + ' de los de larga distancia. Por eso la cuota de Renfe se mide sobre ese segmento y no sobre el total.</p>';
  }
  // Tarjeta compacta: etiqueta y cifra con su unidad en una línea. El contexto (categoría,
  // periodo, alcance) va en la ficha de la «i», que se abre al pasar el ratón o con el foco.
  function metricHTML(metric, all) {
    var formatted = formatMetric(metric), tipId = 'ferro-metric-info-' + String(metric.id).replace(/[^\w-]/g, '');
    var percent = /^%(?:\s|$)/.test(formatted.unit), unit = percent ? formatted.unit.slice(1).trim() : formatted.unit;
    var info = [metric.category, metric.referenceShort || metric.reference, metric.contextShort, metric.scopeShort || metric.universe].filter(Boolean);
    var splash = metric.detail ? (metric.id === 'viajeros' ? passengersSplash(metric.detail) : metric.id === 'cuota' ? shareSplash(metric.detail, ((all || []).find(function (x) { return x.id === 'viajeros'; }) || {}).detail) : '') : '';
    var jump = metric.id === 'od' ? '<p><a class="ferro-home__splash-link" href="#fa-oferta" data-home-jump="fa-oferta">Explorar la matriz origen–destino ↓</a></p>' : metric.id === 'viajeros' ? '<p><a class="ferro-home__splash-link" href="#fa-title-viajeros" data-home-jump="fa-title-viajeros">Abrir el análisis de viajeros ↓</a></p>' : '';
    return '<article class="ferro-home__metric" data-metric="' + esc(metric.id) + '">' +
      '<h3 class="ferro-home__label">' + esc(metric.label) + '</h3>' +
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
      technical: [['Velocidad comercial de referencia', '300 km/h (Nertus)'], ['Longitud', '200 m'], ['Ancho de vía', '1.435 mm · fijo'], ['Alimentación y potencia', '25 kV CA · 8.800 kW'], ['Accesibilidad', '2 plazas para silla de ruedas y aseo adaptado']],
      insight: '2,02 plazas por metro',
      analysis: '404 plazas ÷ 200 m. Esta densidad permite comparar el espacio destinado a viajeros entre configuraciones de tren.',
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
      technical: [['Longitud', '202 m'], ['Ancho de vía', '1.435 mm fijo o 1.435/1.668 mm variable, según versión'], ['Tracción', 'Eléctrica · dos cabezas motrices'], ['Accesibilidad', 'Coche accesible con 2 plazas y aseo PMR']],
      insight: 'Un 14,6 % más de plazas',
      analysis: '(581 − 507) ÷ 507 × 100. Comparación con el S-106 AVE de 507 plazas; mide capacidad, no ocupación ni rentabilidad.',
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
      technical: [['Velocidad máxima técnica', '270 km/h; comercial: 250 km/h'], ['Ancho de vía', '1.435 mm · fijo'], ['Alimentación y potencia', '25 kV CA · 4.000 kW'], ['Tracción', 'Distribuida · 8 motores']],
      insight: '474 plazas en doble composición',
      analysis: '237 × 2 unidades. Para estimar la oferta, el número de trenes debe combinarse con su composición y capacidad.',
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
      insight: 'El ancho también explica la oferta',
      analysis: 'Analiza el tiempo de viaje por tramo: velocidad autorizada, paradas y paso por cambiadores. La velocidad máxima del tren no es su velocidad media.',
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
      insight: 'La capacidad depende de la composición',
      analysis: 'Distingue los asientos, las plazas PMR y los asientos plegables al preparar una tabla de capacidad. Conserva la configuración y la fuente de cada cifra.',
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
      insight: 'El 72,2 % de la capacidad es de pie',
      analysis: '720 ÷ 997 × 100. La capacidad total de Cercanías y los asientos de larga distancia son magnitudes diferentes; deben analizarse por separado.',
      sources: [['Renfe · Civia S-465', 'https://www.renfe.com/es/es/cercanias/cercanias-madrid/rodajes/unidad-465'], ['Rodalies · datos Civia', 'https://rodalies.gencat.cat/es/sobre-rodalies/tipus_de_trens/servei_rodalia_barcelona/civia/']]
    }
  ];
  function trainHTML(train, options) {
    var assetBase = options.trainAssetsUrl || 'img/manuales/trenes-renfe';
    var logoExtension = train.id === 'avant' ? 'png' : 'svg';
    var metrics = [[train.coaches, train.coachUnit], [train.seats, train.seatUnit], [train.speed, train.speedUnit]];
    return '<article class="ferro-home__train" aria-labelledby="train-' + train.id + '">' +
      '<div class="ferro-home__train-image" data-train-art="' + train.id + '"><img src="' + esc(assetBase + '/' + train.id + '-transparent.png') + '" alt="Nueva librea de ' + esc(train.name) + ', a partir de la imagen de Renfe" loading="lazy" decoding="async"></div>' +
      '<div class="ferro-home__train-body"><div class="ferro-home__train-heading"><div class="ferro-home__train-heading-copy"><p class="ferro-home__category">' + esc(train.family) + '</p>' +
      '<h3 id="train-' + train.id + '">' + esc(train.name) + '</h3></div>' +
      '<img class="ferro-home__train-logo' + (logoExtension === 'png' ? ' ferro-home__train-logo--raster' : '') + '" data-train-logo="' + train.id + '" src="' + esc(assetBase + '/logo-' + train.id + '.' + logoExtension) + '" alt="" aria-hidden="true" loading="lazy" decoding="async"></div>' +
      '<p class="ferro-home__train-model">Serie de referencia · ' + esc(train.model) + '</p>' +
      '<p class="ferro-home__train-description">' + esc(train.description) + '</p>' +
      '<dl class="ferro-home__train-metrics">' + metrics.map(function (metric) { return '<div><dt>' + esc(metric[1]) + '</dt><dd>' + esc(metric[0]) + '</dd></div>'; }).join('') + '</dl>' +
      '<dl class="ferro-home__train-offer" data-fleet="' + train.id + '"><div><dt>rutas en la semana tipo</dt><dd>—</dd></div><div><dt>trenes en un laborable</dt><dd>—</dd></div>' + (train.id === 'cercanias' ? '<div><dt>líneas · núcleos</dt><dd>—</dd></div>' : '') + '</dl>' +
      (train.about ? '<dl class="ferro-home__train-about"><div><dt>Incluye</dt><dd>' + esc(train.about.includes) + '</dd></div><div><dt>Qué la distingue</dt><dd>' + esc(train.about.differs) + '</dd></div><div><dt>Ámbito</dt><dd>' + esc(train.about.scope) + '</dd></div></dl>' : '') +
      '<details class="ferro-home__train-details"><summary>Plazas y ficha técnica<span aria-hidden="true">+</span></summary>' +
      '<div class="ferro-home__train-detail-body"><h4>Composición</h4><p>' + esc(train.composition) + '</p>' +
      '<h4>Clases y tipos de plaza</h4><p>' + esc(train.classes) + '</p>' +
      '<table class="ferro-home__seats"><caption>Distribución de plazas · configuración de referencia</caption><thead><tr><th scope="col">Coche o tipo de plaza</th><th scope="col">Plazas</th></tr></thead><tbody>' +
      train.seatRows.map(function (row) { return '<tr><th scope="row">' + esc(row[0]) + '</th><td>' + esc(row[1]) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<p class="ferro-home__train-note">' + esc(train.seatNote) + '</p>' +
      '<dl class="ferro-home__train-specs">' + train.technical.map(function (row) { return '<div><dt>' + esc(row[0]) + '</dt><dd>' + esc(row[1]) + '</dd></div>'; }).join('') + '</dl>' +
      '</div></details>' +
      '<div class="ferro-home__train-insight"><p class="ferro-home__category">Mirada de analista</p><p class="ferro-home__train-finding">' + esc(train.insight) + '</p><p>' + esc(train.analysis) + '</p></div></div></article>';
  }
  function renderTrains(options) {
    return '<section class="ferro-home__fleet" aria-labelledby="ferro-fleet-title"><div class="ferro-home__section-head">' +
      '<h2 class="ferro-home__tag" id="ferro-fleet-title">Fichas técnicas · Renfe</h2>' +
      '<p>Coches, plazas y prestaciones para entender qué hay detrás de cada servicio.</p></div>' +
      '<div class="ferro-home__fleet-context"><p>AVE, Avlo, Avant, Intercity, Regional y Cercanías son <strong>categorías comerciales</strong> de Renfe que pueden utilizar distintas series. Cada ficha toma una configuración de referencia; coches, plazas y velocidad corresponden a esa serie, no a toda la marca. Rutas y trenes sí cuentan toda la categoría.</p>' +
      '<p class="ferro-home__fleet-note">Velocidad: la de diseño o técnica del tren; la comercial es la autorizada en servicio y la media (distancia ÷ tiempo de viaje) es menor. Las categorías estadísticas del INE (alta velocidad, resto de larga distancia, media distancia, cercanías) no son estas categorías comerciales y no se pueden emparejar una a una. Ruta: relación origen–final de un producto en la tabla de rutas. Categorías según la nueva organización de servicios de Renfe (<a href="https://trenes.renfe.com/" target="_blank" rel="noopener">trenes.renfe.com</a>, consultada el 10 de diciembre de 2026); rutas y trenes, de los horarios GTFS de Renfe.</p>' +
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
      '<a class="ferro-home__button ferro-home__button--primary" href="' + esc(opts.viewerUrl) + '" target="_blank" rel="noopener" aria-label="Explorar el visor (otra pestaña)">Explorar el visor</a>' +
      '<a class="ferro-home__button" href="' + esc(opts.cabinaUrl) + '" target="_blank" rel="noopener" aria-label="Abrir Cabina (otra pestaña)">Abrir cabina</a>' +
      '<a class="ferro-home__button" href="' + esc(opts.routesUrl) + '" target="_blank" rel="noopener" aria-label="Tabla de rutas (otra pestaña)">Tabla de rutas</a>' +
      '</div></div>' +
      // Hueco del teleindicador (teleindicador/panel.js): columna derecha del hook, solo en el área privada.
      (withBoard ? '<div class="ferro-home__board" data-home-board></div>' : '') + '</section>' +
      '<section class="ferro-home__metrics" aria-labelledby="ferro-metrics-title"><div class="ferro-home__section-head"><h2 class="ferro-home__tag" id="ferro-metrics-title">Indicadores</h2></div>' +
      '<div data-home-metrics aria-busy="true">' + statusHTML('Cargando indicadores…', false) + '</div></section>' + renderTrains(opts) +
      '<section class="ferro-home__stations" aria-labelledby="ferro-stations-title"><div class="ferro-home__section-head"><h2 class="ferro-home__tag" id="ferro-stations-title">Estaciones de España</h2><p>Busca un lugar, descubre su ficha y explora todos sus destinos directos.</p></div><div data-home-stations aria-busy="true">' + statusHTML('Preparando el catálogo de estaciones…', false) + '</div></section>' +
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
    function loadAnalysis() {
      if (!alive || analysis || analysisLoading) return;
      analysisLoading = true;
      if (analysisObserver) analysisObserver.disconnect();
      analysisSlot.setAttribute('aria-busy', 'true');
      analysisSlot.innerHTML = statusHTML('Cargando estadísticas y tablas…', false);
      Promise.all([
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
    slot.addEventListener('focusout', reopen);
    slot.addEventListener('mouseout', reopen);
    function present(summary) {
      if (!alive) return;
      slot.innerHTML = renderMetrics(summary, opts);
      slot.setAttribute('aria-busy', 'false');
      fillFleet(container, summary.fleet);
    }
    // Enlaces de las fichas a otras secciones: desplazan sin tocar la ruta del hash (#/…) del área privada.
    container.addEventListener('click', function (event) {
      var a = event.target.closest && event.target.closest('[data-home-jump]');
      if (!a) return;
      event.preventDefault();
      var target = container.querySelector('#' + a.dataset.homeJump);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
