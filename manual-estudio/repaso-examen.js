/* ═══════════════════════════════════════════════
   manual-estudio/repaso-examen.js: exámenes del Repaso (#/estudio/repaso/examenes): prueba de cada nivel y Tribunal
   ─────────────────────────────────────────────────
   window.MERepasoExamen.crear(R) → { muestra, activa, carta, responde, dibuja, para, olvida, enCurso, situacion }. R = lo que presta repaso.js.
   · Sin corrección hasta el final. El examen a medias vive en este navegador (datos.curso): se puede salir y seguir.
   · En el Tribunal cada pregunta tiene su hora límite: salir o recargar no para el reloj. Si se acaba, cuenta como fallada.
   · Reglas (reparto, nota, espera): repaso-calc.js. Aquí tampoco hay contenido: todo lo que viene de la base se escapa.
   ═══════════════════════════════════════════════ */
window.MERepasoExamen = (function () {
  'use strict';
  function crear(R) {
    const { $, $$, C, esc, pantalla, datos, hoy, cuando, arriba, sync, NIVELES, DIBUJOS } = R;
    const TIPOS = Object.keys(C.EXAMENES), COLOR = { n1: 'cielo', n2: 'salvia', n3: 'rosa', n4: 'lila' };
    const nombre = (tipo) => (tipo === 'tribunal' ? 'Tribunal' : NIVELES[tipo[1]][0]), cuantas = (tipo) => C.EXAMENES[tipo].reparto.reduce((s, [, n]) => s + n, 0);
    const fecha = (dia) => (dia === hoy() ? 'hoy' : `el ${new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(dia + 'T00:00:00Z'))}`);
    let activo = false, viendo = null, reloj = 0, avisado = false;

    const tarjeta = (id) => R.tarjetas().find((t) => t.id === id);
    const cara = (p) => { const t = tarjeta(p.id); return t && t.caras?.length ? { ...t, ...t.caras[p.variante] } : t; };
    /* Si una tarjeta ha desaparecido o tiene otras opciones, el examen a medias ya no vale. */
    function enCurso() { const x = datos().curso(); return x && Array.isArray(x.preguntas) && C.EXAMENES[x.tipo] && x.preguntas.every((p) => cara(p)?.ops?.length === p.orden.length) && x.respuestas.length < x.preguntas.length ? x : null; }
    const situacion = () => { const l = datos().examenes(); return l && C.situacionExamenes(l, hoy()); };
    const patos = (humor) => `<div class="mesa" aria-hidden="true">${DIBUJOS.pato(humor)}${DIBUJOS.pato(humor)}${DIBUJOS.pato(humor)}</div>`;

    /* ───────── Lista ───────── */
    function lista() {
      para(); activo = false; viendo = null;
      const S = situacion(), x = enCurso();
      if (!S) return pantalla('v-final v-examenes', `<section class="cierre"><div><h1 tabindex="-1">Exámenes</h1><p>Falta su tabla en la base. Ejecuta supabase/manual-estudio-examenes.sql en el SQL Editor de Supabase y recarga la página.</p><div class="fila"><a class="b" href="${R.INICIO}">Volver al repaso</a></div></div>${DIBUJOS.pato('serio')}</section>`);
      const vistas = new Set(R.intentos().map((a) => a.id));
      const boton = (s) => (x && x.tipo === s.tipo ? `<button class="b" type="button" data-sigue>Seguir, ${x.respuestas.length} de ${x.preguntas.length}</button>` : s.estado === 'abierto' ? `<button class="b" type="button" data-examen="${s.tipo}" ${x ? 'disabled' : ''}>Presentarme</button>` : '') + (s.ultimo ? `<button class="t" type="button" data-ver="${esc(s.ultimo.id)}">Ver la corrección<span class="sr"> de ${nombre(s.tipo)}</span></button>` : '');
      const texto = (s) => {
        const u = s.ultimo, nota = u && `${u.bien} de ${u.total}`;
        if (s.estado === 'aprobado') return `<strong>Aprobado ${fecha(u.dia)}, ${nota}.</strong>`;
        if (s.estado === 'espera') return `<strong>Suspenso, ${nota}.</strong> Puedes repetirlo ${cuando(s.desde)}.`;
        if (s.estado === 'cerrado') return s.tipo === 'tribunal' ? 'Se abre al aprobar los cuatro niveles.' : `Se abre al aprobar ${nombre(TIPOS[TIPOS.indexOf(s.tipo) - 1])}.`;
        if (x && x.tipo === s.tipo) return s.tipo === 'tribunal' ? '<strong>A medias.</strong> El reloj de la pregunta no se ha parado.' : '<strong>A medias.</strong>';
        return u ? `<strong>Suspenso, ${nota}.</strong> Ya puedes repetirlo.` : '';
      };
      const nivel = (s) => {
        const l = R.tarjetas().filter((t) => t.nivel === +s.tipo[1]), v = l.filter((t) => vistas.has(t.id)).length, dentro = s.estado === 'abierto' && v < l.length && !(x && x.tipo === s.tipo);
        return `<li class="sala f-${COLOR[s.tipo]} ${s.estado}"><h3>${nombre(s.tipo)}</h3><p>${s.tipo === 'n1' ? `${cuantas(s.tipo)} preguntas.` : `${cuantas(s.tipo)} preguntas: ${C.EXAMENES[s.tipo].reparto[0][1]} de este nivel y ${C.EXAMENES[s.tipo].reparto[1][1]} básicas.`}</p><p>${texto(s)}${dentro ? ` Has visto ${v} de sus ${l.length} tarjetas: puede salir cualquiera.` : ''}</p><div class="fila">${boton(s)}</div></li>`;
      };
      const T = S[S.length - 1];
      pantalla('v-final v-examenes', `<section class="cierre"><div><h1 tabindex="-1">Exámenes</h1><p>Sin ayudas y sin corrección hasta el final. Se aprueba con el ${Math.round(C.NOTA * 100)} % y sin fallar, estando seguro, ninguna pregunta básica. Si suspendes, esperas ${C.REPETIR} días.</p>
          <div class="fila"><a class="b s volver" href="${R.INICIO}">Volver al repaso</a></div>${sync()}</div>${DIBUJOS.pato('serio')}</section>
        <section class="partes"><h2>Un examen por nivel</h2>${x ? '<p class="nada">Tienes uno a medias. Termínalo antes de empezar otro.</p>' : ''}<ul class="errores">${S.slice(0, -1).map(nivel).join('')}</ul></section>
        <section class="tribunal ${T.estado}"><div><h2>Tribunal</h2><p>${cuantas('tribunal')} preguntas de todo el Manual, ${C.EXAMENES.tribunal.segundos} segundos para cada una. Si se acaba el tiempo, cuenta como fallada.</p><p>${texto(T)}</p><div class="fila">${boton(T)}</div></div>${patos(T.estado === 'aprobado' ? 'bien' : 'serio')}</section>`);
      $$('[data-examen]').forEach((b) => b.addEventListener('click', () => empieza(b.dataset.examen)));
      $('[data-sigue]')?.addEventListener('click', sigue);
      $$('[data-ver]').forEach((b) => b.addEventListener('click', () => { viendo = datos().examenes().find((e) => e.id === b.dataset.ver); correccion(); arriba(); }));
    }

    /* ───────── Examen ───────── */
    function empieza(tipo) {
      if ((situacion() || []).find((s) => s.tipo === tipo)?.estado !== 'abierto' || enCurso()) return lista();   // otro dispositivo o pestaña puede haberse adelantado
      datos().curso({ tipo, preguntas: C.creaExamen({ tarjetas: R.tarjetas(), intentos: R.intentos(), hoy: hoy(), tipo }), respuestas: [], limite: 0 }); sigue();
    }
    function sigue() { activo = true; pinta(); if (activo) arriba(); }
    const actual = (x) => x.preguntas[x.respuestas.length];
    function pinta() {
      const x = enCurso(); para(); if (!x) return lista();
      const seg = C.EXAMENES[x.tipo].segundos;
      if (seg && !x.limite) { x.limite = Date.now() + seg * 1000; datos().curso(x); }
      if (seg && x.limite <= Date.now()) return apunta(null);
      const p = actual(x), c = cara(p), b = R.bloque(c.bloque), n = x.respuestas.length + 1, multi = c.tipo === 'm', ops = p.orden.map((i) => c.ops[i]), corta = ops.every((o) => /^[−×\d]/.test(o.t) && o.t.length < 12);
      pantalla(`v-tarjeta pregunta examen${seg ? ' tribu' : ''}`, `<div class="barra"><button class="t" id="salir" type="button">Salir</button><progress max="${x.preguntas.length}" value="${n - 1}" aria-label="Preguntas contestadas"></progress><span>${n} de ${x.preguntas.length}</span></div>
        <section class="banda f-${b.color}"><span class="dib">${R.dib(c.bloque)}</span><p class="lugar"><strong>${nombre(x.tipo)}</strong>${esc(b.n)}</p><div class="profe calla">${seg ? `<p class="reloj" role="timer" aria-label="Tiempo que queda"></p>${patos('serio')}` : `<p class="dice">Sin ayudas. La corrección, al final.</p>${DIBUJOS.pato('serio')}`}</div></section>
        <section id="hoja"><div class="dos"><div class="enun"><h1 tabindex="-1">${esc(c.q)}</h1>${c.ctx ? `<p class="ctx">${esc(c.ctx)}</p>` : ''}${c.fig ? '<div class="lam" id="lam"></div>' : ''}</div>
          <fieldset class="ops ${corta ? 'cifras' : ''} ${multi ? 'multi' : ''}"><legend class="${multi ? '' : 'sr'}">${multi ? 'Puede haber varias correctas' : 'Elige una respuesta'}</legend>${ops.map((o, i) => `<div class="op f-${R.TONOS[i % 4]}"><label><input type="${multi ? 'checkbox' : 'radio'}" name="o" value="${i}"><span class="txt">${esc(o.t)}</span><span class="punto" aria-hidden="true">${i + 1}</span></label></div>`).join('')}</fieldset>
          <div class="acc"><div class="pie"><div class="fila"><button class="b" data-s="1" type="button">Estoy seguro</button><button class="b s" data-s="0" type="button">Tengo dudas</button></div><p class="aviso" role="alert"></p></div>${c.nota ? `<p class="nota">${esc(c.nota)}</p>` : ''}${sync()}</div></div></section>`);
      dibuja();
      $('#salir').addEventListener('click', () => { lista(); arriba(); });
      $$('[data-s]').forEach((y) => y.addEventListener('click', () => responde(+y.dataset.s)));
      if (seg) { avisado = false; tic(); reloj = setInterval(tic, 250); }
    }
    function dibuja() { const x = activo && enCurso(); if (x && $('#lam')) $('#lam').innerHTML = R.figura(cara(actual(x)).fig); }
    function tic() {
      const x = enCurso(), r = $('.reloj'); if (!x || !r) return para();
      const quedan = Math.max(0, Math.ceil((x.limite - Date.now()) / 1000)), t = `${Math.floor(quedan / 60)}:${String(quedan % 60).padStart(2, '0')}`;
      if (r.textContent !== t) r.textContent = t;
      if (quedan <= 15 && !avisado) { avisado = true; r.classList.add('poco'); $('.aviso').textContent = 'Quedan 15 segundos.'; }
      if (!quedan) apunta(null);
    }
    function responde(seguro) {
      const sel = $$('[name=o]').flatMap((y, i) => (y.checked ? [i] : []));
      if (!sel.length) { $('.aviso').textContent = 'Elige antes una respuesta.'; return; }
      apunta(sel, !!seguro);
    }
    /* sel = null: se ha acabado el tiempo. */
    function apunta(sel, seguro = false) {
      const x = enCurso(); if (!x) return lista();
      const p = actual(x), marcadas = (sel || []).map((i) => p.orden[i]).sort((a, b) => a - b), r = C.corrige(cara(p).ops, marcadas);
      x.respuestas.push({ id: p.id, variante: p.variante, marcadas, ok: r.ok, seguro, err: sel ? r.err : [], dia: hoy(), hecho: Date.now() }); x.limite = 0;
      if (x.respuestas.length < x.preguntas.length) { datos().curso(x); pinta(); if (activo) arriba(); return; }
      para(); activo = false;
      const n = C.notaExamen(R.tarjetas(), x.respuestas);
      viendo = datos().guardaExamen({ tipo: x.tipo, dia: hoy(), aprobado: n.aprobado, bien: n.bien, total: n.total, respuestas: x.respuestas }); datos().curso(null);
      correccion(); arriba();
    }

    /* ───────── Resultado y corrección ───────── */
    function correccion() {
      para(); const e = viendo, n = C.notaExamen(R.tarjetas(), e.respuestas), S = situacion() || [], s = S.find((y) => y.tipo === e.tipo), faltan = n.minimo - e.bien, dudas = e.respuestas.filter((r) => r.ok && !r.seguro).length;
      const malas = e.respuestas.filter((r) => !r.ok && cara(r)).sort((a, b) => n.basicas.includes(b.id) - n.basicas.includes(a.id) || b.seguro - a.seguro), k = n.basicas.length, sig = S[S.findIndex((y) => y.tipo === e.tipo) + 1];
      const porque = e.aprobado ? `Necesitabas ${n.minimo}.${sig && sig.estado === 'abierto' ? ` Se ha abierto ${sig.tipo === 'tribunal' ? 'el Tribunal' : nombre(sig.tipo)}.` : ''}`
        : `${faltan > 0 ? `Necesitabas ${n.minimo}: te ${faltan === 1 ? 'ha faltado una' : `han faltado ${faltan}`}.` : 'La nota te daba.'}${k ? ` ${faltan > 0 ? 'Además, has' : 'Pero has'} fallado estando seguro ${k === 1 ? 'una pregunta básica' : `${k} preguntas básicas`}, y eso solo ya suspende.` : ''}`;
      const falta = (r) => {
        const c = cara(r), mias = r.marcadas.map((i) => c.ops[i]).filter(Boolean), buenas = c.ops.filter((o) => o.ok), ref = c.refs?.[0];
        return `<li class="sala f-${n.basicas.includes(r.id) ? 'rosa' : 'cielo'}"><h3>${esc(c.regla)}</h3>${n.basicas.includes(r.id) ? '<p><strong>Básica, y estabas seguro.</strong></p>' : r.seguro ? '<p><strong>Estabas seguro.</strong></p>' : ''}<p>${esc(c.q)}</p>
          <dl class="datos"><dt>Tu respuesta</dt><dd>${mias.length ? mias.map((o) => `<b class="${o.ok ? '' : 'no'}">${esc(o.t)}</b>${o.ok ? '' : `<span class="pq">${esc(o.por)}</span>`}`).join('') : '<b class="no">Se acabó el tiempo</b>'}</dd><dt>${buenas.length > 1 ? 'Correctas' : 'Correcta'}</dt><dd>${buenas.map((o) => `<b class="si">${esc(o.t)}</b><span class="pq">${esc(o.por)}</span>`).join('')}</dd></dl>${ref ? `<a class="t" href="${esc(R.enlace(ref))}">Releer: ${esc(R.apartado(ref))}</a>` : ''}</li>`;
      };
      const partes = R.porPartes(e.respuestas, 1);
      pantalla('v-final v-nota', `<section class="cierre f-${e.aprobado ? 'salvia' : 'rosa'}"><div><h1 tabindex="-1">${nombre(e.tipo)}: ${e.aprobado ? 'aprobado' : 'suspenso'}</h1><p class="gran"><b>${e.bien} de ${e.total}</b> bien, ${fecha(e.dia)}</p><p>${porque}${dudas ? ` De las que has acertado, ${dudas === 1 ? 'una ha sido' : `${dudas} han sido`} con dudas.` : ''}${s && s.estado === 'espera' ? ` Puedes repetirlo ${cuando(s.desde)}.` : ''}</p>
          <div class="fila"><button class="b" id="lista" type="button">Volver a los exámenes</button></div>${sync()}</div>${e.tipo === 'tribunal' ? patos(e.aprobado ? 'bien' : 'mal') : DIBUJOS.pato(e.aprobado ? 'bien' : 'mal')}</section>
        <section class="partes"><h2>${malas.length ? 'Lo que has fallado' : 'Ni un fallo'}</h2>${malas.length ? `<p class="nada">Vuelve al repaso desde mañana, hasta que te lo sepas.</p><ul class="errores">${malas.map(falta).join('')}</ul>` : '<p class="nada">No hay nada que corregir.</p>'}</section>
        <section class="partes"><h2>Por partes</h2>${R.tabla({ cab: ['Parte', 'Aciertos'], filas: partes.map((y) => [y.n, `${y.si} de ${y.de}`]) })}</section>`);
      $('#lista').addEventListener('click', () => { lista(); arriba(); });
    }

    const para = () => { clearInterval(reloj); reloj = 0; };
    return {
      muestra: () => (activo && enCurso() ? pinta() : viendo ? correccion() : lista()), activa: () => activo, responde, dibuja, para, enCurso, situacion,
      carta: () => { const x = activo && enCurso(); return x ? { fase: 'pregunta', tipo: cara(actual(x)).tipo } : null; },
      olvida: () => { activo = false; viendo = null; },
    };
  }
  return { crear };
}());
