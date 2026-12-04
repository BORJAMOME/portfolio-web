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
  function dateText(value) {
    if (!value) return 'No consta';
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' }).format(date);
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
    return '<article class="ferro-home__metric" data-metric="' + esc(metric.id) + '">' +
      '<p class="ferro-home__category">' + esc(metric.category) + '</p>' +
      '<h3 class="ferro-home__label">' + esc(metric.label) + '</h3>' +
      '<p class="ferro-home__number"><span class="ferro-home__value">' + formatted.value + '</span> <span class="ferro-home__unit">' + esc(formatted.unit) + '</span></p>' +
      (formatted.missing ? '<p class="ferro-home__reference">Sin dato para este periodo</p>' : '') +
      '<p class="ferro-home__reference">' + esc(metric.referenceShort || metric.reference) + '</p>' +
      (metric.contextShort ? '<p class="ferro-home__scope">' + esc(metric.contextShort) + '</p>' : '') +
      '<p class="ferro-home__scope">' + esc(metric.scopeShort || metric.universe) + '</p>' +
      '<a class="ferro-home__metric-link" href="' + esc(link[0]) + '" target="_blank" rel="noopener" aria-label="' + esc(link[1] + ': ' + metric.label + ' (otra pestaña)') + '">' + esc(link[1]) + '</a></article>';
  }
  function methodHTML(metric) {
    var fields = [
      ['Qué mide', metric.definition], ['Unidad', metric.unit], ['Universo', metric.universe],
      ['Referencia', metric.reference], ['Actualización de la fuente', metric.updated],
      ['Fuente', metric.source], ['Cobertura y límites', metric.coverage]
    ];
    return '<article class="ferro-home__method"><h3>' + esc(metric.label) + '</h3><dl>' + fields.map(function (field) {
      return '<div><dt>' + field[0] + '</dt><dd>' + esc(field[1] || 'No consta') + '</dd></div>';
    }).join('') + '</dl>' +
      (Array.isArray(metric.sourceUrls) ? '<p>' + metric.sourceUrls.filter(function (url) { return /^https:\/\//.test(url); }).map(function (url, index) {
        return '<a href="' + esc(url) + '" target="_blank" rel="noopener">Fuente original' + (metric.sourceUrls.length > 1 ? ' ' + (index + 1) : '') + '</a>';
      }).join(' · ') + '</p>' : '') + '</article>';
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
    var alive = true, abort = null, mapTimer = 0, mapProbe = 0, mapDeadline = 0, mapReady = false, mapObserver = null, frame = null, frameStarted = false, board = null;
    var opts = options;
    container.innerHTML = '<div class="ferro-home">' +
      '<section class="ferro-home__hero" aria-labelledby="ferro-home-title"><div class="ferro-home__intro">' +
      '<p class="ferro-home__eyebrow">Manual de ferrocarriles · Visión general</p>' +
      '<h1 id="ferro-home-title">El ferrocarril,<br><em>visto desde los datos.</em></h1>' +
      '<p class="ferro-home__lead">Infraestructura, conexiones, oferta y demanda para situar cada análisis en su contexto.</p>' +
      '<div class="ferro-home__links"><a class="ferro-home__text-link" href="' + esc(opts.cabinaUrl) + '" target="_blank" rel="noopener" aria-label="Abrir Cabina (otra pestaña)">Abrir Cabina</a>' +
      '<button class="ferro-home__text-link" type="button" data-home-method>Qué mide cada cifra</button></div></div>' +
      '<button class="ferro-home__cta" type="button" data-home-explore>Explorar el visor</button>' +
      '<figure class="ferro-home__art"><img src="' + esc(opts.coverUrl) + '" width="1600" height="1200" alt="Tren de alta velocidad sobre un viaducto castellano. Grabado en azul sobre papel crema." fetchpriority="high" decoding="async">' +
      '<figcaption>Alta velocidad · Grabado en azul sobre crema</figcaption></figure></section>' +
      '<section class="ferro-home__metrics" aria-labelledby="ferro-metrics-title"><div class="ferro-home__section-head"><p class="ferro-home__tag">Indicadores</p><h2 id="ferro-metrics-title">La escala de los datos</h2>' +
      '<p>Inventario, oferta programada y resultados del sector. Cada cifra conserva su ámbito y periodo.</p></div>' +
      '<div data-home-metrics aria-busy="true">' + statusHTML('Cargando indicadores…', false) + '</div></section>' +
      '<section class="ferro-home__map" aria-labelledby="ferro-map-title"><div class="ferro-home__map-head"><div><p class="ferro-home__tag">Visor</p><h2 id="ferro-map-title" tabindex="-1">De la cifra al territorio</h2>' +
      '<p>Selecciona una línea o una estación para consultar sus rutas y paradas.</p></div><div class="ferro-home__actions">' +
      '<a class="ferro-home__button" href="' + esc(opts.viewerUrl) + '" target="_blank" rel="noopener" aria-label="Abrir el visor a pantalla completa (otra pestaña)">Visor a pantalla completa</a></div></div>' +
      '<div class="ferro-home__map-stage"><iframe class="ferro-home__frame" data-home-frame title="Atlas ferroviario de España: mapa interactivo, capas y búsqueda de estaciones" loading="lazy" allowfullscreen></iframe>' +
      '<p class="ferro-home__map-status" data-home-map-status role="status">El visor se abrirá al llegar al mapa.</p>' +
      '<button class="ferro-home__button" type="button" data-home-map-retry hidden>Reintentar visor</button></div>' +
      '<p class="ferro-home__map-note">Cada capa tiene su propia fecha y cobertura. Los recorridos inferidos a partir de horarios describen oferta programada; no acreditan circulación real, puntualidad ni demanda.</p></section>' +
      '<details class="ferro-home__methodology"><summary>Qué mide cada cifra</summary><div class="ferro-home__method-content">' +
      '<p>Las fechas de los horarios y de las estadísticas son distintas. La generación de este resumen no actualiza sus fuentes.</p>' +
      '<p data-home-generated></p><div data-home-methods>' + statusHTML('Cargando fuentes y definiciones…', false) + '</div></div></details></div>';
    var home = container.querySelector('.ferro-home');
    var slot = home.querySelector('[data-home-metrics]');
    var methods = home.querySelector('[data-home-methods]');
    var mapStatus = home.querySelector('[data-home-map-status]');
    var retryMap = home.querySelector('[data-home-map-retry]');
    var mapHeading = home.querySelector('#ferro-map-title');
    frame = home.querySelector('[data-home-frame]');

    function present(summary) {
      if (!alive) return;
      slot.innerHTML = renderMetrics(summary, opts);
      slot.setAttribute('aria-busy', 'false');
      methods.innerHTML = summary.metrics.map(methodHTML).join('');
      var generated = summary.generatedAt || summary.generated || summary.updated;
      home.querySelector('[data-home-generated]').textContent = 'Diseño: diciembre de 2026.' + (generated ? ' Resumen generado el ' + dateText(generated) + '.' : '');
    }
    function loadSummary() {
      if (abort) abort.abort();
      slot.setAttribute('aria-busy', 'true');
      slot.innerHTML = statusHTML('Cargando indicadores…', false);
      methods.innerHTML = statusHTML('Cargando fuentes y definiciones…', false);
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
          methods.innerHTML = statusHTML('Las fuentes y definiciones se mostrarán al cargar el resumen.', false);
          slot.querySelector('[data-home-retry]').addEventListener('click', loadSummary);
        }).finally(function () { clearTimeout(timer); });
    }
    function mapUnavailable(message) {
      if (!alive) return;
      clearTimeout(mapTimer);
      clearInterval(mapProbe);
      mapStatus.textContent = message;
      retryMap.hidden = false;
    }
    function checkMap() {
      if (!alive || !frameStarted) return;
      if (!home.isConnected) {
        alive = false;
        if (abort) abort.abort();
        if (mapObserver) mapObserver.disconnect();
        clearTimeout(mapTimer);
        clearInterval(mapProbe);
        delete container.__ferroHome;
        return;
      }
      if (Date.now() > mapDeadline) clearInterval(mapProbe);
      try {
        var doc = frame.contentDocument, map = doc && doc.getElementById('map');
        if (map && map.hasAttribute('data-ready-ms')) {
          mapReady = true;
          clearTimeout(mapTimer);
          clearInterval(mapProbe);
          mapStatus.textContent = 'Visor preparado. Las capas muestran sus propias fuentes y fechas.';
          retryMap.hidden = true;
          return;
        }
        if (doc && doc.readyState === 'complete' && !map && doc.URL !== 'about:blank') {
          mapUnavailable('La vista del visor no está disponible. Puedes abrirlo en una página completa.');
        }
      } catch (e) { /* file:// puede impedir inspeccionar el documento del visor */ }
    }
    function startMap(retry) {
      if (!alive || (frameStarted && !retry)) return;
      frameStarted = true;
      if (mapObserver) mapObserver.disconnect();
      clearTimeout(mapTimer);
      clearInterval(mapProbe);
      mapReady = false;
      mapDeadline = Date.now() + 120000;
      retryMap.hidden = true;
      mapStatus.textContent = 'Cargando el visor…';
      frame.src = opts.viewerUrl;
      mapProbe = setInterval(checkMap, 500);
      mapTimer = setTimeout(function () {
        checkMap();
        if (!mapReady) {
          // Mantén la comprobación: una respuesta tardía puede preparar el mapa.
          mapStatus.textContent = 'El visor está tardando en cargar sus capas. Puedes abrirlo en una página completa.';
          retryMap.hidden = false;
        }
      }, 20000);
    }
    frame.addEventListener('load', function () {
      if (!frameStarted) return;
      checkMap();
      // load confirma el documento, no los datos ni el mapa WebGL.
      if (mapStatus.textContent === 'Cargando el visor…') mapStatus.textContent = 'El visor está abierto; sus capas se cargan de forma independiente.';
    });
    frame.addEventListener('error', function () { mapUnavailable('No se ha podido abrir el visor aquí. Puedes abrirlo en una página completa.'); });
    retryMap.addEventListener('click', function () { startMap(true); });
    home.querySelector('[data-home-explore]').addEventListener('click', function () {
      startMap(false);
      mapHeading.scrollIntoView({ block: 'start', behavior: 'instant' });
      mapHeading.focus({ preventScroll: true });
    });
    home.querySelector('[data-home-method]').addEventListener('click', function () {
      var detail = home.querySelector('details');
      detail.open = true;
      detail.scrollIntoView({ block: 'start', behavior: 'instant' });
      detail.querySelector('summary').focus({ preventScroll: true });
    });
    loadSummary();
    // Teleindicador en directo sobre el grabado: solo donde hay sesión y API (área privada). El manual local no lo pasa.
    if (opts.teleindicador && opts.teleindicador.url) {
      import(opts.teleindicador.url).then(function (m) {
        if (alive) board = m.mount(home.querySelector('.ferro-home__art'), { api: opts.teleindicador.api });
      }).catch(function () { /* sin panel: queda el grabado */ });
    }
    if ('IntersectionObserver' in global) {
      mapObserver = new IntersectionObserver(function (entries) { if (entries.some(function (entry) { return entry.isIntersecting; })) startMap(false); }, { rootMargin: '120px' });
      mapObserver.observe(frame);
    } else startMap(false);
    var controller = { destroy: function () {
      alive = false;
      if (board) { board.destroy(); board = null; }
      if (abort) abort.abort();
      if (mapObserver) mapObserver.disconnect();
      clearTimeout(mapTimer);
      clearInterval(mapProbe);
      delete container.__ferroHome;
    } };
    container.__ferroHome = controller;
    return controller;
  }

  var api = { mount: mount, formatMetric: formatMetric, renderMetrics: renderMetrics };
  global.FerroHome = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
