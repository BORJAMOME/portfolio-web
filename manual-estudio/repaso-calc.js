/* ═══════════════════════════════════════════════
   manual-estudio/repaso-calc.js: lógica del Repaso del Manual (#/estudio/repaso), sin interfaz ni contenido
   ─────────────────────────────────────────────────
   Un intento: { id: tarjeta, dia: 'AAAA-MM-DD', ok, seguro, err: [tipos], variante, motivo? }. La situación de cada tarjeta y los
   errores abiertos se CALCULAN con la lista de intentos, en orden; no se guardan aparte.
   Una tarjeta: { id, nivel 1-4, bloque, tipo 'u' | 'm', requiere: [ids], ops: [{ t, ok, por, err }], caras: [variantes] }.
   Pruebas: node --test tools/manual-estudio/repaso.test.mjs
   ═══════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  const ESCALERA = [3, 7, 16, 35, 90];   // días tras cada acierto seguro; tras fallar o dudar, 1 día
  const HUECO = 3;                       // tarjetas distintas por medio antes de repetir un fallo
  const ABRE = 3, VENTANA = 14, CIERRA = 5, ESPERA = 7;   // un error se abre con 3 tarjetas falladas en 14 días y se cierra con 5 aciertos y otro a los 7 días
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

  /* Una sesión: primero lo vencido; después, tarjetas nuevas alternando niveles, y solo si ya se ha acertado su base.
     Dentro de cada nivel salen antes las que abren más tarjetas. Con `fijas` (ids), la sesión es exactamente esa lista. */
  function creaSesion({ tarjetas, intentos = [], hoy, tamano = 12, fijas }) {
    const porId = new Map(tarjetas.map((t) => [t.id, t])), de = porTarjeta(intentos), sit = situacion(tarjetas, intentos);
    const vencidas = fijas ? fijas.filter((id) => porId.has(id)) : tarjetas.filter((t) => sit[t.id].vista && sit[t.id].vence <= hoy).sort((a, b) => (sit[a.id].vence < sit[b.id].vence ? -1 : sit[a.id].vence > sit[b.id].vence ? 1 : 0)).map((t) => t.id);
    const nuevas = new Set(fijas ? [] : tarjetas.filter((t) => !sit[t.id].vista).map((t) => t.id));
    const acertadas = new Set(intentos.filter((a) => a.ok).map((a) => a.id));
    const hechas = [], pendientes = [], refuerzo = [];   // pendientes: [{ id, desde }] falladas y sin acertar todavía
    let nivel = 0, actual = null;
    const abre = (id, v = new Set()) => { for (const t of tarjetas) if ((t.requiere || []).includes(id) && !v.has(t.id)) { v.add(t.id); abre(t.id, v); } return v; };
    const peso = new Map(tarjetas.map((t) => [t.id, abre(t.id).size]));
    const abierta = (id) => (porId.get(id).requiere || []).every((r) => !porId.has(r) || acertadas.has(r));
    const distintas = () => new Set(hechas).size;
    const cupo = () => distintas() < tamano;

    function nueva() {
      const previo = actual && porId.get(actual).bloque, libres = tarjetas.filter((t) => nuevas.has(t.id) && abierta(t.id));
      for (let i = 1; i <= 4; i++) {
        const nv = (nivel + i - 1) % 4 + 1, c = libres.filter((t) => t.nivel === nv);
        if (c.length) { nivel = nv; return c.sort((a, b) => peso.get(b.id) - peso.get(a.id) || (a.bloque === previo) - (b.bloque === previo))[0].id; }
      }
      return null;
    }
    const porMedio = (p) => new Set(hechas.slice(p.desde).filter((id) => id !== p.id)).size;
    function siguiente() {
      let id = null;
      const lista = pendientes.findIndex((p) => porMedio(p) >= HUECO);
      if (lista >= 0) id = pendientes.splice(lista, 1)[0].id;
      else if (refuerzo.length && refuerzo[0] !== actual) id = refuerzo.shift();
      else if (cupo() && vencidas.length) id = vencidas.shift();
      else if (cupo()) { id = nueva(); if (id) nuevas.delete(id); }
      // Al final puede no quedar nada que poner por medio: se repite lo fallado, empezando por lo más antiguo.
      if (!id && pendientes.length) id = pendientes.splice(Math.max(0, pendientes.findIndex((p) => p.id !== actual)), 1)[0].id;
      actual = id;
      return id ? porId.get(id) : null;
    }
    function responde({ ok, seguro, err, variante = 0 }) {
      const a = { id: actual, dia: hoy, ok, seguro, err, variante };
      if (!de.has(actual)) de.set(actual, []);
      de.get(actual).push(a); hechas.push(actual); if (ok) acertadas.add(actual);
      if (!ok) {
        pendientes.push({ id: actual, desde: hechas.length });
        if (estado(de.get(actual)).fallosSeguidos === 2) {
          for (const r of porId.get(actual).requiere || []) if (porId.has(r) && !refuerzo.includes(r) && !pendientes.some((p) => p.id === r)) refuerzo.push(r);
        }
      }
      return a;
    }
    return {
      siguiente, responde,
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
  function errores(tarjetas, intentos) {
    const pone = new Map(tarjetas.map((t) => [t.id, trampas(t)])), E = {}, limpio = new Set(primeros(intentos));
    for (const a of intentos) {
      if (!a.ok) {
        for (const k of new Set(a.err || [])) {
          const e = (E[k] ||= { tipo: k, abierto: null, fallos: [], bien: new Set(), ultimo: null });
          e.fallos.push(a); e.ultimo = a.dia; e.bien = new Set();
          if (!e.abierto && new Set(e.fallos.filter((f) => dias(f.dia, a.dia) < VENTANA).map((f) => f.id)).size >= ABRE) e.abierto = a.dia;
        }
      } else if (a.seguro && limpio.has(a)) {
        for (const k of pone.get(a.id) || []) {
          const e = E[k]; if (!e || !e.abierto) continue;
          if (e.bien.size >= CIERRA && dias(e.ultimo, a.dia) >= ESPERA) { e.abierto = null; e.fallos = []; e.bien = new Set(); } else e.bien.add(a.id);
        }
      }
    }
    const peso = (e) => e.fallos.reduce((s, f) => s + (f.seguro ? 2 : 1), 0);   // fallar estando seguro pesa el doble
    return Object.values(E).filter((e) => e.fallos.length).map((e) => ({
      tipo: e.tipo, abierto: e.abierto, ultimo: e.ultimo, veces: e.fallos.length, seguros: e.fallos.filter((f) => f.seguro).length,
      tarjetas: [...new Set(e.fallos.map((f) => f.id).reverse())], bien: Math.min(CIERRA, e.bien.size), faltan: Math.max(0, CIERRA - e.bien.size),
      comprueba: e.abierto && e.bien.size >= CIERRA ? suma(e.ultimo, ESPERA) : null, peso: peso(e),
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

  const API = { EXAMENES, NOTA, REPETIR, creaExamen, minimo, notaExamen, situacionExamenes, ESCALERA, HUECO, ERRORES, CIERRA, suma, dias, corrige, estado, situacion, creaSesion, baraja, primeros, resumen, trampas, errores, refuerzo };
  if (typeof module === 'object' && module.exports) module.exports = API; else raiz.MERepasoCalc = API;
}(typeof window === 'undefined' ? globalThis : window));
