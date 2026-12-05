/* Teleindicador en 3D: carcasa colgada, cara impresa, matriz LED con bloom y cinta inferior animada.
   La tabla HTML sigue en el DOM para lectores de pantalla; esto es solo la representación visual.
   El lienzo puede ser más alto que el hueco del panel (en el manual empieza en el borde superior de la
   web): `insets` dice cuánto queda arriba y abajo, y los cables suben hasta salir por el borde. */
import * as T from '../vendor/three-0.186.1-sb3.min.js?v=a46808d7af';
import { createGrid, clearOn, markSlot, writeText, drawOff, drawOn, CHAR_W, CHAR_H, textWidth } from './led.js?v=0d4ea2be14';

const P = 6;                                   // píxeles de textura por punto LED
const M = 4, HEADER = 26, LABEL = 13, ROWS = 8, ROW_STEP = 15, GAP = 5;
export const COLS = [{ key: 'time', chars: 5 }, { key: 'place', chars: 18 }, { key: 'train', chars: 14 }, { key: 'state', chars: 14 }];
const slotW = (c) => c.chars * CHAR_W + 1;
const GRID_W = M * 2 + COLS.reduce((s, c) => s + slotW(c), 0) + GAP * (COLS.length - 1);
const FACE_TOP = HEADER + M;
const GRID_H = FACE_TOP + LABEL + ROWS * ROW_STEP - 2 + M;
const TICKER_H = 15;
const WORLD_W = 4.2, U = WORLD_W / GRID_W;      // unidades de escena por punto
const CLOCK_CHARS = 5, CLOCK_W = CLOCK_CHARS * CHAR_W + 1;

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

