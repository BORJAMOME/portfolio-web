/* manual-estudio/notas.js: guarda en la cuenta las marcas, las notas y el progreso del Manual de estudio.
   El navegador sigue siendo la copia inmediata (bm_me_marcas y bm_me_prog, con el formato de siempre). Aquí se compara con lo
   último anotado (bm_me_sync: id → [cuándo cambió, huella]; huella 0 = quitada) y se mezcla con public.me_notas
   (supabase/manual-estudio-notas.sql) nota a nota: gana la más reciente. Sin DOM: lo prueba tools/manual-estudio/notas.test.mjs. */
(function (g) {
  'use strict';
  var P = 'bm_me_', TABLA = '/rest/v1/me_notas', PAG = 500, MAX = 90000;
  var ID = /^(marca:[A-Za-z0-9._-]{1,80}:m[a-z0-9]{1,40}|prog:[A-Za-z0-9._-]{1,80})$/;

  /* Texto que la base admite: sin caracteres nulos ni medios emojis (un fragmento puede cortarse por la mitad de uno) */
  function txt(s) { return (s == null ? '' : String(s)).replace(/\u0000/g, '').replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, function (m) { return m.length === 2 ? m : '\uFFFD'; }); }
  /* Siempre los mismos campos en el mismo orden: jsonb los devuelve en otro. null = no es válido. */
  function forma(id, d) {
    if (!ID.test(id) || !d || typeof d !== 'object') return null;
    if (id.indexOf('prog:') === 0) return d.v === 0 || d.v === 1 || d.v === 2 ? { v: d.v } : null;
    if (typeof d.q !== 'string' || !d.q) return null;
    return { id: id.split(':')[2], s: +d.s || 0, q: txt(d.q), p: txt(d.p), n: txt(d.n), hl: d.hl ? 1 : 0, b: d.b ? 1 : 0, i: d.i ? 1 : 0, u: d.u ? 1 : 0, note: txt(d.note), t: Math.max(0, Math.floor(+d.t)) || 0 };
  }
  function huella(d) { var s = JSON.stringify(d), h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return s.length + '.' + (h >>> 0).toString(36); }
  function fuente(id) { return id.indexOf('prog:') === 0 ? 'prog' : 'marcas'; }

  /* o: almacen (localStorage), api (petición con sesión), ahora, alCambiar (ha llegado algo de otro dispositivo), alEstado */
  function crear(o) {
    var ahora = o.ahora || Date.now, estado = 'pendiente', sinTabla = false, curso = null, otra = false, reloj = 0, ultima = 0;

    function pon(e) { estado = e; if (o.alEstado) o.alEstado(e); }
    function lee(k) { try { var v = JSON.parse(o.almacen.getItem(P + k)); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch (e) { return null; } }
    function escribe(k, v) { try { o.almacen.setItem(P + k, JSON.stringify(v)); return true; } catch (e) { return false; } }

    function local() {
      var L = { marcas: lee('marcas'), prog: lee('prog'), it: {} };
      Object.keys(L.marcas || {}).forEach(function (c) {
        (Array.isArray(L.marcas[c]) ? L.marcas[c] : []).forEach(function (r) { var id = 'marca:' + c + ':' + (r && r.id), d = forma(id, r); if (d) L.it[id] = d; });
      });
      Object.keys(L.prog || {}).forEach(function (c) { var d = forma('prog:' + c, { v: L.prog[c] }); if (d) L.it['prog:' + c] = d; });
      return L;
    }
    function pone(L, id, d) {   // cambia solo esa nota; lo demás del navegador se queda como está
      var c = id.split(':')[1], f = fuente(id), T = L[f] || (L[f] = {});
      if (d) L.it[id] = d; else delete L.it[id];
      if (f === 'prog') { if (d) T[c] = d.v; else delete T[c]; return; }
      var xs = (Array.isArray(T[c]) ? T[c] : []).filter(function (r) { return !r || 'marca:' + c + ':' + r.id !== id; });
      if (d) xs.push(d);
      if (xs.length) T[c] = xs; else delete T[c];
    }
    /* Primero los datos y luego lo anotado: al revés, un navegador lleno haría pasar por quitadas las notas que no cupieron */
    function guarda(L, M) { return (!L.marcas || escribe('marcas', L.marcas)) && (!L.prog || escribe('prog', L.prog)) && escribe('sync', M); }

    /* Apunta qué ha cambiado aquí desde la última vez */
    function anota() {
      var L = local(), M = lee('sync') || {}, t = ahora();
      Object.keys(L.it).forEach(function (id) {
        var h = huella(L.it[id]), m = M[id];
        // Lo que no estaba anotado lleva una hora antigua: abrir un capítulo («En estudio») no pisa el «Entendido» de la cuenta.
        if (!m) M[id] = [(fuente(id) === 'marcas' && L.it[id].t) || 1, h];
        else if (m[1] !== h) M[id] = [Math.max(t, m[0] + 1), h];
      });
      Object.keys(M).forEach(function (id) {
        if (L.it[id] || !M[id][1]) return;
        if (L[fuente(id)]) M[id] = [Math.max(t, M[id][0] + 1), 0];
        else delete M[id];   // han desaparecido todas a la vez: es el navegador, no tú; se vuelven a bajar de la cuenta
      });
      escribe('sync', M);
      return { L: L, M: M };
    }

    /* Mezcla con lo de la cuenta. Devuelve las filas por subir. */
    function mezcla(filas) {
      var a = anota(), L = a.L, M = a.M, R = {}, subir = [], cambia = false, toca = false;
      filas.forEach(function (r) {
        var d = r.data == null ? null : forma(r.id, r.data), mod = +r.mod, m = M[r.id];
        if (!ID.test(r.id) || !(mod > 0) || (r.data != null && !d)) return;
        var h = d ? huella(d) : 0, yo = L.it[r.id];
        R[r.id] = 1;
        if (m && mod === m[0] && h === m[1]) return;
        if (m && (m[0] > mod || (m[0] === mod && d && yo && yo.v > d.v))) { subir.push(r.id); return; }   // a igual hora, el progreso mayor
        toca = true; M[r.id] = [mod, h];
        if (m ? m[1] !== h : h) { pone(L, r.id, d); cambia = true; }
      });
      Object.keys(M).forEach(function (id) { if (!R[id] && M[id][1]) subir.push(id); });
      if (toca && !guarda(L, M)) throw new Error('No hay sitio en el navegador');
      if (cambia && o.alCambiar) o.alCambiar();
      return subir.map(function (id) { return { id: id, data: L.it[id] || null, mod: M[id][0] }; });
    }

    function baja(desde, filas) {
      return o.api(TABLA + '?select=id,data,mod&order=id&limit=' + PAG + '&offset=' + desde).then(function (xs) {
        filas = filas.concat(xs || []);
        return xs && xs.length === PAG ? baja(desde + PAG, filas) : filas;
      });
    }
    function sube(filas) {
      if (!filas.length) return Promise.resolve();
      return o.api(TABLA + '?on_conflict=owner,id', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(filas.slice(0, PAG))
      }).then(function () { return sube(filas.slice(PAG)); });
    }

    function sincroniza() {
      if (sinTabla) return Promise.resolve();
      if (curso) { otra = true; return curso; }
      clearTimeout(reloj); otra = false;
      var grande = false;
      curso = baja(0, []).then(function (filas) {
        return sube(mezcla(filas).filter(function (f) { var cabe = JSON.stringify(f).length <= MAX; grande = grande || !cabe; return cabe; }));
      }).then(function () { ultima = ahora(); curso = null; if (otra) return sincroniza(); pon(grande ? 'grande' : 'guardado'); }, function (e) {
        curso = null;
        if (e && (e.status === 404 || e.code === 'PGRST205' || e.code === '42P01')) { sinTabla = true; pon('local'); return; }
        pon('error');
        if (!(e && e.auth)) programa(60000);
      });
      return curso;
    }
    function programa(ms) { clearTimeout(reloj); reloj = setTimeout(sincroniza, ms); if (reloj && reloj.unref) reloj.unref(); }

    return {
      estado: function () { return estado; },
      sincroniza: sincroniza,
      /* Al entrar o volver a la pestaña: como mucho una vez por minuto, salvo que quede algo por subir */
      repasa: function () { if (!curso && (estado !== 'guardado' || ahora() - ultima > 60000)) return sincroniza(); return Promise.resolve(); },
      /* Acaba de cambiar algo en este navegador */
      cambio: function () { anota(); if (sinTabla) return; pon('pendiente'); if (curso) otra = true; else programa(2000); },
      copia: function () { var L = local(); return { tipo: 'notas-del-manual', version: 1, fecha: new Date(ahora()).toISOString(), marcas: L.marcas || {}, prog: L.prog || {} }; },
      /* Añade lo que falte; lo que ya está no se toca. Devuelve cuántas notas y capítulos ha recuperado, o null si no es una copia. */
      recupera: function (c) {
        if (!c || c.tipo !== 'notas-del-manual' || c.version !== 1 || typeof c.marcas !== 'object' || typeof c.prog !== 'object') return null;
        var a = anota(), n = { marcas: 0, prog: 0 }, t = ahora();
        function mete(id, d) { pone(a.L, id, d); a.M[id] = [Math.max(t, a.M[id] ? a.M[id][0] + 1 : 0), huella(d)]; n[fuente(id)]++; }
        Object.keys(c.marcas || {}).forEach(function (cap) {
          (Array.isArray(c.marcas[cap]) ? c.marcas[cap] : []).forEach(function (r) { var id = 'marca:' + cap + ':' + (r && r.id), d = forma(id, r); if (d && !a.L.it[id]) mete(id, d); });
        });
        Object.keys(c.prog || {}).forEach(function (cap) { var id = 'prog:' + cap, d = forma(id, { v: c.prog[cap] }); if (d && d.v > (a.L.it[id] ? a.L.it[id].v : 0)) mete(id, d); });
        if ((n.marcas || n.prog) && !guarda(a.L, a.M)) throw new Error('No hay sitio en el navegador');
        if (n.marcas || n.prog) { if (o.alCambiar) o.alCambiar(); this.cambio(); }
        return n;
      }
    };
  }

  var API = { crear: crear };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else g.MENotas = API;
})(typeof window !== 'undefined' ? window : this);
