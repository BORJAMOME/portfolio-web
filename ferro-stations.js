/* Explorador de estaciones compartido: datos precalculados, sin peticiones de
   horarios ni consultas a Wikipedia durante la búsqueda. */
(function (global) {
  'use strict';
  function esc(value) { return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function norm(value) { return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es'); }
  var number = new Intl.NumberFormat('es-ES', {useGrouping:'always'});
  function unique(values) { return Array.from(new Set(values.filter(Boolean))).sort(function (a, b) { return a.localeCompare(b, 'es'); }); }
  function options(values, any) { return '<option value="">' + esc(any) + '</option>' + values.map(function (value) { return '<option value="' + esc(value) + '">' + esc(value) + '</option>'; }).join(''); }
  function lineLabel(value) {
    var match = /^(?:tmb-)?metro-(l?\d+[a-z]?|r)$/i.exec(value);
    if (match) return match[1].toLowerCase() === 'r' ? 'Ramal' : 'L' + match[1].replace(/^l/i, '').toUpperCase();
    // Código de línea del GTFS sin el prefijo de la red, que ya se lee al lado; '' si solo repite la red.
    var coded = /^(ets|sfm|light|metro-bilbao|zaragoza-tranvia|parla-tranvia|tram-barcelona-tb[sx]|fgv-valencia|fgv-alicante|malaga-metro|granada-metro|sevilla-metro|tussam-metrocentro)-(.+)$/i.exec(value);
    if (coded) { var code = coded[2].toUpperCase(); return /^(MB|TRA|TR|FCC)$/.test(code) ? '' : /^\d/.test(code) && coded[1] !== 'ets' ? 'L' + code : code; }
    if (/^TR$/.test(value)) return '';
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
  // Logotipo de cada red: archivos en estaciones/redes/ (origen y licencia en su LEEME.md); SVG salvo los que solo hay en PNG, que llevan la extensión.
  // La red se deduce del prefijo de la línea o, si el punto no trae línea, del modo y la provincia; en «Ferrocarril»,
  // del operador de la estación del catálogo con ese nombre. `mode` corrige el modo del origen, que llama «Metro» a todo el GTFS urbano.
  var NETWORKS = [
    {mode:'Metro', name:'Metro de Madrid', logo:'metro-madrid', test:function (l, s, m) { return /^metro-(\d|r$)/i.test(l) || s.province === 'Madrid' && m === 'Metro' && !l; }},
    {mode:'Tranvía', name:'Tranvía de Parla', logo:'tranvia-parla', test:function (l, s, m) { return /^parla-/i.test(l) || s.name === 'Parla' && m === 'Tranvía'; }},
    {mode:'Metro ligero', name:'Metro Ligero de Madrid', logo:'metro-ligero-madrid', test:function (l, s, m) { return /^light-ml/i.test(l) || s.province === 'Madrid' && m === 'Tranvía'; }},
    {mode:'Ferrocarril', name:'FGC', logo:'fgc', test:function (l, s) { return /^fgc-/i.test(l) || s.province === 'Barcelona' && /^L(6|7|8|12)$/i.test(l); }},
    {mode:'Funicular', name:'FGC', logo:'fgc', test:function (l, s, m) { return m === 'Funicular' && s.province === 'Barcelona'; }},
    {mode:'Metro', name:'Metro de Barcelona', logo:'metro-barcelona', test:function (l, s, m) { return /^tmb-metro/i.test(l) || s.province === 'Barcelona' && m === 'Metro'; }},
    {mode:'Tranvía', name:'Tram de Barcelona', logo:'tram-barcelona', test:function (l, s, m) { return /^tram-barcelona/i.test(l) || s.province === 'Barcelona' && m === 'Tranvía'; }},
    {mode:'Tranvía', name:'Tranvía de Vitoria (Euskotren)', logo:'euskotren-tranbia', test:function (l, s) { return s.province === 'Araba/Álava' && /^(ets-|tg|41$|$)/i.test(l); }},
    {mode:'Tranvía', name:'Tranvía de Bilbao (Euskotren)', logo:'euskotren-tranbia', test:function (l, s, m) { return /^ets-tr$/i.test(l) || s.province === 'Bizkaia' && m === 'Tranvía'; }},
    {mode:'Ferrocarril', name:'Euskotren', logo:'euskotren', test:function (l, s, m) { return /^ets-/i.test(l) || s.province === 'Bizkaia' && /^L3$/i.test(l) || s.province === 'Gipuzkoa' && m === 'Tranvía'; }},
    {mode:'Metro', name:'Metro Bilbao', logo:'metro-bilbao', test:function (l, s, m) { return /^metro-bilbao/i.test(l) || s.province === 'Bizkaia' && m === 'Metro'; }},
    {mode:'Ferrocarril', name:'SFM Mallorca', logo:'sfm', test:function (l) { return /^sfm-t/i.test(l); }},
    {mode:'Metro', name:'Metro de Palma', logo:'metro-palma', test:function (l, s, m) { return /^(sfm-)?m1$/i.test(l) || s.province === 'Illes Balears' && m === 'Metro'; }},
    {mode:'Autobús', name:'TIB', logo:'tib.png', test:function (l, s, m) { return s.province === 'Illes Balears' && m === 'Autobús' && !!l; }},
    {mode:'Tranvía', name:'Tranvía de Sóller', logo:'soller.png', test:function (l, s, m) { return s.province === 'Illes Balears' && m === 'Tranvía'; }},
    {mode:'Metro', name:'Metrovalencia', logo:'fgv', test:function (l, s, m) { return /^fgv-valencia/i.test(l) || s.province === 'Valencia' && /^(Metro|Tranvía)$/.test(m); }},
    {mode:'Tranvía', name:'TRAM d’Alacant', logo:'tram-alicante', test:function (l, s, m) { return /^fgv-alicante/i.test(l) || s.province === 'Alicante' && m === 'Tranvía'; }},
    {mode:'Metro', name:'Metro de Málaga', logo:'metro-malaga', test:function (l, s, m) { return /^malaga-metro/i.test(l) || s.province === 'Málaga' && /^(Metro|Tranvía)$/.test(m); }},
    {mode:'Metro', name:'Metro de Granada', logo:'metro-granada', test:function (l, s, m) { return /^granada-metro/i.test(l) || s.province === 'Granada' && m === 'Tranvía'; }},
    {mode:'Tranvía', name:'Metrocentro de Sevilla (Tussam)', logo:'tussam.png', test:function (l, s, m) { return /^tussam-/i.test(l) || s.province === 'Sevilla' && m === 'Tranvía'; }},
    {mode:'Metro', name:'Metro de Sevilla', logo:'metro-sevilla', test:function (l, s, m) { return /^sevilla-metro/i.test(l) || s.province === 'Sevilla' && m === 'Metro'; }},
    {mode:'Tranvía', name:'Tranvía de Zaragoza', logo:'tranvia-zaragoza', test:function (l, s, m) { return /^zaragoza-/i.test(l) || s.province === 'Zaragoza' && m === 'Tranvía'; }},
    {mode:'Tranvía', name:'Tranvía de Jaén', logo:'tranvia-jaen', test:function (l, s, m) { return s.province === 'Jaén' && m === 'Tranvía'; }},
    {mode:'Tranvía', name:'Trambahía de Cádiz', logo:'trambahia', test:function (l, s, m) { return s.province === 'Cádiz' && m === 'Tranvía'; }}
  ];
  var RAIL = {Euskotren:{name:'Euskotren', logo:'euskotren'}, FGC:{name:'FGC', logo:'fgc'}, SFM:{name:'SFM Mallorca', logo:'sfm'}, 'Ferrocarril de Sóller':{name:'Ferrocarril de Sóller', logo:'soller.png'}};
  function networkOf(link, station, stations) {
    var first = (link.lines || [])[0] || '';
    if (link.mode === 'Ferrocarril') {
      var target = stations.find(function (s) { return s.name === link.name && s.province === station.province; });
      if (!target) return null;
      var own = target.operators.map(function (o) { return RAIL[o]; }).filter(Boolean)[0];
      if (own) return Object.assign({mode:'Ferrocarril'}, own);
      if (target.operators.indexOf('Renfe') < 0) return {mode:'Ferrocarril', name:target.operators.join(' · '), logo:''};
      return target.services.indexOf('Cercanías') >= 0 ? {mode:'Ferrocarril', name:'Renfe Cercanías', logo:'cercanias'} : {mode:'Ferrocarril', name:target.operators.join(' · '), logo:'renfe'};
    }
    return NETWORKS.find(function (n) { return n.test(first, station, link.mode); }) || null;
  }
  // El nombre de la red va siempre escrito al lado: el logotipo es decorativo para el lector de pantalla.
  function transportIcon(link, net, base) {
    var file = net && net.logo || {'Autobús':'autobus', 'Tranvía':'tranvia'}[net ? net.mode : link.mode];
    return '<span class="station-transport' + (file ? '' : ' station-transport--none') + '">' + (file ? '<img src="' + esc(base + file + (/\.png$/.test(file) ? '' : '.svg')) + '" alt="" width="36" height="24" loading="lazy" decoding="async">' : '') + '</span>';
  }
  function metres(a, b) { var k = Math.cos((a[1] + b[1]) / 2 * Math.PI / 180); return Math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * 111320; }
  // Enlace al visor con la estación ya seleccionada (visor-ferroviario/ruta.js · restoreStation).
  function viewerLink(base, station) {
    var code = /^adif:(\d+)$/.exec(station.id || '');
    return base + '#' + encodeURIComponent(JSON.stringify({r:'e:' + (code ? code[1] : '') + '~' + station.name.replace(/~/g, ' ') + '~' + station.location[0] + '~' + station.location[1]}));
  }
  // Recorrido entre origen y destino con la tabla de rutas: estaciones de una misma ruta directa situadas entre los dos.
  // La tabla guarda el conjunto de paradas de cada ruta, no su orden: se ordenan por distancia al origen y se avisa de ello.
  function routeDiagram(routes, map, from, to) {
    var a = map(from), b = map(to);
    if (a == null || b == null) return null;
    var E = routes.estaciones, ca = E[a].c, cb = E[b].c, span = metres(ca, cb), best = null, products = new Set(), count = 0;
    routes.rutas.forEach(function (r) {
      if (!r.est || r.est.indexOf(a) < 0 || r.est.indexOf(b) < 0) return;
      count++; products.add(r.fam === 'Cercanías' ? r.marca : r.marca || r.fam);
      var mid = r.est.filter(function (i) { if (i === a || i === b || !E[i].c) return false; var da = metres(ca, E[i].c), db = metres(E[i].c, cb); return da < span && db < span && da + db < span * 1.35; });
      if (!best || mid.length < best.mid.length || mid.length === best.mid.length && r.lab > best.r.lab) best = {r:r, mid:mid};
    });
    if (!best) return {count:0};
    var stops = best.mid.map(function (i) { return {n:E[i].n, d:metres(ca, E[i].c)}; }).sort(function (x, y) { return x.d - y.d; });
    return {count:count, products:Array.from(products), route:best.r, stops:stops, km:span / 1000};
  }
  function diagramHTML(origin, dest, info) {
    if (!info) return '<p class="station-tip__title">' + esc(origin) + ' → ' + esc(dest) + '</p><p class="station-tip__note">Sin datos de recorrido para este operador en la tabla de rutas.</p>';
    if (!info.count) return '<p class="station-tip__title">' + esc(origin) + ' → ' + esc(dest) + '</p><p class="station-tip__note">El tren directo no figura en la semana tipo de la tabla de rutas.</p>';
    var stops = [{n:origin, end:true}].concat(info.stops.length > 10 ? info.stops.slice(0, 4).concat([{n:'… ' + (info.stops.length - 8) + ' paradas más', gap:true}], info.stops.slice(-4)) : info.stops).concat([{n:dest, end:true}]);
    var w = 300, step = (w - 24) / (stops.length - 1);
    var svg = '<svg class="station-tip__line" viewBox="0 0 ' + w + ' 28" aria-hidden="true"><line x1="12" x2="' + (w - 12) + '" y1="14" y2="14"></line>' + stops.map(function (s, i) { var x = 12 + i * step; return s.gap ? '<text x="' + x.toFixed(1) + '" y="18" text-anchor="middle">…</text>' : '<circle class="' + (s.end ? 'is-end' : '') + '" cx="' + x.toFixed(1) + '" cy="14" r="' + (s.end ? 6 : 3.5) + '"></circle>'; }).join('') + '</svg>';
    return '<p class="station-tip__title">' + esc(origin) + ' → ' + esc(dest) + '</p>' + svg +
      '<ol class="station-tip__stops">' + stops.map(function (s) { return '<li' + (s.end ? ' class="is-end"' : '') + '>' + esc(s.n) + '</li>'; }).join('') + '</ol>' +
      '<p class="station-tip__note">' + number.format(info.count) + (info.count === 1 ? ' ruta directa' : ' rutas directas') + ' · ' + esc(info.products.join(', ')) + ' · ' + number.format(Math.round(info.km)) + ' km en línea recta. Paradas de la ruta con menos estaciones intermedias, ordenadas por distancia al origen; no todos los trenes paran en todas.</p>';
  }
  function mount(container, data, extra) {
    extra = extra || {};
    var routes = null, routeMap = null, tip = null;
    if (!data || data.version !== 1 || !Array.isArray(data.stations) || !data.stations.length) throw new Error('Catálogo de estaciones no compatible');
    if (container.__ferroStations) return container.__ferroStations;
    var stations = data.stations, pageSize = 12;
    var state = {query:'', community:'', province:'', operator:'', service:'', destination:'', sort:'destinations', page:0, selected:null};
    var indexed = stations.map(function (station, index) {
      return {station:station, index:index, search:norm([station.name, station.municipality, station.province, station.community, station.id].join(' '))};
    });
    container.innerHTML = '<div class="station-browser"><div class="station-browser__toolbar"><div><p class="ferro-home__category">Catálogo de estaciones</p><p class="station-browser__total">Estaciones de viajeros de la red estatal y de las redes autonómicas · revisado el ' + esc(date(data.updated)) + '</p></div></div>' +
      '<dl class="station-kpis" data-station-kpis aria-live="polite"></dl>' +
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
      '<div class="station-browser__detail" data-station-detail></div></div><div class="station-tip" id="station-route-tip" role="tooltip" hidden></div></div>';
    var list = container.querySelector('[data-station-list]'), detail = container.querySelector('[data-station-detail]');
    tip = container.querySelector('.station-tip');
    var browser = container.querySelector('.station-browser');
    if (extra.routesData) extra.routesData().then(function (value) {
      routes = value;
      var byCode = new Map(), E = value.estaciones;
      E.forEach(function (e, i) { byCode.set(String(e.k), i); });
      routeMap = function (station) {
        if (station.__r !== undefined) return station.__r;
        var m = /^adif:(\d+)$/.exec(station.id || ''), found = m && byCode.has(m[1]) ? byCode.get(m[1]) : null;
        if (found == null) { var best = 400; E.forEach(function (e, i) { if (!e.c) return; var d = metres(station.location, e.c); if (d < best) { best = d; found = i; } }); }
        station.__r = found; return found;
      };
    }).catch(function () { routes = null; });
    function showRoute(button, x, y) {
      if (!tip || state.selected == null) return;
      var origin = stations[state.selected], dest = stations[Number(button.dataset.stationRoute)];
      tip.innerHTML = routes ? diagramHTML(origin.name, dest.name, routeDiagram(routes, routeMap, origin, dest)) : '<p class="station-tip__title">' + esc(origin.name) + ' → ' + esc(dest.name) + '</p><p class="station-tip__note">Cargando la tabla de rutas…</p>';
      tip.hidden = false;
      var box = browser.getBoundingClientRect(), r = button.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      var left = (x != null ? x : r.left + r.width / 2) - box.left - w / 2, top = r.top - box.top - h - 8;
      left = Math.max(8, Math.min(box.width - w - 8, left)); if (top < 8) top = r.bottom - box.top + 8;
      tip.style.setProperty('--tip-x', Math.round(left) + 'px'); tip.style.setProperty('--tip-y', Math.round(top) + 'px');
    }
    function hideRoute() { if (tip) tip.hidden = true; }
    function onOver(event) { var b = event.target.closest && event.target.closest('[data-station-route]'); if (b) showRoute(b, event.clientX, event.clientY); }
    function onOutRoute(event) { var b = event.target.closest && event.target.closest('[data-station-route]'); if (b && !(event.relatedTarget && b.contains(event.relatedTarget))) hideRoute(); }
    function onFocusRoute(event) { var b = event.target.closest && event.target.closest('[data-station-route]'); if (b) showRoute(b); }
    function onKeyRoute(event) { if (event.key === 'Escape') hideRoute(); }
    container.addEventListener('pointerover', onOver); container.addEventListener('pointerout', onOutRoute);
    container.addEventListener('focusin', onFocusRoute); container.addEventListener('focusout', onOutRoute); container.addEventListener('keydown', onKeyRoute);
    var filtered = [];
    function renderList() {
      list.innerHTML = filtered.slice(state.page * pageSize, (state.page + 1) * pageSize).map(function (item) {
        var s = item.station, active = state.selected === item.index;
        return '<li><button type="button" class="station-result' + (active ? ' is-selected' : '') + '" data-station-select="' + item.index + '" aria-pressed="' + active + '"><span class="station-result__name">' + esc(s.name) + '</span><span class="station-result__place">' + esc([s.municipality, s.province].filter(Boolean).join(' · ') || s.community) + '</span><span class="station-result__reach"><strong>' + number.format(s.destinations.length) + '</strong> destinos</span><span class="station-result__arrow" aria-hidden="true">↗</span></button></li>';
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
        return '<li><button type="button" data-station-jump="' + row.index + '" data-station-route="' + row.index + '" aria-describedby="station-route-tip"><span>' + esc(row.station.name) + '</span><span>' + esc(row.station.province || row.station.community) + '</span></button></li>';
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
        '<div class="station-sheet__title-row"><h3 id="station-sheet-title" tabindex="-1">' + esc(s.name) + '</h3>' + (extra.viewerUrl ? '<a class="ferro-home__button ferro-home__button--primary station-sheet__viewer" href="' + esc(viewerLink(extra.viewerUrl, s)) + '" target="_blank" rel="noopener" aria-label="' + esc('Ver ' + s.name + ' en el visor ferroviario (otra pestaña)') + '">Ver en el visor ↗</a>' : '') + '</div><p class="station-sheet__operators">' + esc(operators) + '</p>' +
        (s.notice ? '<p class="station-sheet__notice"><strong>' + esc(s.notice.title) + '.</strong> ' + esc(s.notice.text) + (/^https:\/\//.test(s.notice.url || '') ? ' <a href="' + esc(s.notice.url) + '" target="_blank" rel="noopener">' + esc(s.notice.source) + '</a>' : '') + ' · Comprobado el ' + esc(date(s.notice.checked)) + '.</p>' : '') +
        '<p class="station-sheet__description">' + esc(s.name) + ' tiene conexiones ' + (s.notice && !s.notice.trains ? '' : 'ferroviarias ') + 'directas con ' + number.format(s.destinations.length) + ' ' + (s.destinations.length === 1 ? 'estación' : 'estaciones') + ' del catálogo.' + (services ? ' Servicios: ' + esc(services) + '.' : '') + '</p>' +
        '<details class="ferro-home__train-details station-sheet__technical"><summary>Ficha técnica<span aria-hidden="true">+</span></summary><div class="ferro-home__train-detail-body"><dl class="ferro-home__train-specs">' + facts.map(function (pair) { return '<div><dt>' + esc(pair[0]) + '</dt><dd>' + esc(pair[1]) + '</dd></div>'; }).join('') + '</dl>' +
        (s.lines.length ? '<h4>Líneas identificadas</h4><p>' + s.lines.map(esc).join(' · ') + '</p>' : '') +
        (s.schedules.length ? '<h4>Oferta de referencia</h4><ul class="station-sheet__offer">' + s.schedules.map(function (offer) { return '<li><strong>' + esc(offer.operator) + '</strong> · ' + esc(date(offer.date)) + ': ' + number.format(offer.calls) + ' paradas programadas.' + (offer.first != null ? ' Primera referencia ' + esc(clock(offer.first)) + '; última ' + esc(clock(offer.last)) + '.' : '') + '</li>'; }).join('') + '</ul>' : '') +
        '<a class="station-sheet__map-link" href="https://www.openstreetmap.org/?mlat=' + s.location[1] + '&amp;mlon=' + s.location[0] + '#map=16/' + s.location[1] + '/' + s.location[0] + '" target="_blank" rel="noopener">Ver ubicación en el mapa <span aria-hidden="true">↗</span></a></div></details>' +
        '<section class="station-sheet__destinations" aria-labelledby="station-destinations-title"><h4 id="station-destinations-title">Todos los destinos directos <span>(' + number.format(s.destinations.length) + ') · pasa el cursor o el foco por un destino para ver el recorrido</span></h4><label class="station-field">Buscar entre los destinos<input type="search" data-station-destination-search placeholder="Nombre de la estación" autocomplete="off"></label><ul class="station-destinations" data-station-destinations>' + destinationsHTML(s, '') + '</ul></section>' +
        '<section class="station-sheet__connections" aria-labelledby="station-connections-title"><h4 id="station-connections-title">Conexiones y otros transportes cercanos</h4>' +
        (s.nearby.length ? '<ul>' + s.nearby.map(function (link) { var net = networkOf(link, s, stations), mode = net ? net.mode : link.mode; return '<li>' + transportIcon(link, net, extra.logosUrl || 'estaciones/redes/') + '<div><span class="station-sheet__connection-mode">' + esc(net ? (net.name.toLowerCase().indexOf(mode.toLowerCase()) === 0 ? net.name : mode + ' · ' + net.name) : mode) + '</span><strong>' + esc(link.name) + '</strong>' + (function (t) { return t ? '<span>' + t + '</span>' : ''; })((link.lines || []).map(lineLabel).filter(Boolean).map(esc).join(' · ')) + '</div><span>' + (link.distance < 30 ? 'Mismo entorno' : 'A unos ' + number.format(link.distance) + ' m') + '</span></li>'; }).join('') + '</ul><p class="station-sheet__credits">Logotipos: <a href="https://github.com/BORJAMOME/portfolio-web/blob/main/estaciones/redes/LEEME.md" target="_blank" rel="noopener">origen y licencias</a> (Wikimedia Commons y webs de los operadores). Son marcas de sus titulares.</p>' : '<p>No hay otros intercambiadores verificados en el entorno inmediato de esta estación.</p>') + '</section>' +
        '</div></article>';
    }
    // KPI de la selección: todo se recalcula con los filtros activos.
    var pct = new Intl.NumberFormat('es-ES', {minimumFractionDigits:1, maximumFractionDigits:1});
    // Tarjeta KPI: cifra, barra de proporción (share de 0 a 1, con su texto para lectores de pantalla) y nota breve.
    function kpi(value, label, note, share, shareLabel) {
      var bar = share == null ? '' : '<span class="station-kpi__bar" role="img" aria-label="' + esc(shareLabel || pct.format(share * 100) + ' %') + '"><i data-share="' + Math.round(Math.max(0, Math.min(1, share)) * 100) + '"></i></span>';
      return '<div class="station-kpi"><dt>' + esc(label) + '</dt><dd><span class="station-kpi__value">' + esc(value) + '</span>' + bar + (note ? '<small>' + esc(note) + '</small>' : '') + '</dd></div>';
    }
    function renderKpis() {
      var rows = filtered.map(function (r) { return r.station; }), n = rows.length, reach = new Set(), ops = {}, places = new Set(), provinces = new Set(), linked = 0, top = null;
      rows.forEach(function (s) {
        s.destinations.forEach(function (i) { reach.add(i); });
        s.operators.forEach(function (o) { ops[o] = (ops[o] || 0) + 1; });
        if (s.community) places.add(s.community); if (s.province) provinces.add(s.province);
        if (s.nearby.length) linked++;
        if (!top || s.destinations.length > top.destinations.length) top = s;
      });
      var mainOp = Object.keys(ops).sort(function (a, b) { return ops[b] - ops[a] || a.localeCompare(b, 'es'); })[0];
      var mean = n ? rows.reduce(function (a, s) { return a + s.destinations.length; }, 0) / n : 0;
      container.querySelector('[data-station-kpis]').innerHTML =
        kpi(number.format(n), 'Estaciones en la selección', 'de ' + number.format(stations.length) + ' del catálogo', stations.length ? n / stations.length : 0, pct.format(stations.length ? n * 100 / stations.length : 0) + ' % del catálogo') +
        kpi(pct.format(stations.length ? n * 100 / stations.length : 0) + ' %', 'Del total de estaciones', places.size + (places.size === 1 ? ' comunidad' : ' comunidades') + ' · ' + provinces.size + (provinces.size === 1 ? ' provincia' : ' provincias'), stations.length ? n / stations.length : 0) +
        kpi(number.format(reach.size), 'Destinos directos posibles', 'estaciones distintas sin transbordo · ' + pct.format(stations.length ? reach.size * 100 / stations.length : 0) + ' % del catálogo', stations.length ? reach.size / stations.length : 0) +
        kpi(number.format(Math.round(mean)), 'Destinos por estación', top ? 'máximo: ' + top.name + ' (' + number.format(top.destinations.length) + ')' : '—', top && top.destinations.length ? mean / top.destinations.length : 0, 'media frente al máximo de la selección') +
        kpi(String(Object.keys(ops).length), Object.keys(ops).length === 1 ? 'Operador' : 'Operadores', mainOp ? 'más presente: ' + mainOp + ' (' + number.format(ops[mainOp]) + ')' : '—', mainOp && n ? ops[mainOp] / n : 0, mainOp ? pct.format(n ? ops[mainOp] * 100 / n : 0) + ' % de las estaciones con ' + mainOp : '') +
        kpi(pct.format(n ? linked * 100 / n : 0) + ' %', 'Con intercambio cercano', number.format(linked) + ' con otro transporte cerca', n ? linked / n : 0);
      container.querySelectorAll('.station-kpi__bar i').forEach(function (i) { i.style.inlineSize = i.dataset.share + '%'; });
    }
    // Filtros dinámicos (facetas): cada desplegable solo ofrece valores que dan resultados con el resto de filtros activos.
    var FACETS = {
      community: function (s) { return [s.community]; }, province: function (s) { return [s.province]; },
      operator: function (s) { return s.operators; }, service: function (s) { return s.services; },
      destination: function (s) { return s.destinations.map(String); }
    };
    var ANY = {community: 'Todas las comunidades', province: 'Todas las provincias', operator: 'Todos los operadores', service: 'Todos los servicios', destination: 'Cualquier destino'};
    function matches(row, q, skip) {
      var s = row.station;
      return (!q || row.search.includes(q)) && (skip === 'community' || !state.community || s.community === state.community) && (skip === 'province' || !state.province || s.province === state.province) &&
        (skip === 'operator' || !state.operator || s.operators.includes(state.operator)) && (skip === 'service' || !state.service || s.services.includes(state.service)) &&
        (skip === 'destination' || !state.destination || s.destinations.includes(Number(state.destination)));
    }
    function refreshFacets(q) {
      var cleared = false;
      Object.keys(FACETS).forEach(function (key) {
        var seen = new Set();
        indexed.forEach(function (row) { if (matches(row, q, key)) FACETS[key](row.station).forEach(function (v) { if (v) seen.add(v); }); });
        if (state[key] && !seen.has(state[key])) { state[key] = ''; cleared = true; }
        var select = container.querySelector('[data-station-filter="' + key + '"]');
        var html = key === 'destination'
          ? '<option value="">' + ANY[key] + '</option>' + Array.from(seen).map(Number).sort(function (a, b) { return stations[a].name.localeCompare(stations[b].name, 'es'); }).map(function (i) { return '<option value="' + i + '">' + esc(stations[i].name + (stations[i].province ? ' · ' + stations[i].province : '')) + '</option>'; }).join('')
          : options(unique(Array.from(seen)), ANY[key]);
        if (select.__html !== html) { select.innerHTML = html; select.__html = html; }
        select.value = state[key];
      });
      return cleared;
    }
    function filter() {
      var q = norm(state.query);
      if (refreshFacets(q)) refreshFacets(q);
      filtered = indexed.filter(function (row) { return matches(row, q, null); });
      filtered.sort(function (a, b) { return (state.sort === 'destinations' ? b.station.destinations.length - a.station.destinations.length : 0) || a.station.name.localeCompare(b.station.name, 'es'); });
      state.page = 0;
      if (!filtered.some(function (r) { return r.index === state.selected; })) state.selected = filtered.length ? filtered[0].index : null;
      renderKpis(); renderList(); renderDetail();
    }
    function onInput(event) {
      var input = event.target;
      if (event.type === 'change' && input.tagName !== 'SELECT' || event.type === 'input' && input.tagName === 'SELECT') return;
      if (input.matches('[data-station-filter]')) {
        state[input.dataset.stationFilter] = input.value;
        filter();
      } else if (input.matches('[data-station-destination-search]')) {
        detail.querySelector('[data-station-destinations]').innerHTML = destinationsHTML(stations[state.selected], input.value);
      }
    }
    function reset() {
      state.query = state.community = state.province = state.operator = state.service = state.destination = '';
      container.querySelectorAll('[data-station-filter]').forEach(function (input) { if (input.dataset.stationFilter !== 'sort') input.value = ''; });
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
      container.removeEventListener('pointerover', onOver); container.removeEventListener('pointerout', onOutRoute);
      container.removeEventListener('focusin', onFocusRoute); container.removeEventListener('focusout', onOutRoute); container.removeEventListener('keydown', onKeyRoute);
      delete container.__ferroStations;
    }};
    container.__ferroStations = controller;
    return controller;
  }
  global.FerroStations = {mount:mount, routeDiagram:routeDiagram, viewerLink:viewerLink};
  if (typeof module !== 'undefined' && module.exports) module.exports = global.FerroStations;
})(typeof window !== 'undefined' ? window : globalThis);
