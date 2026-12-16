/* Teleindicador del Manual de ferrocarriles: salidas y llegadas de Renfe en directo a la derecha del hook del inicio.
   Dentro del hueco del hook (`.ferro-home__board`): controles, panel 2D (tabla HTML) y línea de estado,
   los tres con el mismo ancho. Sin WebGL: la versión 3D se retiró porque fallaba al cargar.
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
const FN = '/functions/v1/teleindicador';

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function rowState(r) {
  if (!r.live) return { text: 'Programado', short: 'Program.', cls: 'tl-led--dim' };
  if (r.est) return { text: 'Estimado ' + r.est, short: 'Est. ' + r.est, cls: 'tl-led--late' };
  return { text: 'En hora', short: 'En hora', cls: '' };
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
  const state = { stop: '60000', kind: 'arr' };   // llegadas: es donde Renfe publica retrasos en directo
  let stations = [], lastKeys = {}, timer = 0, alive = true;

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
    const dep = data.kind === 'dep', keys = {}; let live = 0;
    title.replaceChildren(dep ? 'Salidas' : 'Llegadas', el('small', null, dep ? 'Departures' : 'Arrivals'));
    H[1].firstChild.nodeValue = dep ? 'Destino' : 'Procedencia';
    H[1].querySelector('span').textContent = dep ? 'DESTINATION' : 'FROM';
    cap.textContent = data.station; clock.textContent = data.now;
    const trs = [];
    data.rows.slice(0, ROWS).forEach((r) => {
      const tr = el('tr'), key = state.kind + state.stop + r.number + r.time, st = rowState(r);
      const shown = r.place.split(' / ').map(abbr).join(' / ');
      const train = ((SHORT[r.product] || r.product) + '         ').slice(0, 9) + r.number;
      keys[key] = 1; if (r.live) live++;
      if (!lastKeys[key]) tr.className = 'is-new';
      tr.append(cell(r.time), cell(shown, '', shown !== r.place ? r.place : ''), cell(train), cell(st.text, st.cls, '', st.short));
      trs.push(tr);
    });
    if (trs.length) tbody.replaceChildren(...trs); else message(dep ? 'Sin más salidas próximas' : 'Sin más llegadas próximas');
    lastKeys = keys;
    const stale = data.rtError || data.feedAgeS == null || data.feedAgeS > 180;
    dot.classList.toggle('is-stale', !!stale);
    sText.textContent = stale
      ? 'Sin conexión con el tiempo real de Renfe: se muestra el horario programado'
      : 'Tiempo real de Renfe · ' + data.feedTime + (trs.length ? ' · ' + live + ' de ' + trs.length + ' trenes con dato en directo' : '');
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

  // El inicio sustituye el hook al navegar: si el hueco sale de la página, se para la recarga.
  const poll = setInterval(() => { if (!figure.isConnected) destroy(); }, 1000);

  function destroy() {
    if (!alive) return;
    alive = false; clearTimeout(timer); clearInterval(poll);
    root.remove(); figure.classList.remove('has-tl');
  }

  loadStations(); load();
  return { destroy };
}
