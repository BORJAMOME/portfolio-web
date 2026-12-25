/* ═══════════════════════════════════════════════
   manual-estudio/repaso-datos.js: tarjetas, respuestas y exámenes del Repaso en Supabase (supabase/manual-estudio-repaso.sql y manual-estudio-examenes.sql)
   ─────────────────────────────────────────────────
   MERepasoDatos.crear({ api, almacen, alEstado }) → { carga, refresca, guarda, motivo, examenes, guardaExamen, curso, envia, estado }
   · Cada respuesta se apunta primero en este navegador (cola) y se sube enseguida; si falla, se queda en la cola y se reintenta.
     El id lo pone el navegador: subirla dos veces no la duplica.
   · refresca() pide solo lo que ha llegado a la base desde la última vez: así entra lo contestado en otro dispositivo.
   · Un examen se sube entero al terminarlo; mientras tanto vive en este navegador (curso). examenes() es null si falta su tabla.
   · La cola se relee antes de escribirla: otra pestaña puede haberla cambiado.
   Pruebas: node --test tools/manual-estudio/repaso.test.mjs
   ═══════════════════════════════════════════════ */
(function (raiz) {
  'use strict';
  const LLAVE = 'bm_me_repaso_cola', LLAVE_CURSO = 'bm_me_repaso_examen', TTL = 5 * 60e3, SOLAPE = 5 * 60e3;
  const COLUMNAS = 'id,tarjeta,dia,hecho_en,ok,seguro,err,variante,motivo,created_at';
  const JSONH = { 'Content-Type': 'application/json' };

  function crear({ api, almacen, alEstado = () => {}, ahora = () => Date.now(), uuid = () => crypto.randomUUID() }) {
    let memoria = { filas: [], motivos: {}, examenes: [] }, examenes = null, aMedias = null, guardaLocal = true, contenido = null, intentos = [], visto = null, enCurso = null, fallo = false;

    /* ── cola ── */
    function lee() {
      if (!guardaLocal) return memoria;
      try { const c = JSON.parse(almacen.getItem(LLAVE)); return c && Array.isArray(c.filas) && c.motivos && typeof c.motivos === 'object' ? { ...c, examenes: Array.isArray(c.examenes) ? c.examenes : [] } : { filas: [], motivos: {}, examenes: [] }; } catch (e) { return { filas: [], motivos: {}, examenes: [] }; }
    }
    function escribe(c) { memoria = c; try { almacen.setItem(LLAVE, JSON.stringify(c)); guardaLocal = true; } catch (e) { guardaLocal = false; /* sin almacenamiento: dura lo que la página */ } }
    const pendientes = () => { const c = lee(); return c.filas.length + c.examenes.length + Object.keys(c.motivos).length; };

    /* ── lectura ── */
    /* Pide páginas hasta que llega una vacía: el tope de filas por consulta lo pone el proyecto de Supabase y no se conoce aquí. */
    async function todo(ruta) {
      const xs = [];
      for (;;) {
        let p; try { p = await api(`${ruta}&limit=1000&offset=${xs.length}`); } catch (e) { if (xs.length && e && e.status === 416) break; throw e; }
        if (!p || !p.length) break;
        xs.push(...p);
      }
      return xs;
    }
    const deFila = (f) => ({ uid: f.id, id: f.tarjeta, dia: f.dia, hecho: Date.parse(f.hecho_en), ok: f.ok, seguro: f.seguro, err: f.err || [], variante: f.variante || 0, motivo: f.motivo || undefined });
    function mezcla(filas) {
      const m = new Map(intentos.map((a) => [a.uid, a]));
      filas.forEach((f) => { const a = m.get(f.id); if (a) Object.assign(a, { motivo: a.motivo || f.motivo || undefined }); else m.set(f.id, deFila(f)); });
      const c = lee();
      c.filas.forEach((f) => { if (!m.has(f.id)) m.set(f.id, deFila(f)); });
      Object.entries(c.motivos).forEach(([id, x]) => { if (m.has(id)) m.get(id).motivo = x; });
      intentos.splice(0, intentos.length, ...[...m.values()].sort((a, b) => a.hecho - b.hecho || (a.uid < b.uid ? -1 : 1)));
    }
    async function refresca() {
      const desde = visto ? `&created_at=gte.${encodeURIComponent(new Date(visto - SOLAPE).toISOString())}` : '';
      const [filas, ex] = await Promise.all([
        todo(`/rest/v1/fc_intentos?select=${COLUMNAS}&order=created_at.asc,id.asc${desde}`),
        todo('/rest/v1/fc_examenes?select=id,tipo,dia,hecho_en,aprobado,bien,total,respuestas&order=hecho_en.asc,id.asc').catch((e) => { if (e && e.status === 404) return null; throw e; }),
      ]), cuenta = () => intentos.length + (examenes ? examenes.length : 0), antes = cuenta();
      if (ex) { const ids = new Set(ex.map((e) => e.id)); examenes = [...ex, ...lee().examenes.filter((e) => !ids.has(e.id))]; } else examenes = null;
      filas.forEach((f) => { visto = Math.max(visto || 0, Date.parse(f.created_at) || 0); });
      mezcla(filas);
      return cuenta() !== antes;
    }
    async function carga() {
      const [filas] = await Promise.all([contenido && ahora() - contenido.en < TTL ? null : todo('/rest/v1/fc_tarjetas?select=id,data&order=pos.asc,id.asc'), refresca()]);
      if (filas) contenido = { en: ahora(), config: (filas.find((f) => f.id === 'conf:base') || {}).data || {}, tarjetas: filas.filter((f) => f.id.startsWith('card:') && f.data).map((f) => f.data) };
      envia();
      return { config: contenido.config, tarjetas: contenido.tarjetas, intentos };
    }

    /* ── escritura ── */
    function guarda(a) {   // a = lo que devuelve sesion.responde(); se completa y entra en `intentos`
      const hecho = ahora(), uid = uuid();
      Object.assign(a, { uid, hecho }); intentos.push(a);
      const c = lee();
      c.filas.push({ id: uid, tarjeta: a.id, dia: a.dia, hecho_en: new Date(hecho).toISOString(), ok: a.ok, seguro: a.seguro, err: a.err || [], variante: a.variante || 0 });
      escribe(c); envia();
      return a;
    }
    function motivo(a, texto) { a.motivo = texto; const c = lee(); c.motivos[a.uid] = texto; escribe(c); envia(); }
    /* respuestas: [{ id, variante, marcadas, ok, seguro, err, dia, hecho }]. Entran todas a la vez, al terminar: antes delatarían el resultado. */
    function guardaExamen({ tipo, dia, aprobado, bien, total, respuestas }) {
      const e = { id: uuid(), tipo, dia, hecho_en: new Date(ahora()).toISOString(), aprobado, bien, total, respuestas: respuestas.map(({ id, variante, marcadas, ok, seguro }) => ({ id, variante, marcadas, ok, seguro })) }, c = lee();
      respuestas.forEach((r) => c.filas.push({ id: uuid(), tarjeta: r.id, dia: r.dia, hecho_en: new Date(r.hecho).toISOString(), ok: r.ok, seguro: r.seguro, err: r.err || [], variante: r.variante || 0 }));
      c.examenes.push(e); escribe(c); (examenes ||= []).push(e); mezcla([]); envia();
      return e;
    }
    /* El examen a medias: curso() lo lee, curso(x) lo guarda y curso(null) lo quita. */
    function curso(x) {
      if (x === undefined) { try { return JSON.parse(almacen.getItem(LLAVE_CURSO)) || null; } catch (e) { return aMedias; } }
      aMedias = x; try { almacen.setItem(LLAVE_CURSO, JSON.stringify(x)); } catch (e) { /* sin almacenamiento: dura lo que la página */ }
      return x;
    }
    async function sube() {
      for (;;) {
        const c = lee(), lote = c.filas.slice(0, 200);
        if (lote.length) {
          await api('/rest/v1/fc_intentos?on_conflict=id', { method: 'POST', headers: { ...JSONH, Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(lote) });
          const van = new Set(lote.map((f) => f.id)), d = lee(); d.filas = d.filas.filter((f) => !van.has(f.id)); escribe(d);
          continue;
        }
        if (c.examenes.length) {
          const [e] = c.examenes;
          await api('/rest/v1/fc_examenes?on_conflict=id', { method: 'POST', headers: { ...JSONH, Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify([e]) });
          const d = lee(); d.examenes = d.examenes.filter((x) => x.id !== e.id); escribe(d);
          continue;
        }
        const id = Object.keys(c.motivos)[0]; if (!id) return;
        await api(`/rest/v1/fc_intentos?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { ...JSONH, Prefer: 'return=minimal' }, body: JSON.stringify({ motivo: c.motivos[id] }) });
        const d = lee(); if (d.motivos[id] === c.motivos[id]) delete d.motivos[id]; escribe(d);
      }
    }
    function envia() {
      if (enCurso) return enCurso;
      if (!pendientes()) return Promise.resolve();
      enCurso = sube().then(() => { fallo = false; }, () => { fallo = true; }).then(() => { enCurso = null; alEstado(); });
      return enCurso;
    }
    return { carga, refresca, guarda, motivo, examenes: () => examenes, guardaExamen, curso, envia, estado: () => ({ pendientes: pendientes(), fallo, local: guardaLocal }) };
  }

  const API = { crear, LLAVE };
  if (typeof module === 'object' && module.exports) module.exports = API; else raiz.MERepasoDatos = API;
}(typeof window === 'undefined' ? globalThis : window));
