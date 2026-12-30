/* ═══════════════════════════════════════════════
   manual-estudio/repaso.js: Repaso del Manual con tarjetas (#/estudio/repaso, /temas, /fallos y /examenes)
   ─────────────────────────────────────────────────
   Solo el motor es público: las preguntas y los títulos vienen de Supabase (fc_tarjetas) y todo su texto se escapa.
   · window.MERepaso.mount(view, { api, vista, modo, css }) → { ve(vista), destroy }. vista = '' | 'temas' | 'fallos' | 'examenes'; modo(true) mientras hay una
     tarjeta en pantalla (el Manual esconde su cabecera); css = dirección de la hoja de estilos.
   · Se pinta en un Shadow DOM propio con css/manual-estudio-repaso.css. CSP estricta: sin estilos en línea.
   · La sesión vive en el módulo: si se abre un apartado del Manual y se vuelve, sigue la misma tarjeta.
   · En el móvil se usa como una app: barra de secciones abajo, hojas que se arrastran, «Atrás» sale de la tarjeta (entra/sale) y se puede
     instalar (repaso.webmanifest, enlazado solo mientras el Repaso está abierto).
   · Los exámenes están en repaso-examen.js; aquí se montan, se les presta lo común y se les pasa el teclado.
   · Lógica: repaso-calc.js. Lectura, guardado y cola sin conexión: repaso-datos.js. Dibujos y figuras: repaso-dibujos.js y repaso-figuras.js.
   ═══════════════════════════════════════════════ */
