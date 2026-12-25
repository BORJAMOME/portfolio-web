/* ═══════════════════════════════════════════════
   manual-estudio/repaso-figuras.js: figuras de las tarjetas del Repaso, en SVG sin estilos en línea
   ─────────────────────────────────────────────────
   MERepasoFiguras.figura(f, compacta): f viene de la tarjeta ({ tipo, … }) y todo su texto se escapa; un tipo desconocido no
   pinta nada. W es el ancho real al que se dibuja, para que el texto nunca se encoja. mapa(m) deja el contorno y la red.
   ═══════════════════════════════════════════════ */
window.MERepasoFiguras = (function () {
  'use strict';
  /* Escapa y evita que se partan «72 %» o «B-C» a final de línea. */
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/(\d) (%|km\b|c€|€|M€|M\b|mm\b|min\b|h\b|millones\b)/g, '$1\u00a0$2').replace(/\b([A-C])-([A-C])\b/g, '$1\u2060-\u2060$2');
  let W = 516, C = false, MAPA = null;
  const num = (x, d = 0) => { const [e, f] = Math.abs(x).toFixed(d).split('.'); return (x < 0 && +Math.abs(x).toFixed(d) ? '−' : '') + e.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (f ? ',' + f : ''); };
  const hh = (h) => `${Math.floor(h + 1e-6)}:${String(Math.round((h + 1e-6) % 1 * 60) % 60).padStart(2, '0')}`;
  const lienzo = (h, alt, s, w = W) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(alt)}">${s}</svg>`;
  const trazo = (d) => String(d || '').replace(/[^MLZ0-9., -]/g, '');
  const T = (x, y, t, c = '') => `<text class="${c}" x="${x}" y="${y}">${esc(t)}</text>`;

  /* Una línea con un tramo de vía doble y otro de vía única. */
  function vias(f) {
    const x = W * f.doble / f.total, v = (a, b, y) => `<path class="durmientes" d="M${a + 3} ${y + 6}H${b}"/><path class="riel" d="M${a} ${y}H${b}"/>`;
    return lienzo(158, `Línea de ${f.total} km: ${f.doble} con vía doble y ${f.total - f.doble} con vía única.`, `${T(0, 18, `${f.doble} km de vía doble`, 'fuerte')}${T(W, 18, `${f.total - f.doble} km de vía única`, 'fuerte e')}${v(0, x, 46)}${v(0, W, 82)}<path class="riel" d="M${x} 46L${x + 34} 82"/><path class="cota" d="M1 121v14M1 128H${W - 1}M${W - 1} 121v14"/><text class="m halo g" x="${W / 2}" y="135">${esc(f.total)} km de línea</text>`);
  }
  function asientos(f) {
    const n = f.est.length - 1, x0 = 78, p = (W - x0 - 8) / n;
    return lienzo(30 + f.filas.length * 38, f.filas.map((r, i) => `Asiento ${i + 1}: ${r.map(([q, a, b]) => `${q} de ${f.est[a]} a ${f.est[b]}`).join(' y ')}`).join('. ') + '.', f.est.map((e, i) => T(x0 + i * p, 16, e, 'm fuerte') + `<path class="guia" d="M${x0 + i * p} 24V${26 + f.filas.length * 38}"/>`).join('') + f.filas.map((r, i) => { const y = 28 + i * 38; return T(0, y + 21, `Asiento ${i + 1}`, 'ts') + r.map(([q, a, b], j) => `<rect class="${j ? 's3' : 'barra'}" x="${x0 + a * p + 2}" y="${y}" width="${(b - a) * p - 4}" height="30" rx="4"/><text class="tb m" x="${x0 + (a + b) / 2 * p}" y="${y + 20}">${esc(q)}</text>`).join(''); }).join(''));
  }
  function perfil(f) {
    const ancho = W, alto = C ? 74 : f.bajo ? 92 : 124, base = alto + 30, km = f.tramos.reduce((s, t) => s + t.km, 0), min = Math.min(...f.tramos.map((t) => t.v));
    let x = 0, s = `<rect class="techo" x="0" y="${base - alto}" width="${ancho}" height="${alto}"/>${T(0, 20, `${f.plazas} plazas`, 'ts')}${T(W, 20, 'viajeros a bordo', 'ts e')}`, pie = '';
    if (f.bajo) s = s.replace(/<text class="ts e".*$/, '');
    f.tramos.forEach((t, i) => {
      const w = ancho * t.km / km, h = alto * t.v / f.plazas, cabe = h > 30;
      if (f.hueco && t.v === min) s += `<rect class="hueco" x="${x + 2}" y="${base - alto}" width="${w - 2}" height="${alto - h - 2}"/>`;
      s += `<rect class="barra" x="${x}" y="${base - h}" width="${w - (i < f.tramos.length - 1 ? 2 : 0)}" height="${h}"/>${T(x + w / 2, cabe ? base - h / 2 + 8 : base - h - 8, t.v, `m g ${cabe ? 'tb' : ''}`)}`;
      pie += `<circle class="est" cx="${Math.max(x, 6)}" cy="${base + 12}" r="6"/>${T(x, base + 38, f.est[i])}${T(x + w / 2, base + 38, `${t.km} km`, 'm ts')}`;
      x += w;
    });
    const alt = `Perfil de carga, ${f.plazas} plazas. ` + f.tramos.map((t, i) => `De ${f.est[i]} a ${f.est[i + 1]}: ${t.v} viajeros a bordo en ${t.km} km`).join('. ') + '.';
    return lienzo(base + 44, alt, `${s}<path class="suelo" d="M6 ${base + 12}H${ancho - 6}"/>${pie}<circle class="est" cx="${ancho - 6}" cy="${base + 12}" r="6"/>${T(ancho, base + 38, f.est.at(-1), 'e')}`);
  }
  function perfiles(f) {
    const w = W; W = (w - 28) / 2;
    const s = `<div class="par">${f.items.map((i) => `<div><p class="tren">${esc(i.n)}</p>${perfil({ ...i, plazas: f.plazas, bajo: 1 })}</div>`).join('')}</div>`;
    W = w; return s;
  }
  function regla(f) {
    const x = (v) => 6 + (W - 12) * v, y = 26 + f.marcas.length * 27;
    // De derecha a izquierda: así ninguna línea cruza la etiqueta de otra marca.
    const m = [...f.marcas].sort((a, b) => b.v - a.v).map((k, i) => { const fin = k.v > 0.5; return `<path class="marca" d="M${x(k.v)} ${12 + i * 27}V${y}"/><circle class="punto" cx="${x(k.v)}" cy="${y}" r="7"/>${T(x(k.v) + (fin ? -10 : 10), 19 + i * 27, `${k.t}: ${Math.round(k.v * 100)} %`, fin ? 'e' : '')}`; }).join('');
    return lienzo(y + 32, f.alt, `<path class="eje" d="M6 ${y}H${W - 6}"/>${m}${T(6, y + 28, '0 %', 'ts')}${T(W - 6, y + 28, '100 %', 'ts e')}`);
  }
  function barras(f) {
    const alto = C ? 96 : 138, y0 = alto + 30, max = Math.max(...f.items.map((i) => i.v), f.ref?.v || 0), y = (v) => y0 - alto * v / max, p = W / f.items.length;
    const s = f.items.map((i, k) => { const x = p * k; return `<rect class="${i.on ? 'barra' : 'otra'}" x="${x + p * 0.12}" y="${y(i.v)}" width="${p * 0.76}" height="${y0 - y(i.v)}"/>${T(x + p / 2, y0 + 20, i.t, `m ts ${i.on ? 'fuerte' : ''}`)}${i.txt ? T(x + p / 2, y(i.v) - 8, i.txt, 'm g halo') : ''}`; }).join('');
    const r = f.ref ? `<path class="ref" d="M0 ${y(f.ref.v)}H${W}"/>${T(2, y(f.ref.v) - 8, f.ref.t, 'halo fuerte')}` : '';
    return lienzo(y0 + 26, f.alt, `${s}<path class="suelo" d="M0 ${y0}H${W}"/>${r}`);
  }
  function filas(f) {
    const seis = f.items.length > 4, max = f.max || Math.max(...f.items.map((i) => i.v));
    if (seis) return lienzo(f.items.length * 30, f.items.map((i) => `${i.t}: ${i.txt}`).join('. ') + '.', f.items.map((i, k) => `${T(0, k * 30 + 18, i.t, i.on ? 'fuerte' : '')}<rect class="${i.on ? 'barra' : 'otra'}" x="92" y="${k * 30 + 3}" width="${(W - 142) * i.v / max}" height="20"/>${T(W, k * 30 + 18, i.txt, `e ${i.on ? 'fuerte' : ''}`)}`).join(''));
    const paso = C ? 60 : 78, gr = C ? 22 : 32;
    const s = f.items.map((i, k) => { const y = k * paso; return `${T(0, y + 18, i.t, i.on ? 'fuerte' : '')}${T(W, y + 18, i.txt || num(i.v), `e g ${i.on ? 'fuerte' : ''}`)}${f.max ? `<rect class="fondo" x="0" y="${y + 28}" width="${W}" height="${gr}"/>` : ''}<rect class="${i.on || !f.items.some((q) => q.on) ? 'barra' : 'otra'}" x="0" y="${y + 28}" width="${Math.max(2, W * i.v / max)}" height="${gr}"/>`; }).join('');
    return lienzo(f.items.length * paso - 14, f.items.map((i) => `${i.t}: ${i.txt || num(i.v)}`).join('. ') + '.', s);
  }
  function lineas(f) {
    const der = f.fin ? 44 : 14, izq = 14, largo = f.series.reduce((s, i) => s + 56 + i.n.length * 8.4, 0), baja = f.ref && largo + 32 + f.ref.t.length * 8 > W ? 24 : 0, alto = C ? 96 : 114, y0 = alto + 46 + baja, x = (i) => izq + (W - izq - der) * i / (f.x.length - 1), y = (v) => y0 - alto * (v - f.min) / (f.max - f.min);
    let lx = 0;
    const ley = f.series.map((s, i) => { const t = `<path class="l${i}" d="M${lx} 12H${lx + 24}"/>${T(lx + 32, 17, s.n, 'fuerte')}`; lx += 56 + s.n.length * 8.4; return t; }).join('') + (f.ref ? `<path class="ref" d="M${baja ? 0 : lx} ${12 + baja}h24"/>${T((baja ? 0 : lx) + 32, 17 + baja, f.ref.t, 'ts')}` : '');
    const cada = W > 400 || f.x.length < 8 ? 1 : 2;
    const eje = f.x.map((t, i) => (i % cada && i !== f.marca ? '' : i !== f.marca && f.marca !== undefined && cada > 1 && Math.abs(i - f.marca) === 1 ? '' : T(x(i), y0 + 21, t, `m ts ${i === f.marca ? 'fuerte' : ''}`))).join('');
    const ref = f.ref ? `<path class="ref" d="M0 ${y(f.ref.v)}H${W}"/>` : '';
    const marca = f.marca === undefined ? '' : `<path class="guia" d="M${x(f.marca)} ${30 + baja}V${y0}"/>`;
    const l = f.series.map((s, i) => `<path class="l${i}" d="M${s.v.map((v, k) => `${x(k).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}"/>${f.fin ? T(W - der + 6, y(s.v.at(-1)) + 6, f.fin[i], 'g') : ''}`).join('');
    const pts = f.marca === undefined ? '' : f.series.map((s, i) => `<circle class="p${i}" cx="${x(f.marca)}" cy="${y(s.v[f.marca])}" r="6"/>${T(x(f.marca) + 12, y(s.v[f.marca]) + (s.v[f.marca] === Math.max(...f.series.map((q) => q.v[f.marca])) ? -10 : 20), num(s.v[f.marca], 2), 'g halo')}`).join('');
    return lienzo(y0 + 26, f.alt, `${ley}${marca}<path class="suelo" d="M0 ${y0}H${W}"/>${ref}${l}${pts}${eje}${T(0, y0 - 6, num(f.min, f.min % 1 ? 1 : 0), 'ts')}`);
  }
  /* Tablero de salidas (hasta nueve) y los trenes colocados en el día. */
  function horario(f) {
    const x = (h) => 12 + (W - 24) * (h - f.de) / (f.a - f.de), fuera = f.fuera || [], muchas = f.salidas.length > 9, todas = [...f.salidas, ...(f.nuevo ? [f.nuevo] : [])].sort((a, b) => a - b), y = 46;
    const tab = muchas || f.linea ? '' : `<ul class="tablero">${todas.map((h) => `<li>${hh(h)}</li>`).join('')}</ul>`;
    const horas = muchas ? [f.de, f.a] : [f.de, ...Array.from({ length: 24 }, (_, i) => i).filter((h) => h > f.de + 1 && h < f.a - 1 && h % 3 === 0), f.a];
    const huecos = f.cuenta ? f.salidas.slice(1).map((h, i) => { const a = x(f.salidas[i]), b = x(h); return `<path class="arco" d="M${a} ${y - 10}Q${(a + b) / 2} ${y - 34} ${b} ${y - 10}"/>${W > 400 || f.salidas.length < 12 || i % 2 === 0 ? T((a + b) / 2, y - 28, i + 1, 'm ts') : ''}`; }).join('') : '';
    const lleva = f.linea ? [...fuera.map((i) => f.salidas[i]), ...(f.nuevo ? [f.nuevo] : [])].map((h) => T(x(h), y - 18, hh(h), 'm g fuerte')).join('') : '';
    const s = `<path class="suelo" d="M12 ${y}H${W - 12}"/>${huecos}${lleva}${todas.map((h) => `<circle class="${h === f.nuevo ? 'punto' : fuera.includes(f.salidas.indexOf(h)) ? 'quita' : 'est'}" cx="${x(h).toFixed(1)}" cy="${y}" r="${h === f.nuevo ? 9 : 6}"/>`).join('')}${horas.map((h, i) => T(i === 0 ? 4 : i === horas.length - 1 ? W - 4 : x(h), y + 28, hh(h), `ts ${i === 0 ? '' : i === horas.length - 1 ? 'e' : 'm'}`)).join('')}`;
    return tab + lienzo(y + 34, muchas ? `${f.salidas.length} salidas entre las ${hh(f.de)} y las ${hh(f.a)}.` : `Las ${todas.length} salidas colocadas entre las ${hh(f.de)} y las ${hh(f.a)}.`, s);
  }
  function mapa(f) {
    const w = 256, k = w / 560, M = MAPA.ciudades, sitio = { Madrid: ['e', -12, -8], Barcelona: ['m', -6, -14], Valencia: ['', 12, 6], Sevilla: ['e', -12, 4], 'Málaga': ['', 10, 16], 'Cádiz': ['e', -12, 10] };
    const pares = f.tramos || f.rutas.map((r) => ['Madrid', r]);
    const via = pares.map(([o, r]) => { const [x, y] = M[o], [a, b] = M[r], v = MAPA.viajeros[r], mx = (x + a) / 2 + (b - y) * 0.12, my = (y + b) / 2 - (a - x) * 0.12; return `<path class="${f.flujo ? 'flujo-v' : 'ruta'}" stroke-width="${f.flujo ? (v * 1.9 * k).toFixed(1) : 4}" d="M${x * k} ${y * k}Q${mx * k} ${my * k} ${a * k} ${b * k}"/>`; }).join('');
    const pts = [...new Set(pares.flat())].map((r) => { const [a, b] = M[r], [c, dx, dy] = sitio[r]; return `<circle class="est" cx="${a * k}" cy="${b * k}" r="5"/><text class="halo fuerte ${c}" x="${a * k + dx}" y="${b * k + dy}">${esc(r)}${f.flujo && r !== 'Madrid' ? ` ${num(MAPA.viajeros[r], 1)}` : ''}</text>`; }).join('');
    return lienzo(Math.round(MAPA.alto * k), f.alt || `Millones de viajeros en 2025 desde Madrid. ${f.rutas.map((r) => `${r}: ${num(MAPA.viajeros[r], 1)}`).join('. ')}.`, `<g transform="scale(${k})"><path class="tierra" d="${trazo(MAPA.contorno)}"/><path class="red" d="${trazo(MAPA.red)}"/></g>${via}${pts}`, w);
  }
  function anchos(f) {
    const e = (W * 0.62) / 1668, x0 = 92;
    return lienzo(f.vias.length * 56, f.vias.map((v) => `${v.t}: ${num(v.mm)} milímetros`).join('. ') + '.', f.vias.map((v, i) => { const y = 24 + i * 56, a = x0, b = x0 + v.mm * e, carril = (x) => `<path class="${v.on ? 'barra' : 'est'}" d="M${x - 7} ${y + 14}h14v-3h-5v-13h4v-7h-12v7h4v13h-5z"/>`; return `${T(0, y + 8, v.t, v.on ? 'fuerte' : '')}<rect class="traviesa" x="${a - 14}" y="${y + 14}" width="${b - a + 28}" height="8"/>${carril(a)}${carril(b)}<path class="${v.on ? 'marca' : 'cota'}" d="M${a + 10} ${y}H${b - 10}"/>${T((a + b) / 2, y + 6, `${num(v.mm)} mm`, `m halo g ${v.on ? 'ac' : ''}`)}`; }).join(''));
  }
  function pila(f) {
    const tot = f.items.map((i) => i.partes.reduce((s, p) => s + p.v, 0)), max = Math.max(...tot), v = (x) => `${num(x, f.dec || (x % 1 ? 2 : 0))} ${f.u}`;
    const s = f.items.map((it, k) => { let x = 0; const y = k * 66; return `${T(0, y + 17, it.t, 'fuerte')}${T(W, y + 17, v(tot[k]), 'e g')}` + it.partes.map((p, j) => { const w = W * p.v / max, r = `<rect class="s${j}" x="${x}" y="${y + 26}" width="${Math.max(1, w - 2)}" height="26"/>`; x += w; return r; }).join(''); }).join('');
    const ley = `<ul class="leyenda">${f.items[0].partes.map((p, j) => `<li><svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><rect class="s${j}" width="14" height="14"/></svg>${esc(p.t)}: ${f.items.map((i) => v(i.partes[j].v)).join(' y ')}</li>`).join('')}</ul>`;
    return lienzo(f.items.length * 66 - 12, f.items.map((i, k) => `${i.t}: ${v(tot[k])}, de ellos ${i.partes.map((p) => `${p.t} ${v(p.v)}`).join(', ')}`).join('. ') + '.', s) + ley;
  }
  const tabla = (f) => `<table class="${f.total ? 'total' : ''}"><thead><tr>${f.cab.map((c) => `<th scope="col">${esc(c) || '<span class="sr">Concepto</span>'}</th>`).join('')}</tr></thead><tbody>${f.filas.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table>`;
  const flujo = (f) => `<div class="flujo" role="img" aria-label="${esc(f.alt)}">${f.nodos.map((x, i) => `<span>${esc(x)}</span>${f.pasos[i] ? `<em>${esc(f.pasos[i])}</em>` : ''}`).join('')}</div>`;
  /* Una cuenta acaba en una cifra y se ve en grande; una lista de conceptos, no. */
  /* La fila que se destaca: la que da la respuesta; si ninguna la da, la última. Un año suelto no es una cuenta. */
  const cifra = (x) => /^[+−]?\d[\d.,]*/.exec(x)?.[0];
  const buena = (l, sol) => { const s = sol && cifra(sol), k = s ? l.findLastIndex(([, b]) => cifra(b) === s) : -1; return k < 0 ? l.length - 1 : k; };
  const esCuenta = (l, sol) => { const x = l[buena(l, sol)][1]; return !!cifra(x) && x.length <= 16 && !/^\d{4}$/.test(x); };
  const pasos = (l, sol) => `<dl class="pasos">${l.map(([a, b], i) => `<div${i === buena(l, sol) && esCuenta(l, sol) ? ' class="remate"' : ''}><dt>${esc(a)}</dt><dd>${esc(b[0].toUpperCase() + b.slice(1))}</dd></div>`).join('')}</dl>`;
  const DIBUJO = { vias, asientos, perfil, regla, barras, filas, lineas, horario, mapa, anchos, pila, tabla, flujo, perfiles };
  function figura(f, compacta = false) {
    if (!f || !Object.hasOwn(DIBUJO, f.tipo) || (f.tipo === 'mapa' && !(MAPA && MAPA.ciudades))) return '';
    W = matchMedia('(max-width: 640px)').matches ? Math.max(260, Math.min(516, innerWidth - 56)) : 516; C = compacta;
    return `<figure class="f-${f.tipo}">${DIBUJO[f.tipo](f)}${f.nota ? `<figcaption>${esc(f.nota)}</figcaption>` : ''}</figure>`;
  }
  return { esc, figura, tabla, pasos, esCuenta, mapa: (m) => { MAPA = m || null; } };
}());
