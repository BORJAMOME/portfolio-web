/* Inicio ferroviario compartido. Fuente canónica: este archivo; sincronizar con
   tools/sync-inicio.mjs. No contiene datos del libro ni calcula indicadores. */
(function (global) {
  'use strict';

  var number = new Intl.NumberFormat('es-ES', { useGrouping: 'always', maximumFractionDigits: 0 });
  var decimal = new Intl.NumberFormat('es-ES', { useGrouping: 'always', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function esc(value) { return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function validValue(value) { return typeof value === 'number' && Number.isFinite(value); }
  function formatMetric(metric) {
    if (!validValue(metric.value)) return { value: '—', unit: metric.unit || '', missing: true };
    if (metric.id === 'viajeros') return { value: decimal.format(metric.value / 1000000), unit: 'millones de viajes', missing: false };
    if (metric.id === 'cuota') return { value: decimal.format(metric.value), unit: '% de viajeros', missing: false };
    return { value: number.format(metric.value), unit: metric.unit || '', missing: false };
  }
  function destination(metric, options) {
    var destinations = {
      atlas: [options.viewerUrl, 'Consultar en el visor'],
      rutas: [options.routesUrl, 'Consultar la oferta'],
      'cabina-servicio': [options.cabinaUrl + '#servicio', 'Ver oferta en Cabina'],
      'cabina-uso': [options.cabinaUrl + '#c-demanda', 'Ver viajeros en Cabina'],
      'cabina-competencia': [options.cabinaUrl + '#c-cuota-t', 'Ver cuota en Cabina']
    };
    return destinations[metric.destination] || [options.cabinaUrl, 'Consultar en Cabina'];
  }
  function metricHTML(metric, options) {
    var formatted = formatMetric(metric), link = destination(metric, options);
    var percent = /^%(?:\s|$)/.test(formatted.unit), unit = percent ? formatted.unit.slice(1).trim() : formatted.unit;
    return '<article class="ferro-home__metric" data-metric="' + esc(metric.id) + '">' +
      '<div class="ferro-home__metric-heading"><p class="ferro-home__category">' + esc(metric.category) + '</p>' +
      '<h3 class="ferro-home__label">' + esc(metric.label) + '</h3></div>' +
      '<p class="ferro-home__number"><span class="ferro-home__amount"><span class="ferro-home__value">' + formatted.value + '</span>' + (percent ? ' <span class="ferro-home__percent">%</span>' : '') + '</span> <span class="ferro-home__unit">' + esc(unit) + '</span></p>' +
      (formatted.missing ? '<p class="ferro-home__reference">Sin dato para este periodo</p>' : '') +
      '<div class="ferro-home__context"><p class="ferro-home__reference">' + esc(metric.referenceShort || metric.reference) + '</p>' +
      (metric.contextShort ? '<p class="ferro-home__scope">' + esc(metric.contextShort) + '</p>' : '') +
      '<p class="ferro-home__scope">' + esc(metric.scopeShort || metric.universe) + '</p></div>' +
      '<a class="ferro-home__metric-link" href="' + esc(link[0]) + '" target="_blank" rel="noopener" aria-label="' + esc(link[1] + ': ' + metric.label + ' (otra pestaña)') + '">' + esc(link[1]) + '</a></article>';
  }
  function statusHTML(message, retry) {
    return '<div class="ferro-home__status" role="status"><p>' + esc(message) + '</p>' +
      (retry ? '<button class="ferro-home__button" type="button" data-home-retry>Reintentar</button>' : '') + '</div>';
  }
  function renderMetrics(summary, options) {
    if (!summary || summary.version !== 1 || !Array.isArray(summary.metrics)) throw new Error('Resumen no compatible');
    if (!summary.metrics.length) return statusHTML('No hay indicadores disponibles en este resumen.', false);
    return '<div class="ferro-home__grid">' + summary.metrics.map(function (metric) { return metricHTML(metric, options); }).join('') + '</div>';
  }
  function mount(container, options) {
    if (container.__ferroHome) return container.__ferroHome;
    var alive = true, abort = null, opts = options, board = null;
    var withBoard = !!(opts.teleindicador && opts.teleindicador.url);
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
      '<section class="ferro-home__metrics" aria-labelledby="ferro-metrics-title"><div class="ferro-home__section-head"><p class="ferro-home__tag">Indicadores</p><h2 id="ferro-metrics-title">La escala de los datos</h2>' +
      '<p>Inventario, oferta programada y resultados del sector. Cada cifra conserva su ámbito y periodo.</p></div>' +
      '<div data-home-metrics aria-busy="true">' + statusHTML('Cargando indicadores…', false) + '</div></section></div>';
    var slot = container.querySelector('[data-home-metrics]');
    function present(summary) {
      if (!alive) return;
      slot.innerHTML = renderMetrics(summary, opts);
      slot.setAttribute('aria-busy', 'false');
    }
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
      if (abort) abort.abort();
      delete container.__ferroHome;
    } };
    container.__ferroHome = controller;
    return controller;
  }

  var api = { mount: mount, formatMetric: formatMetric, renderMetrics: renderMetrics };
  global.FerroHome = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
