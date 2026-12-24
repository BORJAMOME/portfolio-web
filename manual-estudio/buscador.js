/* ═══════════════════════════════════════════════
   manual-estudio/buscador.js: motor de búsqueda del manual de estudio (glosario y Ctrl K)
   ─────────────────────────────────────────────────
   Lógica pura, sin DOM. Navegador: window.MEBuscador; Node (pruebas): module.exports.

   crear(docs) → { buscar(consulta) }. Cada documento: { id, k: nombre, sig: [siglas], al: [alias], q: [frases], txt: texto, r: desempate }.
   buscar() → { modo, res: [{ i: posición en docs, id, nombre, sin, p: puntos }] }, de más a menos relevante.
     nombre: la consulta está en el nombre, la sigla o un alias; si no, el documento solo la menciona en su texto.
     sin:    se encuentra gracias a una de sus frases en lenguaje llano (q), que cuentan enteras y no por palabras sueltas.
     modo:   'todo'     están todas las palabras (en cualquier orden)
             'parecido' no había nada: se admiten erratas y nombres que empiezan por una o dos letras
             'parcial'  tampoco: la mayor parte de las palabras

   Reglas: nombre > sigla > alias > texto. Se compara por palabras, sin tildes, puntos, guiones ni plurales, y por el
   principio de la palabra desde 3 letras (en el texto, desde 4): «CER» no coincide con «acero».
   ═══════════════════════════════════════════════ */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.MEBuscador = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var PESO = { k: 10, sig: 9, al: 7, q: 6 };
  var VACIAS = {}; 'a al con de del el en la las lo los o para por que se sin un una unos unas y como cuanto cuanta quien'.split(' ').forEach(function (w) { VACIAS[w] = 1; });

  function norm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function singular(w) {
    if (w.length > 4 && /ces$/.test(w)) return w.slice(0, -3) + 'z';
    if (w.length > 4 && /[^aeiou]es$/.test(w)) return w.slice(0, -2);
    return w.length > 3 && /s$/.test(w) ? w.slice(0, -1) : w;
  }
  // «O.S.P.» → «osp»; el resto de signos separa palabras
  function palabras(s) { return norm(s).replace(/\b(?:[a-z]\.){2,}[a-z]?/g, function (m) { return m.replace(/\./g, ''); }).split(/[^a-z0-9]+/).filter(Boolean); }
  function claves(s) { return palabras(s).filter(function (w) { return !VACIAS[w]; }).map(singular); }
  function clavesConsulta(s) { var c = claves(s); return c.length ? c : palabras(s).map(singular); }
  function junto(s) { return clavesConsulta(s).join(''); }                 // «v·km» y «vkm» son lo mismo

  // Distancia de edición con intercambio de letras vecinas; devuelve max + 1 si se pasa
  function distancia(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var p2 = [], p = [], c, i, j;
    for (j = 0; j <= b.length; j++) p[j] = j;
    for (i = 1; i <= a.length; i++) {
      c = [i];
      for (j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      }
      p2 = p; p = c;
    }
    return p[b.length];
  }

  function crear(docs) {
    var nom = new Map(), txt = new Map(), enteros = [], frases = [];                     // palabra → Map(documento → peso) | [documentos]
    docs.forEach(function (d, i) {
      var ent = new Map();
      function campo(s, peso, siglas) {
        (siglas ? palabras(s).map(singular) : claves(s)).forEach(function (w) { var m = nom.get(w); if (!m) nom.set(w, m = new Map()); if ((m.get(i) || 0) < peso) m.set(i, peso); });
        var c = junto(s); if (c && (ent.get(c) || 0) < peso) ent.set(c, peso);
      }
      campo(d.k, PESO.k);
      if (/\(/.test(d.k)) { var corto = junto(String(d.k).replace(/\s*\([^)]*\)/g, '')); if (corto) ent.set(corto, PESO.k); }   // el nombre sin la aclaración entre paréntesis
      (d.sig || []).forEach(function (s) { campo(s, PESO.sig, true); });
      (d.al || []).forEach(function (s) { campo(s, PESO.al); });
      enteros.push(Array.from(ent));
      frases.push((d.q || []).map(claves));
      new Set(claves(d.txt || '')).forEach(function (w) { var l = txt.get(w); if (l) l.push(i); else txt.set(w, [i]); });
    });
    var vNom = Array.from(nom.keys()).sort(), vTxt = Array.from(txt.keys()).sort();
    function empiezan(voc, q, fn) {
      var a = 0, b = voc.length; while (a < b) { var m = (a + b) >> 1; if (voc[m] < q) a = m + 1; else b = m; }
      for (; a < voc.length && voc[a].slice(0, q.length) === q; a++) if (voc[a] !== q) fn(voc[a]);
    }

    /* puntos de una palabra de la consulta en cada documento: Map(documento → [puntos, está en el nombre]) */
    function puntuar(q, laxo) {
      var out = new Map(), n = q.length;
      function suma(i, p, nombre) { var x = out.get(i); if (!x) out.set(i, [p, nombre]); else { if (p > x[0]) x[0] = p; if (nombre) x[1] = true; } }
      function enNombre(w, f) { nom.get(w).forEach(function (peso, i) { suma(i, peso * f, true); }); }
      function enTexto(w, f) { txt.get(w).forEach(function (i) { suma(i, f, false); }); }
      if (nom.has(q)) enNombre(q, 1);
      if (txt.has(q)) enTexto(q, 1);
      if (n >= 3 || laxo) empiezan(vNom, q, function (w) { enNombre(w, n >= 4 ? 0.7 : 0.5); });
      if (n >= 4) empiezan(vTxt, q, function (w) { enTexto(w, 0.7); });
      if (laxo && n >= 4) { var max = n >= 9 ? 2 : 1; vNom.forEach(function (w) { if (distancia(q, w, max) <= max) enNombre(w, 0.45); }); }
      return out;
    }
    /* puntos por una frase en lenguaje llano: está entera en la consulta (y es la mayor parte de ella) o la consulta la empieza */
    function porFrase(i, qs, qc) {
      return frases[i].reduce(function (p, f) {
        var toda = f.length && f.length >= 0.6 * qs.length && f.every(function (w) { return qs.indexOf(w) > -1; });
        return Math.max(p, toda ? 10 * PESO.q : qc.length >= 4 && f.join('').slice(0, qc.length) === qc ? 2 * PESO.q : 0);
      }, 0);
    }
    function recorrer(qs, qc, laxo) {
      var mapas = qs.map(function (q) { return puntuar(q, laxo); }), out = [];
      docs.forEach(function (d, i) {
        var p = 0, hay = 0, nombres = 0, extra = 0;
        mapas.forEach(function (m) { var x = m.get(i); if (x) { hay++; p += x[0]; if (x[1]) nombres++; } });
        enteros[i].forEach(function (e) {
          if (e[0] === qc) extra = Math.max(extra, 10 * e[1]);              // es exactamente lo que se busca
          else if (qc.length >= 3 && e[0].slice(0, qc.length) === qc) extra = Math.max(extra, 2 * e[1]);
        });
        var f = porFrase(i, qs, qc), sin = f > 0 && nombres < qs.length && !extra;
        extra = Math.max(extra, f);
        if (!hay && !extra) return;
        out.push({ i: i, id: d.id, nombre: nombres === qs.length || extra > 0, sin: sin, cubre: f || extra >= 60 ? 1 : hay / qs.length, p: p / qs.length + extra });
      });
      return out;
    }
    function orden(a, b) {
      return b.cubre - a.cubre || b.nombre - a.nombre || b.p - a.p || (docs[a.i].r || 0) - (docs[b.i].r || 0) ||
        String(docs[a.i].k).length - String(docs[b.i].k).length || a.i - b.i;
    }
    function completas(l) { return l.filter(function (x) { return x.cubre === 1; }); }

    function buscar(consulta) {
      var qs = clavesConsulta(consulta), qc = qs.join('');
      if (!qs.length) return { modo: 'todo', res: [] };
      var modo = 'todo', res = completas(recorrer(qs, qc, false));
      if (!res.length) {
        var l = recorrer(qs, qc, true);
        modo = 'parecido'; res = completas(l);
        if (!res.length) { modo = 'parcial'; res = l.filter(function (x) { return x.cubre >= 0.6 && x.p >= 3; }); }
      }
      return { modo: modo, res: res.sort(orden) };
    }
    return { buscar: buscar };
  }

  /* Documentos del glosario: una entrada por ficha (en su orden) y, detrás, las siglas que no tienen ficha (con `sigla`).
     Siglas de una ficha: las de la tabla que apuntan a ella, la que lleva entre paréntesis y sus alias cortos en mayúsculas. */
  function glosario(fichas, siglas) {
    var ids = {}, de = {}, limpio = function (h) { return String(h == null ? '' : h).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'); };
    fichas.forEach(function (g) { ids[g.id] = 1; });
    siglas.forEach(function (r) { if (r.g && ids[r.g]) (de[r.g] = de[r.g] || []).push(r); });
    return fichas.map(function (g) {
      var s = de[g.id] || [], par = String(g.k).match(/\(([^)]{2,8})\)/), al = g.al || [];
      return { id: g.id, k: g.k, al: al, q: g.q || [], txt: [g.d, g.x, g.c, g.e].map(limpio).concat(s.map(function (r) { return r.d; })).join(' '),
        sig: s.map(function (r) { return String(r.s).replace(/\s*\(.*\)/, ''); }).concat(par ? [par[1]] : [], al.filter(function (a) { return a.length <= 6 && /[A-Z].*[A-Z]/.test(a); })) };
    }).concat(siglas.filter(function (r) { return !r.g || !ids[r.g]; }).map(function (r) { return { id: 'sigla:' + r.s, k: r.s, sig: [r.s], al: [r.d], txt: limpio(r.x), sigla: r }; }));
  }
  return { crear: crear, glosario: glosario, norm: norm, palabras: palabras };
});
