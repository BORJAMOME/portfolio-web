/* Matriz LED del teleindicador: fuente de 5×7 puntos, rejilla y dibujo en canvas. Sin DOM salvo el canvas. */

// Cada glifo: 7 filas de 5 puntos (1 = encendido). Mayúsculas, como en los paneles.
const G = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01110 10001 10000 10000 10000 10001 01110', D: '11100 10010 10001 10001 10001 10010 11100',
  E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '01110 00100 00100 00100 00100 00100 01110', J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 10001 11001 10101 10011 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
  W: '10001 10001 10001 10101 10101 10101 01010', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 10001 01010 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110',
  2: '01110 10001 00001 00010 00100 01000 11111', 3: '11111 00010 00100 00010 00001 10001 01110',
  4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110',
  6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000',
  8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00010 01100',
  ':': '00000 01100 01100 00000 01100 01100 00000', '.': '00000 00000 00000 00000 00000 01100 01100',
  ',': '00000 00000 00000 00000 01100 00100 01000', '-': '00000 00000 00000 11111 00000 00000 00000',
  '/': '00000 00001 00010 00100 01000 10000 00000', '(': '00010 00100 01000 01000 01000 00100 00010',
  ')': '01000 00100 00010 00010 00010 00100 01000', "'": '01100 00100 01000 00000 00000 00000 00000',
  '·': '00000 00000 00000 01100 01100 00000 00000', '+': '00000 00100 00100 11111 00100 00100 00000',
  '?': '01110 10001 00001 00010 00100 00000 00100', ' ': '00000 00000 00000 00000 00000 00000 00000'
};
// Diacríticos: dos filas por encima del glifo (o por debajo, la cedilla).
const MARK = { '́': ['00010', '00100'], '̀': ['01000', '00100'], '̃': ['01101', '10110'],
  '̈': ['00000', '01010'], '̂': ['00100', '01010'] };
const CEDILLA = ['00100', '01000'];

export const CHAR_W = 6;   // 5 puntos + 1 de separación
export const CHAR_H = 11;  // 2 de acento + 7 + 2 por debajo
const BASE = 2;            // fila donde empieza el glifo

const cache = new Map();
function bitmap(ch) {
  if (cache.has(ch)) return cache.get(ch);
  const parts = ch.normalize('NFD');
  const base = G[parts[0]] ? parts[0] : (G[parts[0].toUpperCase()] ? parts[0].toUpperCase() : '?');
  const rows = Array.from({ length: CHAR_H }, () => '00000');
  G[base].split(' ').forEach((r, i) => { rows[BASE + i] = r; });
  for (const m of parts.slice(1)) {
    if (MARK[m]) { rows[0] = MARK[m][0]; rows[1] = MARK[m][1]; }
    if (m === '̧') { rows[BASE + 7] = CEDILLA[0]; rows[BASE + 8] = CEDILLA[1]; }
  }
  cache.set(ch, rows);
  return rows;
}

/** Rejilla de puntos: on = color encendido (0 apagado), slot = hay módulo LED. */
export function createGrid(w, h) {
  return { w, h, on: new Uint8Array(w * h), slot: new Uint8Array(w * h) };
}
export function clearOn(grid) { grid.on.fill(0); }
export function markSlot(grid, x, y, w, h) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < grid.w && j < grid.h) grid.slot[j * grid.w + i] = 1;
}
/** Escribe texto en la rejilla; devuelve los puntos usados. color: 1 ámbar, 2 retraso, 3 atenuado, 4 rojo. */
export function writeText(grid, x, y, text, maxChars, color) {
  const chars = [...String(text).toLocaleUpperCase('es-ES')].slice(0, maxChars);
  chars.forEach((ch, k) => {
    const rows = bitmap(ch);
    for (let j = 0; j < CHAR_H; j++) for (let i = 0; i < 5; i++) {
      if (rows[j][i] !== '1') continue;
      const gx = x + k * CHAR_W + i, gy = y + j;
      if (gx < grid.w && gy < grid.h) grid.on[gy * grid.w + gx] = color;
    }
  });
  return chars.length * CHAR_W;
}
export function textWidth(text) { return [...String(text)].length * CHAR_W; }

/* Sprites de un punto: núcleo nítido y halo corto (el bloom 3D añade el resto). */
export const COLORS = { 1: [255, 174, 26], 2: [255, 128, 64], 3: [181, 162, 131], 4: [255, 58, 47] };
function sprite(p, rgb, lit, glow) {
  const s = Math.ceil(p * (glow ? 3 : 1)), c = document.createElement('canvas');
  c.width = c.height = s;
  const x = c.getContext('2d'), m = s / 2, g = x.createRadialGradient(m, m, 0, m, m, glow ? s / 2 : p * .46);
  if (!lit) {
    g.addColorStop(0, 'rgba(70,68,64,1)'); g.addColorStop(.75, 'rgba(46,45,43,1)'); g.addColorStop(1, 'rgba(46,45,43,0)');
  } else if (glow) {
    g.addColorStop(0, `rgba(${rgb},.32)`); g.addColorStop(.35, `rgba(${rgb},.12)`); g.addColorStop(1, `rgba(${rgb},0)`);
  } else {
    const hot = rgb.split(',').map((v) => Math.min(255, +v + 70)).join(',');
    g.addColorStop(0, `rgba(${hot},1)`); g.addColorStop(.55, `rgba(${rgb},1)`); g.addColorStop(.8, `rgba(${rgb},.85)`); g.addColorStop(1, `rgba(${rgb},0)`);
  }
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  return c;
}
const spriteCache = new Map();
function spritesFor(p) {
  if (!spriteCache.has(p)) {
    const set = { off: sprite(p, '', false, false) };
    for (const [k, v] of Object.entries(COLORS)) set[k] = { core: sprite(p, v.join(','), true, false), glow: sprite(p, v.join(','), true, true) };
    spriteCache.set(p, set);
  }
  return spriteCache.get(p);
}

/** Dibuja los puntos apagados (base impresa) de la rejilla. */
export function drawOff(ctx, grid, ox, oy, p) {
  const s = spritesFor(p).off;
  for (let j = 0; j < grid.h; j++) for (let i = 0; i < grid.w; i++) {
    if (grid.slot[j * grid.w + i]) ctx.drawImage(s, ox + i * p, oy + j * p);
  }
}
/** Dibuja los puntos encendidos; reveal (0–1) limita las columnas visibles para el barrido. */
export function drawOn(ctx, grid, ox, oy, p, reveal = 1, rowFilter = null) {
  const set = spritesFor(p), maxX = Math.ceil(grid.w * reveal), gs = set[1].glow.width, d = (gs - p) / 2;
  for (const pass of ['glow', 'core']) {
    ctx.globalCompositeOperation = pass === 'glow' ? 'lighter' : 'source-over';
    for (let j = 0; j < grid.h; j++) {
      if (rowFilter && !rowFilter(j)) continue;
      for (let i = 0; i < maxX; i++) {
        const c = grid.on[j * grid.w + i];
        if (!c) continue;
        if (pass === 'glow') ctx.drawImage(set[c].glow, ox + i * p - d, oy + j * p - d);
        else ctx.drawImage(set[c].core, ox + i * p, oy + j * p);
      }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}
