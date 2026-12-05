/* Teleindicador del Manual de ferrocarriles: salidas y llegadas de Renfe en directo a la derecha del hook del inicio.
   - Dentro del hueco del hook (`.ferro-home__board`): controles, tabla HTML (lectura accesible y respaldo) y línea de estado.
   - Fuera, en el documento: la escena 3D (`board3d.js`), una capa sin eventos que empieza en el borde superior
     de la web para que los cables del panel nazcan ahí. Se alinea con ese hueco y se destruye con él.
   Los datos los da la Edge Function `teleindicador` (supabase/functions/teleindicador) con la sesión del usuario. */

const SHORT = { 'Intercity': 'INTCITY', 'AVE Euromed': 'EUROMED', 'AVANT EXP': 'AVANT EX' };
const ABBR = [
  [/-Clara Campoamor$/, ''], [/-Almudena Grandes$/, ''], [/^Madrid-Puerta de Atocha/, 'Madrid-P. Atocha'],
  [/Madrid-Atocha Cercanías/, 'Madrid-Atocha Cerc.'], [/Intermod\. Abando Indalecio Prieto/, 'Abando'],
  [/Joaquín Sorolla/, 'J. Sorolla'], [/Santa Justa/, 'Sta. Justa'], [/María Zambrano/, 'M. Zambrano'],
  [/Alicante\/Alacant-Terminal/, 'Alicante T.'], [/-Daniel Castelao$/, ''], [/Campo Grande/, 'C. Grande'],
  [/Príncipe Pío/, 'P. Pío'], [/Rosa Manzano/, 'R. Manzano'], [/Sanz Crespo/, 'S. Crespo'], [/ de la /, ' la ']
];
const abbr = (name) => ABBR.reduce((s, r) => s.replace(r[0], r[1]), name);
const ROWS = 8;
const MIN_3D = 560;   // ancho mínimo del hueco para el panel 3D; por debajo se ve la tabla
const FN = '/functions/v1/teleindicador';

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function rowState(r) {
  if (!r.live) return { text: 'Programado', short: 'Program.', cls: 'tl-led--dim', color: 3 };
  if (r.est) return { text: 'Estimado ' + r.est, short: 'Est. ' + r.est, cls: 'tl-led--late', color: 2 };
  return { text: 'En hora', short: 'En hora', cls: '', color: 1 };
}
function cell(text, extra, title, short) {
  const td = el('td'), sp = el('span', 'tl-led' + (extra ? ' ' + extra : ''));
  if (short && short !== text) {
    const a = el('span', 'tl-long', text), b = el('span', 'tl-short', short);
    b.setAttribute('aria-hidden', 'true'); sp.append(a, b);
  } else sp.textContent = text;
  if (title) td.title = title;
  td.appendChild(sp); return td;
}

