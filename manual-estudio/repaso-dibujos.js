/* ═══════════════════════════════════════════════
   manual-estudio/repaso-dibujos.js: dibujos del Repaso (el Pato, la portada, los trenes y uno por parte), en SVG propio
   ─────────────────────────────────────────────────
   Una sola tinta, colores planos y contorno grueso. Sin atributos style: la CSP no los admite. DEFS (la trama de puntos)
   se inserta una vez en el Shadow DOM de la página.
   ═══════════════════════════════════════════════ */
window.MERepasoDibujos = (function () {
  'use strict';
  const K = '#2E0A33', C = { cielo: '#BDE3F8', trigo: '#FFCF3F', lila: '#CBB7F5', rosa: '#FFB3C7', salvia: '#BFE3C3', naranja: '#FF8A3D', rojo: '#EF4136', verde: '#1F9E6B', papel: '#FFFFFF', ciruela: '#A3286F', suelo: '#F4B52B' };
  const tz = (w = 3.5) => `stroke="${K}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const P = (d, f = 'none', w) => `<path d="${d}" fill="${f}" ${tz(w)}/>`;
  const O = (x, y, r, f, w) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${w === 0 ? '' : tz(w)}/>`;
  const R = (x, y, w, h, r, f, s) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${s === 0 ? '' : tz(s)}/>`;
  /* Trama de puntos: la misma textura en sombras de tarjetas y dibujos */
  const DEFS = `<svg width="0" height="0" class="defs" aria-hidden="true"><defs><pattern id="pts" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.35" fill="${K}"/></pattern><pattern id="pts2" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.5" fill="${K}"/></pattern></defs></svg>`;
  const S1 = (p, o = .55) => `<path d="${p}" fill="url(#pts)" opacity="${o}"/>`;

  /* El Pato: ánade real con gorra de jefe de estación. humor: serio | mal | bien */
  function pato(humor = 'serio', cl = '') {
    const mal = humor === 'mal', bien = humor === 'bien';
    const pie = (x) => `<path d="M${x} 262V302" ${tz(16)}/><path d="M${x} 262V302" stroke="${C.naranja}" stroke-width="9"/>${P(`M${x + 8} 296C${x - 8} 294 ${x - 34} 300 ${x - 40} 314C${x - 18} 320 ${x} 319 ${x + 12} 316Z`, C.naranja)}<path d="M${x - 20} 304l-6 9M${x - 6} 302l-3 11" ${tz(2.5)}/>`;
    const manga = (p) => `<path d="${p}" fill="none" stroke="${K}" stroke-width="28" stroke-linecap="round"/>`;
    const lejos = humor === 'serio' ? `${manga('M178 180C222 188 224 226 190 238')}`
      : `<g class="bandera">${P('M224 168L246 26', 'none', 8)}${P('M246 24C270 10 292 40 326 22L315 84C288 98 264 70 237 84Z', bien ? C.verde : C.rojo)}<path d="M243 60C262 52 286 78 316 66L313 84C288 98 264 70 238 82Z" fill="url(#pts)" opacity=".5"/>${manga('M178 180C198 190 212 172 221 150')}<path d="M210 150L232 158" stroke="${C.trigo}" stroke-width="7"/>${O(225, 136, 15, '#fff')}</g>`;
    const ojo = bien ? P('M92 90Q106 70 120 88', 'none', 6)
      : `<ellipse cx="106" cy="85" rx="16" ry="17" fill="#fff" ${tz()}/><g class="pupila"><circle cx="102" cy="89" r="7.5" fill="${K}"/><circle cx="99.5" cy="86" r="2.5" fill="#fff"/></g><path d="M88 ${mal ? 86 : 78}L126 ${mal ? 66 : 74}L126 58H86Z" fill="#17845A"/>${P(mal ? 'M86 88L128 66' : 'M87 79L127 75', 'none', 7)}`;
    return `<svg class="pato ${cl} ${humor}" viewBox="0 0 340 330" aria-hidden="true"><ellipse cx="136" cy="317" rx="98" ry="9" fill="${K}"/>
      ${P('M182 214C214 216 238 200 246 172C262 206 250 244 214 256C200 260 188 256 182 250Z', '#fff')}${S1('M196 250C228 246 246 218 248 186C258 214 246 242 214 254C206 257 200 256 196 250Z')}
      ${lejos}${pie(122)}${pie(162)}
      ${P('M94 148C68 180 58 224 78 256C98 276 178 278 198 252C212 220 202 176 176 148Z', K)}
      <path d="M126 168L140 196L156 168" fill="#fff"/><path d="M136 172h9l4 22-8 9-8-9Z" fill="${C.rojo}"/><path d="M140 206V268" stroke="#fff" stroke-width="2.5"/>
      ${[218, 242].map((y) => `<circle cx="128" cy="${y}" r="5.5" fill="${C.trigo}"/><circle cx="153" cy="${y}" r="5.5" fill="${C.trigo}"/>`).join('')}<path d="M170 162L190 174" stroke="${C.trigo}" stroke-width="9" stroke-linecap="round"/>
      <path d="M100 166C68 172 48 200 54 226C58 244 78 252 98 246L102 228C90 230 82 220 84 210C86 198 96 192 110 190Z" fill="${K}" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M88 230L92 247" stroke="${C.trigo}" stroke-width="7"/>${O(106, 238, 13, '#fff')}
      ${P('M92 138C110 152 158 152 178 138L184 156C158 174 110 174 86 156Z', '#fff')}
      ${P('M86 100C82 62 106 44 136 44C170 44 188 70 186 102C184 132 170 148 136 148C104 148 88 132 86 100Z', '#17845A')}${S1('M184 84C190 122 172 146 136 146C120 146 108 142 100 135C140 140 170 124 184 84Z', .6)}
      ${mal ? P('M94 118C70 126 48 132 34 146C56 156 86 152 104 134Z', '#E2611C') : P('M94 114C70 122 50 124 32 122C44 136 78 140 102 128Z', '#E2611C')}
      ${P('M92 96C70 90 38 96 14 110C4 117 10 126 22 125C52 124 80 122 104 118C110 108 104 100 92 96Z', C.naranja)}<path d="M40 109l10-2" ${tz(3)}/><path d="M58 101C70 98 82 99 92 103" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>
      ${ojo}
      ${P('M88 50C82 14 178 4 196 44C200 54 198 62 194 68C160 50 118 48 88 62Z', C.rojo)}${S1('M190 34C200 50 198 60 194 66C182 60 170 56 160 54C176 52 186 46 190 34Z', .7)}<path d="M100 34C108 22 128 18 144 18" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none"/>
      ${P('M84 54C116 38 164 40 198 58L196 74C160 56 118 56 86 70Z', C.trigo)}${P('M92 60C70 58 50 68 42 82C62 78 84 76 104 74C102 66 98 62 92 60Z', K)}<path d="M58 70C66 65 76 63 86 63" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>${O(130, 32, 8, C.trigo, 3)}${mal ? `<g class="pita">${P('M12 146L-6 156M20 158L8 174M4 132L-16 132', 'none', 5)}</g>` : ''}</svg>`;
  }

  /* Viajeros y tren S-112 */
  const PIEL = ['#FFD9B8', '#C98A5E', '#F2B98F', '#8A5A3C', '#FFE3C9'], ROPA = [C.lila, C.rojo, C.verde, C.trigo, C.rosa];
  function viajero(x, y, i, cl) {
    const p = PIEL[i % 5], r = ROPA[(i * 3) % 5];
    const pelo = [`<path d="M3 16C2 4 20 2 21 15C16 9 9 9 3 16Z" fill="${K}"/>`, `<path d="M2 20C-1 2 25 1 22 20L19 12Q11 8 5 12Z" fill="#7A3B12"/>`, `<path d="M2 12Q12 -3 22 12Z" fill="${C.rojo}"/><path d="M0 12H24" stroke="${K}" stroke-width="2.500"/>`, `<circle cx="12" cy="4" r="4.500" fill="${K}"/><path d="M3 14C5 5 19 5 21 14Q12 8 3 14Z" fill="${K}"/>`, `<path d="M3 15C3 4 21 4 21 15Q12 10 3 15Z" fill="${C.trigo}"/>`][i % 5];
    return `<svg x="${x}" y="${y}" width="24" height="32" viewBox="0 0 24 32"><g class="viajero ${cl}"><path d="M-2 34C0 24 24 24 26 34Z" fill="${r}" ${tz(2)}/><circle cx="12" cy="15" r="8.500" fill="${p}" ${tz(2)}/>${pelo}<circle cx="13" cy="16" r="1.200" fill="${K}"/><circle cx="17" cy="16" r="1.200" fill="${K}"/></g></svg>`;
  }
  const rueda = (x) => O(x, 88, 8, K, 0) + O(x, 88, 3, '#fff', 0);
  /* modo 'caso': 9 ventanillas llenas; en Cuenca se vacían 5 (índices 4 a 8) y sube 1 (índice 4). Quedan 5. */
  function coche(x, n0, caso) {
    return `<g transform="translate(${x} 0)">${rueda(0)}${R(2, 4, 66, 78, 8, '#fff')}<path d="M4 62H66" stroke="${C.ciruela}" stroke-width="9"/><path d="M4 72H66V80H4Z" fill="url(#pts)" opacity=".5"/>${[0, 1].map((k) => { const i = n0 + k, vx = 8 + k * 30; return R(vx, 17, 24, 32, 6, C.cielo, 0) + (caso ? (i < 4 ? viajero(vx, 17, i, '') : i < 9 ? viajero(vx, 17, i, 'baja') : '') + (i === 4 ? viajero(vx, 17, 7, 'entra') : '') : viajero(vx, 17, i, '')) + R(vx, 17, 24, 32, 6, 'none', 3); }).join('')}</g>`;
  }
  const cabeza = (x, panto = 1) => `<g transform="translate(${x} 0)">${[24, 42, 112, 130].map(rueda).join('')}${panto ? P('M18 3H46M24 2L42 -8L28 -17M16 -18H40', 'none', 3) : ''}${P('M2 13Q2 4 11 4H62C108 6 138 32 160 58C170 69 166 82 150 82H11Q2 82 2 73Z', '#fff')}<path d="M4 72H162Q160 80 150 80H11Q6 80 4 74Z" fill="url(#pts)" opacity=".5"/><path d="M4 62H138C148 63 156 64 163 65" stroke="${C.ciruela}" stroke-width="9" fill="none"/>${P('M70 14C98 18 116 30 130 45L96 46Q80 46 76 33Z', K)}<path d="M88 24L100 39" stroke="#fff" stroke-width="3" stroke-linecap="round"/>${R(18, 17, 24, 45, 6, C.cielo, 3)}<path d="M23 38L36 25" stroke="#fff" stroke-width="4" stroke-linecap="round"/>${O(148, 71, 4, C.trigo, 2.5)}</g>`;
  const tren = (coches, caso) => `<g transform="translate(164 0) scale(-1 1)">${cabeza(0, 0)}</g>${Array.from({ length: coches }, (_, k) => coche(164 + 70 * k, 2 * k, caso)).join('')}${cabeza(164 + 70 * coches)}`;
  /* Viajero de cuerpo entero, para el andén */
  /* Paisaje */
  const nube = (x, y, e = 1, f = '#fff') => `<g transform="translate(${x} ${y}) scale(${e})">${P('M6 34C-8 32 -2 14 14 18C16 0 44 -4 52 12C66 2 86 12 82 24C98 22 100 36 88 36H10Z', f)}<path d="M26 28C36 22 48 24 54 30" fill="none" ${tz(3)}/></g>`;
  const cipres = (x, y, h = 54) => P(`M${x} ${y}V${y - 10}M${x - 11} ${y - 8}C${x - 13} ${y - h * .6} ${x - 4} ${y - h} ${x} ${y - h}C${x + 4} ${y - h} ${x + 13} ${y - h * .6} ${x + 11} ${y - 8}Z`, C.verde);
  function cuenca(x, y) { /* Casas Colgadas sobre la hoz */
    return `<g transform="translate(${x} ${y})">${P('M-26 0C-22 -30 -6 -34 -8 -62H132C142 -40 134 -24 158 0Z', '#F3C79A')}${S1('M60 0C70 -22 118 -20 136 -48C142 -28 134 -20 158 0Z', .6)}${P('M20 -46L14 -20M58 -52L66 -26M104 -48L98 -14', 'none', 3)}
      ${P('M4 -62V-114L30 -128L56 -114V-62Z', '#fff')}${P('M56 -62V-132L84 -148L112 -132V-62Z', C.rosa)}${P('M112 -62V-104L130 -114L148 -104V-62Z', '#fff')}
      ${P('M0 -112L30 -130L60 -112M52 -130L84 -150L116 -130M110 -102L130 -115L152 -102', 'none', 6)}
      ${R(-10, -88, 34, 18, 2, C.naranja)}<path d="M-2 -88V-70M7 -88V-70M16 -88V-70" ${tz(2.5)}/>${R(62, -104, 44, 18, 2, C.naranja)}<path d="M73 -104V-86M84 -104V-86M95 -104V-86" ${tz(2.5)}/>
      ${[[34, -102], [74, -126], [90, -126], [34, -80], [74, -78], [94, -78], [124, -90]].map(([a, b]) => R(a, b, 9, 13, 2, K, 0)).join('')}</g>`;
  }
  /* Catenaria: poste con ménsula e hilo de contacto */
  const catenaria = (y, alto, xs, x0, x1) => `<path d="M${x0} ${y - alto + 10}H${x1}" ${tz(2)}/>${xs.map((x) => `<path d="M${x} ${y}V${y - alto - 14}M${x} ${y - alto - 8}L${x + 30} ${y - alto + 9}M${x} ${y - alto + 12}H${x + 30}" fill="none" ${tz(3)}/>`).join('')}`;
  const molino = (x, y, h) => `${P(`M${x} ${y}V${y - h}`, 'none', 5)}${[0, 120, 240].map((a) => `<path d="M${x} ${y - h}L${x + 4} ${y - h - 34}L${x - 3} ${y - h - 36}Z" transform="rotate(${a + 18} ${x} ${y - h})" fill="#fff" ${tz(3)}/>`).join('')}${O(x, y - h, 4, '#fff', 3)}`;
  /* Portada: viaducto con el tren y andén en primer plano */
  function portada() {
    const arcos = Array.from({ length: 14 }, (_, k) => { const i = k - 5, x = i * 170; return `<path d="M${x - 40} 700V528A62 62 0 0 1 ${x + 84} 528V700Z" fill="${C.salvia}" ${tz()}/><path d="M${x + 84} 640V528A62 62 0 0 0 ${x + 22} 466C${x + 58} 478 ${x + 66} 504 ${x + 66} 540V640Z" fill="url(#pts)" opacity=".45"/>`; }).join('');
    const verde = 'M-800 560C-600 460 -300 580 -10 520C200 440 420 500 640 462C860 424 1100 500 1370 440';
    return `<svg class="paisaje" viewBox="0 0 1360 740" aria-hidden="true"><rect x="-800" width="2200" height="740" fill="${C.cielo}"/>
      ${O(1130, 130, 66, C.trigo)}${S1('M1194 122C1200 176 1150 210 1102 188C1150 188 1184 164 1194 122Z', .5)}${nube(1230, 190, 1.15)}${nube(905, 70, 1.3)}${nube(800, 216, .8)}
      <path d="M-800 470H-10C160 350 300 420 460 372C640 320 760 420 940 372C1100 330 1240 400 1370 350V740H-800Z" fill="#9BD0EE"/><path d="M940 372C1100 330 1240 400 1370 350V470H880Z" fill="url(#pts2)" opacity=".28"/>
      ${molino(1210, 384, 74)}${molino(1300, 380, 96)}
      <path d="${verde}V740H-800Z" fill="${C.salvia}"/><path d="${verde}" fill="none" ${tz()}/>
      ${cipres(616, 468, 58)}${cipres(644, 468, 42)}${cuenca(690, 462)}${cipres(1186, 462, 60)}
      <rect x="-800" y="452" width="2180" height="190" fill="#F8D3B4"/>${arcos}<path d="M-800 452H1370" ${tz(4)}/>
      ${catenaria(440, 124, [-560, -340, -120, 100, 320, 540, 860, 1080, 1300], -800, 1370)}
      <g class="corre"><g class="llega"><g transform="translate(-568 344)">${tren(12, 0)}</g></g></g>${R(-800, 440, 2180, 16, 3, '#fff')}
      <path d="M-800 640H1370V750H-800Z" fill="${C.lila}"/><path d="M-800 640H1370" ${tz(5)}/><path d="M-800 662H1370" stroke="${C.trigo}" stroke-width="16"/><path d="M-800 673H1370" ${tz(3)}/><path d="M-800 676H1370V692H-800Z" fill="url(#pts2)" opacity=".4"/></svg>`;
  }

  /* Un dibujo por parte del Manual (120 × 84) */
  const mini = (d) => `<svg viewBox="0 0 120 84" aria-hidden="true">${d}</svg>`;
  const asiento = (x, y, f) => P(`M${x} ${y}V${y - 26}Q${x} ${y - 34} ${x + 8} ${y - 34}Q${x + 14} ${y - 34} ${x + 14} ${y - 26}V${y - 10}H${x + 28}Q${x + 34} ${y - 10} ${x + 34} ${y - 4}V${y}Z`, f);
  const MINIS = {
    red: mini(P('M60 42L16 16M60 42L104 14M60 42L110 52M60 42L74 78M60 42L18 70', 'none', 6) + [[16, 16], [104, 14], [110, 52], [74, 73], [18, 70]].map(([x, y]) => O(x, y, 7, '#fff')).join('') + O(60, 42, 13, C.rojo)),
    economia: mini([66, 54, 42].map((y) => `<ellipse cx="40" cy="${y}" rx="28" ry="10" fill="${C.trigo}" ${tz()}/>`).join('') + [66, 54].map((y) => `<ellipse cx="88" cy="${y}" rx="24" ry="9" fill="${C.trigo}" ${tz()}/>`).join('') + O(80, 22, 16, '#fff') + `<text x="80" y="30" text-anchor="middle" class="disp" font-size="22">€</text>`),
    explotacion: mini(`<g transform="rotate(-8 60 42)">${P('M10 18H110V34A9 9 0 0 0 110 52V68H10V52A9 9 0 0 0 10 34Z', '#fff')}<path d="M80 20V66" ${tz(3)} stroke-dasharray="4 7"/>${P('M22 34H64M22 46H50', 'none', 5)}${O(95, 43, 6, C.rojo)}</g>`),
    magnitudes: mini(`<g transform="rotate(-10 60 42)">${R(4, 26, 112, 32, 6, C.trigo)}${[16, 28, 40, 52, 64, 76, 88, 100].map((x, i) => `<path d="M${x} 28V${i % 2 ? 38 : 45}" ${tz(3)}/>`).join('')}</g>`),
    aprovechamiento: mini(asiento(4, 72, C.rojo) + asiento(42, 72, C.rojo) + asiento(80, 72, '#fff') + O(18, 24, 9, PIEL[2]) + O(56, 24, 9, PIEL[1])),
    simetria: mini(`<g transform="translate(6 0) scale(.42)">${coche(0, 0)}${cabeza(70, 0)}</g><g transform="translate(114 42) scale(-.42 .42)">${coche(0, 2)}${cabeza(70, 0)}</g>`),
    estacionalidad: mini(R(16, 14, 88, 64, 9, '#fff') + `<path d="M17 32H103" ${tz()}/>` + P('M36 8V20M84 8V20', 'none', 6) + O(42, 54, 10, C.trigo) + P('M80 42V66M69 48L91 60M69 60L91 48', 'none', 4)),
    frecuencia: mini(O(60, 44, 33, '#fff', 4) + P('M60 44V24M60 44L76 52', 'none', 5) + O(60, 44, 4, C.rojo, 0) + P('M22 20L32 10M98 20L88 10', 'none', 5)),
    perfil: mini([[8, 60], [35, 60], [62, 34], [89, 22]].map(([x, h], i) => R(x, 74 - h, 21, h, 4, [C.rojo, C.rojo, C.naranja, C.trigo][i])).join('') + P('M4 78H112', 'none', 4)),
    casos: mini(P('M10 20H44L52 30H100V74H10Z', C.trigo) + O(78, 40, 19, '#fff', 4) + P('M92 54L110 74', 'none', 9)),
    av: mini(P('M2 26H22M8 42H20M2 58H16', 'none', 4) + `<g transform="translate(26 16) scale(.55)">${cabeza(0, 0)}</g>`),
    datos: mini(R(8, 10, 104, 66, 8, '#fff') + [[22, 26], [42, 40], [62, 20], [82, 48]].map(([x, h], i) => R(x, 66 - h, 14, h, 3, i === 3 ? C.rojo : C.verde, 3)).join('')),
  };
  return { pato, portada, MINIS, DEFS, coche, cabeza };
}());