window.MERepaso = (function () {
  'use strict';
  const CALC = window.MERepasoCalc, DIBUJOS = window.MERepasoDibujos, FIG = window.MERepasoFiguras, { esc, figura, pasos, esCuenta, tabla } = FIG;
  const NIVELES = { 1: ['Reconocer', 'Sabes qué es', 'Esto te lo tienes que saber.'], 2: ['Distinguir', 'No lo confundes', 'Despacio: aquí hay una trampa.'], 3: ['Calcular', 'Te salen las cuentas', 'Haz la cuenta antes de mirar las respuestas.'], 4: ['Decidir', 'Propones y lo defiendes', 'Decide y defiéndelo.'] };
  const TONOS = ['rosa', 'cielo', 'salvia', 'lila'], COLORES = ['cielo', 'salvia', 'rosa', 'lila', 'trigo'];
  const MOTIVOS = ['No lo sabía', 'Confundí conceptos', 'Calculé mal', 'Leí mal'];
  const CUANTOS = ['cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce'];
  /* Qué hacer distinto la próxima vez, según el tipo de fallo. */
  const REMEDIO = {
    denominador: 'Antes de dividir, di en voz alta qué hay debajo de la raya: «de cada cien ¿qué?».',
    vecino: 'Has elegido algo que se le parece. Escribe en una línea en qué se diferencian los dos.',
    unidad: 'Lee la unidad antes que el número. Si dos cifras no la comparten, no se comparan.',
    grano: 'Pregúntate de qué hablas: un tramo, un tren, un día o el año. Has mezclado dos.',
    causa: 'Has afirmado algo sin prueba. Separa lo que enseña el dato de lo que tú le añades.',
    caducado: 'Mira la fecha antes de usar el dato.',
    margen: 'Has mirado solo un lado de la cuenta. Apunta lo que se gana y lo que se pierde.',
    incompleta: 'Te has parado en la primera correcta. Comprueba cada opción por separado.',
  };
  const TAMANO = 12, MANUAL = '#/estudio/', INICIO = '#/estudio/repaso', TEMAS = INICIO + '/temas', FALLOS = INICIO + '/fallos', EXAMENES = INICIO + '/examenes';
  const SEGURAS = 10; // y para juzgar si te puedes fiar de tu seguridad
  const MINIMO = 4;   // respuestas necesarias para enseñar el acierto de una parte

  const ESTRECHA = matchMedia('(max-width: 900px), (max-height: 500px)'), movil = () => ESTRECHA.matches;   // el mismo corte que la hoja de estilos
  const trazo = (d, n = 26) => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const SALIR = `<button class="t" id="salir" type="button">${trazo('<path d="M6 6l12 12M18 6 6 18"/>')}<span>Salir</span></button>`;

  /* Sobreviven a salir y volver */
  let datos = null, TARJETAS = [], BLOQUES = {}, APARTADOS = {}, intentos = [];
  let sesion = null, carta = null, paradas = [], desde = 0, escalon = {};   // escalon = nivel de cada parte al empezar la sesión, o al estrenarla
  let EX = null;   // exámenes (repaso-examen.js)
  let dentro = false, ruta = '', altura = 0, saliendo = false, deHoy = false, luego = '';   // navegación: ver entra() y pulsa()
  let instalar = null; window.addEventListener('beforeinstallprompt', (e) => { if (montada) { e.preventDefault(); instalar = e; } });
  /* De la página montada */
  let sh = null, app = null, vista = '', modo = () => {}, montada = false;

  const $ = (s, r = sh) => r.querySelector(s), $$ = (s, r = sh) => [...r.querySelectorAll(s)];
  const hoy = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
  /* Código: solo se destacan las funciones; los nombres de columna van entre corchetes y se dejan igual. */
  const colorea = (s) => esc(s).split(/(\[[^\]]*\])/).map((x, i) => (i % 2 ? x : x.replace(/\b(?!IVA\b)[A-Z]{2,}\b/g, '<b>$&</b>'))).join('');
  const cuando = (dia) => { const d = CALC.dias(hoy(), dia); return d <= 0 ? 'hoy' : d === 1 ? 'mañana' : `dentro de ${d} días`; };
  const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const err = (k) => CALC.ERRORES[k] || 'Otro fallo';
  const bloque = (id) => BLOQUES[id] || { n: '', dib: '', color: 'cielo' };
  const dib = (id) => (Object.hasOwn(DIBUJOS.MINIS, bloque(id).dib) ? DIBUJOS.MINIS[bloque(id).dib] : DIBUJOS.MINIS.datos);
  const enlace = (ref) => MANUAL + (ref === 'incidencias' ? ref : 'tema/' + ref);
  const regla = (t) => t.regla || (t.caras && t.caras[0].regla) || '';   // las que tienen variantes la llevan en cada una
  const segura = (u) => (/^https:\/\//.test(u || '') ? u : '');
  const arriba = (y = 0) => { window.scrollTo({ top: y, behavior: 'instant' }); $('h1').focus({ preventScroll: true }); };
  const pantalla = (clase, html) => { modo(/^v-tarjeta/.test(clase)); app.className = clase; app.innerHTML = html + (/^v-tarjeta/.test(clase) ? '' : `<button class="opc" id="opciones" type="button" aria-label="Opciones">${trazo('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="4"/>')}</button>${pestanas()}`); tinte(); };
  /* Barra inferior del móvil (en pantallas anchas se oculta: está el menú del Manual). */
  function pestanas() {
    const n = CALC.errores(TARJETAS, intentos).filter((e) => e.abierto).length;
    return `<nav class="pest" aria-label="Repaso">${[
      ['', INICIO, 'Hoy', '<path d="M4 8.5C4 5 6 3.5 12 3.5S20 5 20 8.5V16c0 1.5-1 2.5-2.5 2.500h-11C5 18.5 4 17.5 4 16ZM4 12h16M8.5 15.300h.01M15.5 15.300h.01M8 18.5 6.5 21M16 18.500l1.5 2.5"/>'],
      ['temas', TEMAS, 'Temas', '<path d="M4 4h7v7H4ZM13.5 4h6.500v7h-6.500ZM4 13.500h7V20H4ZM13.500 13.500H20V20h-6.500Z"/>'],
      ['fallos', FALLOS, `Mis fallos${n ? `<b class="cuenta">${n}<span class="sr"> ${n === 1 ? 'abierto' : 'abiertos'}</span></b>` : ''}`, '<path d="M5 21V4M5 4.500c4-2 7 2 14 0v9c-7 2-10-2-14 0"/>'],
      ['examenes', EXAMENES, 'Exámenes', '<path d="M6 3.500h12v17H6ZM9.5 8.500h5M9.5 12h5M9.5 15.500H12"/>'],
    ].map(([v, h, t, d]) => `<a href="${h}" ${v === vista ? 'aria-current="page"' : ''}>${trazo(d)}<span>${t}</span></a>`).join('')}</nav>`;
  }
  /* Como en una app, las secciones no se apilan: desde cualquiera, «Atrás» vuelve a Hoy. En la sección en la que ya se está se vuelve a su principio. */
  function pulsa(e) {
    if (e.target.closest('#opciones')) return abreOpciones();
    const a = e.target.closest('.pest a'); if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const h = a.getAttribute('href'); e.preventDefault();
    if (h === location.hash && !TARJETAS.length) muestra(); else if (h === location.hash && dentro) { altura = 0; sale(); } else if (h === location.hash) { sesion = carta = null; EX.olvida(); pintaVista(); arriba(); } else irA(h);
  }
  function irA(h) {
    if (dentro && history.state?.rpDentro) { luego = h; return sale(); }   // primero se sale de lo abierto; cierra() sigue hasta h
    if (!vista) { deHoy = true; location.hash = h; } else if (h === INICIO && history.state?.rpHoy) history.back(); else { deHoy = !!history.state?.rpHoy; location.replace(h); }
  }
  /* Abrir una tarjeta, un examen o una corrección añade un paso al historial: «Atrás» (o el gesto del teléfono) sale de ella, no del Repaso. */
  function entra() {
    if (!dentro) altura = window.scrollY;
    saliendo = false; ruta = location.hash;
    if (!history.state?.rpDentro) try { history.pushState({ ...history.state, rpDentro: true, rpHoy: false, k: Date.now().toString(36) + 'd' }, ''); } catch { /* sin historial: se sale con el botón */ }
    dentro = true;
  }
  function sale() { if (saliendo) return; if (dentro && history.state?.rpDentro) { saliendo = true; history.back(); } else cierra(); }
  function cierra() { const y = altura, h = luego; dentro = saliendo = false; altura = 0; luego = ''; sesion = carta = null; EX.olvida(); if (h && h !== location.hash) return irA(h); pintaVista(); arriba(y); }
  function atras() { if (montada && dentro && !history.state?.rpDentro && location.hash === ruta) cierra(); }

  /* ───────── Hojas, instalación y barra del sistema ───────── */
  /* Una hoja se cierra con su botón, tocando fuera, con Esc o, en el móvil, arrastrándola hacia abajo por la cabecera. */
  function hoja(d) {
    const t = $('.ltit', d); let y0 = null, y = 0;
    $('.b', t).addEventListener('click', () => d.close());
    d.onclick = (e) => { const c = d.getBoundingClientRect(); if (e.target === d && (e.clientY < c.top || e.clientY > c.bottom || e.clientX < c.left || e.clientX > c.right)) d.close(); };
    t.onpointerdown = (e) => { if (!movil() || e.target.closest('button')) return; y0 = e.clientY; y = 0; d.style.transition = 'none'; t.setPointerCapture(e.pointerId); };
    t.onpointermove = (e) => { if (y0 === null) return; y = Math.max(0, e.clientY - y0); d.style.transform = `translateY(${y}px)`; };
    t.onpointerup = t.onpointercancel = (e) => { if (y0 === null) return; y0 = null; d.style.transition = d.style.transform = ''; if (e.type === 'pointerup' && y > 80) d.close(); };
    d.showModal(); d.scrollTop = 0;
  }
  function abreOpciones() {
    const d = $('#opc'), puesta = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    d.innerHTML = `<div class="ltit"><h2 id="ot">Opciones</h2><button class="b s" type="button">Cerrar</button></div>
      ${puesta ? '' : `<section class="sala f-cielo"><h3>Úsalo como una app</h3><p>Se abre a pantalla completa y con su icono. La primera vez te pedirá entrar.</p>${instalar ? '<div class="fila"><button class="b" id="instala" type="button">Instalar</button></div>' : `<ol class="pasitos"><li>${ios ? 'En Safari, toca Compartir.' : 'Abre el menú del navegador.'}</li><li>Elige «${ios ? 'Añadir a pantalla de inicio' : 'Instalar aplicación» o «Añadir a pantalla de inicio'}».</li></ol>`}</section>`}
      <a class="b s" href="${MANUAL.slice(0, -1)}">Ir al Manual</a>`;
    $('#instala')?.addEventListener('click', () => { const i = instalar; instalar = null; d.close(); i.prompt(); });
    hoja(d);
  }
  /* La barra del teléfono, del color de lo que hay arriba. */
  function tinte() { const m = document.querySelector('meta[name=theme-color]'), c = montada && movil() && app.firstElementChild && getComputedStyle(app.firstElementChild).backgroundColor; if (m && c && !/, 0\)$/.test(c)) m.content = c; }
  /* Solo mientras el Repaso está abierto: el área privada no se instala con su nombre ni con su icono. Al salir a otra pestaña del área no se llama a destroy: lo deshace el cambio de dirección. */
  function comoApp() {
    const v = document.querySelector('meta[name=viewport]'), t = document.querySelector('meta[name=theme-color]'), i = document.querySelector('link[rel=apple-touch-icon]'), m = document.createElement('link'), antes = [v?.content, t?.content, i?.getAttribute('href')];
    m.rel = 'manifest'; m.href = './repaso.webmanifest'; document.head.append(m); if (v) v.content += ', viewport-fit=cover'; if (i) i.href = './img/apps/repaso-180.png';
    const fuera = () => { if (!location.hash.startsWith(INICIO)) quita(); };
    function quita() { if (!m.isConnected) return; m.remove(); window.removeEventListener('hashchange', fuera); if (v) v.content = antes[0]; if (t) t.content = antes[1]; if (i) i.setAttribute('href', antes[2]); }
    window.addEventListener('hashchange', fuera); return quita;
  }
  const vibra = (bien) => { if (navigator.vibrate && !matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(bien ? 15 : [35, 45, 35]); };
  /* Lista larga en el móvil: solo la primera sale desplegada. */
  const plegable = (titulo, resto, i, extra = '') => (movil() ? `<details name="plegable" ${i ? '' : 'open'}><summary><h3>${titulo}</h3>${extra}${trazo('<path d="m6 9 6 6 6-6"/>', 24)}</summary>${resto}</details>` : `<h3>${titulo}</h3>${resto}`);
  /* Como mucho 18 asientos por vagón: con más tarjetas, cada uno representa varias. */
  const butacas = (total, si, max = 18) => { const n = Math.min(max, total), k = si ? Math.max(1, Math.floor(si / total * n)) : 0; return Array.from({ length: n }, (_, i) => `<i class="${i < k ? 'si' : ''}"></i>`).join(''); };

  /* ───────── Guardado ───────── */
  function textoSync() {
    const e = datos.estado(); if (!e.pendientes || !e.fallo) return '';
    return `${e.pendientes === 1 ? 'Una respuesta está' : `${e.pendientes} respuestas están`} solo en este navegador${e.local ? '. Se subirán solas cuando se pueda.' : ' y no deja guardarlas: no cierres la página.'}`;
  }
  const sync = () => `<p class="sync" role="status" data-sync>${textoSync()}</p>`;
  function pintaSync() { if (montada) $$('[data-sync]').forEach((n) => { n.textContent = textoSync(); }); }

  /* ───────── Portada ───────── */
  function empieza({ filtro, fijas } = {}) {
    sesion = CALC.creaSesion({ tarjetas: filtro ? TARJETAS.filter(filtro) : TARJETAS, todas: TARJETAS, intentos, hoy: hoy(), tamano: TAMANO, fijas });
    sesion.dia = hoy(); sesion.vista = vista; desde = intentos.length; paradas = []; escalon = Object.fromEntries(Object.entries(CALC.escalones(TARJETAS, intentos)).filter(([, e]) => e.tocada).map(([id, e]) => [id, e.nivel])); entra(); siguiente();
  }
  /* En el ordenador, Hoy y los temas van en la misma página. En el móvil son dos secciones (.v-temas). */
  function inicio(temas = false) {
    sesion = null; carta = null;
    const sit = CALC.situacion(TARJETAS, intentos), h = hoy(), ultimo = {};
    intentos.forEach((a) => { ultimo[a.id] = a; });
    const toca = (t) => !sit[t.id].vista || sit[t.id].vence <= h, sabida = (t) => sit[t.id].vista && ultimo[t.id].ok;
    const nuevas = TARJETAS.filter((t) => !sit[t.id].vista).length, vuelven = TARJETAS.filter((t) => sit[t.id].vista && toca(t)), n = Math.min(TAMANO, nuevas + vuelven.length), malas = vuelven.filter((t) => sit[t.id].subidas === 0).length;
    const prox = TARJETAS.map((t) => sit[t.id].vence).filter(Boolean).sort()[0], abiertos = CALC.errores(TARJETAS, intentos).filter((e) => e.abierto).length;
    const niv = Object.entries(NIVELES).map(([nv, d]) => { const l = TARJETAS.filter((t) => t.nivel === +nv); return { nv, d, l, si: l.filter(sabida).length }; }), aqui = niv.findIndex((x) => x.si < x.l.length);
    const filas = vuelven.length ? vuelven.slice(0, 3).map((t) => [regla(t), bloque(t.bloque).n, ultimo[t.id].dia === h ? 'Hoy' : `Hace ${CALC.dias(ultimo[t.id].dia, h)} d`]) : niv.map(({ d, l }) => [`${d[0]}: ${d[1][0].toLowerCase()}${d[1].slice(1)}`, '', `${l.length} tarjetas`]);
    const E = CALC.escalones(TARJETAS, intentos), insiste = nuevas && vuelven.length < TAMANO ? CALC.debilidades(TARJETAS, intentos, h)[0] : null;
    const S = EX.situacion(), aprobado = (nv) => !!S && S[nv - 1].estado === 'aprobado', medias = EX.enCurso();
    const partes = Object.entries(BLOQUES).map(([id, b]) => [id, b, TARJETAS.filter((t) => t.bloque === id)]).filter((x) => x[2].length);
    pantalla(`v-inicio${temas ? ' v-temas' : ''}`, `${temas ? '<section class="cab"><h1 tabindex="-1">Temas</h1></section>' : `<div class="hoy"><section class="hero"><div class="lema"><h1 tabindex="-1">${n ? `Hoy tienes ${n}&nbsp;tarjeta${n === 1 ? '' : 's'}.<br>Y nada de excusas.` : 'Por hoy has terminado.'}</h1>
        <p>${n ? (malas ? `${malas === 1 ? 'Una ya la fallaste' : `${malas} ya las fallaste`}. ` : '') + (insiste ? `El Pato insiste hoy en: ${err(insiste.tipo).toLowerCase()}.` : malas ? 'El Pato se acuerda.' : 'Responde, di si estás seguro y mira por qué.') : `La próxima vuelve ${cuando(prox)}.`}</p>
        <div class="fila">${n ? '<button class="b" id="empezar" type="button">Empezar</button>' : ''}<button class="b s" id="elegir" type="button">Elegir un tema</button>${intentos.length ? `<a class="b s" id="fallos" href="${FALLOS}">Mis fallos${abiertos ? `<span class="cuenta">${abiertos}<span class="sr"> ${abiertos === 1 ? 'abierto' : 'abiertos'}</span></span>` : ''}</a>` : ''}</div>${sync()}</div>
      <div class="cuadro">${DIBUJOS.portada()}${DIBUJOS.pato('serio', 'grande')}</div></section>
      <div class="vuelven"><h2>${vuelven.length ? 'Vuelven hoy' : 'Lo que te espera'}</h2><ul>${filas.map(([q, t, c]) => `<li><span class="q">${esc(q)}</span>${t ? `<span class="te">${esc(t)}</span>` : ''}<span class="cu">${esc(c)}</span></li>`).join('')}</ul></div></div>`}
    <section class="niveles" aria-labelledby="hn"><h2 id="hn">Del andén a la dirección</h2><ol>${niv.map(({ nv, d, l, si }, i) => `<li class="${si === l.length || aprobado(nv) ? 'hecho' : i === aqui ? 'aqui' : ''}">${i === aqui ? `<svg class="trenecito" viewBox="0 0 310 98" aria-hidden="true">${DIBUJOS.coche(0, 0)}${DIBUJOS.coche(70, 2)}${DIBUJOS.cabeza(140, 0)}</svg>` : ''}<button type="button" data-n="${nv}" ${l.some(toca) ? '' : 'disabled'}><strong>${d[0]}</strong><span>${d[1]}</span><span class="cu">${si} de ${l.length}<span class="sr"> acertadas</span></span>${aprobado(nv) ? '<span class="cu">Examen aprobado</span>' : ''}</button></li>`).join('')}</ol><div class="fila"><a class="b s" id="examenes" href="${EXAMENES}">${medias ? 'Seguir el examen' : 'Exámenes'}</a></div></section>
    <section class="partes" id="partes" aria-labelledby="hp"><h2 id="hp" tabindex="-1">Todo el Manual, en ${CUANTOS[partes.length] || partes.length} ${partes.length === 1 ? 'vagón' : 'vagones'}</h2><ul>${partes.map(([id, b, l]) => { const si = l.filter(sabida).length; return `<li><button type="button" class="tarj f-${b.color}" data-b="${esc(id)}" ${l.some(toca) ? '' : 'disabled'}><span class="dib">${dib(id)}</span><span class="nom">${esc(b.n)}</span><span class="esc">${E[id].tocada ? `Vas por ${NIVELES[E[id].nivel][0]}` : 'Sin empezar'}</span><span class="asientos" aria-hidden="true">${butacas(l.length, si)}</span><span class="cu">${si} de ${l.length}<span class="sr"> acertadas</span></span></button></li>`; }).join('')}</ul></section>`);
    $('#empezar')?.addEventListener('click', () => empieza());
    $('#elegir')?.addEventListener('click', () => { if (movil()) return irA(TEMAS); const t = $('#hp'); $('#partes').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); t.focus({ preventScroll: true }); });
    $$('[data-b]').forEach((b) => b.addEventListener('click', () => empieza({ filtro: (t) => t.bloque === b.dataset.b })));
    $$('[data-n]').forEach((b) => b.addEventListener('click', () => empieza({ filtro: (t) => t.nivel === +b.dataset.n })));
  }

  /* ───────── Tarjeta ───────── */
  function siguiente() {
    const t = sesion.siguiente();
    if (!t) return final();
    const previos = intentos.filter((a) => a.id === t.id), variante = t.caras?.length ? previos.length % t.caras.length : 0, cara = t.caras?.length ? { ...t, ...t.caras[variante] } : t;
    /* Las de cálculo que ya se acertaron con seguridad vuelven sin respuestas a la vista: primero la cuenta. */
    const tapada = t.nivel === 3 && CALC.estado(previos).subidas > 0;
    carta = { ...cara, variante, tapada, porque: sesion.porque(), cambio: 0, repite: previos.some((a) => a.dia === sesion.dia && !a.ok), ops: CALC.baraja(cara.ops), fase: 'pregunta', malas: [] };
    if (!paradas.some((p) => p.id === t.id)) paradas.push({ id: t.id, e: '' });
    pinta(); arriba();
  }
  /* Se vuelve a dibujar si la ventana cruza el ancho de móvil. */
  function dibuja() {
    if (montada && EX.activa()) return EX.dibuja();
    if (!carta || !montada) return;
    if ($('#lam')) $('#lam').innerHTML = figura(carta.fig);
    if ($('#lam2')) $('#lam2').innerHTML = figura(carta.fig2, true);
  }
  function voz() {
    const c = carta, { a, r } = c;
    const parte = `${NIVELES[c.cambio]?.[0]} en ${bloque(c.bloque).n}.`;
    if (c.fase === 'pregunta') return c.repite ? 'Esta ya la has fallado hoy. Otra vez.' : c.porque?.por === 'base' ? 'Volvemos a la base de la que has fallado.' : c.tapada ? 'Esta ya te la sabías. Ahora, sin ver las respuestas.' : c.porque?.por === 'error' ? 'Esta no la he elegido al azar.' : NIVELES[c.nivel][2];
    if (r.ok) return c.repite ? 'Ahora sí. Mañana te la vuelvo a preguntar.' : c.cambio ? `Bien. Subes a ${parte}` : !a.seguro ? 'Correcto, pero dudabas. Vuelve mañana.' : c.porque?.por === 'error' ? `Bien. Iba por tus fallos de ${err(c.porque.tipo).toLowerCase()}.` : 'Bien. A la primera, como debe ser.';
    if (c.fase === 'fallo') return c.malas.length > 1 ? 'Tampoco. Lee por qué y prueba otra vez.' : a.seguro ? 'No. Y estabas seguro: lo habrías defendido en una reunión.' : 'No. Lee por qué y prueba otra vez.';
    const veces = (k) => intentos.filter((x) => (x.err || []).includes(k)).length, k = r.err.find((x) => veces(x) > 1);
    return `${c.tipo === 'm' ? 'No están bien todas.' : c.sola ? 'Ahora sí, pero cuenta como fallo.' : 'Era esta.'} Vuelve en esta sesión.${c.cambio ? ` Bajas a ${parte}` : k ? ` ${err(k)}: ya van ${veces(k)}.` : ''}`;
  }
  function opciones(otras) {
    const c = carta, fin = c.fase === 'fin', multi = c.tipo === 'm', corta = c.ops.every((o) => /^[−×\d]/.test(o.t) && o.t.length < 12);
    return `<fieldset class="ops ${corta ? 'cifras' : ''} ${multi ? 'multi' : ''}"><legend class="${multi && !fin ? '' : 'sr'}">${multi ? 'Puede haber varias correctas' : 'Elige una respuesta'}</legend>${c.ops.map((o, i) => {
      const e = c.r?.estados[i], mala = c.malas.includes(i) || (fin && e === 'falsa'), abre = fin || mala, bien = fin && o.ok;
      const sello = bien ? (multi && e === 'olvidada' ? 'Te faltaba' : 'Correcta') : mala ? (multi ? 'Sobra' : 'Tu fallo') : '';
      return `<div class="op f-${TONOS[i % 4]} ${bien ? 'ok' : mala ? 'ko' : ''} ${abre ? 'ab' : ''}"><label><input type="${multi ? 'checkbox' : 'radio'}" name="o" value="${i}" ${abre ? 'disabled' : ''}><span class="txt">${esc(o.t)}</span>${sello ? `<span class="sello">${sello}</span>` : abre ? '' : `<span class="punto" aria-hidden="true">${i + 1}</span>`}</label>${abre ? `<p class="por">${esc(o.por)}</p>` : ''}</div>`;
    }).join('')}${fin && otras ? `<button class="t otras" type="button">${otras === 1 ? 'Por qué no la otra respuesta' : `Por qué no las otras ${CUANTOS[otras]}`}</button>` : ''}</fieldset>`;
  }
  function pinta() {
    const c = carta, fin = c.fase === 'fin', L = c.leccion || {}, b = bloque(c.bloque), sol = !c.caras && c.tipo === 'u' ? c.ops.find((o) => o.ok).t : '';
    const p = sesion.progreso(), total = Math.max(p.tamano, paradas.length), i = paradas.findIndex((x) => x.id === c.id);
    const humor = c.fase === 'pregunta' ? 'serio' : c.fase === 'fallo' || (!c.r.ok && !c.sola) ? 'mal' : 'bien';
    const tapa = c.tapada && c.fase === 'pregunta', otras = c.ops.length - c.ops.filter((o, k) => o.ok || c.malas.includes(k) || c.r?.estados[k] === 'falsa').length;
    /* Lo que sigue a la corrección. En el móvil, tarjetas que se pasan de lado; en el ordenador, en dos columnas. */
    const S = !fin ? {} : {
      dilo: L.dilo ? `<section class="sala f-lila"><h2>Dilo así en la reunión</h2><blockquote>«${esc(L.dilo)}»</blockquote></section>` : '',
      mira: c.fig2 || c.pasos?.length ? `<section class="sala f-trigo"><h2>${c.fig2 ? 'Míralo' : esCuenta(c.pasos, sol) ? 'La cuenta' : 'En corto'}</h2>${c.fig2 ? '<div id="lam2"></div>' : pasos(c.pasos, sol)}</section>` : '',
      evita: c.r.err.length ? `<section class="sala f-rosa"><h2>Para no repetirlo</h2>${c.r.err.map((k) => `<p><strong>${err(k)}.</strong> ${REMEDIO[k] || ''}</p>`).join('')}<fieldset class="chips" id="motivo"><legend>¿Por qué has fallado?</legend><div>${MOTIVOS.map((t) => `<button type="button" aria-pressed="${c.a.motivo === t}">${t}</button>`).join('')}</div></fieldset></section>` : '',
      informe: L.trabajo ? `<section class="sala f-salvia"><h2>${L.cod ? 'Cómo se hace en SQL' : 'En tu informe'}</h2><p>${esc(L.trabajo)}</p>${L.cod ? `<pre tabindex="0" role="region" aria-label="Código">${colorea(L.cod)}</pre>` : ''}</section>` : '',
    };
    const lado = fin && movil(), tira = lado ? [S.evita, S.mira, S.dilo, S.informe].filter(Boolean) : [];
    const botones = tapa ? '<button class="b" id="destapa" type="button">Ya tengo el resultado</button>' : fin ? '<button class="b" id="sig" type="button">Siguiente</button><button class="b s" id="mas" type="button">Saber más</button>'
      : c.fase === 'fallo' ? '<button class="b" data-s="1" type="button">Responder</button><button class="b s" id="rinde" type="button">Ver la solución</button>'
        : '<button class="b" data-s="1" type="button">Estoy seguro</button><button class="b s" data-s="0" type="button">Tengo dudas</button>';
    pantalla(`v-tarjeta ${c.fase}`, `<div class="barra f-${b.color}">${SALIR}<ol aria-hidden="true">${Array.from({ length: total }, (_, k) => `<li class="${[paradas[k]?.e, k === i && 'aqui'].filter(Boolean).join(' ')}"></li>`).join('')}</ol><span>${i + 1} de ${total}${p.porRepetir ? `<span class="rep">, ${p.porRepetir} por repetir</span>` : ''}</span></div>
    <section class="banda f-${b.color}"><span class="dib">${dib(c.bloque)}</span><p class="lugar"><strong>${esc(b.n)}</strong>${NIVELES[c.nivel][0]}</p><div class="profe ${c.repite ? '' : 'calla'}"><p class="dice" role="status">${esc(voz())}</p>${DIBUJOS.pato(humor)}</div></section>
    <section id="hoja"><div class="dos"><div class="enun">${fin ? `<h1 tabindex="-1">${esc(c.regla)}</h1><p>${esc(c.exp)}</p>` : `<h1 tabindex="-1">${esc(c.q)}</h1>${c.ctx ? `<p class="ctx">${esc(c.ctx)}</p>` : ''}${c.fig ? '<div class="lam" id="lam"></div>' : ''}`}</div>${tapa ? '<p class="tapa">Haz la cuenta y quédate con el resultado. Luego búscalo entre las respuestas.</p>' : opciones(otras)}
      <div class="acc"><div class="pie ${humor}">${c.fase === 'pregunta' ? '' : `<div class="vere">${DIBUJOS.pato(humor)}<p role="status">${esc(voz())}</p></div>`}<div class="fila">${botones}</div><p class="aviso" role="alert"></p></div>${!fin && c.nota ? `<p class="nota">${esc(c.nota)}</p>` : ''}
        ${lado ? '' : S.dilo || ''}${sync()}</div></div>
    ${lado ? (tira.length ? `<div class="salas tira${tira.length > 1 ? '' : ' una'}" ${tira.length > 1 ? 'tabindex="0" role="region" aria-label="Para fijarlo, pasa de lado"' : ''}>${tira.join('')}</div>` : '') : fin ? `<div class="salas">${S.mira}<div>${S.evita}${S.informe}</div></div>` : ''}</section><dialog id="leccion" aria-labelledby="lt"></dialog>`);
    dibuja();
    $('#salir').addEventListener('click', sale);
    $('.otras')?.addEventListener('click', (ev) => { const l = $('.ops'); l.classList.add('todas'); ev.target.remove(); $('.op:not(.ok,.ko)').scrollIntoView({ block: 'nearest' }); $('h1').focus({ preventScroll: true }); });
    $('#destapa')?.addEventListener('click', destapa);
    $$('[data-s]').forEach((x) => x.addEventListener('click', () => responde(+x.dataset.s)));
    $('#rinde')?.addEventListener('click', () => { c.fase = 'fin'; pinta(); arriba(); });
    $('#sig')?.addEventListener('click', siguiente); $('#mas')?.addEventListener('click', leccion);
    $('#motivo')?.addEventListener('click', (ev) => { const x = ev.target.closest('button'); if (!x) return; $$('#motivo button').forEach((y) => y.setAttribute('aria-pressed', y === x)); datos.motivo(c.a, x.textContent); });
  }
  function destapa() { carta.tapada = false; pinta(); $('[name=o]').focus({ preventScroll: true }); }
  /* Solo cuenta la primera respuesta. En las de una respuesta, tras fallar se puede volver a probar. */
  function responde(seguro) {
    const c = carta; if (c.fase === 'fin') return;
    const sel = $$('[name=o]').flatMap((x, i) => (x.checked && !x.disabled ? [i] : []));
    if (!sel.length) { $('.aviso').textContent = 'Elige antes una respuesta.'; return; }
    const r = CALC.corrige(c.ops, sel);
    if (!c.r) {
      const antes = CALC.escalones(TARJETAS, intentos)[c.bloque].nivel; escalon[c.bloque] ??= antes;
      c.r = r; c.a = datos.guarda(sesion.responde({ ok: r.ok, seguro: !!seguro, err: r.err, variante: c.variante }));
      const ahora = CALC.escalones(TARJETAS, intentos)[c.bloque].nivel; c.cambio = ahora === antes ? 0 : ahora;
      paradas.find((x) => x.id === c.id).e = r.ok ? 'bien' : 'mal';
    } else c.sola = r.ok;
    vibra(r.ok);
    if (c.tipo === 'u' && !r.ok) c.malas.push(sel[0]);
    c.fase = r.ok || c.tipo === 'm' || c.malas.length === c.ops.length - 1 ? 'fin' : 'fallo';
    pinta(); arriba();
  }
  function leccion() {
    const c = carta, L = c.leccion || {}, F = L.fuente, e = CALC.estado(intentos.filter((x) => x.id === c.id)), d = $('#leccion');
    d.innerHTML = `<div class="ltit"><h2 id="lt">Saber más</h2><button class="b s" id="cierra" type="button">Cerrar</button></div>
      ${L.cifra ? `<section class="sala f-trigo"><p class="cifra">${esc(L.cifra)}</p><p>${esc(L.que)}</p>${F ? `<p class="nota">${segura(F.u) ? `<a href="${esc(segura(F.u))}" target="_blank" rel="noopener noreferrer">${esc(F.t)}</a>` : esc(F.t)}</p>` : ''}</section>` : ''}
      ${c.fecha ? `<p>${esc(c.fecha)}</p>` : ''}
      <dl class="datos"><dt>Vuelves a verla</dt><dd>${c.r.ok ? mayus(cuando(e.vence)) : 'En esta sesión y mañana'}</dd><dt>En el Manual</dt><dd>${(c.refs || []).map((x) => `<a href="${esc(enlace(x))}">${esc(APARTADOS[x] || x)}</a>`).join('<br>')}</dd></dl>`;
    hoja(d);
  }

  /* ───────── Final de la sesión ───────── */
  function final() {
    sesion = null; carta = null;
    const l = intentos.slice(desde), r = CALC.resumen(l), por = Object.fromEntries(TARJETAS.map((t) => [t.id, t])), primeros = CALC.primeros(l);
    const malas = primeros.filter((a) => !a.ok).sort((a, b) => b.seguro - a.seguro), [peor, veces] = r.errores[0] || [];
    const E = CALC.escalones(TARJETAS, intentos), cambios = Object.keys(BLOQUES).filter((id) => E[id]?.tocada && escalon[id] && E[id].nivel !== escalon[id]).map((id) => [bloque(id).n, E[id].nivel > escalon[id] ? 'Subes' : 'Bajas', NIVELES[E[id].nivel][0]]);
    pantalla('v-final', `<section class="cierre"><div><h1 tabindex="-1">Sesión terminada</h1>
        <p class="gran"><b>${r.bien} de ${r.respondidas}</b> bien a la primera</p><p>${r.seguras ? `Dijiste que estabas seguro en ${r.seguras} y acertaste ${r.segurasBien}.` : 'No estuviste seguro en ninguna.'}${r.dudosasBien ? ` ${r.dudosasBien === 1 ? 'Otra la acertaste con dudas: todavía no cuenta.' : `Otras ${r.dudosasBien} las acertaste con dudas: todavía no cuentan.`}` : ''}</p>
        <div class="fila"><button class="b" id="otra" type="button">Volver a la portada</button><a class="b s" href="${FALLOS}" id="verfallos">Mis fallos</a></div>${sync()}</div>${DIBUJOS.pato(malas.length > r.respondidas / 3 ? 'mal' : 'bien')}</section>
      <section class="partes dosf"><div><h2>${malas.length ? 'Apréndete esto antes de mañana' : 'Ningún fallo a la primera'}</h2>${malas.length ? `<ul class="fallos">${malas.map((a) => `<li><strong>${esc(regla(por[a.id]))}</strong><span>${esc(bloque(por[a.id].bloque).n)}${a.seguro ? '. Fallada estando seguro' : ''}</span></li>`).join('')}</ul>` : '<p>Las que has acertado seguro vuelven dentro de unos días. Ahí se ve si te las sabes.</p>'}</div>
      <div>${cambios.length ? `<section class="sala f-salvia"><h2>Tu dificultad</h2><ul class="reglas">${cambios.map(([n, v, nv]) => `<li>${v} a <strong>${nv}</strong> en ${esc(n)}</li>`).join('')}</ul></section>` : ''}${peor ? `<section class="sala f-rosa"><h2>Tu fallo más repetido</h2><p><strong>${err(peor)}${veces > 1 ? `, ${veces} veces` : ''}.</strong> ${REMEDIO[peor] || ''}</p></section>` : ''}<section class="sala f-cielo"><h2>Por partes</h2>${tabla({ cab: ['Parte', 'A la primera'], filas: porPartes(primeros, 1).map((x) => [x.n, `${x.si} de ${x.de}`]) })}</section></div></section>`);
    $('#otra').addEventListener('click', portada);
    $('#verfallos').addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); if (vista === 'fallos') sale(); else irA(FALLOS); });
    arriba();
  }
  const porPartes = (primeros, minimo) => {
    const por = Object.fromEntries(TARJETAS.map((t) => [t.id, t.bloque]));
    return Object.entries(BLOQUES).map(([id, b]) => { const p = primeros.filter((a) => por[a.id] === id); return { id, n: b.n, si: p.filter((a) => a.ok).length, de: p.length }; }).filter((x) => x.de >= minimo).sort((a, b) => a.si / a.de - b.si / b.de);
  };
  function portada() { if (vista === 'fallos') irA(INICIO); else sale(); }

  /* ───────── Mis fallos ───────── */
  function fallos() {
    const h = hoy(), E = CALC.errores(TARJETAS, intentos), abiertos = E.filter((e) => e.abierto), vigilados = E.filter((e) => !e.abierto), por = Object.fromEntries(TARJETAS.map((t) => [t.id, t]));
    const duras = CALC.atascadas(TARJETAS, intentos).slice(0, TAMANO);
    const r = CALC.resumen(intentos), partes = porPartes(CALC.primeros(intentos), MINIMO), pct = (a, b) => Math.round(100 * a / b);
    const tarjeta = (e, i) => {
      const lista = CALC.refuerzo(TARJETAS, intentos, h, e.tipo, e.comprueba ? 3 : CALC.CIERRA), espera = e.comprueba && e.comprueba > h, ult = e.tarjetas.map((id) => por[id]).filter(Boolean), ref = ult[0]?.refs?.[0];
      return `<li class="sala f-rosa">${plegable(err(e.tipo), `<p>${e.veces} fallos${e.seguros ? `, ${e.seguros === 1 ? 'uno' : e.seguros} estando seguro` : ''}. ${REMEDIO[e.tipo] || ''}</p>
        <ul class="reglas">${ult.slice(0, 3).map((t) => `<li>${esc(regla(t))}</li>`).join('')}</ul>
        <p class="cierra"><span class="asientos" aria-hidden="true">${butacas(CALC.CIERRA, e.bien, CALC.CIERRA)}</span><span>${e.comprueba ? (espera ? `Falta la comprobación, ${cuando(e.comprueba)}.` : 'Toca la comprobación: una bien y seguro, y queda cerrado.') : `${e.bien} de ${CALC.CIERRA} aciertos seguros para cerrarlo.`}</span></p>
        <div class="fila">${espera ? '' : lista.length ? `<button class="b" type="button" data-ref="${esc(e.tipo)}">${e.comprueba ? 'Hacer la comprobación' : `Reforzar con ${lista.length} tarjeta${lista.length === 1 ? '' : 's'}`}</button>` : '<p>Hoy ya no quedan tarjetas de este error. Mañana sigues.</p>'}${ref ? `<a class="t" href="${esc(enlace(ref))}">Releer: ${esc(APARTADOS[ref] || 'el apartado')}</a>` : ''}</div>`, i, `<span class="asientos" aria-hidden="true">${butacas(CALC.CIERRA, e.bien, CALC.CIERRA)}</span>`)}</li>`;
    };
    pantalla('v-final v-fallos', `<section class="cierre"><div><h1 tabindex="-1">Mis fallos</h1>
        <p class="gran">${intentos.length ? `<b>${r.bien} de ${r.respondidas}</b> bien a la primera, desde que empezaste` : 'Todavía no has contestado ninguna tarjeta.'}</p>
        <div class="fila"><a class="b volver" href="${INICIO}" id="volver">Volver al repaso</a></div>${sync()}</div>${DIBUJOS.pato(abiertos.length ? 'mal' : 'serio')}</section>
      <section class="partes"><h2>${abiertos.length ? (abiertos.length === 1 ? 'Un error abierto' : `${mayus(CUANTOS[abiertos.length] || String(abiertos.length))} errores abiertos`) : 'Ningún error abierto'}</h2>
        ${abiertos.length ? `<ul class="errores">${abiertos.map(tarjeta).join('')}</ul>` : '<p class="nada">Un error se abre cuando fallas tres tarjetas distintas por lo mismo en dos semanas. Aquí saldrá qué repasar para cerrarlo.</p>'}
        ${vigilados.length ? `<h3 class="vig">En observación</h3><ul class="fallos">${vigilados.map((e) => `<li><strong>${err(e.tipo)}: ${e.veces} ${e.veces === 1 ? 'fallo' : 'fallos'}</strong><span>${REMEDIO[e.tipo] || ''}</span></li>`).join('')}</ul>` : ''}</section>
      ${duras.length ? `<section class="partes"><h2>Se te resisten</h2><p class="nada">Las has fallado en ${CALC.RESISTE} días distintos o más. Repetirlas no basta: relee antes el apartado.</p><ul class="fallos">${duras.map((x) => { const t = por[x.id], ref = t.refs?.[0]; return `<li><strong>${esc(regla(t))}</strong><span>${esc(bloque(t.bloque).n)}, fallada ${x.dias} días.${ref ? ` <a href="${esc(enlace(ref))}">Releer: ${esc(APARTADOS[ref] || 'el apartado')}</a>` : ''}</span></li>`; }).join('')}</ul><div class="fila"><button class="b" id="duras" type="button">Practicar ${duras.length === 1 ? 'esta' : `estas ${duras.length}`}</button></div></section>` : ''}
      ${intentos.length ? `<section class="partes dosf"><div><h2>Por partes</h2>${partes.length ? tabla({ cab: ['Parte', 'A la primera'], filas: partes.map((x) => [x.n, `${x.si} de ${x.de} (${pct(x.si, x.de)} %)`]) }) : `<p class="nada">Hacen falta al menos ${MINIMO} respuestas de una parte para decir algo de ella.</p>`}</div>
        <div><section class="sala f-cielo"><h2>¿Aciertas cuando estás seguro?</h2><div id="cal"></div><p>${r.seguras < SEGURAS ? `Con menos de ${SEGURAS} respuestas seguras aún no se puede decir.` : r.segurasBien / r.seguras >= 0.9 ? 'Puedes fiarte de tu seguridad.' : 'Por debajo del 90 % no te fíes: di «Tengo dudas» más a menudo.'}</p></section></div></section>` : ''}`);
    if ($('#cal')) $('#cal').innerHTML = [['Seguro', r.segurasBien, r.seguras], ['Con dudas', r.dudosasBien, r.dudosas]].some((x) => x[2]) ? figura({ tipo: 'filas', max: 1, items: [['Seguro', r.segurasBien, r.seguras, 1], ['Con dudas', r.dudosasBien, r.dudosas]].filter((x) => x[2]).map(([t, si, de, on]) => ({ t, v: si / de, txt: `${si} de ${de} (${pct(si, de)} %)`, on })) }, true) : '';
    $('#duras')?.addEventListener('click', () => empieza({ fijas: duras.map((x) => x.id) }));
    $$('[data-ref]').forEach((b) => b.addEventListener('click', () => { const e = abiertos.find((x) => x.tipo === b.dataset.ref); empieza({ fijas: CALC.refuerzo(TARJETAS, intentos, hoy(), e.tipo, e.comprueba ? 3 : CALC.CIERRA) }); }));
  }

  /* ───────── Montaje ───────── */
  function pon(c) {
    BLOQUES = {}; Object.entries((c.config && c.config.bloques) || {}).forEach(([id, b], i) => { BLOQUES[id] = { n: String(b.n || id), dib: String(b.dib || id), color: COLORES.includes(b.color) ? b.color : COLORES[i % 5] }; });
    APARTADOS = (c.config && c.config.apartados) || {}; FIG.mapa(c.config && c.config.mapa);
    TARJETAS = c.tarjetas.filter((t) => t && t.id && NIVELES[t.nivel] && (t.caras?.length ? t.caras : [t]).every((x) => Array.isArray(x.ops) && x.ops.some((o) => o.ok))); intentos = c.intentos;
  }
  const aviso = (titulo, texto, boton) => { pantalla('v-aviso', `<section class="partes"><h1 tabindex="-1">${titulo}</h1><p>${texto}</p>${boton ? '<div class="fila"><button class="b" id="reintenta" type="button">Reintentar</button></div>' : ''}</section>`); $('#reintenta')?.addEventListener('click', muestra); };
  function pintaVista() {
    if (vista !== 'examenes') EX.olvida(); else { sesion = carta = null; return EX.muestra(); }
    if (carta && sesion.dia === hoy() && sesion.vista === vista) return pinta();   // la sesión de ayer, o la de la otra página, ya no vale
    sesion = carta = null; if (vista === 'fallos') fallos(); else inicio(vista === 'temas');
  }
  function muestra() {
    const yo = sh;
    if (!TARJETAS.length) aviso('Repaso', 'Cargando las tarjetas…');
    return datos.carga().then((c) => {
      if (sh !== yo) return;
      pon(c); if (TARJETAS.length) pintaVista(); else aviso('Todavía no hay tarjetas', 'Súbelas desde tu terminal con tools/manual-estudio/publish-repaso.mjs.');
    }, (e) => {
      if (sh !== yo) return;
      if (e && (e.status === 404 || e.code === 'PGRST205' || e.code === '42P01')) aviso('Falta preparar la base', 'Ejecuta supabase/manual-estudio-repaso.sql en el SQL Editor de Supabase y recarga la página.');
      else aviso('No se han podido cargar las tarjetas', 'Comprueba la conexión. Lo que hayas contestado está guardado.', true);
    });
  }

  /* Teclado: 1 a 4 elige, Intro responde o sigue, D si dudas. */
  function tecla(e) {
    const o = e.composedPath()[0];
    const c = carta || (montada && EX && EX.carta());
    if (!c || !montada || $('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey || (o !== document.body && !app.contains(o)) || (o.closest && o.closest('button, a, textarea'))) return;
    const k = e.key.toLowerCase();
    if (c.fase === 'fin') { if (k === 'enter' && !e.repeat) { e.preventDefault(); siguiente(); } return; }
    const x = /^[1-9]$/.test(k) && $$('[name=o]')[k - 1];
    if (x && !x.disabled) { e.preventDefault(); x.checked = c.tipo === 'm' ? !x.checked : true; x.focus({ preventScroll: true }); $('.aviso').textContent = ''; }
    else if (k === 'enter' && !e.repeat) { e.preventDefault(); if (carta?.tapada && c.fase === 'pregunta') destapa(); else contesta(1); }
    else if (k === 'd' && c.fase === 'pregunta' && !c.tapada) { e.preventDefault(); contesta(0); }
  }
  function mira(e) { const p = montada && $('.pupila'); if (!p) return; const r = p.getBoundingClientRect(), a = Math.atan2(e.clientY - r.top, e.clientX - r.left); p.style.transform = `translate(${(4 * Math.cos(a)).toFixed(1)}px,${(3 * Math.sin(a) + 1).toFixed(1)}px)`; }
  /* Al volver a la página: sube lo pendiente y trae lo contestado en otro dispositivo. Con una tarjeta delante no se repinta. */
  function vuelve() {
    if (document.hidden || !montada || !TARJETAS.length) return;
    datos.envia(); datos.refresca().then((nuevo) => { if (nuevo && montada && !carta && !EX.activa() && /v-inicio|v-fallos|v-examenes/.test(app.className)) pintaVista(); }, () => {});
  }
  /* Al girar el teléfono o cambiar el ancho de la ventana. Una pregunta a medias no se repinta: se perdería lo marcado. */
  function gira() { if (!montada || !TARJETAS.length || EX.activa()) return; if (carta) { if (carta.fase === 'fin' && !$('#leccion').open) pinta(); } else if (/v-inicio|v-fallos|v-examenes/.test(app.className)) pintaVista(); }
  const contesta = (seguro) => (carta ? responde(seguro) : EX.responde(seguro));
  const enLinea = () => datos.envia();

  function mount(view, o) {
    if (!datos) datos = window.MERepasoDatos.crear({ api: (...x) => o.api(...x), almacen: { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) }, alEstado: pintaSync });
    if (!EX) EX = window.MERepasoExamen.crear({ $, $$, C: CALC, esc, pantalla, datos: () => datos, tarjetas: () => TARJETAS, intentos: () => intentos, hoy, cuando, arriba, sync, NIVELES, TONOS, DIBUJOS, INICIO, figura, tabla, dib, bloque, enlace, porPartes, entra, sale, plegable, SALIR, apartado: (r) => APARTADOS[r] || 'el apartado' });
    const cual = (v) => (['temas', 'fallos', 'examenes'].includes(v) ? v : ''), quita = comoApp();
    vista = cual(o.vista); modo = o.modo; dentro = !!history.state?.rpDentro; ruta = location.hash; saliendo = deHoy = false; luego = '';
    const host = document.createElement('div'), css = document.createElement('link'), estrecha = matchMedia('(max-width: 640px)'); host.className = 'rp-host'; host.hidden = true;
    sh = host.attachShadow({ mode: 'open' }); app = document.createElement('div'); app.id = 'app';
    css.rel = 'stylesheet'; css.href = o.css; css.onload = css.onerror = () => { host.hidden = false; tinte(); };
    sh.append(css, app); app.addEventListener('click', pulsa); app.insertAdjacentHTML('afterend', `${DIBUJOS.DEFS}<dialog id="opc" aria-labelledby="ot"></dialog>`);
    view.textContent = ''; view.append(host); montada = true;
    const reloj = setInterval(() => { if (datos.estado().pendientes) datos.envia(); }, 30e3);
    document.addEventListener('keydown', tecla); document.addEventListener('pointermove', mira); document.addEventListener('visibilitychange', vuelve); window.addEventListener('online', enLinea); estrecha.addEventListener('change', dibuja); ESTRECHA.addEventListener('change', gira); window.addEventListener('popstate', atras);
    muestra();
    return { ve(v) {   // cambio de sección sin volver a montar la página
      vista = cual(v); dentro = !!history.state?.rpDentro; ruta = location.hash;
      if (deHoy) { deHoy = false; try { history.replaceState({ ...history.state, rpHoy: true }, ''); } catch { /* sin historial */ } }
      if ($('#opc').open) $('#opc').close();
      if (TARJETAS.length) pintaVista(); else muestra();
      if ($('h1')) arriba();
    }, destroy() {
      montada = false; EX.para(); modo(false); clearInterval(reloj); quita();
      document.removeEventListener('keydown', tecla); document.removeEventListener('pointermove', mira); document.removeEventListener('visibilitychange', vuelve); window.removeEventListener('online', enLinea); estrecha.removeEventListener('change', dibuja); ESTRECHA.removeEventListener('change', gira); window.removeEventListener('popstate', atras);
    } };
  }
  return { mount };
}());