/** figure: el hueco del hook (`[data-home-board]`). opts.api(path) → Promise<JSON> con la sesión del área privada. */
export function mount(figure, opts) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state = { stop: '60000', kind: 'arr' };   // llegadas: es donde Renfe publica retrasos en directo
  let stations = [], lastKeys = {}, timer = 0, board3d = null, lamp = null, lastData = null, alive = true, stage = null, slot = null;

  /* ---------- DOM dentro del hueco ---------- */
  const root = el('div', 'tl');
  const bar = el('div', 'tl-toolbar');
  const seg = el('div', 'tl-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Tipo de panel');
  const kinds = [['arr', 'Llegadas'], ['dep', 'Salidas']].map(([k, t]) => {
    const b = el('button', null, t); b.type = 'button'; b.dataset.kind = k; b.setAttribute('aria-pressed', String(k === state.kind)); return b;
  });
  seg.append(...kinds);
  const chips = [['60000', 'Atocha'], ['17000', 'Chamartín']].map(([id, t]) => {
    const b = el('button', 'tl-chip', t); b.type = 'button'; b.dataset.stop = id; b.setAttribute('aria-pressed', String(id === state.stop)); return b;
  });
  const search = el('label', 'tl-search'), sLabel = el('span', 'tl-vh', 'Otra estación'), input = el('input'), list = el('datalist');
  const listId = 'tl-stations-' + Math.random().toString(36).slice(2, 8);
  input.setAttribute('list', listId); list.id = listId; input.placeholder = 'Otra estación…'; input.autocomplete = 'off';
  search.append(sLabel, input);
  bar.append(seg, ...chips, search, list);

  const board = el('section', 'tl-board'); board.setAttribute('aria-labelledby', 'tl-title');
  const head = el('div', 'tl-board__bar'), title = el('h2', 'tl-board__title'), clock = el('span', 'tl-board__clock', '--:--');
  title.id = 'tl-title'; clock.setAttribute('aria-label', 'Hora de Madrid');
  head.append(title, clock);
  const table = el('table'), cap = el('caption', null, 'Cargando horarios de Renfe…');
  const thead = el('thead'), trh = el('tr'), tbody = el('tbody');
  const H = [['Hora', 'TIME', 'tl-c-hora'], ['Procedencia', 'FROM', 'tl-c-dest'], ['Tren', 'TRAIN', 'tl-c-tren'], ['Estado', 'STATUS', 'tl-c-obs']]
    .map(([a, b, c]) => { const th = el('th', c, a); th.scope = 'col'; th.appendChild(el('span', null, b)); trh.appendChild(th); return th; });
  thead.appendChild(trh); table.append(cap, thead, tbody);
  board.append(head, table);

  const status = el('p', 'tl-status'), dot = el('span', 'tl-dot'), sText = el('span', null, 'Conectando con Renfe…');
  dot.setAttribute('aria-hidden', 'true'); sText.setAttribute('role', 'status');
  status.append(dot, sText);
  root.append(bar, board, status);
  figure.classList.add('has-tl');
  figure.appendChild(root);

  /* ---------- Datos ---------- */
  function message(text) {
    const tr = el('tr', 'tl-msg'), td = cell(text); td.colSpan = 4; tr.appendChild(td); tbody.replaceChildren(tr);
  }
  function paint(data) {
    lastData = data;
    const dep = data.kind === 'dep', keys = {}; let live = 0;
    title.replaceChildren(dep ? 'Salidas' : 'Llegadas', el('small', null, dep ? 'Departures' : 'Arrivals'));
    H[1].firstChild.nodeValue = dep ? 'Destino' : 'Procedencia';
    H[1].querySelector('span').textContent = dep ? 'DESTINATION' : 'FROM';
    cap.textContent = data.station; clock.textContent = data.now;
    const rows3d = [], trs = [];
    data.rows.slice(0, ROWS).forEach((r) => {
      const tr = el('tr'), key = state.kind + state.stop + r.number + r.time, st = rowState(r);
      const shown = r.place.split(' / ').map(abbr).join(' / ');
      const train = ((SHORT[r.product] || r.product) + '         ').slice(0, 9) + r.number;
      keys[key] = 1; if (r.live) live++;
      if (!lastKeys[key]) tr.className = 'is-new';
      tr.append(cell(r.time), cell(shown, '', shown !== r.place ? r.place : ''), cell(train), cell(st.text, st.cls, '', st.short));
      trs.push(tr);
      const alts = shown.length > 18 && shown.includes(' / ') ? shown.split(' / ') : null;
      rows3d.push({ key, time: { text: r.time }, place: { text: shown, alts }, train: { text: train }, state: { text: st.text, color: st.color } });
    });
    if (trs.length) tbody.replaceChildren(...trs); else message(dep ? 'Sin más salidas próximas' : 'Sin más llegadas próximas');
    lastKeys = keys;
    const stale = data.rtError || data.feedAgeS == null || data.feedAgeS > 180;
    dot.classList.toggle('is-stale', !!stale);
    if (lamp) lamp.setState(stale ? 'stale' : 'live');
    sText.textContent = stale
      ? 'Sin conexión con el tiempo real de Renfe: se muestra el horario programado'
      : 'Tiempo real de Renfe · ' + data.feedTime + (trs.length ? ' · ' + live + ' de ' + trs.length + ' trenes con dato en directo' : '');
    const ticker = data.station + '   ·   ' + (dep ? 'Próximas salidas' : 'Próximas llegadas') + '   ·   Solo trenes de Renfe   ·   Fuente: Renfe Data   ·   ';
    if (board3d) board3d.update({ kind: data.kind, station: data.station, now: data.now, rows: rows3d, ticker });
  }
  function load() {
    clearTimeout(timer);
    if (!alive) return;
    const want = state.stop + state.kind;
    opts.api(FN + '?stop=' + encodeURIComponent(state.stop) + '&kind=' + state.kind)
      .then((d) => { if (!alive || want !== state.stop + state.kind) return; if (!d || !Array.isArray(d.rows)) throw new Error('Respuesta no válida'); paint(d); timer = setTimeout(load, 30000); })
      .catch(() => { if (!alive) return; message('No se pudo leer el panel de Renfe'); sText.textContent = 'Sin datos de Renfe en este momento. Se reintentará en 30 s.'; dot.classList.add('is-stale'); timer = setTimeout(load, 30000); });
  }
  function loadStations() {
    opts.api(FN + '?stations=1').then((rows) => {
      if (!alive || !Array.isArray(rows)) return;
      stations = rows;
      list.replaceChildren(...rows.map((s) => { const o = el('option'); o.value = s.name; return o; }));
    }).catch(() => {});
  }
  function setStop(id) {
    state.stop = id; lastKeys = {};
    chips.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.stop === id)));
    load();
  }
  kinds.forEach((b) => b.addEventListener('click', () => {
    state.kind = b.dataset.kind; lastKeys = {};
    kinds.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    load();
  }));
  chips.forEach((b) => b.addEventListener('click', () => { input.value = ''; setStop(b.dataset.stop); }));
  input.addEventListener('change', () => {
    const v = input.value.trim().toLowerCase(), hit = stations.find((s) => s.name.toLowerCase() === v);
    if (hit) setStop(hit.id);
  });

  /* ---------- Escena 3D: capa del documento alineada con el hueco ---------- */
  // Rectángulo del hueco en coordenadas del documento; la capa va de y = 0 hasta su borde inferior.
  function frame() {
    const r = figure.getBoundingClientRect();
    return { left: r.left + scrollX, top: r.top + scrollY, width: r.width, bottom: r.bottom + scrollY };
  }
  let last = '';
  function placeStage() {
    if (!stage) return;
    const f = frame(), key = [f.left, f.top, f.width, f.bottom].map(Math.round).join();
    if (key === last) return;
    last = key;
    // CSSOM (no atributo style): compatible con la CSP del área privada.
    Object.assign(slot.style, { left: f.left + 'px', width: f.width + 'px', height: f.bottom + 'px' });
    // Con `zoom` en la raíz (ampliación CSS) las medidas salen escaladas: se corrige con la escala real.
    const k = slot.getBoundingClientRect().width / f.width;
    if (k > 0 && Math.abs(k - 1) > .01) Object.assign(slot.style, { left: f.left / k + 'px', width: f.width / k + 'px', height: f.bottom / k + 'px' });
    stage.style.height = slot.style.height;
    if (board3d) board3d.resize();
  }
  function insets() {
    const f = frame(), fr = figure.getBoundingClientRect(), tb = bar.getBoundingClientRect(), st = status.getBoundingClientRect();
    return { top: f.top + (tb.bottom - fr.top) + 14, bottom: fr.bottom - st.top + 10 };
  }
  async function sync3d() {
    if (!alive) return;
    // El CSS puede desactivarlo (--tl-3d: 0) cuando el hueco no está al lado del texto.
    const want = figure.clientWidth >= MIN_3D && getComputedStyle(figure).getPropertyValue('--tl-3d').trim() !== '0' && !!window.WebGLRenderingContext;
    if (want && !board3d) {
      // Capa a todo el ancho que recorta lo que sobresalga (nunca crea scroll horizontal) y, dentro, el hueco del panel.
      // z-index 0: por encima del fondo de la página, por debajo del hueco (z-index 1), así controles y estado tapan los cables.
      stage = el('div', 'tl-stage'); stage.setAttribute('aria-hidden', 'true'); slot = el('div');
      Object.assign(stage.style, { position: 'absolute', top: '0px', left: '0px', right: '0px', overflow: 'hidden', zIndex: '0', pointerEvents: 'none' });
      Object.assign(slot.style, { position: 'absolute', top: '0px' });
      stage.appendChild(slot); document.body.appendChild(stage);
      last = ''; placeStage();
      try {
        const mod = await import('./board3d.js?v=85c7bb4555');
        if (!alive) return;
        board3d = mod.createBoard3D(slot, { reducedMotion: reduced, insets });
      } catch (e) { board3d = null; }
      if (!board3d) { stage.remove(); stage = slot = null; return; }
      figure.classList.add('is-3d');
      try { lamp = (await import('./lamp.js?v=4d33f5aec5')).createLamp(dot, { reducedMotion: reduced }); } catch (e) { lamp = null; }
      dot.classList.toggle('has-lamp', !!lamp);
      if (lastData) paint(lastData);
    } else if (!want && board3d) teardown3d();
  }
  function teardown3d() {
    if (board3d) board3d.destroy();
    if (lamp) lamp.destroy();
    if (stage) stage.remove();
    board3d = lamp = stage = slot = null;
    figure.classList.remove('is-3d'); dot.classList.remove('has-lamp');
  }
  // Seguimiento barato: posición del hueco (cambia con el contenido de encima) y si sigue en la página.
  const poll = setInterval(() => { if (!figure.isConnected) return destroy(); placeStage(); }, 250);
  let rz = 0;
  const ro = new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => { sync3d(); placeStage(); }, 120); });
  ro.observe(figure);

  function destroy() {
    if (!alive) return;
    alive = false; clearTimeout(timer); clearInterval(poll); ro.disconnect(); teardown3d();
    root.remove(); figure.classList.remove('has-tl');
  }

  loadStations(); load(); sync3d();
  return { destroy };
}
