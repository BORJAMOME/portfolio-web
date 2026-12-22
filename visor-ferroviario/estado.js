/* Estado canónico del atlas y selectores puros (especificación v3, secciones 2–5).
   Tren y Vías son capas independientes. Cada grupo de filtros tiene un modo explícito:
     {mode:'all'}                → el grupo no restringe (incluidos los valores desconocidos)
     {mode:'sel', values:[...]}  → admite cualquiera de los valores; con la lista vacía devuelve cero
   La activación de la capa va aparte (on), de modo que apagarla conserva sus filtros.
   Vías: OR dentro de un grupo y AND entre grupos. Tren: OR entre familias; los hijos de una familia
   (marcas, núcleos, redes, tipos turísticos) solo restringen esa familia.
   Color y grosor son presentación: no intervienen en ningún selector.
   Sin DOM: lo usan el mapa, la ficha, Activas, la exportación, el 3D y las pruebas (tools/visor/test-estado.mjs). */
(function (root) {
  'use strict';
  const VERSION = 2;

  /* ── universos ─────────────────────────────────────────── */
  const TREN = {
    familias: [
      {id: 'alta', name: 'Alta velocidad', hijo: 'marca'},
      {id: 'avant', name: 'Avant'},
      {id: 'regional', name: 'Regional', alias: ['Media Distancia', 'Regional Exprés', 'Proximidad']},
      {id: 'intercity', name: 'Intercity', alias: ['Alvia']},
      {id: 'cercanias', name: 'Cercanías', hijo: 'nucleo', alias: ['Rodalies']},
      {id: 'urbano', name: 'Metros y tranvías', hijo: 'red'},
      {id: 'turistico', name: 'Turísticos', hijo: 'turismo'}
    ],
    marca: [
      {id: 'ave', name: 'AVE', alias: ['AVE Euromed', 'Euromed']},
      {id: 'avlo', name: 'Avlo'},
      {id: 'ouigo', name: 'OUIGO'},
      {id: 'iryo', name: 'iryo'}
    ]
  };
  const HIJOS = {alta: 'marca', cercanias: 'nucleo', urbano: 'red', turistico: 'turismo'};

  const ANCHO = [
    {id: '1000', name: 'Métrico · 1.000 mm'},
    {id: '1435', name: 'Estándar · 1.435 mm'},
    {id: '1668', name: 'Ibérico · 1.668 mm'},
    {id: 'mixed', name: 'Mixto'},
    {id: 'narrow', name: 'Estrecho sin medida confirmada'},
    {id: 'other', name: 'Otros anchos documentados'},
    {id: 'unknown', name: 'Sin determinar'}
  ];
  // Entidades por ámbito. El ámbito agrupa la interfaz; no acredita propiedad pública o privada.
  const ENTIDAD = [
    {id: 'adif', name: 'Adif', ambito: 'estatal'},
    {id: 'adifav', name: 'Adif AV', ambito: 'estatal'},
    {id: 'port', name: 'Autoridades portuarias', ambito: 'estatal'},
    {id: 'lfp', name: 'LFP Perthus (concesión)', ambito: 'estatal'},
    {id: 'other', name: 'Otros titulares', ambito: 'estatal'},
    {id: 'fgc', name: 'FGC · Cataluña', ambito: 'autonomico'},
    {id: 'fgv', name: 'FGV · Comunitat Valenciana', ambito: 'autonomico'},
    {id: 'ets', name: 'ETS · Euskadi', ambito: 'autonomico'},
    {id: 'sfm', name: 'SFM · Illes Balears', ambito: 'autonomico'},
    {id: 'crtm', name: 'Metro de Madrid y metros ligeros (CRTM)', ambito: 'autonomico'},
    {id: 'metro-bilbao', name: 'Metro Bilbao', ambito: 'autonomico'},
    {id: 'aopja', name: 'Metros de Málaga, Sevilla y Granada (Junta de Andalucía)', ambito: 'autonomico'},
    {id: 'tenerife', name: 'Metropolitano de Tenerife (Cabildo)', ambito: 'local'},
    {id: 'urban', name: 'Otras redes metropolitanas', ambito: 'local'},
    {id: 'part', name: 'Derivaciones particulares', ambito: 'privada'},
    {id: 'soller', name: 'Ferrocarril de Sóller (privado)', ambito: 'privada'},
    {id: 'none', name: 'Sin identificar', ambito: 'none'}
  ];
  const AMBITO = [
    {id: 'estatal', name: 'Ámbito estatal o RFIG'},
    {id: 'autonomico', name: 'Ámbito autonómico'},
    {id: 'local', name: 'Ámbito local o metropolitano'},
    {id: 'privada', name: 'Privada'},
    {id: 'none', name: 'Sin identificar'}
  ];
  const TIPO = [
    {id: 'rail', name: 'Ferrocarril'},
    {id: 'metro', name: 'Metro'},
    {id: 'lightrail', name: 'Metro ligero'},
    {id: 'tram', name: 'Tranvía'},
    {id: 'unknown', name: 'Sin determinar'}
  ];
  const PRESTACIONES = [
    {id: 'hs', name: 'Alta velocidad'},
    {id: 'conv', name: 'Convencional'},
    {id: 'unknown', name: 'Sin determinar'}
  ];
  /* Velocidad máxima de la vía, en clases (capas/velocidades.json). La clase es para el color y el filtro; la ficha da
     los km/h exactos. */
  const VELOCIDAD = [
    {id: 'v80', name: 'Hasta 80 km/h', max: 80},
    {id: 'v120', name: 'De 81 a 120 km/h', max: 120},
    {id: 'v160', name: 'De 121 a 160 km/h', max: 160},
    {id: 'v200', name: 'De 161 a 200 km/h', max: 200},
    {id: 'v250', name: 'De 201 a 250 km/h', max: 250},
    {id: 'v300', name: 'Más de 250 km/h', max: Infinity},
    {id: 'unknown', name: 'Sin dato'}
  ];
  const claseVelocidad = kmh => Number(kmh) > 0 ? VELOCIDAD.find(c => Number(kmh) <= c.max).id : 'unknown';
  const CORREDOR = [
    {id: 'sur', name: 'Sur'},
    {id: 'noreste', name: 'Noreste'},
    {id: 'norte', name: 'Norte'},
    {id: 'levante', name: 'Eje Madrid–Levante'},
    {id: 'litoral', name: 'Corredor litoral mediterráneo'}
  ];
  const ESTADO = [
    {id: 'service', name: 'En servicio'},
    {id: 'construction', name: 'En construcción'},
    {id: 'project', name: 'En proyecto'}
  ];
  const ELECTRIFICACION = [{id: 'yes', name: 'Electrificada'}, {id: 'no', name: 'Sin electrificar'}, {id: 'unknown', name: 'Sin información'}];
  const VIAS = [{id: '1', name: 'Vía única'}, {id: '2', name: 'Vía doble'}, {id: '4', name: 'Cuatro vías'}, {id: 'unknown', name: 'Sin información'}];

  // Eje de lectura de Adif (diccionario único, taxonomia.js; datos en capas/ejes.json). Fuera de la red de Adif: «unknown».
  const TXE = root.AtlasTaxonomia || (typeof require !== 'undefined' ? require('./taxonomia.js') : null);
  const EJE = [...(TXE?.ejeLectura || []).map(e => ({id: e.id, name: e.name})), {id: 'unknown', name: 'Sin eje (fuera de la red de Adif)'}];
  const GRUPOS_VIAS = {
    corredor: {name: 'Corredores', items: CORREDOR},
    eje: {name: 'Eje de Adif', items: EJE},
    estado: {name: 'Estado', items: ESTADO},
    ancho: {name: 'Ancho de vía', items: ANCHO},
    entidad: {name: 'Titularidad y gestión', items: ENTIDAD},
    tipo: {name: 'Tipo de red', items: TIPO},
    prestaciones: {name: 'Prestaciones', items: PRESTACIONES},
    velocidad: {name: 'Velocidad máxima', items: VELOCIDAD},
    electrificacion: {name: 'Electrificación', items: ELECTRIFICACION},
    vias: {name: 'Número de vías', items: VIAS}
  };
  const COLOR = ['prestaciones', 'velocidad', 'entidad', 'ancho', 'tipo', 'estado'];
  const GROSOR = ['tracks', 'traffic'];

  /* ── grupos ────────────────────────────────────────────── */
  const ALL = () => ({mode: 'all'});
  const sel = values => ({mode: 'sel', values: [...new Set(values)]});
  function matchGroup(group, value) {
    if (!group || group.mode !== 'sel') return true;
    if (Array.isArray(value)) return value.some(v => group.values.includes(v));
    return group.values.includes(value);
  }
  const isEmpty = group => group?.mode === 'sel' && group.values.length === 0;

  function initial() {
    return {
      v: VERSION,
      tren: {on: false, groups: {familia: ALL(), marca: ALL(), nucleo: ALL(), red: ALL(), turismo: ALL()}},
      vias: {on: true, groups: Object.fromEntries(Object.keys(GRUPOS_VIAS).map(k => [k, ALL()]))},
      color: 'prestaciones',
      grosor: 'tracks'
    };
  }
  const clone = s => JSON.parse(JSON.stringify(s));

  /* Operaciones inmutables: cada una devuelve un estado nuevo. */
  function setLayer(s, layer, on) { const n = clone(s); n[layer].on = Boolean(on); return n; }
  function setGroup(s, layer, group, value) {
    const n = clone(s);
    n[layer].groups[group] = value?.mode === 'sel' ? sel(value.values || []) : ALL();
    return n;
  }
  function toggleValue(s, layer, group, id, universe) {
    const g = s[layer].groups[group] || ALL();
    // Desde «Todos», desmarcar un valor deja seleccionados los demás del universo visible.
    const base = g.mode === 'sel' ? g.values : universe.slice();
    const values = base.includes(id) ? base.filter(x => x !== id) : [...base, id];
    const all = universe.length && universe.every(x => values.includes(x)) && values.length === universe.length;
    return setGroup(s, layer, group, all ? ALL() : sel(values));
  }
  const clearGroup = (s, layer, group) => setGroup(s, layer, group, ALL());
  function setColor(s, color) { const n = clone(s); if (COLOR.includes(color)) n.color = color; return n; }
  function setGrosor(s, grosor) { const n = clone(s); if (GROSOR.includes(grosor)) n.grosor = grosor; return n; }

  /* ── clasificación de un tramo ─────────────────────────── */
  const positive = v => Number.isFinite(Number(v)) && Number(v) > 0;
  /* Clase de ancho: solo una medida confirmada da 1.000/1.435/1.668; «narrow» sin medida no se convierte en 1.000 mm. */
  function claseAncho({mm, categoria, valores, confirmado = true} = {}) {
    const widths = new Set((valores || []).filter(positive).map(Number));
    if (widths.size > 1) return 'mixed';
    if (categoria === 'mixed') return 'mixed';
    if (positive(mm) && confirmado) {
      const g = String(Number(mm));
      return ['1000', '1435', '1668'].includes(g) ? g : 'other';
    }
    if (categoria === 'narrow') return 'narrow';
    return 'unknown';
  }
  const ambitoDe = id => ENTIDAD.find(e => e.id === id)?.ambito || (id ? 'none' : 'none');

  /* ── selectores ────────────────────────────────────────── */
  /* segmento: {id, len, ancho, titular, gestor, tipo, prestaciones, corredores:[], estado, electrificacion, vias} */
  function segmentPasses(seg, groups, except) {
    for (const key in groups) {
      const group = groups[key];
      // Un grupo en «Todos» no restringe: se salta antes de calcular el valor (con 60.000 tramos y un recuento por
      // grupo, calcularlo siempre costaba segundos de carga). Mismo resultado que matchGroup con mode 'all'.
      if (key === except || !group || group.mode !== 'sel') continue;
      let value;
      if (key === 'corredor') value = seg.corredores || [];
      else if (key === 'entidad') value = [seg.titular, seg.gestor].filter(Boolean);
      else value = seg[key] ?? 'unknown';
      if (key === 'entidad' && !value.length) value = ['none'];
      if (!matchGroup(group, value)) return false;
    }
    return true;
  }
  function selectVias(segments, s) {
    const groups = s.vias.groups;
    const empty = Object.entries(groups).filter(([, g]) => isEmpty(g)).map(([k]) => k);
    if (!s.vias.on) return {on: false, ids: [], metrics: metrics([]), reason: 'off', empty};
    const out = segments.filter(seg => segmentPasses(seg, groups));
    let reason = null;
    if (!out.length) reason = empty.length ? 'empty-group' : 'no-match';
    return {on: true, ids: out.map(x => x.id), metrics: metrics(out), reason, empty};
  }
  /* Recuento de cada valor de un grupo con las restricciones de los demás grupos (facetas). */
  function facetCounts(segments, s, group) {
    const counts = new Map();
    for (const seg of segments) {
      if (!segmentPasses(seg, s.vias.groups, group)) continue;
      let values;
      if (group === 'corredor') values = seg.corredores?.length ? seg.corredores : [];
      else if (group === 'entidad') values = [...new Set([seg.titular, seg.gestor].filter(Boolean))];
      else values = [seg[group] ?? 'unknown'];
      if (group === 'entidad' && !values.length) values = ['none'];
      for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
    }
    return counts;
  }
  function metrics(segs) {
    const seen = new Set(); let len = 0, confirmedLen = 0;
    for (const x of segs) { if (seen.has(x.id)) continue; seen.add(x.id); len += Number(x.len) || 0; if (x.confirmado !== false) confirmedLen += Number(x.len) || 0; }
    return {tramos: seen.size, metros: len, metrosConfirmados: confirmedLen};
  }

  /* ruta: {id, familia, hijo, edges:[ids], relation} */
  function routePasses(r, groups) {
    if (!matchGroup(groups.familia, r.familia ?? 'unknown')) return false;
    const child = HIJOS[r.familia];
    if (child && !matchGroup(groups[child], r.hijo ?? 'unknown')) return false;
    return true;
  }
  function selectTren(routes, s, lengths) {
    const groups = s.tren.groups;
    if (!s.tren.on) return {on: false, ids: [], relations: 0, edges: [], metros: 0, reason: 'off'};
    const out = routes.filter(r => routePasses(r, groups));
    const edges = new Set();
    for (const r of out) for (const e of r.edges || []) edges.add(e);
    let metros = 0;
    if (lengths) for (const e of edges) metros += Number(typeof lengths === 'function' ? lengths(e) : lengths[e]) || 0;
    const empty = Object.entries(groups).filter(([, g]) => isEmpty(g)).map(([k]) => k);
    return {on: true, ids: out.map(r => r.id), relations: new Set(out.map(r => r.relation ?? r.id)).size,
      edges: [...edges], metros, reason: out.length ? null : (empty.length ? 'empty-group' : 'no-match'), empty};
  }

  /* ── URL ───────────────────────────────────────────────── */
  const enc = g => g?.mode === 'sel' ? g.values.slice() : '*';
  const dec = (raw, allowed) => {
    if (raw === '*' || raw === undefined) return ALL();
    if (!Array.isArray(raw)) return ALL();
    return sel(raw.filter(x => typeof x === 'string' && (!allowed || allowed.includes(x))).slice(0, 200));
  };
  function serialize(s) {
    const gs = groups => Object.fromEntries(Object.entries(groups).filter(([, g]) => g.mode === 'sel').map(([k, g]) => [k, enc(g)]));
    return {v: VERSION, tr: {on: s.tren.on ? 1 : 0, g: gs(s.tren.groups)}, vi: {on: s.vias.on ? 1 : 0, g: gs(s.vias.groups)}, col: s.color, gr: s.grosor};
  }
  const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  function deserialize(raw) {
    const s = initial();
    if (!record(raw)) return s;
    if (record(raw.tr)) {
      s.tren.on = raw.tr.on === 1 || raw.tr.on === true;
      const g = record(raw.tr.g) ? raw.tr.g : {};
      s.tren.groups.familia = dec(g.familia, TREN.familias.map(f => f.id));
      s.tren.groups.marca = dec(g.marca, TREN.marca.map(f => f.id));
      for (const k of ['nucleo', 'red', 'turismo']) s.tren.groups[k] = dec(g[k]);
    }
    if (record(raw.vi)) {
      s.vias.on = !(raw.vi.on === 0 || raw.vi.on === false);
      const g = record(raw.vi.g) ? raw.vi.g : {};
      for (const [k, def] of Object.entries(GRUPOS_VIAS)) s.vias.groups[k] = dec(g[k], def.items.map(i => i.id));
    }
    if (COLOR.includes(raw.col)) s.color = raw.col;
    if (GROSOR.includes(raw.gr)) s.grosor = raw.gr;
    return s;
  }
  /* Migración controlada de enlaces v1 (tema exclusivo, claves k/st/d y filtros IGN donde [] = Todos).
     Lo que un enlace antiguo ya perdió (d sobrescrito por Demografía) no se reconstruye: se usa el valor por defecto. */
  const V1_GAUGE = {unknown: 'unknown', narrow: 'narrow', notApplicable: 'unknown', pending: 'unknown', other: 'other', mixed: 'mixed', '1000': '1000', '1435': '1435', '1668': '1668'};
  const V1_SERVICE = {highspeed: ['alta'], euromed: ['alta'], avant: ['avant'], 'md-conventional': ['regional'], alvia: ['intercity'], day: ['intercity'], 'commuter-metric': ['cercanias']};
  const V1_DIM = {perf: 'prestaciones', net: 'entidad', gauge: 'ancho'};
  function migrate(raw) {
    const notes = [];
    if (!record(raw)) return {state: initial(), notes, version: 0};
    if (raw.v === VERSION) return {state: deserialize(raw), notes, version: VERSION};
    if (raw.v !== undefined && raw.v !== 1) { notes.push('Versión de enlace desconocida: se abre la vista por defecto.'); return {state: initial(), notes, version: raw.v}; }
    const s = initial();
    const list = v => typeof v === 'string' ? v.split(',').filter(Boolean) : null;
    const arr = v => Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
    const t = raw.t;
    const keys = list(raw.k);
    if (t === 'corridors') {
      s.vias.on = true;
      if (keys) s.vias.groups.corredor = keys.length === CORREDOR.length ? ALL() : sel(keys.filter(k => CORREDOR.some(c => c.id === k)));
      const st = list(raw.st); if (st) s.vias.groups.estado = st.length === ESTADO.length ? ALL() : sel(st.filter(k => ESTADO.some(c => c.id === k)));
    } else if (t === 'brands') {
      s.tren.on = true; s.tren.groups.familia = sel(['alta']);
      if (keys) s.tren.groups.marca = keys.length === TREN.marca.length ? ALL() : sel(keys.filter(k => TREN.marca.some(m => m.id === k)));
    } else if (t === 'services') {
      s.tren.on = true;
      if (keys) {
        const fam = new Set(keys.flatMap(k => V1_SERVICE[k] || []));
        s.tren.groups.familia = sel([...fam]);
        // «euromed» sin «highspeed» solo pedía AVE Euromed: queda en AVE.
        if (keys.includes('euromed') && !keys.includes('highspeed')) s.tren.groups.marca = sel(['ave']);
      }
    } else if (t === 'tourism') {
      s.tren.on = true; s.tren.groups.familia = sel(['turistico']);
      if (keys) s.tren.groups.turismo = keys.length === 2 ? ALL() : sel(keys);
    } else if (t === 'transit') {
      s.tren.on = true; s.tren.groups.familia = sel(['cercanias', 'urbano']);
      notes.push('La antigua vista «Cercanías y redes urbanas» se abre en Tren con las dos familias.');
    } else if (t === 'servicios') {
      // Tema «Servicios» de las fases 5 y 6 (f = «marca:ave.avlo|nuc:10|…»): las marcas pasan a familias de Tren.
      s.tren.on = true;
      const f = Object.fromEntries(String(raw.f || '').split('|').filter(Boolean).map(x => x.split(':')).filter(x => x.length === 2).map(([d, v]) => [d, v.split('.').filter(Boolean)]));
      const ALTA = {ave: 'ave', 'ave-euromed': 'ave', avlo: 'avlo', iryo: 'iryo', ouigo: 'ouigo'};
      const FAM = {avant: 'avant', intercity: 'intercity', regional: 'regional', cercanias: 'cercanias', lujo: 'turistico', tematico: 'turistico'};
      if (f.marca?.length) {
        const fam = new Set(f.marca.map(m => ALTA[m] ? 'alta' : FAM[m]).filter(Boolean));
        if (fam.size) s.tren.groups.familia = sel([...fam]);
        const altas = [...new Set(f.marca.map(m => ALTA[m]).filter(Boolean))];
        if (altas.length) s.tren.groups.marca = sel(altas);
      }
      if (f.nuc?.length) s.tren.groups.nucleo = sel(f.nuc.map(n => 'renfe-' + n));
      if (Object.keys(f).some(d => !['marca', 'nuc'].includes(d))) notes.push('Los filtros de operador, familia, régimen y eje del antiguo tema «Servicios» no tienen equivalente en Tren: se abre con las marcas elegidas.');
    } else if (t === 'infra') {
      s.vias.on = true;
      notes.push('El antiguo tema «Infraestructura» se abre en «Vías»; los filtros por eje y línea de Adif no se conservan.');
    } else if (t === 'tent') {
      notes.push('La vista TEN-T ya no es un control independiente: se abre «Vías» sin filtros.');
    }
    // Filtros IGN v1 (arrays): [] significaba Todos.
    const g = arr(raw.gauge), e = arr(raw.electric), k = arr(raw.tracks);
    if (g.length) s.vias.groups.ancho = sel([...new Set(g.map(x => V1_GAUGE[x]).filter(Boolean))]);
    if (e.length) s.vias.groups.electrificacion = sel(e.filter(x => ['yes', 'no', 'unknown'].includes(x)));
    if (k.length) s.vias.groups.vias = sel(k);
    if (typeof raw.d === 'string' && V1_DIM[raw.d]) s.color = V1_DIM[raw.d];
    else if (t === 'all' && raw.d !== undefined) notes.push('El color del enlace antiguo se perdió al guardarlo: se usa «Prestaciones».');
    if (raw.w === 't') s.grosor = 'traffic';
    if (t && !['corridors', 'all', 'gauge', 'tent'].includes(t) && !g.length && !e.length && !k.length) s.vias.on = true;
    return {state: s, notes, version: 1};
  }

  const api = {VERSION, TREN, HIJOS, GRUPOS_VIAS, ANCHO, ENTIDAD, AMBITO, TIPO, PRESTACIONES, VELOCIDAD, CORREDOR, ESTADO, COLOR, GROSOR,
    ALL, sel, matchGroup, isEmpty, initial, clone, setLayer, setGroup, toggleValue, clearGroup, setColor, setGrosor,
    claseAncho, claseVelocidad, ambitoDe, segmentPasses, selectVias, facetCounts, metrics, routePasses, selectTren,
    serialize, deserialize, migrate};
  if (typeof module !== 'undefined') module.exports = api;
  root.AtlasEstado = api;
})(typeof window === 'undefined' ? globalThis : window);