export function createBoard3D(container, { reducedMotion = false, insets = () => ({ top: 0, bottom: 0 }) } = {}) {
  let renderer;
  try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
  if (!renderer.getContext()) return null;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  renderer.domElement.className = 'board3d__canvas';
  container.appendChild(renderer.domElement);

  const scene = new T.Scene();
  renderer.setClearColor(0x000000, 0);   // sin fondo: se ve el del hook
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .55;

  const camera = new T.PerspectiveCamera(30, 1, .1, 200);

  /* ---------- Texturas ---------- */
  const grid = createGrid(GRID_W, GRID_H);
  const baseCv = canvas(GRID_W * P, GRID_H * P), ledCv = canvas(GRID_W * P, GRID_H * P);
  const baseTex = new T.CanvasTexture(baseCv), ledTex = new T.CanvasTexture(ledCv);
  for (const t of [baseTex, ledTex]) { t.colorSpace = T.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); }

  // Ranuras de los módulos LED: reloj y filas.
  const clockX = GRID_W - M - CLOCK_W, clockY = Math.round((HEADER - (CHAR_H + 2)) / 2);
  markSlot(grid, clockX, clockY, CLOCK_W, CHAR_H + 2);
  const slots = [];
  for (let r = 0; r < ROWS; r++) {
    let x = M; const y = FACE_TOP + LABEL + r * ROW_STEP;
    COLS.forEach((c) => { slots.push({ r, key: c.key, x, y, w: slotW(c), h: CHAR_H + 2, chars: c.chars }); markSlot(grid, x, y, slotW(c), CHAR_H + 2); x += slotW(c) + GAP; });
  }

  function drawBase(kind, station) {
    const ctx = baseCv.getContext('2d'), W = baseCv.width, dep = kind !== 'arr';
    ctx.fillStyle = '#111214'; ctx.fillRect(0, 0, W, baseCv.height);
    // Cabecera impresa: morado del manual con un brillo superior.
    const g = ctx.createLinearGradient(0, 0, 0, HEADER * P);
    g.addColorStop(0, '#93146f'); g.addColorStop(.5, '#81005e'); g.addColorStop(1, '#6a004d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, HEADER * P);
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(0, 0, W, 2);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, HEADER * P - 3, W, 3);
    ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
    ctx.font = `700 ${13 * P}px "Segoe UI", Arial, sans-serif`;
    const title = dep ? 'Salidas' : 'Llegadas', tx = M * P, ty = HEADER * P / 2 + P * .4;
    ctx.fillText(title, tx, ty);
    let x = tx + ctx.measureText(title).width + 3 * P;
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(x, ty - 5 * P, 2, 10 * P);
    x += 3 * P;
    ctx.font = `600 ${4.4 * P}px "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = '#fff'; ctx.fillText(dep ? 'DEPARTURES' : 'ARRIVALS', x, ty - 3 * P);
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = `600 ${5.8 * P}px "Segoe UI", Arial, sans-serif`;
    ctx.fillText(station, x, ty + 3.8 * P);
    // Hueco del reloj.
    ctx.fillStyle = '#0d0d0f'; roundRect(ctx, (clockX - 1) * P, (clockY - 1) * P, (CLOCK_W + 2) * P, (CHAR_H + 4) * P, P); ctx.fill();
    // Rótulos de columna impresos.
    const labels = { time: ['Hora', 'TIME'], place: dep ? ['Destino', 'DESTINATION'] : ['Procedencia', 'FROM'], train: ['Tren', 'TRAIN'], state: ['Estado', 'STATUS'] };
    slots.filter((s) => s.r === 0).forEach((s) => {
      ctx.fillStyle = '#f2f2f2'; ctx.font = `700 ${5.6 * P}px "Segoe UI", Arial, sans-serif`; ctx.textBaseline = 'alphabetic';
      ctx.fillText(labels[s.key][0], s.x * P, (FACE_TOP + 5.2) * P);
      ctx.fillStyle = '#b0b0b0'; ctx.font = `600 ${3.8 * P}px "Segoe UI", Arial, sans-serif`;
      ctx.fillText(labels[s.key][1], s.x * P, (FACE_TOP + 9.6) * P);
    });
    // Módulos: fondo de cada ranura y puntos apagados.
    ctx.fillStyle = '#232427';
    slots.forEach((s) => { roundRect(ctx, s.x * P - 2, s.y * P - 2, s.w * P + 4, s.h * P + 4, 3); ctx.fill(); });
    drawOff(ctx, grid, 0, 0, P);
    baseTex.needsUpdate = true;
  }

  let rowsNow = [], newRows = new Set(), wipeT = 1, wipeStart = 0, clockText = '--:--', altPhase = 0, lastAlt = 0;
  function fillGrid() {
    clearOn(grid);
    writeText(grid, clockX + 1, clockY + 1, clockText, CLOCK_CHARS, 1);
    rowsNow.forEach((row, r) => {
      slots.filter((s) => s.r === r).forEach((s) => {
        const v = row[s.key]; if (!v) return;
        const text = v.alts && v.alts.length > 1 ? v.alts[altPhase % v.alts.length] : v.text;
        writeText(grid, s.x + 1, s.y + 1, text, s.chars, v.color || 1);
      });
    });
  }
  function drawLed() {
    const ctx = ledCv.getContext('2d');
    ctx.clearRect(0, 0, ledCv.width, ledCv.height);
    const rowOf = (j) => { const k = j - (FACE_TOP + LABEL); return k < 0 ? -1 : Math.floor(k / ROW_STEP); };
    drawOn(ctx, grid, 0, 0, P, 1, (j) => !newRows.has(rowOf(j)));
    if (newRows.size) drawOn(ctx, grid, 0, 0, P, wipeT, (j) => newRows.has(rowOf(j)));
    ledTex.needsUpdate = true;
  }

  /* ---------- Cinta inferior (textura que se desplaza por puntos) ---------- */
  let tickerTex = null, tickerMesh = null, tickerDots = 1, tickerStep = 0;
  function buildTicker(text) {
    const tg = createGrid(textWidth(text) + 40, TICKER_H);
    markSlot(tg, 0, 0, tg.w, TICKER_H);
    writeText(tg, 20, 2, text, 400, 4);
    const cv = canvas(tg.w * P, TICKER_H * P), ctx = cv.getContext('2d');
    ctx.fillStyle = '#1c1d20'; ctx.fillRect(0, 0, cv.width, cv.height);
    drawOff(ctx, tg, 0, 0, P); drawOn(ctx, tg, 0, 0, P);
    if (tickerTex) tickerTex.dispose();
    tickerTex = new T.CanvasTexture(cv);
    tickerTex.colorSpace = T.SRGBColorSpace; tickerTex.wrapS = T.RepeatWrapping;
    tickerDots = tg.w;
    tickerTex.repeat.x = (GRID_W - M * 2) / tickerDots;
    tickerMesh.material.map = tickerTex; tickerMesh.material.needsUpdate = true;
  }

  /* ---------- Geometría ---------- */
  const faceW = GRID_W * U, faceH = GRID_H * U, tickH = TICKER_H * U, band = (TICKER_H + M + 2) * U;
  const totalH = faceH + band;
  const board = new T.Group();
  scene.add(board);
  const metal = new T.MeshStandardMaterial({ color: '#2a2c31', metalness: .9, roughness: .34 });
  const housing = new T.Mesh(new T.RoundedBoxGeometry(faceW + .2, totalH + .2, .26, 6, .07), metal);
  board.add(housing);
  const zFace = .131;
  const inner = new T.Mesh(new T.PlaneGeometry(faceW + .04, totalH + .04), new T.MeshStandardMaterial({ color: '#0e0f11', roughness: .85, metalness: .2 }));
  inner.position.z = zFace - .002; board.add(inner);

  const faceY = totalH / 2 - faceH / 2;
  const faceMesh = new T.Mesh(new T.PlaneGeometry(faceW, faceH), new T.MeshBasicMaterial({ map: baseTex, toneMapped: false, color: new T.Color(.84, .84, .84) }));
  faceMesh.position.set(0, faceY, zFace); board.add(faceMesh);
  const ledMat = new T.MeshBasicMaterial({ map: ledTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
  ledMat.color.setScalar(1.45);
  const ledMesh = new T.Mesh(new T.PlaneGeometry(faceW, faceH), ledMat);
  ledMesh.position.set(0, faceY, zFace + .001); board.add(ledMesh);

  const tickMat = new T.MeshBasicMaterial({ toneMapped: false });
  tickMat.color.setScalar(1.3);
  tickerMesh = new T.Mesh(new T.PlaneGeometry(faceW - M * 2 * U, tickH), tickMat);
  tickerMesh.position.set(0, -totalH / 2 + band / 2 + U, zFace); board.add(tickerMesh);

  // Cristal frontal: refleja el entorno con poca opacidad.
  const glass = new T.Mesh(new T.PlaneGeometry(faceW + .06, totalH + .06), new T.MeshPhysicalMaterial({
    color: '#ffffff', roughness: .12, metalness: 0, transparent: true, opacity: .02, envMapIntensity: .4, depthWrite: false
  }));
  glass.position.z = zFace + .012; board.add(glass);

  // Cables y anclajes de suspensión: tan largos que siempre salen por el borde superior del lienzo.
  const ROD = 80;
  const rodGeo = new T.CylinderGeometry(.018, .018, ROD, 12);
  [-1, 1].forEach((sgn) => {
    const rod = new T.Mesh(rodGeo, metal); rod.position.set(sgn * faceW * .33, totalH / 2 + .1 + ROD / 2, -.02); board.add(rod);
    const clamp = new T.Mesh(new T.RoundedBoxGeometry(.16, .09, .16, 3, .02), metal); clamp.position.set(sgn * faceW * .33, totalH / 2 + .13, -.02); board.add(clamp);
  });

  scene.add(new T.AmbientLight('#ffffff', .25));
  const key = new T.DirectionalLight('#dfe8ff', 1.35); key.position.set(-3, 4, 5); scene.add(key);
  const rim = new T.DirectionalLight('#ffd9a8', .5); rim.position.set(4, 2, -2); scene.add(rim);
  const amber = new T.PointLight('#ff9a2e', 1.4, 4.5, 1.6); amber.position.set(0, -totalH / 2 - .35, .55); scene.add(amber);

  /* ---------- Posproceso ---------- */
  const composer = new T.EffectComposer(renderer);
  composer.addPass(new T.RenderPass(scene, camera));
  const bloom = new T.UnrealBloomPass(new T.Vector2(512, 512), .55, .35, .9);
  composer.addPass(bloom);
  composer.addPass(new T.OutputPass());

  /* ---------- Cámara: punto de vista de viajero, con paralaje suave ---------- */
  const target = new T.Vector3(0, 0, 0), pointer = new T.Vector2(), look = new T.Vector2();
  let baseDist = 8;
  function fit() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); composer.setSize(w, h); bloom.setSize(w, h);
    // Hueco que ocupan los controles (arriba) y el estado (abajo): el panel se encaja en el resto.
    const ins = insets(), availH = Math.max(120, h - ins.top - ins.bottom);
    camera.aspect = w / h;
    camera.setViewOffset(w, h, 0, -(ins.top - ins.bottom) / 2, w, h);
    camera.updateProjectionMatrix();
    const v = T.MathUtils.degToRad(camera.fov), hz = 2 * Math.atan(Math.tan(v / 2) * camera.aspect);
    // Ancho: el panel ocupa el ancho del hueco con margen. Alto: cabe en el hueco disponible, no en todo el lienzo.
    baseDist = Math.max(((faceW + .5) / 2) / Math.tan(hz / 2), ((totalH + .35) / 2) / Math.tan(v / 2) * (h / availH));
    loop();
  }
  function place(t) {
    const sway = reducedMotion ? 0 : Math.sin(t * .00025) * .04;
    look.lerp(pointer, reducedMotion ? 1 : .025);   // seguimiento lento del ratón: movimiento suave
    // Sin cabeceo (la cámara y el punto al que mira están a la misma altura): los cables bajan verticales
    // desde el borde de la web. El giro lateral y el paralaje no los inclinan.
    const y = look.y * .08;
    camera.position.set(-.55 + look.x * .2 + sway, y, baseDist);
    target.set(0, y, 0);
    camera.lookAt(target);
  }
  function onPointer(e) {
    if (reducedMotion) return;
    const r = container.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width - .5) * 2, -((e.clientY - r.top) / r.height - .5) * 2);
  }
  window.addEventListener('pointermove', onPointer, { passive: true });

  /* ---------- Bucle: solo con el panel visible ---------- */
  let visible = true, raf = 0, lastTick = 0;
  const io = new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) loop(); }, { threshold: 0 });
  io.observe(container);
  const ro = new ResizeObserver(fit); ro.observe(container);
  const onVis = () => { if (!document.hidden) loop(); };
  document.addEventListener('visibilitychange', onVis);

  function loop() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }
  function frame(t) {
    if (!visible || document.hidden) return;
    if (!reducedMotion && tickerTex && t - lastTick > 45) {
      tickerStep = (tickerStep + 1) % tickerDots; tickerTex.offset.x = tickerStep / tickerDots; lastTick = t;
    }
    if (t - lastAlt > 4000 && rowsNow.some((r) => r.place && r.place.alts)) {
      lastAlt = t; altPhase++; fillGrid(); if (wipeT >= 1) drawLed();
    }
    if (wipeT < 1) {
      wipeT = Math.min(1, (t - wipeStart) / 650);
      wipeT = Math.floor(wipeT * 24) / 24;           // el barrido avanza por columnas, no suave
      if (wipeT >= 1) newRows.clear();
      drawLed();
    }
    place(t);
    composer.render();

    if (!reducedMotion || wipeT < 1) raf = requestAnimationFrame(frame);
  }

  let lastKind = null, lastStation = null, lastKeys = new Set(), tickerText = '';
  return {
    update(data) {
      if (data.kind !== lastKind || data.station !== lastStation) {
        drawBase(data.kind, data.station);
        lastKind = data.kind; lastStation = data.station; lastKeys = new Set();
      }
      clockText = data.now || '--:--';
      const keys = new Set(data.rows.map((r) => r.key));
      newRows = new Set(data.rows.map((r, i) => (lastKeys.has(r.key) ? -1 : i)).filter((i) => i >= 0));
      lastKeys = keys;
      rowsNow = data.rows;
      fillGrid();
      if (newRows.size && !reducedMotion) { wipeT = 0; wipeStart = performance.now(); } else { newRows.clear(); wipeT = 1; }
      drawLed();
      if (data.ticker !== tickerText) { tickerText = data.ticker; buildTicker(tickerText); }
      loop();
    },
    resize: fit,
    destroy() {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVis);
      composer.dispose(); pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
    }
  };
}
