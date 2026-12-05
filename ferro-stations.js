/* Explorador de estaciones compartido: datos precalculados, sin peticiones de
   horarios ni consultas a Wikipedia durante la búsqueda. */
(function (global) {
  'use strict';
  function esc(value) { return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function norm(value) { return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es'); }
  var number = new Intl.NumberFormat('es-ES');
  function unique(values) { return Array.from(new Set(values.filter(Boolean))).sort(function (a, b) { return a.localeCompare(b, 'es'); }); }
  function options(values, any) { return '<option value="">' + esc(any) + '</option>' + values.map(function (value) { return '<option value="' + esc(value) + '">' + esc(value) + '</option>'; }).join(''); }
  function lineLabel(value) {
    var match = /^(?:tmb-)?metro-(l?\d+[a-z]?|r)$/i.exec(value);
    if (match) return match[1].toLowerCase() === 'r' ? 'Ramal' : 'L' + match[1].replace(/^l/i, '').toUpperCase();
    return String(value).replace(/^(?:tmb-)?tram-(t?\d+)$/i, function (_, line) { return 'T' + line.replace(/^t/i, ''); }).replace(/^fgc-([lrs]\d+[a-z]?)$/i, function (_, line) { return line.toUpperCase(); });
  }
  function date(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return value || 'Sin dato';
    return new Intl.DateTimeFormat('es-ES', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'}).format(new Date(value + 'T12:00:00Z'));
  }
  function clock(value) {
    if (!Number.isFinite(value)) return 'Sin dato';
    return String(Math.floor(value / 60) % 24).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0') + (value >= 1440 ? ' (+1 día)' : '');
  }
  function photoAllowed(photo) {
    return photo && /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(photo.url || '') && /^https:\/\/commons\.wikimedia\.org\//.test(photo.page || '') && /^https:\/\/(?:creativecommons\.org|commons\.wikimedia\.org)\//.test(photo.licenseUrl || '');
  }
  function mapHTML(station, data) {
    var x = 157.5 + (station.location[0] + 9.8) / 14.5 * 445, y = (44.5 - station.location[1]) / 9.5 * 360;
    return '<svg class="station-map" viewBox="0 0 760 360" role="img" aria-label="' + esc('Ubicación de ' + station.name + ' en España') + '">' +
      '<path class="station-map__land" d="' + esc(data.mapPath || '') + '"></path>' +
      '<circle class="station-map__halo" cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="17"></circle>' +
      '<circle class="station-map__pin" cx="' + x.toFixed(2) + '" cy="' + y.toFixed(2) + '" r="5"></circle>' +
      '<text x="24" y="34" class="station-map__label">UBICACIÓN</text><text x="24" y="338" class="station-map__label">ESPAÑA · ' + esc(station.community) + '</text></svg>';
  }
  function mediaHTML(station, data, fallback) {
    if (!fallback && photoAllowed(station.photo)) {
      return '<figure class="station-media"><div class="station-media__picture"><img data-station-photo src="' + esc(station.photo.url) + '" alt="' + esc(station.name) + '" decoding="async" loading="lazy" referrerpolicy="no-referrer"></div>' +
        '<figcaption>Foto: <a href="' + esc(station.photo.page) + '" target="_blank" rel="noopener">' + esc(station.photo.author) + '</a> · <a href="' + esc(station.photo.licenseUrl) + '" target="_blank" rel="noopener">' + esc(station.photo.license) + '</a></figcaption></figure>';
    }
    return '<figure class="station-media"><div class="station-media__picture station-media__picture--map">' + mapHTML(station, data) + '</div><figcaption>Mapa de ubicación · ' + esc(station.location[1].toFixed(4) + ', ' + station.location[0].toFixed(4)) + '</figcaption></figure>';
  }
  function mount(container, data) {
    if (!data || data.version !== 1 || !Array.isArray(data.stations) || !data.stations.length) throw new Error('Catálogo de estaciones no compatible');
    if (container.__ferroStations) return container.__ferroStations;
    var stations = data.stations, pageSize = 12;
    var state = {query:'', community:'', province:'', operator:'', service:'', destination:'', sort:'destinations', page:0, selected:null};
    var indexed = stations.map(function (station, index) {
      return {station:station, index:index, search:norm([station.name, station.municipality, station.province, station.community, station.id].join(' '))};
    });
    container.innerHTML = '<div class="station-browser"><div class="station-browser__toolbar"><div><p class="ferro-home__category">Catálogo de viajeros</p><p class="station-browser__total"><strong>' + number.format(stations.length) + '</strong> estaciones para explorar</p></div>' +
      '<p class="station-browser__updated">Revisado el ' + esc(date(data.updated)) + '</p></div>' +
      '<div class="station-browser__filters"><label class="station-field station-field--search">Buscar estación<input type="search" data-station-filter="query" placeholder="Nombre, municipio o código" autocomplete="off"></label>' +
      '<label class="station-field">Comunidad<select data-station-filter="community">' + options(unique(stations.map(function (s) { return s.community; })), 'Todas las comunidades') + '</select></label>' +
      '<label class="station-field">Provincia<select data-station-filter="province">' + options(unique(stations.map(function (s) { return s.province; })), 'Todas las provincias') + '</select></label>' +
      '<label class="station-field">Operador<select data-station-filter="operator">' + options(unique(stations.flatMap(function (s) { return s.operators; })), 'Todos los operadores') + '</select></label>' +
      '<label class="station-field">Servicio<select data-station-filter="service">' + options(unique(stations.flatMap(function (s) { return s.services; })), 'Todos los servicios') + '</select></label>' +
      '<label class="station-field station-field--destination">Con destino directo a<select data-station-filter="destination"><option value="">Cualquier destino</option>' + stations.map(function (s, i) { return '<option value="' + i + '">' + esc(s.name + (s.province ? ' · ' + s.province : '')) + '</option>'; }).join('') + '</select></label>' +
      '<button class="ferro-home__button station-browser__clear" type="button" data-station-clear>Limpiar filtros</button></div>' +
      '<div class="station-browser__workspace"><aside class="station-browser__index" aria-label="Resultados de estaciones"><div class="station-browser__result-head"><p data-station-count role="status" aria-live="polite"></p>' +
      '<label class="station-field station-field--sort">Ordenar<select data-station-filter="sort"><option value="destinations">Más destinos directos</option><option value="name">Nombre A–Z</option></select></label></div>' +
      '<ul class="station-browser__list" data-station-list></ul><div class="station-browser__pagination"><button type="button" class="ferro-home__button" data-station-page="-1" aria-label="Página anterior de estaciones">Anterior</button><span data-station-page-status></span><button type="button" class="ferro-home__button" data-station-page="1" aria-label="Página siguiente de estaciones">Siguiente</button></div></aside>' +
      '<div class="station-browser__detail" data-station-detail></div></div>' +
      '<div class="station-browser__note"><p>Estaciones de viajeros de la red estatal y de redes autonómicas. Metro y tranvía aparecen únicamente como enlaces. Los destinos se obtienen de horarios de referencia y pueden cambiar: este catálogo no muestra salidas en tiempo real.</p>' +
      '<p>La información técnica se muestra cuando existe un dato verificable. Los enlaces locales identificados no son un inventario completo; las distancias son aproximadas y en línea recta.</p>' +
      '<details class="station-browser__credits"><summary>Créditos y licencias</summary><p>Elaboración a partir de datos abiertos de Renfe, OUIGO, iryo, FGC, Euskotren / Open Data Euskadi, FGV, Consorcio de Transportes de Mallorca (CTM), CRTM, Eurostat / GISCO y Wikidata (CC0). Datos de Mallorca: <a href="https://www.tib.org/es/sobre-ctm/portal-de-transparencia/datos-abiertos" target="_blank" rel="noopener">CTM</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Las fotografías conservan su autoría y licencia junto a la imagen. Se han conciliado estaciones, calculado destinos y distancias y normalizado los datos.</p></details></div></div>';
    var list = container.querySelector('[data-station-list]'), detail = container.querySelector('[data-station-detail]');
    var filtered = [];
    function renderList() {
      list.innerHTML = filtered.slice(state.page * pageSize, (state.page + 1) * pageSize).map(function (item) {
        var s = item.station, active = state.selected === item.index;
        return '<li><button type="button" class="station-result' + (active ? ' is-selected' : '') + '" data-station-select="' + item.index + '" aria-pressed="' + active + '"><span class="station-result__name">' + esc(s.name) + '</span><span class="station-result__place">' + esc([s.municipality, s.province].filter(Boolean).join(' · ') || s.community) + '</span><span class="station-result__reach">' + number.format(s.destinations.length) + ' destinos directos</span><span class="station-result__arrow" aria-hidden="true">↗</span></button></li>';
      }).join('');
      var pages = Math.ceil(filtered.length / pageSize);
      container.querySelector('[data-station-count]').textContent = number.format(filtered.length) + (filtered.length === 1 ? ' estación encontrada' : ' estaciones encontradas');
      container.querySelector('[data-station-page-status]').textContent = pages ? (state.page + 1) + ' / ' + pages : '0 / 0';
      container.querySelector('[data-station-page="-1"]').disabled = !pages || state.page === 0;
      container.querySelector('[data-station-page="1"]').disabled = !pages || state.page >= pages - 1;
      if (!filtered.length) list.innerHTML = '<li class="station-browser__empty">No hay estaciones con estos filtros. Prueba otro nombre o limpia la selección.</li>';
    }
    function destinationsHTML(station, query) {
      var items = station.destinations.map(function (i) { return {station:stations[i], index:i}; }).filter(function (row) { return norm(row.station.name).includes(norm(query)); });
      return items.length ? items.map(function (row) {
        return '<li><button type="button" data-station-jump="' + row.index + '"><span>' + esc(row.station.name) + '</span><span>' + esc(row.station.province || row.station.community) + '</span></button></li>';
      }).join('') : '<li class="station-browser__empty">No hay destinos que coincidan.</li>';
    }
    function renderDetail() {
      if (!filtered.length || state.selected == null) {
        detail.innerHTML = '<div class="station-browser__empty station-browser__empty--detail"><p>Encuentra una estación para conocer su ficha y sus conexiones.</p></div>';
        return;
      }
      var s = stations[state.selected];
      var facts = [['Comunidad autónoma', s.community], ['Provincia', s.province], ['Municipio', s.municipality]].filter(function (p) { return p[1]; }).concat(s.facts || []);
      facts.push(['Coordenadas', s.location[1].toFixed(6) + ', ' + s.location[0].toFixed(6)]);
      var operators = s.operators.join(' · '), services = s.services.join(' · ');
      detail.innerHTML = '<article class="station-sheet" aria-labelledby="station-sheet-title">' + mediaHTML(s, data, false) +
        '<div class="station-sheet__body"><p class="ferro-home__category">' + esc(s.community + (s.province ? ' · ' + s.province : '')) + '</p>' +
        '<h3 id="station-sheet-title" tabindex="-1">' + esc(s.name) + '</h3><p class="station-sheet__operators">' + esc(operators) + '</p>' +
        '<p class="station-sheet__description">' + esc(s.name) + ' tiene conexiones ferroviarias directas con ' + number.format(s.destinations.length) + ' ' + (s.destinations.length === 1 ? 'estación' : 'estaciones') + ' del catálogo.' + (services ? ' Servicios: ' + esc(services) + '.' : '') + '</p>' +
        '<dl class="ferro-home__train-metrics station-sheet__metrics"><div><dt>destinos sin transbordo</dt><dd>' + number.format(s.destinations.length) + '</dd></div><div><dt>' + (s.operators.length === 1 ? 'operador' : 'operadores') + '</dt><dd>' + s.operators.length + '</dd></div><div><dt>enlaces cercanos identificados</dt><dd>' + s.nearby.length + '</dd></div></dl>' +
        '<details class="ferro-home__train-details station-sheet__technical"><summary>Ficha técnica<span aria-hidden="true">+</span></summary><div class="ferro-home__train-detail-body"><dl class="ferro-home__train-specs">' + facts.map(function (pair) { return '<div><dt>' + esc(pair[0]) + '</dt><dd>' + esc(pair[1]) + '</dd></div>'; }).join('') + '</dl>' +
        (s.lines.length ? '<h4>Líneas identificadas</h4><p>' + s.lines.map(esc).join(' · ') + '</p>' : '') +
        (s.schedules.length ? '<h4>Oferta de referencia</h4><ul class="station-sheet__offer">' + s.schedules.map(function (offer) { return '<li><strong>' + esc(offer.operator) + '</strong> · ' + esc(date(offer.date)) + ': ' + number.format(offer.calls) + ' paradas programadas.' + (offer.first != null ? ' Primera referencia ' + esc(clock(offer.first)) + '; última ' + esc(clock(offer.last)) + '.' : '') + '</li>'; }).join('') + '</ul>' : '') +
        '<a class="station-sheet__map-link" href="https://www.openstreetmap.org/?mlat=' + s.location[1] + '&amp;mlon=' + s.location[0] + '#map=16/' + s.location[1] + '/' + s.location[0] + '" target="_blank" rel="noopener">Ver ubicación en el mapa <span aria-hidden="true">↗</span></a></div></details>' +
        '<section class="station-sheet__destinations" aria-labelledby="station-destinations-title"><h4 id="station-destinations-title">Todos los destinos directos <span>(' + number.format(s.destinations.length) + ')</span></h4><label class="station-field">Buscar entre los destinos<input type="search" data-station-destination-search placeholder="Nombre de la estación" autocomplete="off"></label><ul class="station-destinations" data-station-destinations>' + destinationsHTML(s, '') + '</ul></section>' +
        '<section class="station-sheet__connections" aria-labelledby="station-connections-title"><h4 id="station-connections-title">Conexiones y otros transportes cercanos</h4>' +
        (s.nearby.length ? '<ul>' + s.nearby.map(function (link) { return '<li><div><span class="station-sheet__connection-mode">' + esc(link.mode) + '</span><strong>' + esc(link.name) + '</strong>' + (link.lines && link.lines.length ? '<span>' + link.lines.map(lineLabel).map(esc).join(' · ') + '</span>' : '') + '</div><span>' + (link.distance < 30 ? 'Mismo entorno' : 'A unos ' + number.format(link.distance) + ' m') + '</span></li>'; }).join('') + '</ul>' : '<p>No hay otros intercambiadores verificados en el entorno inmediato de esta estación.</p>') + '</section>' +
        '<div class="ferro-home__train-insight"><p class="ferro-home__category">Mirada de analista</p><p class="ferro-home__train-finding">' + (s.destinations.length ? number.format(s.destinations.length) + ' destinos en un solo tren' : 'Una estación en su red') + '</p><p>Los destinos cuentan estaciones distintas, no trenes ni viajeros. Un destino con más frecuencias sigue contando una vez; los viajes con transbordos se consultan por separado.</p></div></div></article>';
    }
    function filter() {
      var q = norm(state.query);
      filtered = indexed.filter(function (row) {
        var s = row.station;
        return (!q || row.search.includes(q)) && (!state.community || s.community === state.community) && (!state.province || s.province === state.province) && (!state.operator || s.operators.includes(state.operator)) && (!state.service || s.services.includes(state.service)) && (!state.destination || s.destinations.includes(Number(state.destination)));
      });
      filtered.sort(function (a, b) { return (state.sort === 'destinations' ? b.station.destinations.length - a.station.destinations.length : 0) || a.station.name.localeCompare(b.station.name, 'es'); });
      state.page = 0;
      if (!filtered.some(function (r) { return r.index === state.selected; })) state.selected = filtered.length ? filtered[0].index : null;
      renderList(); renderDetail();
    }
    function onInput(event) {
      var input = event.target;
      if (event.type === 'change' && input.tagName !== 'SELECT' || event.type === 'input' && input.tagName === 'SELECT') return;
      if (input.matches('[data-station-filter]')) {
        state[input.dataset.stationFilter] = input.value;
        if (input.dataset.stationFilter === 'community') {
          state.province = '';
          container.querySelector('[data-station-filter="province"]').innerHTML = options(unique(stations.filter(function (s) { return !state.community || s.community === state.community; }).map(function (s) { return s.province; })), 'Todas las provincias');
        }
        filter();
      } else if (input.matches('[data-station-destination-search]')) {
        detail.querySelector('[data-station-destinations]').innerHTML = destinationsHTML(stations[state.selected], input.value);
      }
    }
    function reset() {
      state.query = state.community = state.province = state.operator = state.service = state.destination = '';
      container.querySelectorAll('[data-station-filter]').forEach(function (input) { if (input.dataset.stationFilter !== 'sort') input.value = ''; });
      container.querySelector('[data-station-filter="province"]').innerHTML = options(unique(stations.map(function (s) { return s.province; })), 'Todas las provincias');
    }
    function onClick(event) {
      var button = event.target.closest('button');
      if (!button || !container.contains(button)) return;
      if (button.hasAttribute('data-station-clear')) { reset(); filter(); }
      else if (button.hasAttribute('data-station-page')) { state.page += Number(button.dataset.stationPage); renderList(); }
      else if (button.hasAttribute('data-station-select') || button.hasAttribute('data-station-jump')) {
        var jump = button.hasAttribute('data-station-jump');
        state.selected = Number(jump ? button.dataset.stationJump : button.dataset.stationSelect);
        if (jump) { reset(); filter(); }
        else { renderList(); renderDetail(); }
        var title = detail.querySelector('h3');
        if (title) { title.focus({preventScroll:true}); if (container.clientWidth < 700) title.scrollIntoView({block:'start'}); }
      }
    }
    function onError(event) {
      if (event.target.matches && event.target.matches('[data-station-photo]') && state.selected != null) {
        var figure = event.target.closest('.station-media');
        if (figure) figure.outerHTML = mediaHTML(stations[state.selected], data, true);
      }
    }
    container.addEventListener('input', onInput);
    container.addEventListener('change', onInput);
    container.addEventListener('click', onClick);
    container.addEventListener('error', onError, true);
    filter();
    container.setAttribute('aria-busy', 'false');
    var controller = {destroy:function () {
      container.removeEventListener('input', onInput); container.removeEventListener('change', onInput);
      container.removeEventListener('click', onClick); container.removeEventListener('error', onError, true);
      delete container.__ferroStations;
    }};
    container.__ferroStations = controller;
    return controller;
  }
  global.FerroStations = {mount:mount};
})(typeof window !== 'undefined' ? window : globalThis);
