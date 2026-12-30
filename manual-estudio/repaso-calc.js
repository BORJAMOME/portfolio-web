/* ═══════════════════════════════════════════════
   manual-estudio/repaso-calc.js: lógica del Repaso del Manual (#/estudio/repaso), sin interfaz ni contenido
   ─────────────────────────────────────────────────
   Un intento: { id: tarjeta, dia: 'AAAA-MM-DD', ok, seguro, err: [tipos], variante, motivo? }. La situación de cada tarjeta y los
   errores abiertos se CALCULAN con la lista de intentos, en orden; no se guardan aparte.
   Una tarjeta: { id, nivel 1-4, bloque, tipo 'u' | 'm', requiere: [ids], ops: [{ t, ok, por, err }], caras: [variantes] }.
   La sesión se adapta: cada parte del manual tiene un escalón (nivel) que sube y baja con lo contestado, y la mitad de las tarjetas
   nuevas se eligen por los fallos que se repiten. Tampoco eso se guarda: sale de los mismos intentos.
   Pruebas: node --test tools/manual-estudio/repaso.test.mjs
   ═══════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  const ESCALERA = [3, 7, 16, 35, 90];   // días tras cada acierto seguro; tras fallar o dudar, 1 día
  const HUECO = 3;                       // tarjetas distintas por medio antes de repetir un fallo
  const ABRE = 3, VENTANA = 14, CIERRA = 5, ESPERA = 7;   // un error se abre con 3 tarjetas falladas en 14 días y se cierra con 5 aciertos y otro a los 7 días
  const SUBE = 3, LIMPIO = 2, BAJA = 2;   // aciertos seguros que suben de escalón una parte (LIMPIO, si nunca se ha fallado en ella) y fallos seguidos que la bajan
  const RECIENTE = 28, RESISTE = 3;      // días que un fallo sigue influyendo, y días distintos fallando una tarjeta para darla por atascada
  const LEIDO = 'Leí mal', CONFUNDIDO = 'Confundí conceptos';   // motivos que cambian lo que pesa un fallo (los pone la interfaz)
  const ERRORES = {
    denominador: 'Denominador equivocado', vecino: 'Concepto parecido', unidad: 'Unidad o escala', grano: 'Grano o ámbito',
    causa: 'Causa sin prueba', caducado: 'Dato caducado', margen: 'Decisión sin margen', incompleta: 'Respuesta incompleta',
  };

  const DIA = 86400000, ms = (dia) => Date.parse(dia + 'T00:00:00Z');
  const suma = (dia, d) => new Date(ms(dia) + d * DIA).toISOString().slice(0, 10);
  const dias = (a, b) => Math.round((ms(b) - ms(a)) / DIA);

  /* Corrige todo o nada. marcadas = índices en `ops`. */
  function corrige(ops, marcadas) {
    const m = new Set(marcadas);
    const estados = ops.map((o, i) => (o.ok ? (m.has(i) ? 'acertada' : 'olvidada') : m.has(i) ? 'falsa' : 'descartada'));
    const falsas = ops.filter((o, i) => estados[i] === 'falsa'), olvida = estados.includes('olvidada');
    const err = [...new Set(falsas.map((o) => o.err))];
    if (!falsas.length && olvida) err.push('incompleta');
    return { ok: !falsas.length && !olvida, estados, err };
  }

  /* Situación de una tarjeta a partir de sus intentos, en orden. Cada día solo cuenta el primero: repetir en la misma sesión
     sirve para aprender, no para subir. Acertarla antes de que toque (refuerzo) tampoco la hace subir. */
  function estado(intentos) {
    const e = { vista: false, acertada: false, subidas: 0, vence: null, dominada: false, fallosSeguidos: 0 };
    let ult = null, ultSubida = null;
    for (const a of intentos) {
      e.vista = true;
      if (a.ok) { e.acertada = true; e.fallosSeguidos = 0; } else e.fallosSeguidos++;
      if (a.dia === ult) continue;
      ult = a.dia;
      if (!a.ok) { e.subidas = 0; e.dominada = false; ultSubida = null; e.vence = suma(a.dia, 1); continue; }
      if (!a.seguro) { e.vence = suma(a.dia, 1); continue; }
      if (e.vence && a.dia < e.vence) continue;
      const separacion = ultSubida ? dias(ultSubida, a.dia) : 0;
      e.subidas++; ultSubida = a.dia;
      if (e.subidas >= 4 && separacion >= 16) e.dominada = true;
      e.vence = suma(a.dia, ESCALERA[Math.min(e.subidas, ESCALERA.length) - 1]);
    }
    return e;
  }

  function porTarjeta(intentos) {
    const m = new Map();
    for (const a of intentos) { if (!m.has(a.id)) m.set(a.id, []); m.get(a.id).push(a); }
    return m;
  }
  function situacion(tarjetas, intentos) {
    const m = porTarjeta(intentos);
    return Object.fromEntries(tarjetas.map((t) => [t.id, estado(m.get(t.id) || [])]));
  }

  /* El escalón de cada parte: qué nivel de dificultad toca. Sube con SUBE aciertos seguros de ese nivel o más difíciles sin fallar por
     medio (LIMPIO mientras no se haya fallado en esa parte, para llegar antes al nivel de cada uno) y baja con BAJA fallos seguidos en lo
     que ya debería saberse. Acertar dudando no mueve nada. Una parte sin tocar empieza un escalón por debajo de la media de las demás.
     Devuelve { parte: { nivel, bien, tocada } }. */
  function escalones(tarjetas, intentos) {
    const por = new Map(tarjetas.map((t) => [t.id, t])), E = {};
    const entrada = () => { const l = Object.values(E); return l.length ? Math.max(1, Math.floor(l.reduce((s, e) => s + e.nivel, 0) / l.length) - 1) : 1; };
    for (const a of primeros(intentos)) {
      const t = por.get(a.id); if (!t) continue;
      const e = (E[t.bloque] ||= { nivel: entrada(), bien: 0, mal: 0, limpia: true });
      if (a.ok && a.seguro) { e.mal = 0; if (t.nivel >= e.nivel && ++e.bien >= (e.limpia ? LIMPIO : SUBE)) { e.nivel = Math.min(4, e.nivel + 1); e.bien = 0; } }
      else if (!a.ok) { e.bien = 0; e.limpia = false; if (t.nivel <= e.nivel && ++e.mal >= BAJA) { e.nivel = Math.max(1, e.nivel - 1); e.mal = 0; } }
    }
    const inicio = entrada();
    return Object.fromEntries([...new Set(tarjetas.map((t) => t.bloque))].map((b) => [b, E[b] ? { nivel: E[b].nivel, bien: E[b].bien, tocada: true } : { nivel: inicio, bien: 0, tocada: false }]));
  }

  /* Tipos de error en los que hay que insistir hoy, del peor al menos malo. Cuenta cuánto pesan sus fallos recientes, cuánto falta para
     compensarlos con aciertos seguros y con qué frecuencia se cae en esa trampa cuando aparece. */
  function debilidades(tarjetas, intentos, hoy) {
    const pone = new Map(tarjetas.map((t) => [t.id, trampas(t)])), veces = {};
    const reciente = (a) => dias(a.dia, hoy) <= RECIENTE;
    primeros(intentos).filter(reciente).forEach((a) => { for (const k of pone.get(a.id) || []) veces[k] = (veces[k] || 0) + 1; });
    return errores(tarjetas, intentos).filter((e) => ERRORES[e.tipo] && dias(e.ultimo, hoy) <= RECIENTE && e.bien < CIERRA)
      .map((e) => ({ ...e, fallos: e.fallos.filter(reciente) })).map((e) => ({ tipo: e.tipo, abierto: !!e.abierto, valor: peso(e.fallos) * (1 - e.bien / CIERRA) * Math.min(1, e.fallos.length / Math.max(1, veces[e.tipo] || 0)) * (e.abierto ? 2 : 1) }))
      .sort((a, b) => b.valor - a.valor);
  }

  /* Tarjetas atascadas: falladas a la primera en RESISTE días distintos. Con dos subidas se da por superada y la cuenta empieza de nuevo. */
  function atascadas(tarjetas, intentos) {
    const m = porTarjeta(primeros(intentos));
    const cuenta = (id) => { const l = m.get(id) || []; let n = 0, subidas = 0; l.forEach((a, i) => { subidas = estado(l.slice(0, i + 1)).subidas; if (!a.ok) n++; else if (subidas >= 2) n = 0; }); return { id, dias: n, subidas }; };
    return tarjetas.map((t) => cuenta(t.id)).filter((x) => x.dias >= RESISTE).sort((a, b) => b.dias - a.dias);
  }

  /* Una sesión: primero lo vencido (lo fallado, delante) y después tarjetas nuevas, solo si ya se ha acertado su base. Las nuevas se alternan:
     una por los errores que se repiten y otra para avanzar en el escalón de cada parte. Con `fijas` (ids), la sesión es exactamente
     esa lista. `todas`: el manual entero, cuando `tarjetas` es solo una parte (el escalón y los errores salen de todo). */
  function creaSesion({ tarjetas, todas = tarjetas, intentos = [], hoy, tamano = 12, fijas }) {
    const porId = new Map(tarjetas.map((t) => [t.id, t])), de = porTarjeta(intentos), sit = situacion(tarjetas, intentos);
    const vencidas = fijas ? fijas.filter((id) => porId.has(id)) : tarjetas.filter((t) => sit[t.id].vista && sit[t.id].vence <= hoy).sort((a, b) => !!sit[a.id].subidas - !!sit[b.id].subidas || (sit[a.id].vence < sit[b.id].vence ? -1 : sit[a.id].vence > sit[b.id].vence ? 1 : 0)).map((t) => t.id);
    const nuevas = new Set(fijas ? [] : tarjetas.filter((t) => !sit[t.id].vista).map((t) => t.id));
    const acertadas = new Set(intentos.filter((a) => a.ok).map((a) => a.id));
    const hechas = [], pendientes = [], refuerzo = [];   // pendientes: [{ id, desde }] falladas y sin acertar todavía
    const todos = [...intentos], total = {}; tarjetas.forEach((t) => { total[t.bloque] = (total[t.bloque] || 0) + 1; });
    let actual = null, porque = null, turno = 0, dirigidas = 0, previas = [];
    const abre = (id, v = new Set()) => { for (const t of tarjetas) if ((t.requiere || []).includes(id) && !v.has(t.id)) { v.add(t.id); abre(t.id, v); } return v; };
    const abren = new Map(tarjetas.map((t) => [t.id, [...abre(t.id)].map((id) => porId.get(id))]));
    const abierta = (id) => (porId.get(id).requiere || []).every((r) => !porId.has(r) || acertadas.has(r));
    const distintas = () => new Set(hechas).size;
    const cupo = () => distintas() < tamano;

    /* Lo cerca que está del escalón de su parte: 0, en él, o es la base que lleva a él y esa parte no tiene otra
       de su escalón que se pueda contestar ya (`hay`); 1, más fácil; 2 o más, por encima. */
    const lejos = (t, E, hay) => { const n = E[t.bloque].nivel; return t.nivel === n || (t.nivel < n && !hay.has(t.bloque) && abren.get(t.id).some((x) => x.bloque === t.bloque && x.nivel === n)) ? 0 : t.nivel < n ? 1 : 1 + t.nivel - n; };
    function nueva() {
      const libres = tarjetas.filter((t) => nuevas.has(t.id) && abierta(t.id)); if (!libres.length) return null;
      const E = escalones(todas, todos), por = new Map(todas.map((t) => [t.id, t])), hay = new Set(libres.filter((t) => t.nivel === E[t.bloque].nivel).map((t) => t.bloque)), quedan = {}, hechasEn = {}, malEn = {}, cerca = new Set();
      nuevas.forEach((id) => { const b = porId.get(id).bloque; quedan[b] = (quedan[b] || 0) + 1; });
      primeros(todos).forEach((a) => {
        const t = por.get(a.id); if (!t || dias(a.dia, hoy) > RECIENTE) return;
        hechasEn[t.bloque] = (hechasEn[t.bloque] || 0) + 1;
        if (!a.ok) { malEn[t.bloque] = (malEn[t.bloque] || 0) + 1; if (a.motivo !== LEIDO) (t.refs || []).forEach((r) => cerca.add(r)); }
      });
      /* Dentro del mismo escalón: las partes flojas y las menos vistas, los apartados donde se ha fallado y las que abren más tarjetas. */
      const puntos = (t) => 2 * ((malEn[t.bloque] || 0) + 1) / ((hechasEn[t.bloque] || 0) + 2) + quedan[t.bloque] / total[t.bloque] + ((t.refs || []).some((r) => cerca.has(r)) ? 1 : 0) + Math.min(5, abren.get(t.id).length) / 10
        - (t.bloque === previas[0] ? 3 : t.bloque === previas[1] ? 1.5 : 0);
      const mejor = (l) => l.map((t, k) => [lejos(t, E, hay), -puntos(t), k, t]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])[0][3];
      if (turno++ % 2 === 0) {
        const D = debilidades(todas, todos, hoy).slice(0, 3);
        for (let k = 0; k < D.length; k++) {
          const d = D[(dirigidas + k) % D.length], l = libres.filter((t) => trampas(t).has(d.tipo) && lejos(t, E, hay) <= 1);
          if (l.length) { dirigidas++; porque = { por: 'error', tipo: d.tipo }; return mejor(l).id; }
        }
      }
      return mejor(libres).id;
    }
    const porMedio = (p) => new Set(hechas.slice(p.desde).filter((id) => id !== p.id)).size;
    function siguiente() {
      let id = null; porque = null;
      const lista = pendientes.findIndex((p) => porMedio(p) >= HUECO);
      if (lista >= 0) id = pendientes.splice(lista, 1)[0].id;
      else if (refuerzo.length && refuerzo[0] !== actual) { id = refuerzo.shift(); porque = { por: 'base' }; }
      else if (cupo() && vencidas.length) id = vencidas.shift();
      else if (cupo()) { id = nueva(); if (id) nuevas.delete(id); }
      // Al final puede no quedar nada que poner por medio: se repite lo fallado, empezando por lo más antiguo.
      if (!id && pendientes.length) id = pendientes.splice(Math.max(0, pendientes.findIndex((p) => p.id !== actual)), 1)[0].id;
      actual = id; if (id) previas = [porId.get(id).bloque, previas[0]];
      return id ? porId.get(id) : null;
    }
    function responde({ ok, seguro, err, variante = 0 }) {
      const a = { id: actual, dia: hoy, ok, seguro, err, variante };
      if (!de.has(actual)) de.set(actual, []);
      de.get(actual).push(a); todos.push(a); hechas.push(actual); if (ok) acertadas.add(actual);
      if (!ok) {
        pendientes.push({ id: actual, desde: hechas.length });
        if (estado(de.get(actual)).fallosSeguidos === 2) {
          for (const r of porId.get(actual).requiere || []) if (porId.has(r) && !refuerzo.includes(r) && !pendientes.some((p) => p.id === r)) refuerzo.push(r);
        }
      }
      return a;
    }
    return {
      siguiente, responde, porque: () => porque,   // por qué ha salido la tarjeta actual: { por: 'error', tipo } | { por: 'base' } | null
      progreso: () => { const curso = distintas() + (actual && !hechas.includes(actual) ? 1 : 0); return { distintas: distintas(), tamano: Math.min(tamano, curso + vencidas.length + nuevas.size), porRepetir: pendientes.length }; },
    };
  }

  /* Reparte las opciones en otro orden cada vez. rnd: función 0-1 (Math.random en la interfaz, fija en las pruebas). */
  function baraja(x, rnd = Math.random) {
    const a = [...x];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* El primer intento de cada tarjeta en cada día: el único que dice si se sabía. */
  function primeros(intentos) {
    const visto = new Set();
    return intentos.filter((a) => { const k = a.id + a.dia; if (visto.has(k)) return false; visto.add(k); return true; });
  }
  function resumen(intentos) {
    const p = primeros(intentos), cuenta = (l, f) => l.filter(f).length, seg = p.filter((a) => a.seguro), err = {};
    for (const a of intentos) for (const k of a.err || []) err[k] = (err[k] || 0) + 1;
    return {
      respondidas: p.length, bien: cuenta(p, (a) => a.ok), seguras: seg.length, segurasBien: cuenta(seg, (a) => a.ok),
      dudosas: p.length - seg.length, dudosasBien: cuenta(p, (a) => a.ok && !a.seguro), errores: Object.entries(err).sort((a, b) => b[1] - a[1]),
    };
  }

  /* Tipos de error que pone a prueba una tarjeta: los de sus opciones falsas; las de varias respuestas, también dejarse una. */
  function trampas(t) {
    const s = new Set([t, ...(t.caras || [])].flatMap((c) => c.ops || []).filter((o) => !o.ok && o.err).map((o) => o.err));
    if (t.tipo === 'm') s.add('incompleta');
    return s;
  }

  /* Errores que se repiten. Se abre uno con ABRE tarjetas distintas falladas por lo mismo en VENTANA días. Se cierra con CIERRA
     tarjetas de esa trampa acertadas con seguridad desde el último fallo y, pasados ESPERA días de ese fallo, otra más.
     Un fallo del mismo tipo vuelve a empezar la cuenta. */
  const peso = (fallos) => fallos.reduce((s, f) => s + (f.seguro ? 2 : 1) * (f.motivo === LEIDO ? 0.5 : 1), 0);   // fallar estando seguro pesa el doble; leer mal, la mitad
  function errores(tarjetas, intentos) {
    const pone = new Map(tarjetas.map((t) => [t.id, trampas(t)])), E = {}, limpio = new Set(primeros(intentos));
    for (const a of intentos) {
      if (!a.ok) {
        for (const k of new Set([...(a.err || []), ...(a.motivo === CONFUNDIDO ? ['vecino'] : [])])) {
          const e = (E[k] ||= { tipo: k, abierto: null, fallos: [], bien: new Set(), ultimo: null });
          e.fallos.push(a); e.ultimo = a.dia; e.bien = new Set();
          if (!e.abierto && new Set(e.fallos.filter((f) => dias(f.dia, a.dia) < VENTANA).map((f) => f.id)).size >= ABRE) e.abierto = a.dia;
        }
      } else if (a.seguro && limpio.has(a)) {
        for (const k of pone.get(a.id) || []) {
          const e = E[k]; if (!e) continue;
          if (e.abierto && e.bien.size >= CIERRA && dias(e.ultimo, a.dia) >= ESPERA) { e.abierto = null; e.fallos = []; e.bien = new Set(); } else e.bien.add(a.id);
        }
      }
    }
    return Object.values(E).filter((e) => e.fallos.length).map((e) => ({
      tipo: e.tipo, abierto: e.abierto, ultimo: e.ultimo, veces: e.fallos.length, seguros: e.fallos.filter((f) => f.seguro).length,
      tarjetas: [...new Set(e.fallos.map((f) => f.id).reverse())], bien: Math.min(CIERRA, e.bien.size), faltan: Math.max(0, CIERRA - e.bien.size),
      comprueba: e.abierto && e.bien.size >= CIERRA ? suma(e.ultimo, ESPERA) : null, peso: peso(e.fallos), fallos: e.fallos,
    })).sort((a, b) => !!b.abierto - !!a.abierto || b.peso - a.peso);
  }

  /* Tarjetas para reforzar un error: las que ponen esa trampa, se pueden contestar ya y no han salido hoy. Antes las de otros
     capítulos que los fallados, y las ya vistas antes que las nuevas. */
  function refuerzo(tarjetas, intentos, hoy, tipo, cuantas = CIERRA) {
    const porId = new Map(tarjetas.map((t) => [t.id, t])), sit = situacion(tarjetas, intentos), e = errores(tarjetas, intentos).find((x) => x.tipo === tipo);
    const deHoy = new Set(intentos.filter((a) => a.dia === hoy).map((a) => a.id)), malos = new Set((e ? e.tarjetas : []).map((id) => porId.get(id)?.bloque));
    const n = (t) => (malos.has(t.bloque) ? 2 : 0) + (sit[t.id].vista ? 0 : 1);
    return tarjetas.filter((t) => trampas(t).has(tipo) && !deHoy.has(t.id) && (t.requiere || []).every((r) => !porId.has(r) || sit[r].acertada))
      .map((t, i) => [t, n(t), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).slice(0, cuantas).map(([t]) => t.id);
  }

  /* ── Exámenes ──
     Prueba de nivel: 20 preguntas; de la segunda en adelante, 16 de su nivel y 4 básicas (nivel 1). Tribunal: 40, diez de cada nivel,
     con 90 segundos por pregunta. Se aprueba con el 85 % y sin fallar, estando seguro, ninguna básica. */
  const NOTA = 0.85, REPETIR = 3;   // días de espera tras suspender
  const EXAMENES = {
    n1: { reparto: [[1, 20]] }, n2: { reparto: [[2, 16], [1, 4]] }, n3: { reparto: [[3, 16], [1, 4]] }, n4: { reparto: [[4, 16], [1, 4]] },
    tribunal: { reparto: [[1, 10], [2, 10], [3, 10], [4, 10]], segundos: 90 },
  };
  /* Preguntas de un examen: [{ id, variante, orden }]; orden = cómo salen sus opciones. Se reparten entre las partes del manual y
     se dejan para el final las tarjetas ya contestadas hoy, que estarían demasiado recientes. */
  function creaExamen({ tarjetas, intentos = [], hoy, tipo, rnd = Math.random }) {
    const deHoy = new Set(intentos.filter((a) => a.dia === hoy).map((a) => a.id)), veces = {}, elegidas = [];
    intentos.forEach((a) => { veces[a.id] = (veces[a.id] || 0) + 1; });
    for (const [nivel, n] of EXAMENES[tipo].reparto) {
      const suyas = baraja(tarjetas.filter((t) => t.nivel === nivel), rnd), van = [];
      for (const lote of [suyas.filter((t) => !deHoy.has(t.id)), suyas.filter((t) => deHoy.has(t.id))]) {
        const partes = new Map(); lote.forEach((t) => { if (!partes.has(t.bloque)) partes.set(t.bloque, []); partes.get(t.bloque).push(t); });
        for (let quedan = lote.length; quedan && van.length < n;) for (const l of partes.values()) if (l.length && van.length < n) { van.push(l.pop()); quedan--; }
      }
      elegidas.push(...van);
    }
    return baraja(elegidas, rnd).map((t) => { const variante = t.caras?.length ? (veces[t.id] || 0) % t.caras.length : 0, ops = t.caras?.length ? t.caras[variante].ops : t.ops; return { id: t.id, variante, orden: baraja(ops.map((_, i) => i), rnd) }; });
  }
  const minimo = (total) => Math.ceil(total * NOTA - 1e-9);
  /* respuestas: [{ id, ok, seguro }]. basicas = las de nivel 1 falladas estando seguro: una sola suspende. */
  function notaExamen(tarjetas, respuestas) {
    const nivel = new Map(tarjetas.map((t) => [t.id, t.nivel])), bien = respuestas.filter((r) => r.ok).length, total = respuestas.length;
    const basicas = respuestas.filter((r) => !r.ok && r.seguro && nivel.get(r.id) === 1).map((r) => r.id);
    return { bien, total, minimo: minimo(total), basicas, aprobado: total > 0 && bien >= minimo(total) && !basicas.length };
  }
  /* Qué examen se puede hacer hoy. Cada nivel se abre al aprobar el anterior, y el Tribunal, al aprobar los cuatro.
     estado: 'aprobado' | 'abierto' | 'espera' (hasta `desde`) | 'cerrado'. ultimo = el aprobado o, si no, el más reciente. */
  function situacionExamenes(examenes, hoy) {
    let abierto = true;
    return Object.keys(EXAMENES).map((tipo) => {
      const l = examenes.filter((e) => e.tipo === tipo), ok = l.find((e) => e.aprobado), ultimo = ok || l[l.length - 1] || null, desde = ultimo && !ok ? suma(ultimo.dia, REPETIR) : null;
      const estado = ok ? 'aprobado' : !abierto ? 'cerrado' : desde && desde > hoy ? 'espera' : 'abierto';
      if (!ok) abierto = false;
      return { tipo, estado, desde, ultimo };
    });
  }

  const API = { EXAMENES, NOTA, REPETIR, creaExamen, minimo, notaExamen, situacionExamenes, ESCALERA, HUECO, ERRORES, CIERRA, suma, dias, corrige, estado, situacion, creaSesion, baraja, primeros, resumen, trampas, errores, refuerzo, escalones, debilidades, atascadas, SUBE, RESISTE };
  if (typeof module === 'object' && module.exports) module.exports = API; else raiz.MERepasoCalc = API;
}(typeof window === 'undefined' ? globalThis : window));
