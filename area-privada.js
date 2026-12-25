/* ═══════════════════════════════════════════════
   area-privada.js: área privada (area-privada.html)
   ─────────────────────────────────────────────────
   Drive personal con notas: carpetas, notas en Markdown y archivos.
   Habla directamente con la API de Supabase (Auth, PostgREST y Storage) con fetch:
   sin librerías ni build, como el resto del sitio.

   Seguridad
   · La clave de este archivo es la PÚBLICA (publishable/anon): puede estar aquí.
     La service_role NUNCA va en el frontend.
   · Lo que protege los datos es Row Level Security (supabase/area-privada.sql):
     sin sesión válida de un miembro, la API no devuelve nada.
   · La sesión vive en sessionStorage: se pierde al cerrar la pestaña y se cierra
     sola tras 30 minutos sin actividad. Con «Recordar este dispositivo» vive en localStorage
     durante REMEMBER_DAYS desde la entrada y no se cierra por inactividad: quien use ese
     navegador entra sin contraseña ni código. boveda/boot.js lee la sesión de los dos sitios.
   · Todo lo que viene de la base de datos se pinta como texto (textContent) o pasa
     por el renderizador de Markdown, que escapa el HTML antes de dar formato.
   ═══════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── Configuración: Supabase → Project Settings → API ── */
  var SUPABASE_URL = 'https://rvizmzjkxunkbqomsvcv.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_rozvXk1dBTGMHmd1h7j6Zw_AW2mIWJv';           // sb_publishable_… o la anon key
  var BUCKET = 'recursos';
  var MAX_FILE = 50 * 1024 * 1024;                 // límite del plan gratuito
  var PREVIEW_MAX = 15 * 1024 * 1024;              // por encima, la vista previa se carga a petición
  var IDLE_MS = 30 * 60 * 1000;
  var SESSION_KEY = 'bm_ap_session';
  var REMEMBER_KEY = 'bm_ap_recordada';            // la misma sesión, en localStorage y con remember_until
  var REMEMBER_DAYS = 7;

  var CONFIGURED = !/TU-PROYECTO|TU-CLAVE/.test(SUPABASE_URL + SUPABASE_KEY);
  var COLS = 'id,parent_id,kind,title,mime,size_bytes,updated_at';
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  var $ = function (id) { return document.getElementById(id); };
  var els = {
    lock: $('ap-lock'), app: $('ap-app'), form: $('ap-login'), email: $('ap-email'), pass: $('ap-pass'),
    toggle: $('ap-pass-toggle'), loginMsg: $('ap-login-msg'), loginBtn: $('ap-login-btn'),
    mfaForm: $('ap-mfa'), mfaCode: $('ap-mfa-code'), mfaMsg: $('ap-mfa-msg'), mfaBtn: $('ap-mfa-btn'), mfaBack: $('ap-mfa-back'),
    remember: $('ap-remember'), logout: $('ap-logout'), title: $('ap-app-title'),
    searchForm: $('ap-search-form'), search: $('ap-search'), file: $('ap-file'),
    crumbs: $('ap-crumbs'), status: $('ap-status'), uploads: $('ap-uploads'),
    view: $('ap-view'), drop: $('ap-drop'),
    dialog: $('ap-dialog'), dForm: $('ap-dialog-form'), dTitle: $('ap-dialog-title'),
    dText: $('ap-dialog-text'), dField: $('ap-dialog-field'), dInput: $('ap-dialog-input'),
    dOk: $('ap-dialog-ok'), dCancel: $('ap-dialog-cancel'),
    toolbar: $('ap-toolbar'), crumbsNav: $('ap-crumbs-nav'), tabs: document.querySelectorAll('.ap-tabs a[data-tab]'),
    appbar: $('ap-appbar'), appBack: $('ap-appbar-back'), bar: $('ap-bar'), more: $('ap-more')
  };

  /* ═══════════ FECHA Y HORA (cabecera) ═══════════
     Módulo LCD de siete segmentos: días de la semana, fecha (DD-MM), hora y segundos. Se dibuja con SVG propio
     (sin fuentes ni librerías): cada dígito son siete polígonos y la clase is-on enciende los de su cifra; los
     apagados quedan visibles y tenues, como en un LCD real. Todo lo visible es decorativo (aria-hidden): los
     lectores de pantalla leen la fecha de #ap-now-spoken, que no es una región en vivo, así que no anuncia cada cambio. */
  var lcdBox = $('ap-lcd'), nowSpoken = $('ap-now-spoken');
  var SVGNS = 'http://www.w3.org/2000/svg';
  var DAYS = ['DO', 'LU', 'MA', 'MI', 'JU', 'VI', 'SA'];     // getDay(): domingo = 0
  var DIGIT_SEGS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
  var clockSpoken = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function svgEl(tag, attrs, parent) {
    var el = document.createElementNS(SVGNS, tag);
    Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(el);
    return el;
  }
  function hex(pts) { return pts.map(function (p) { return p[0] + ',' + p[1]; }).join(' '); }
  function hSeg(x1, x2, y) { return hex([[x1, y], [x1 + 5, y - 5], [x2 - 5, y - 5], [x2, y], [x2 - 5, y + 5], [x1 + 5, y + 5]]); }
  function vSeg(x, y1, y2) { return hex([[x, y1], [x + 5, y1 + 5], [x + 5, y2 - 5], [x, y2], [x - 5, y2 - 5], [x - 5, y1 + 5]]); }
  var SEG_SHAPE = { a: hSeg(7, 53, 6), b: vSeg(54, 9, 47), c: vSeg(54, 53, 91), d: hSeg(7, 53, 94), e: vSeg(6, 53, 91), f: vSeg(6, 9, 47), g: hSeg(7, 53, 50) };
  var SLANT = 'translate(8.75 0) skewX(-5)';                // cursiva suave, como el LCD de un reloj digital
  function lcdDigit(id, small) {
    var svg = svgEl('svg', { viewBox: '0 0 68 100', class: 'ap-lcd-d' + (small ? ' ap-lcd-d--s' : ''), focusable: 'false', 'data-lcd': id });
    var g = svgEl('g', { transform: SLANT }, svg);
    Object.keys(SEG_SHAPE).forEach(function (k) { svgEl('polygon', { points: SEG_SHAPE[k], class: 'ap-lcd-s', 'data-s': k }, g); });
    return svg;
  }
  function lcdColon() {
    var svg = svgEl('svg', { viewBox: '0 0 26 100', class: 'ap-lcd-c', focusable: 'false' });
    var g = svgEl('g', { transform: SLANT, class: 'ap-lcd-blink' }, svg);
    svgEl('rect', { x: 6, y: 25, width: 13, height: 13 }, g);
    svgEl('rect', { x: 6, y: 62, width: 13, height: 13 }, g);
    return svg;
  }
  function lcdDash() {
    var svg = svgEl('svg', { viewBox: '0 0 40 100', class: 'ap-lcd-dash', focusable: 'false' });
    svgEl('polygon', { points: hSeg(5, 35, 50), class: 'ap-lcd-s is-on' }, svgEl('g', { transform: SLANT }, svg));
    return svg;
  }
  function span(cls, kids) {
    var el = document.createElement('span');
    el.className = cls;
    kids.forEach(function (k) { el.appendChild(k); });
    return el;
  }
  var lcd = null;
  function lcdBuild() {
    var d = {};
    ['d1', 'd2', 'n1', 'n2', 'h1', 'h2', 'm1', 'm2', 's1', 's2'].forEach(function (k) { d[k] = lcdDigit(k, /^[dns]/.test(k)); });
    var days = DAYS.slice(1).concat(DAYS[0]).map(function (t) {      // semana de lunes a domingo
      var el = document.createElement('span');
      el.className = 'ap-lcd-day';
      el.textContent = t;
      return el;
    });
    lcdBox.appendChild(span('ap-lcd-screen', [
      span('ap-lcd-days', days),
      span('ap-lcd-row', [
        span('ap-lcd-date', [d.d1, d.d2, lcdDash(), d.n1, d.n2]),
        span('ap-lcd-time', [d.h1, d.h2, lcdColon(), d.m1, d.m2]),
        span('ap-lcd-sec', [d.s1, d.s2])
      ])
    ]));
    lcd = { d: d, days: days };
  }
  function lcdSet(svg, n) {
    if (svg.getAttribute('data-v') === String(n)) return;
    svg.setAttribute('data-v', n);
    [].forEach.call(svg.querySelectorAll('.ap-lcd-s'), function (p) {
      p.classList.toggle('is-on', DIGIT_SEGS[n].indexOf(p.getAttribute('data-s')) > -1);
    });
  }
  function lcdPair(a, b, n) { lcdSet(a, Math.floor(n / 10)); lcdSet(b, n % 10); }
  function tick() {
    var t = new Date(), hm = pad2(t.getHours()) + ':' + pad2(t.getMinutes());
    if (!lcd) lcdBuild();
    lcdPair(lcd.d.d1, lcd.d.d2, t.getDate());
    lcdPair(lcd.d.n1, lcd.d.n2, t.getMonth() + 1);
    lcdPair(lcd.d.h1, lcd.d.h2, t.getHours());
    lcdPair(lcd.d.m1, lcd.d.m2, t.getMinutes());
    lcdPair(lcd.d.s1, lcd.d.s2, t.getSeconds());
    lcd.days.forEach(function (el) { el.classList.toggle('is-on', el.textContent === DAYS[t.getDay()]); });
    var spoken = clockSpoken.format(t) + ', ' + hm;
    if (nowSpoken.textContent !== spoken) nowSpoken.textContent = spoken;
    setTimeout(tick, 1000 - t.getMilliseconds() + 20);
  }
  if (lcdBox && nowSpoken) tick();

  /* ═══════════ SESIÓN ═══════════ */
  var session = null;
  function readSession() {
    session = readRemembered();
    if (session && session.remember_until <= Date.now()) { revoke(session); writeSession(null); }
    if (session) return;
    try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch (e) { session = null; }
    if (!session || !session.access_token || !session.refresh_token) session = null;
  }
  function readRemembered() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(REMEMBER_KEY)); } catch (e) {}
    return s && s.access_token && s.refresh_token && s.remember_until ? s : null;
  }
  function writeSession(s) {
    session = s;
    try {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(REMEMBER_KEY);
      if (s && s.remember_until) localStorage.setItem(REMEMBER_KEY, JSON.stringify(s));
      else if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    } catch (e) {}
  }
  /* Renovar o ampliar la sesión no alarga el plazo del dispositivo recordado */
  function keep(d) {
    var s = toSession(d);
    if (session && session.remember_until) s.remember_until = session.remember_until;
    if (!s.email && session) s.email = session.email;
    writeSession(s);
  }
  /* Cierra en Supabase una sesión recordada que ya ha vencido (su token de acceso suele haber caducado) */
  function revoke(s) {
    authPost('token?grant_type=refresh_token', { refresh_token: s.refresh_token })
      .then(function (d) { return authPost('logout?scope=local', {}, d.access_token); }).catch(function () {});
  }
  function toSession(d) {
    return {
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
      email: (d.user && d.user.email) || ''
    };
  }

  function parseJson(t) { try { return JSON.parse(t); } catch (e) { return null; } }
  function httpError(status, d, fallback) {
    d = d || {};
    var e = new Error(d.msg || d.message || d.error_description || d.error || fallback || ('HTTP ' + status));
    e.status = status;
    e.code = d.error_code || d.code || d.error;
    return e;
  }
  function authError() { var e = new Error('Sin sesión'); e.status = 401; e.auth = true; return e; }

  function authPost(path, body, token) {
    var headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(SUPABASE_URL + '/auth/v1/' + path, { method: 'POST', headers: headers, body: JSON.stringify(body || {}) })
      .then(function (r) {
        return r.text().then(function (t) {
          var d = t ? parseJson(t) : {};
          if (!r.ok) throw httpError(r.status, d);
          return d || {};
        });
      });
  }

  /* Las pestañas de un dispositivo recordado comparten sesión: renovarla a la vez con el mismo token la anularía */
  function inTurn(fn) {
    if (navigator.locks) return navigator.locks.request('bm_ap_refresh', fn);
    return Promise.resolve().then(fn);
  }
  var refreshing = null;
  function refresh() {
    if (!session) return Promise.reject(authError());
    if (!refreshing) {
      refreshing = inTurn(function () {
        if (!session) throw authError();
        if (session.remember_until) {
          var s = readRemembered();
          if (!s) throw authError();                                   // se ha olvidado desde otra pestaña
          var renewed = s.access_token !== session.access_token;
          session = s;
          if (renewed && s.expires_at - 60 > Date.now() / 1000) return;   // ya la ha renovado otra pestaña
        }
        return authPost('token?grant_type=refresh_token', { refresh_token: session.refresh_token }).then(function (d) {
          if (!session) throw authError();                              // se ha cerrado sesión mientras tanto
          keep(d);
        });
      }).catch(function (err) {
          // sin conexión o con Supabase caído no se pierde el dispositivo recordado
          if (session && session.remember_until && !err.auth && (!err.status || err.status === 429 || err.status >= 500)) throw err;
          throw authError();
        })
        .finally(function () { refreshing = null; });
    }
    return refreshing;
  }
  function token() {
    if (!session) return Promise.reject(authError());
    if (session.remember_until && session.remember_until <= Date.now()) { revoke(session); return Promise.reject(authError()); }
    if (session.expires_at - 60 > Date.now() / 1000) return Promise.resolve(session.access_token);
    return refresh().then(function () { return session.access_token; });
  }

  /* Petición autenticada a Supabase. opts: method, headers, body, raw (devuelve la Response) */
  function api(path, opts, retried) {
    opts = opts || {};
    return token().then(function (t) {
      var headers = Object.assign({ apikey: SUPABASE_KEY, Authorization: 'Bearer ' + t }, opts.headers || {});
      return fetch(SUPABASE_URL + path, { method: opts.method || 'GET', headers: headers, body: opts.body });
    }).then(function (r) {
      if (r.status === 401 && !retried) return refresh().then(function () { return api(path, opts, true); });
      if (!r.ok) return r.text().then(function (t) { throw httpError(r.status, parseJson(t)); });
      if (opts.raw) return r;
      return r.text().then(function (t) { return t ? JSON.parse(t) : null; });
    });
  }
  var JSON_HEADERS = { 'Content-Type': 'application/json' };

  /* ═══════════ SEGUNDO FACTOR ═══════════
     Códigos de una app de autenticación (TOTP) con la API de Supabase Auth. Con un factor verificado, la contraseña sola da
     una sesión «aal1» y el código la sube a «aal2». Quien obliga a tener «aal2» es la base: is_member() en
     supabase/segundo-factor.sql. Lo de aquí es solo la interfaz. */
  function verified(user) {
    return ((user && user.factors) || []).filter(function (f) { return f.factor_type === 'totp' && f.status === 'verified'; });
  }
  function verifyCode(factorId, code, tok) {
    return authPost('factors/' + factorId + '/challenge', {}, tok).then(function (c) {
      return authPost('factors/' + factorId + '/verify', { challenge_id: c.id, code: code }, tok);
    });
  }
  function wrongCode(err) { return !!err && (err.code === 'mfa_verification_failed' || err.status === 422 || err.status === 400); }
  /* Con varios dispositivos no se sabe de cuál es el código: se prueba en cada uno hasta que encaje */
  function verifyAny(factors, code, tok) {
    return verifyCode(factors[0].id, code, tok).catch(function (err) {
      if (!wrongCode(err) || factors.length < 2) throw err;
      return verifyAny(factors.slice(1), code, tok);
    });
  }
  var mfa = {
    wrongCode: wrongCode,
    list: function () { return api('/auth/v1/user').then(verified); },
    enroll: function (name) {
      // los intentos a medias se quitan antes: el nombre de cada dispositivo es único
      return api('/auth/v1/user').then(function (u) {
        return Promise.all(((u && u.factors) || []).filter(function (f) { return f.status !== 'verified'; }).map(function (f) { return mfa.remove(f.id); }));
      }).then(function () {
        return api('/auth/v1/factors', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ factor_type: 'totp', friendly_name: name, issuer: 'Área privada' }) });
      });
    },
    confirm: function (id, code) {
      return token().then(function (t) { return verifyCode(id, code, t); }).then(keep);
    },
    remove: function (id) { return api('/auth/v1/factors/' + id, { method: 'DELETE' }); },
    refresh: function () { return refresh(); }
  };

  /* ═══════════ DATOS ═══════════ */
  var db = {
    list: function (parentId) {
      return api('/rest/v1/items?select=' + COLS + '&parent_id=' + (parentId ? 'eq.' + parentId : 'is.null'));
    },
    get: function (id) {
      return api('/rest/v1/items?select=*&id=eq.' + id).then(function (r) { return r && r[0]; });
    },
    search: function (q) {
      return api('/rest/v1/items?select=' + COLS + '&search=wfts(spanish).' + encodeURIComponent(q) + '&limit=60');
    },
    insert: function (row) {
      return api('/rest/v1/items?select=' + COLS, {
        method: 'POST', headers: Object.assign({ Prefer: 'return=representation' }, JSON_HEADERS), body: JSON.stringify(row)
      }).then(function (r) { return r[0]; });
    },
    update: function (id, patch) {
      return api('/rest/v1/items?id=eq.' + id, {
        method: 'PATCH', headers: Object.assign({ Prefer: 'return=minimal' }, JSON_HEADERS), body: JSON.stringify(patch)
      });
    },
    remove: function (id) {
      return api('/rest/v1/items?id=eq.' + id, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    },
    ancestors: function (id) {
      return api('/rest/v1/rpc/item_ancestors', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ target: id }) });
    },
    subtreeFiles: function (id) {
      return api('/rest/v1/rpc/item_subtree_files', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ root: id }) });
    }
  };

  var encPath = function (p) { return p.split('/').map(encodeURIComponent).join('/'); };
  var storage = {
    /* XHR en lugar de fetch: es la única forma de tener progreso de subida */
    upload: function (file, path, mime, onProgress) {
      return token().then(function (t) {
        return new Promise(function (resolve, reject) {
          var x = new XMLHttpRequest();
          x.open('POST', SUPABASE_URL + '/storage/v1/object/' + BUCKET + '/' + encPath(path));
          x.setRequestHeader('apikey', SUPABASE_KEY);
          x.setRequestHeader('Authorization', 'Bearer ' + t);
          x.setRequestHeader('Content-Type', mime);
          x.setRequestHeader('x-upsert', 'false');
          x.upload.onprogress = function (e) { if (e.lengthComputable) onProgress(e.loaded / e.total); };
          x.onload = function () {
            if (x.status >= 200 && x.status < 300) resolve();
            else reject(httpError(x.status, parseJson(x.responseText), 'No se ha podido subir'));
          };
          x.onerror = function () { reject(new Error('Sin conexión')); };
          x.send(file);
        });
      });
    },
    /* Objetos bajo una «carpeta» del bucket (p. ej. kanban/<tarjeta>/): [{ name, metadata: { size, mimetype }, created_at }] */
    list: function (prefix) {
      return api('/storage/v1/object/list/' + BUCKET, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ prefix: prefix, limit: 100, offset: 0, sortBy: { column: 'created_at', order: 'asc' } }) })
        .then(function (r) { return (r || []).filter(function (o) { return o && o.id; }); });   // las subcarpetas vienen sin id
    },
    blob: function (path) {
      return api('/storage/v1/object/authenticated/' + BUCKET + '/' + encPath(path), { raw: true })
        .then(function (r) { return r.blob(); });
    },
    remove: function (paths) {
      var chunks = [];
      for (var i = 0; i < paths.length; i += 100) chunks.push(paths.slice(i, i + 100));
      return Promise.all(chunks.map(function (c) {
        return api('/storage/v1/object/' + BUCKET, { method: 'DELETE', headers: JSON_HEADERS, body: JSON.stringify({ prefixes: c }) });
      }));
    }
  };

  /* ═══════════ UTILIDADES DE INTERFAZ ═══════════ */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;          // solo para cadenas propias o ya escapadas
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    (function add(list) {               // admite listas anidadas (p. ej. el resultado de un map)
      [].concat(list || []).forEach(function (c) {
        if (c == null || c === false) return;
        if (Array.isArray(c)) return add(c);
        el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    })(kids);
    return el;
  }

  var ICONS = {
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3.5h8l4 4v13h-12z"/><path d="M14.5 3.5v4h4M9 12h6M9 15.5h6"/></svg>',
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M6.5 3.5h8l4 4v13h-12z"/><path d="M14.5 3.5v4h4"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 2.5-2.5L20 19"/></svg>'
  };
  function icon(item) {
    var k = item.kind === 'file' && /^image\//.test(item.mime || '') ? 'image' : item.kind;
    return h('span', { class: 'ap-ico ap-ico--' + k, 'aria-hidden': 'true', html: ICONS[k] });
  }

  var dateFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  var dateTimeFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  function fmtSize(n) {
    if (n == null) return '–';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    return (n / 1024 / 1024).toLocaleString('es-ES', { maximumFractionDigits: 1 }) + ' MB';
  }
  function ext(name) { var m = /\.([a-z0-9]{1,8})$/i.exec(name || ''); return m ? m[1].toLowerCase() : ''; }
  function typeLabel(item) {
    if (item.kind === 'folder') return 'Carpeta';
    if (item.kind === 'note') return 'Nota';
    if (/^image\//.test(item.mime || '')) return 'Imagen';
    var e = ext(item.title);
    return e ? e.toUpperCase() : 'Archivo';
  }
  var DRIVE = '#/archivos';            // raíz del drive; #/ es la vista «Hoy»
  function route(kind, id) { return '#/' + kind + '/' + id; }
  function hrefFor(item) {
    return route(item.kind === 'folder' ? 'carpeta' : item.kind === 'note' ? 'nota' : 'archivo', item.id);
  }
  function parentHref(item) { return item.parent_id ? route('carpeta', item.parent_id) : DRIVE; }

  function setStatus(msg, isError) {
    els.status.textContent = msg || '';
    els.status.classList.toggle('is-error', !!isError);
  }
  function fail(err) {
    if (err && err.auth) return lockScreen('Tu sesión ha caducado. Vuelve a entrar.');
    console.warn('[área privada]', err);
    setStatus('Algo ha fallado: ' + ((err && err.message) || 'error desconocido') + '. Inténtalo de nuevo.', true);
  }

  /* blob: URLs de la vista actual, se liberan al cambiar de vista */
  var blobs = [];
  function blobUrl(b) { var u = URL.createObjectURL(b); blobs.push(u); return u; }
  function releaseBlobs() { blobs.forEach(URL.revokeObjectURL); blobs = []; }

  /* ── Diálogo: pide un texto (input:true) o confirma. Resuelve con el texto, true o null ── */
  function ask(o) {
    return new Promise(function (resolve) {
      els.dTitle.textContent = o.title;
      els.dText.textContent = o.text || '';
      els.dText.hidden = !o.text;
      els.dField.hidden = !o.input;
      els.dInput.value = o.value || '';
      els.dInput.required = !!o.input;
      els.dOk.textContent = o.ok || 'Aceptar';
      els.dCancel.textContent = o.cancel || 'Cancelar';
      els.dOk.classList.toggle('btn-danger', !!o.danger);
      var done = false;
      function finish(v) {
        if (done) return;
        done = true;
        els.dForm.removeEventListener('submit', onSubmit);
        els.dCancel.removeEventListener('click', onCancel);
        els.dialog.removeEventListener('close', onClose);
        if (els.dialog.open) els.dialog.close();
        resolve(v);
      }
      function onSubmit(e) {
        e.preventDefault();
        if (!o.input) return finish(true);
        var v = els.dInput.value.trim();
        if (!v) { els.dInput.focus(); return; }
        finish(v.slice(0, 200));
      }
      function onCancel() { finish(null); }
      function onClose() { if (!els.dialog.open) finish(null); }     // el «close» de una pregunta anterior puede llegar con esta ya abierta
      els.dForm.addEventListener('submit', onSubmit);
      els.dCancel.addEventListener('click', onCancel);
      els.dialog.addEventListener('close', onClose);
      els.dialog.showModal();
      if (o.input) { els.dInput.focus(); els.dInput.select(); } else els.dCancel.focus();
    });
  }

  /* ── Formularios de las pestañas (ctx.ui): campos con etiqueta y diálogo con validación ──
     Usan las clases de formulario comunes (apf-field, apf-grid, apf-select). */
  function field(id, labelText, el, opts) {
    opts = opts || {};
    el.id = id;
    if (opts.hint) el.setAttribute('aria-describedby', id + '-hint');     // la ayuda se lee junto a la etiqueta
    return h('div', { class: 'apf-field' + (opts.wide ? ' apf-wide' : '') }, [
      h('label', { class: 'ap-field-label', for: id, text: labelText }), el,
      opts.hint ? h('p', { class: 'apf-hint', id: id + '-hint', text: opts.hint }) : null
    ]);
  }
  function input(type, value, attrs) { return h('input', Object.assign({ type: type, value: value == null ? '' : value, autocomplete: 'off' }, attrs || {})); }
  function select(options, value, empty) {
    return h('select', { class: 'apf-select' }, (empty ? [h('option', { value: '', text: empty })] : []).concat(options.map(function (o) {
      var v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o;
      return h('option', { value: v, text: l, selected: v === value });
    })));
  }
  function area(value, rows, max) { return h('textarea', { rows: String(rows), maxlength: String(max), text: value || '' }); }
  /* Diálogo de formulario. fields: [nodos]; onSubmit(): Promise (rechaza con Error para mostrar mensaje) */
  function formDialog(title, okText, fields, onSubmit, focusEl) {
    var msg = h('p', { class: 'ap-msg', 'aria-live': 'assertive' });
    var ok = h('button', { type: 'submit', class: 'btn btn-primary', text: okText });
    var dlg;
    var form = h('form', { method: 'dialog', novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      ok.disabled = true;
      msg.classList.remove('is-error');
      msg.textContent = 'Guardando…';
      Promise.resolve().then(onSubmit).then(function () { dlg.close(); }).catch(function (err) {
        ok.disabled = false;
        if (err && err.auth) { dlg.close(); return fail(err); }
        msg.textContent = (err && err.message) || 'No se ha podido guardar.';
        msg.classList.add('is-error');
        if (err && err.field) err.field.focus();
      });
    } }, [
      h('h2', { class: 'ap-dialog-title', id: 'ap-form-title', text: title }),
      h('div', { class: 'apf-grid' }, fields),
      msg,
      h('div', { class: 'ap-dialog-actions' }, [
        h('button', { type: 'button', class: 'btn btn-outline', text: 'Cancelar', onclick: function () { dlg.close(); } }), ok
      ])
    ]);
    dlg = h('dialog', { class: 'ap-dialog apf-dialog', 'aria-labelledby': 'ap-form-title', onclose: function () { dlg.remove(); } }, [form]);
    document.body.appendChild(dlg);
    dlg.showModal();
    if (focusEl) focusEl.focus();
  }
  function invalid(text, el) { var e = new Error(text); e.field = el; return e; }
  var ui = { field: field, input: input, select: select, area: area, formDialog: formDialog, invalid: invalid };

  /* ═══════════ MARKDOWN (subconjunto seguro) ═══════════
     Primero se escapa TODO el HTML; después se da formato. Solo se permiten
     enlaces http(s) y mailto. Títulos: # → h3 (la página ya usa h1 y h2). */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function inline(s) {
    var codes = [];
    s = s.replace(/`([^`]+)`/g, function (m, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = s.replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, function (m, t, u) {
      return '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + t + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
         .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, function (m, i) { return '<code>' + codes[+i] + '</code>'; });
  }
  var LIST = /^\s*([-*+]|\d+[.)])\s+/;
  function md(src) {
    var lines = esc(src || '').split(/\r?\n/), out = [], para = [], i = 0;
    function flush() { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; } }
    while (i < lines.length) {
      var l = lines[i], m;
      if (/^\s*```/.test(l)) {
        flush();
        var code = [];
        i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
        i++;
        out.push('<pre><code>' + code.join('\n') + '</code></pre>');
      } else if ((m = /^(#{1,4})\s+(.+)$/.exec(l))) {
        flush();
        var lv = m[1].length + 2;
        out.push('<h' + lv + '>' + inline(m[2]) + '</h' + lv + '>');
        i++;
      } else if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) {
        flush(); out.push('<hr>'); i++;
      } else if (LIST.test(l)) {
        flush();
        var ordered = /^\s*\d/.test(l), items = [];
        while (i < lines.length && LIST.test(lines[i])) {
          var t = lines[i++].replace(LIST, ''), cb = /^\[( |x)\]\s+(.*)$/i.exec(t);
          if (cb) {
            var on = cb[1] !== ' ';
            items.push('<li class="ap-check' + (on ? ' is-done' : '') + '"><span class="ap-check-box" aria-hidden="true"></span>' +
              '<span class="sr-only">' + (on ? 'Hecho: ' : 'Pendiente: ') + '</span>' + inline(cb[2]) + '</li>');
          } else items.push('<li>' + inline(t) + '</li>');
        }
        out.push((ordered ? '<ol>' : '<ul>') + items.join('') + (ordered ? '</ol>' : '</ul>'));
      } else if (/^&gt;\s?/.test(l)) {
        flush();
        var q = [];
        while (i < lines.length && /^&gt;\s?/.test(lines[i])) q.push(lines[i++].replace(/^&gt;\s?/, ''));
        out.push('<blockquote><p>' + inline(q.join(' ')) + '</p></blockquote>');
      } else if (!l.trim()) {
        flush(); i++;
      } else {
        para.push(l.trim()); i++;
      }
    }
    flush();
    return out.join('');
  }

  /* ═══════════ VISTAS ═══════════ */
  var current = { folderId: null };   // carpeta destino de «+ Carpeta», «+ Nota» y las subidas
  var dirty = false;                  // nota con cambios sin guardar
  var renderSeq = 0;

  /* Pestañas que viven en su propio archivo (area-privada-<nombre>.js). Cada archivo
     define window[global] = { render(ctx) → Promise<paint> } y se carga la primera vez
     que se abre su pestaña: la ruta del archivo (con su ?v=) está en un
     <link rel="prefetch" data-ap-module="…"> de area-privada.html. */
  var MODULES = {
    hoy:         { global: 'APHoy',         title: 'Hoy' },
    // sin pestaña propia: lo monta «Hoy» (tab) encima de sus tarjetas
    kanban:      { global: 'APKanban',      title: 'Hoy', tab: 'hoy' },
    apps:        { global: 'APApps',        title: 'Apps' },
    // app del catálogo (APPS): se abre en modo app, sin pestaña propia
    ahorro:      { global: 'APAhorro',      title: 'Ahorro con perspectiva', tab: 'apps' },
    color:       { global: 'APColor',       title: 'Color Studio', tab: 'apps' },
    calendario:  { global: 'APCalendario',  title: 'Calendario' },
    entrevistas: { global: 'APEntrevistas', title: 'Entrevistas' },
    // sin pestaña propia: vive dentro de «Entrevistas» (tab) con su propio archivo
    preparacion: { global: 'APPreparacion', title: 'Entrevistas', tab: 'entrevistas' },
    portfolio:   { global: 'APPortfolio',   title: 'Portfolio' },
    // sin pestaña propia: se abre desde «Portfolio» (tab), que es donde vive el manual privado
    claude:      { global: 'APClaude',      title: 'Manual de Claude', tab: 'portfolio' },
    // manual privado de estudio: mismo patrón que el de Claude (contenido y título en Supabase, tabla me_docs)
    estudio:     { global: 'APEstudio',     title: 'Manual de estudio', tab: 'portfolio' },
    'second-brain': { global: 'APSecondBrain', title: 'Second Brain' },
    mapa:        { global: 'APMapa',        title: 'Mapa' },
    fichero:     { global: 'APFichero',     title: 'Fichero' },
    configuracion: { global: 'APConfiguracion', title: 'Configuración' }
  };
  /* Catálogo de apps (#/apps): única fuente de nombre, icono y ruta de cada una.
     · Con «module»: vive en esta página y se abre en modo app (sin cabecera, pestañas ni pie
       del área privada; solo «Volver al área privada»). Su módulo va en MODULES con tab: 'apps'.
     · Sin «module»: página propia con su layout y su vuelta (p. ej. una página independiente).
     Orden alfabético. Añadir una app = una entrada aquí (y, si vive aquí, su módulo). */
  var APPS = [
    { id: 'ahorro', name: 'Ahorro con perspectiva', icon: './img/apps/ahorro.svg', href: '#/ahorro', module: 'ahorro' },
    { id: 'boveda', name: 'Bóveda', icon: './img/apps/boveda.svg', href: './boveda.html' },
    { id: 'caesar', name: 'Caesar III', icon: './roma-aeterna/icons/icon-192.png', href: './roma-aeterna/' },
    { id: 'color', name: 'Color Studio', icon: './img/apps/color-studio.svg', href: '#/color', module: 'color' }
  ];
  function appOf(moduleName) { return APPS.filter(function (a) { return a.module === moduleName; })[0] || null; }

  /* Volver de una app al catálogo sin apilar entradas en el historial. Cada entrada guarda su
     índice en history.state; si se entró en la app desde #/apps, «Volver» retrocede hasta esa
     entrada (saltando las vistas internas de la app) y Adelante sigue funcionando. Si se llegó por
     URL directa, marcador o recarga, el enlace navega a #/apps como uno normal.
     `k` identifica la entrada (el índice se repite al recargar desde otra página): con ella el
     manual de estudio recuerda por dónde iba la lectura. */
  var navIdx = 0, appReturn = null, lastApp = null, lastWasApps = false, lastIdx = 0;
  function stampHistory() {
    var st = history.state;
    if (st && typeof st.apIdx === 'number') { navIdx = st.apIdx; return; }
    navIdx += 1;
    try { history.replaceState({ apIdx: navIdx, k: (st && st.k) || Date.now().toString(36) + navIdx }, ''); } catch (e) { /* sin historial: el enlace sigue valiendo */ }
  }
  function setAppMode(app) {
    if (app && app !== lastApp) appReturn = lastWasApps && lastIdx < navIdx ? lastIdx : null;
    if (!app) appReturn = null;
    lastApp = app;
    document.body.classList.toggle('ap-in-app', !!app);
    els.appbar.hidden = !app;
  }

  /* Intenciones de un solo uso entre el shell y un módulo: la barra móvil pide «nueva tarjeta» y el
     Centro de trabajo (en #/) la atiende al pintarse, o al momento si ya está en pantalla (evento ap:intent). */
  var intents = {};
  function takeIntent(name) { var v = intents[name]; delete intents[name]; return v; }
  function requestIntent(name) {        // hoy solo la atiende «Hoy» (#/)
    intents[name] = true;
    var r = parseRoute();
    if (r.kind === 'module' && r.name === 'hoy') document.dispatchEvent(new CustomEvent('ap:intent'));
    else location.hash = '#/';
  }

  var MODULE_ROUTE = new RegExp('^#/(' + Object.keys(MODULES).join('|') + ')(?:/(.*))?$');
  var loading = {};
  function loadModule(name) {
    var g = MODULES[name].global;
    if (window[g]) return Promise.resolve(window[g]);
    if (!loading[name]) {
      loading[name] = new Promise(function (resolve, reject) {
        var link = document.querySelector('link[data-ap-module="' + name + '"]');
        var s = document.createElement('script');
        s.src = link ? link.href : './area-privada-' + name + '.js';
        s.onload = function () { window[g] ? resolve(window[g]) : reject(new Error('Módulo vacío: ' + name)); };
        s.onerror = function () { delete loading[name]; s.remove(); reject(new Error('No se ha podido cargar la sección. Revisa la conexión.')); };
        document.head.appendChild(s);
      });
    }
    return loading[name];
  }

  function decode(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }   // un enlace cortado a mitad («…q=M%C3») no deja la página en blanco
  function parseRoute() {
    var hash = location.hash;
    if (!hash || hash === '#' || hash === '#/') return { kind: 'module', name: 'hoy', arg: '' };
    var mod = MODULE_ROUTE.exec(hash);
    if (mod) return { kind: 'module', name: mod[1], arg: mod[2] ? decode(mod[2]) : '' };
    var m = /^#\/(carpeta|nota|archivo|buscar)\/(.+)$/.exec(hash);
    if (!m) return { kind: 'root' };
    var arg = decode(m[2]);
    if (m[1] === 'buscar') return { kind: 'search', q: arg };
    if (!UUID.test(arg)) return { kind: 'root' };
    return { kind: m[1], id: arg };
  }

  var TITLE = document.title;
  function render() {
    if (!session) return;
    document.title = TITLE;               // un módulo puede poner el suyo al pintarse
    var seq = ++renderSeq, r = parseRoute();
    releaseBlobs();
    dirty = false;
    setStatus('Cargando…');
    var job, isModule = r.kind === 'module', tab = isModule ? (MODULES[r.name].tab || r.name) : 'archivos';
    if (tab !== 'hoy') intents = {};      // una intención («nueva tarjeta») solo vale para la vista que la va a atender
    stampHistory();
    setAppMode(isModule ? appOf(r.name) : null);
    document.body.classList.toggle('ap-in-manual', isModule && (r.name === 'claude' || r.name === 'estudio'));   // los manuales llevan su propia cabecera: sin el título ni las pestañas del área privada
    document.body.classList.toggle('ap-in-study', isModule && r.name === 'estudio');
    lastWasApps = isModule && r.name === 'apps';
    lastIdx = navIdx;
    // la barra del drive (buscar, + Carpeta, subir) y las migas solo tienen sentido en «Archivos y notas»
    els.toolbar.hidden = els.crumbsNav.hidden = isModule;
    [].forEach.call(els.tabs, function (a) {
      if (a.getAttribute('data-tab') !== tab) return a.removeAttribute('aria-current');
      a.setAttribute('aria-current', 'page');
      // en móvil la barra se desplaza en horizontal: que la pestaña activa quede a la vista (sin mover la página)
      var bar = a.parentNode, r = a.getBoundingClientRect(), b = bar.getBoundingClientRect();
      if (r.left < b.left || r.right > b.right) bar.scrollLeft += r.left - b.left - 16;
    });
    syncNav(tab);
    els.title.textContent = isModule ? MODULES[r.name].title : 'Archivos y notas';
    if (isModule) {
      job = loadModule(r.name).then(function (mod) {
        return mod.render({
          api: api, h: h, ui: ui, ask: ask, fail: fail, module: loadModule, setStatus: setStatus, fail: fail, view: els.view, arg: r.arg, apps: APPS,
          storage: storage, mfa: mfa, device: device, takeIntent: takeIntent,
          isCurrent: function () { return seq === renderSeq; }
        });
      });
    }
    else if (r.kind === 'root') job = renderFolder(null);
    else if (r.kind === 'carpeta') job = renderFolder(r.id);
    else if (r.kind === 'search') job = renderSearch(r.q);
    else job = renderItem(r.kind, r.id);
    job.then(function (paint) {
      if (seq !== renderSeq) return;      // llegó otra navegación mientras tanto
      setStatus('');
      paint();
    }).catch(fail);
  }

  function crumbs(chain, linkLast) {
    els.crumbs.textContent = '';
    var all = [{ id: null, title: 'Inicio' }].concat(chain || []);
    all.forEach(function (c, i) {
      var last = i === all.length - 1;
      els.crumbs.appendChild(h('li', null, [
        last && !linkLast
          ? h('span', { 'aria-current': 'page', text: c.title })
          : h('a', { href: c.id ? route('carpeta', c.id) : DRIVE, text: c.title })
      ]));
    });
  }

  function sortItems(list) {
    var rank = { folder: 0, note: 1, file: 2 };
    return list.sort(function (a, b) {
      return (rank[a.kind] - rank[b.kind]) || a.title.localeCompare(b.title, 'es', { sensitivity: 'base', numeric: true });
    });
  }

  function table(items, caption) {
    var body = h('tbody');
    items.forEach(function (it) {
      body.appendChild(h('tr', null, [
        h('td', { class: 'ap-col-name' }, [h('a', { class: 'ap-name', href: hrefFor(it) }, [icon(it), h('span', { text: it.title })])]),
        h('td', { class: 'ap-col-type', text: typeLabel(it) }),
        h('td', { class: 'ap-col-date' }, [h('time', { datetime: it.updated_at, text: dateFmt.format(new Date(it.updated_at)) })]),
        h('td', { class: 'ap-col-size', text: it.kind === 'file' ? fmtSize(it.size_bytes) : '–' }),
        h('td', { class: 'ap-col-act' }, [
          h('button', { type: 'button', class: 'ap-link-btn', 'aria-label': 'Renombrar «' + it.title + '»', text: 'Renombrar', onclick: function () { renameItem(it); } }),
          h('button', { type: 'button', class: 'ap-link-btn ap-link-btn--danger', 'aria-label': 'Eliminar «' + it.title + '»', text: 'Eliminar', onclick: function () { deleteItem(it); } })
        ])
      ]));
    });
    return h('div', { class: 'ap-table-wrap' }, [h('table', { class: 'ap-table' }, [
      h('caption', { class: 'sr-only', text: caption }),
      h('thead', null, [h('tr', null, [
        h('th', { scope: 'col', class: 'ap-col-name', text: 'Nombre' }),
        h('th', { scope: 'col', class: 'ap-col-type', text: 'Tipo' }),
        h('th', { scope: 'col', class: 'ap-col-date', text: 'Modificado' }),
        h('th', { scope: 'col', class: 'ap-col-size', text: 'Tamaño' }),
        h('th', { scope: 'col', class: 'ap-col-act' }, [h('span', { class: 'sr-only', text: 'Acciones' })])
      ])]),
      body
    ])]);
  }

  function empty(title, text) {
    return h('div', { class: 'ap-empty' }, [h('p', { class: 'ap-empty-title', text: title }), h('p', { text: text })]);
  }

  function renderFolder(id) {
    return Promise.all([db.list(id), id ? db.ancestors(id) : Promise.resolve([])]).then(function (res) {
      var items = sortItems(res[0] || []), chain = res[1] || [];
      if (id && !chain.length) { location.replace(DRIVE); return function () {}; }   // no existe o no es accesible
      return function () {
        current.folderId = id;
        crumbs(chain, false);
        els.view.textContent = '';
        var name = chain.length ? chain[chain.length - 1].title : 'Inicio';
        els.view.appendChild(items.length
          ? table(items, 'Contenido de ' + name)
          : empty(id ? 'Esta carpeta está vacía' : 'Todavía no hay nada aquí',
                  'Crea una carpeta o una nota, o arrastra archivos a esta ventana para subirlos.'));
      };
    });
  }

  function renderSearch(q) {
    els.search.value = q;
    return db.search(q).then(function (items) {
      return function () {
        current.folderId = null;
        els.crumbs.textContent = '';
        els.crumbs.appendChild(h('li', null, [h('a', { href: DRIVE, text: 'Inicio' })]));
        els.crumbs.appendChild(h('li', null, [h('span', { 'aria-current': 'page', text: 'Búsqueda: «' + q + '»' })]));
        els.view.textContent = '';
        els.view.appendChild(items && items.length
          ? table(sortItems(items), 'Resultados de búsqueda')
          : empty('Sin resultados para «' + q + '»', 'Prueba con otra palabra. La búsqueda mira títulos y el texto de las notas.'));
        setTimeout(function () { setStatus(items.length + (items.length === 1 ? ' resultado' : ' resultados')); }, 0);
      };
    });
  }

  function renderItem(kind, id) {
    return Promise.all([db.get(id), db.ancestors(id)]).then(function (res) {
      var item = res[0], chain = res[1] || [];
      var expected = kind === 'nota' ? 'note' : 'file';
      if (!item || item.kind !== expected) { location.replace(DRIVE); return function () {}; }
      return function () {
        current.folderId = item.parent_id;
        crumbs(chain, false);
        els.view.textContent = '';
        els.view.appendChild(item.kind === 'note' ? noteView(item) : fileView(item));
      };
    });
  }

  function docBar(item, extra) {
    return h('div', { class: 'ap-doc-bar' }, [
      h('a', { class: 'ap-backlink', href: parentHref(item) }, [h('span', { 'aria-hidden': 'true', text: '← ' }), 'Volver a la carpeta']),
      h('div', { class: 'ap-doc-actions' }, (extra || []).concat([
        h('button', { type: 'button', class: 'ap-tool', text: 'Renombrar', onclick: function () { renameItem(item); } }),
        h('button', { type: 'button', class: 'ap-tool ap-tool--danger', text: 'Eliminar', onclick: function () { deleteItem(item); } })
      ]))
    ]);
  }

  /* ── Nota: lectura y edición ── */
  var editNext = null;   // id de la nota recién creada: se abre directamente en edición
  function noteView(item) {
    var wrap = h('article', { class: 'ap-doc', 'aria-labelledby': 'ap-doc-title' });
    function showRead() {
      dirty = false;
      wrap.textContent = '';
      wrap.appendChild(docBar(item, [h('button', { type: 'button', class: 'ap-tool ap-tool--dark', text: 'Editar', onclick: showEdit })]));
      wrap.appendChild(h('h2', { class: 'ap-doc-title', id: 'ap-doc-title', text: item.title }));
      wrap.appendChild(h('p', { class: 'ap-doc-meta', text: 'Actualizada el ' + dateTimeFmt.format(new Date(item.updated_at)) }));
      wrap.appendChild(item.body.trim()
        ? h('div', { class: 'ap-md', html: md(item.body) })
        : empty('Nota vacía', 'Pulsa «Editar» para escribir. Admite formato Markdown.'));
    }
    function showEdit() {
      wrap.textContent = '';
      var ta = h('textarea', { id: 'ap-editor', class: 'ap-editor', spellcheck: 'true', 'aria-describedby': 'ap-editor-help' });
      ta.value = item.body;
      ta.addEventListener('input', function () { dirty = ta.value !== item.body; });
      function save() {
        var body = ta.value;
        saveBtn.disabled = true;
        setStatus('Guardando…');
        db.update(item.id, { body: body }).then(function () {
          item.body = body;
          item.updated_at = new Date().toISOString();
          setStatus('Guardado');
          showRead();
        }).catch(function (e) { saveBtn.disabled = false; fail(e); });
      }
      var saveBtn = h('button', { type: 'button', class: 'btn btn-primary', text: 'Guardar', onclick: save });
      ta.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
      });
      wrap.appendChild(h('div', { class: 'ap-doc-bar' }, [
        h('h2', { class: 'ap-doc-title ap-doc-title--sm', id: 'ap-doc-title', text: item.title }),
        h('div', { class: 'ap-doc-actions' }, [
          h('button', { type: 'button', class: 'btn btn-outline', text: 'Cancelar', onclick: function () {
            if (dirty && !window.confirm('Hay cambios sin guardar. ¿Descartarlos?')) return;
            showRead();
          } }),
          saveBtn
        ])
      ]));
      wrap.appendChild(h('label', { class: 'ap-field-label', for: 'ap-editor', text: 'Contenido' }));
      wrap.appendChild(ta);
      wrap.appendChild(h('p', { class: 'ap-help', id: 'ap-editor-help', html:
        'Markdown: <code>#</code> títulos · <code>-</code> listas · <code>- [ ]</code> tareas · <code>**negrita**</code> · ' +
        '<code>*cursiva*</code> · <code>`código`</code> · <code>[texto](https://…)</code> · <code>```</code> bloques. Ctrl + S guarda.' }));
      ta.focus();
    }
    if (editNext === item.id) { editNext = null; setTimeout(showEdit, 0); }
    showRead();
    return wrap;
  }

  /* ── Archivo: vista previa y descarga ── */
  var TEXT_EXT = ['txt', 'md', 'csv', 'json', 'sql', 'dax', 'm', 'py', 'log'];
  function previewKind(item) {
    var mime = item.mime || '', e = ext(item.title);
    if (/^image\//.test(mime)) return 'image';
    if (mime === 'application/pdf' || e === 'pdf') return 'pdf';
    if (/^text\//.test(mime) || mime === 'application/json' || TEXT_EXT.indexOf(e) > -1) return e === 'md' ? 'md' : 'text';
    return null;
  }
  function download(item) {
    setStatus('Preparando descarga…');
    storage.blob(item.file_path).then(function (b) {
      var a = h('a', { href: blobUrl(b), download: item.title });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setStatus('Descarga lista: ' + item.title);
    }).catch(fail);
  }
  function fileView(item) {
    var kind = previewKind(item), box = h('div', { class: 'ap-preview' });
    function load() {
      box.textContent = '';
      box.appendChild(h('p', { class: 'ap-preview-msg', text: 'Cargando vista previa…' }));
      storage.blob(item.file_path).then(function (b) {
        if (kind === 'text' || kind === 'md') {
          return b.slice(0, 1024 * 1024).text().then(function (t) {
            box.textContent = '';
            box.appendChild(kind === 'md' ? h('div', { class: 'ap-md', html: md(t) }) : h('pre', { class: 'ap-pre', text: t, tabindex: '0' }));
          });
        }
        box.textContent = '';
        if (kind === 'image') box.appendChild(h('img', { src: blobUrl(b), alt: item.title }));
        else box.appendChild(h('iframe', { src: blobUrl(new Blob([b], { type: 'application/pdf' })), title: 'Vista previa de ' + item.title }));
      }).catch(function (e) {
        box.textContent = '';
        box.appendChild(h('p', { class: 'ap-preview-msg', text: 'No se ha podido cargar la vista previa.' }));
        fail(e);
      });
    }
    if (!kind) box.appendChild(h('p', { class: 'ap-preview-msg', text: 'Este tipo de archivo no tiene vista previa. Descárgalo para abrirlo.' }));
    else if ((item.size_bytes || 0) > PREVIEW_MAX) {
      box.appendChild(h('p', { class: 'ap-preview-msg' }, [
        'El archivo pesa ' + fmtSize(item.size_bytes) + '. ',
        h('button', { type: 'button', class: 'ap-link-btn', text: 'Cargar vista previa', onclick: load })
      ]));
    } else load();

    return h('article', { class: 'ap-doc', 'aria-labelledby': 'ap-doc-title' }, [
      docBar(item, [h('button', { type: 'button', class: 'ap-tool ap-tool--dark', text: 'Descargar', onclick: function () { download(item); } })]),
      h('h2', { class: 'ap-doc-title', id: 'ap-doc-title', text: item.title }),
      h('p', { class: 'ap-doc-meta', text: typeLabel(item) + ' · ' + fmtSize(item.size_bytes) + ' · subido el ' + dateTimeFmt.format(new Date(item.created_at)) }),
      box
    ]);
  }

  /* ═══════════ ACCIONES ═══════════ */
  function newFolder() {
    ask({ title: 'Nueva carpeta', input: true, ok: 'Crear' }).then(function (name) {
      if (!name) return;
      return db.insert({ kind: 'folder', title: name, parent_id: current.folderId }).then(function (it) {
        location.hash = route('carpeta', it.id);
      });
    }).catch(fail);
  }
  function newNote() {
    ask({ title: 'Nueva nota', input: true, ok: 'Crear' }).then(function (name) {
      if (!name) return;
      return db.insert({ kind: 'note', title: name, parent_id: current.folderId }).then(function (it) {
        editNext = it.id;
        location.hash = route('nota', it.id);
      });
    }).catch(fail);
  }
  function renameItem(item) {
    ask({ title: 'Renombrar', input: true, value: item.title, ok: 'Guardar' }).then(function (name) {
      if (!name || name === item.title) return;
      return db.update(item.id, { title: name }).then(function () { setStatus('Renombrado'); render(); });
    }).catch(fail);
  }
  function deleteItem(item) {
    var isFolder = item.kind === 'folder';
    ask({
      title: '¿Eliminar «' + item.title + '»?',
      text: isFolder ? 'Se borrará la carpeta y todo lo que contiene. No se puede deshacer.' : 'No se puede deshacer.',
      ok: 'Eliminar', danger: true
    }).then(function (ok) {
      if (!ok) return;
      setStatus('Eliminando…');
      var paths = item.kind === 'note' ? Promise.resolve([]) : db.subtreeFiles(item.id);
      return paths.then(function (p) {
        return db.remove(item.id).then(function () { return p && p.length ? storage.remove(p) : null; });
      }).then(function () {
        setStatus('Eliminado: ' + item.title);
        var viewing = parseRoute().id === item.id;
        if (viewing) location.hash = parentHref(item); else render();
      });
    }).catch(fail);
  }

  /* ── Subidas ── */
  var MIME_BY_EXT = { md: 'text/markdown', csv: 'text/csv', txt: 'text/plain', json: 'application/json', pdf: 'application/pdf' };
  function safeName(name) {
    var clean = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    return (clean || 'archivo').slice(-120);
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = crypto.getRandomValues(new Uint8Array(1))[0] % 16;
      return (c === 'x' ? r : (r & 3) | 8).toString(16);
    });
  }
  function uploadFiles(fileList) {
    var files = [].slice.call(fileList || []);
    if (!files.length) return;
    var parent = current.folderId, ok = 0, pending = files.length;
    files.forEach(function (f) {
      var bar = h('span', { class: 'ap-up-bar' }), row = h('li', { class: 'ap-up' }, [
        h('span', { class: 'ap-up-name', text: f.name }), h('span', { class: 'ap-up-track', 'aria-hidden': 'true' }, [bar]),
        h('span', { class: 'ap-up-state', text: '0 %' })
      ]);
      var state = row.lastChild;
      els.uploads.appendChild(row);
      function end(msg, isErr) {
        state.textContent = msg;
        row.classList.add(isErr ? 'is-error' : 'is-done');
        if (!isErr) setTimeout(function () { row.remove(); }, 2500);
        if (--pending === 0) {
          setStatus(ok + ' de ' + files.length + (files.length === 1 ? ' archivo subido' : ' archivos subidos'), ok < files.length);
          if (current.folderId === parent) render();
        }
      }
      if (f.size > MAX_FILE) return end('Supera los 50 MB', true);
      var path = uuid() + '/' + safeName(f.name);
      var mime = f.type || MIME_BY_EXT[ext(f.name)] || 'application/octet-stream';
      storage.upload(f, path, mime, function (p) {
        bar.style.width = Math.round(p * 100) + '%';
        state.textContent = Math.round(p * 100) + ' %';
      }).then(function () {
        return db.insert({ kind: 'file', title: f.name.slice(0, 200), parent_id: parent, file_path: path, mime: mime, size_bytes: f.size })
          .catch(function (e) { return storage.remove([path]).then(function () { throw e; }, function () { throw e; }); });
      }).then(function () { ok++; end('Subido'); }, function (e) {
        end(e.status === 415 || /mime|type/i.test(e.message) ? 'Tipo de archivo no permitido' : 'Error: ' + e.message, true);
        if (e.auth) fail(e);
      });
    });
  }

  /* ═══════════ ACCESO ═══════════ */
  var idleTimer = null;
  function bumpIdle() {
    clearTimeout(idleTimer);
    if (session && session.remember_until) return;       // dispositivo recordado: no se cierra por inactividad
    idleTimer = setTimeout(function () { logout('Sesión cerrada tras 30 minutos sin actividad.'); }, IDLE_MS);
  }
  var IDLE_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

  /* Dispositivo recordado (Configuración → Seguridad) */
  var device = {
    until: function () { return (session && session.remember_until) || null; },
    forget: function () {                                 // sigue dentro, pero ya como una sesión normal
      if (!session) return;
      var s = Object.assign({}, session);
      delete s.remember_until;
      writeSession(s);
      bumpIdle();
    },
    logoutAll: function () {
      return token().then(function (t) { return authPost('logout?scope=global', {}, t); })
        .then(function () { lockScreen('Has cerrado sesión en todos los dispositivos.'); });
    }
  };
  /* Otra pestaña ha cerrado sesión u olvidado el dispositivo. Al renovar también se quita y se vuelve a poner: se mira después. */
  window.addEventListener('storage', function (e) {
    if (e.key !== REMEMBER_KEY || !session || !session.remember_until) return;
    setTimeout(function () {
      if (session && session.remember_until && !readRemembered()) { session = null; lockScreen('Se ha cerrado la sesión en otra pestaña.'); }
    }, 200);
  });

  function unlockScreen() {
    els.lock.hidden = true;
    els.app.hidden = false;
    IDLE_EVENTS.forEach(function (ev) { document.addEventListener(ev, bumpIdle, { passive: true }); });
    bumpIdle();
    render();
    els.title.focus();
  }
  function lockScreen(msg) {
    writeSession(null);
    clearTimeout(idleTimer);
    IDLE_EVENTS.forEach(function (ev) { document.removeEventListener(ev, bumpIdle); });
    releaseBlobs();
    dirty = false;
    els.view.textContent = '';
    els.crumbs.textContent = '';
    els.uploads.textContent = '';
    setStatus('');
    document.body.classList.remove('ap-in-manual', 'ap-in-study');
    setAppMode(null);                   // la pantalla de acceso lleva siempre la cabecera del área privada
    els.app.hidden = true;
    els.lock.hidden = false;
    closeMfa();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    els.loginMsg.textContent = msg || '';
    els.loginMsg.classList.remove('is-error');
    els.email.focus();
  }
  function logout(msg) {
    var t = session && session.access_token;
    if (t) authPost('logout?scope=local', {}, t).catch(function () {});
    lockScreen(msg || 'Has cerrado sesión.');
  }

  var fails = 0;
  function loginMessage(text, isError) {
    els.loginMsg.textContent = text;
    els.loginMsg.classList.toggle('is-error', !!isError);
    els.pass.setAttribute('aria-invalid', isError ? 'true' : 'false');
  }
  els.form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!CONFIGURED) return loginMessage('El área privada todavía se está configurando.', true);
    var email = els.email.value.trim();
    var pw = els.pass.value;
    var until = els.remember.checked ? Date.now() + REMEMBER_DAYS * 864e5 : null;
    if (!email) { loginMessage('Escribe el correo asociado a la cuenta.', true); els.email.focus(); return; }
    if (!pw) { loginMessage('Escribe la contraseña.', true); els.pass.focus(); return; }
    els.loginBtn.disabled = true;
    loginMessage('Comprobando…');
    authPost('token?grant_type=password', { email: email, password: pw }).then(function (d) {
      return fetch(SUPABASE_URL + '/auth/v1/user', { headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + d.access_token } })
        .then(function (r) { if (!r.ok) throw httpError(r.status === 401 ? 500 : r.status); return r.json(); })
        .then(function (u) { return { d: d, factors: verified(u) }; });
    }).then(function (r) {
      fails = 0;
      els.pass.value = '';
      loginMessage('');
      els.loginBtn.disabled = false;
      if (r.factors.length) return openMfa(r.d, r.factors, until);
      enter(r.d, until);
    }).catch(function (err) {
      fails++;
      loginMessage(
        err.status === 400 || err.status === 401 ? 'Contraseña incorrecta.'
          : err.status === 429 ? 'Demasiados intentos. Espera unos minutos y vuelve a probar.'
          : 'No se ha podido conectar. Revisa la conexión e inténtalo de nuevo.', true);
      els.pass.select();
      // espera creciente entre intentos (Supabase además limita por IP)
      setTimeout(function () { els.loginBtn.disabled = false; }, Math.min(fails * 1000, 10000));
    });
  });

  /* ── Segundo paso ── La sesión a medias solo vive en memoria: hasta que el código es correcto no se guarda nada. */
  var pending = null;
  function enter(d, until) {
    var s = toSession(d);
    if (until) s.remember_until = until;
    els.remember.checked = false;
    writeSession(s);
    unlockScreen();
  }
  function mfaMessage(text, isError) {
    els.mfaMsg.textContent = text;
    els.mfaMsg.classList.toggle('is-error', !!isError);
    els.mfaCode.setAttribute('aria-invalid', isError ? 'true' : 'false');
  }
  function openMfa(d, factors, until) {
    pending = { d: d, factors: factors, until: until };
    els.form.hidden = true;
    els.mfaForm.hidden = false;
    els.mfaCode.value = '';
    mfaMessage('');
    els.mfaCode.focus();
  }
  function closeMfa() {
    pending = null;
    els.mfaForm.hidden = true;
    els.form.hidden = false;
    els.mfaCode.value = '';
    els.mfaBtn.disabled = false;
    mfaMessage('');
  }
  els.mfaForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var p = pending, code = els.mfaCode.value.replace(/\s/g, '');
    if (!p || els.mfaBtn.disabled) return;
    if (!/^\d{6}$/.test(code)) { mfaMessage('Escribe las 6 cifras del código.', true); els.mfaCode.focus(); return; }
    els.mfaBtn.disabled = true;
    mfaMessage('Comprobando…');
    verifyAny(p.factors, code, p.d.access_token).then(function (d) {
      if (pending !== p) return;
      closeMfa();
      enter(d, p.until);
    }).catch(function (err) {
      if (pending !== p) return;
      if (err.status === 401 || err.status === 403) { closeMfa(); loginMessage('El acceso ha caducado. Escribe otra vez la contraseña.', true); els.pass.focus(); return; }
      mfaMessage(wrongCode(err) ? 'Código incorrecto o caducado. Prueba con el siguiente.'
        : err.status === 429 ? 'Demasiados intentos. Espera unos minutos y vuelve a probar.'
        : 'No se ha podido conectar. Revisa la conexión e inténtalo de nuevo.', true);
      els.mfaBtn.disabled = false;
      els.mfaCode.select();
    });
  });
  els.mfaBack.addEventListener('click', function () {
    if (pending) authPost('logout?scope=local', {}, pending.d.access_token).catch(function () {});
    closeMfa();
    els.email.focus();
  });

  els.toggle.addEventListener('click', function () {
    var show = els.pass.type === 'password';
    els.pass.type = show ? 'text' : 'password';
    els.toggle.setAttribute('aria-pressed', String(show));
    els.toggle.textContent = show ? 'Ocultar' : 'Mostrar';
  });

  /* ═══════════ EVENTOS ═══════════ */
  els.logout.addEventListener('click', function () {
    if (dirty && !window.confirm('Hay cambios sin guardar. ¿Cerrar sesión igualmente?')) return;
    logout();
  });
  document.querySelector('[data-action="new-folder"]').addEventListener('click', newFolder);
  document.querySelector('[data-action="new-note"]').addEventListener('click', newNote);
  els.file.addEventListener('change', function () { uploadFiles(els.file.files); els.file.value = ''; });
  els.searchForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var q = els.search.value.trim();
    location.hash = q ? '#/buscar/' + encodeURIComponent(q) : DRIVE;
  });
  window.addEventListener('hashchange', function () {
    if (!session) return;
    var r = parseRoute(), mod = r.kind === 'module' && window[MODULES[r.name].global];
    if (r.kind !== 'search') els.search.value = '';
    if (mod && mod.onRoute && mod.onRoute()) return;   // el módulo ya ha atendido el cambio sin repintar (p. ej. una ventana sobre la misma vista)
    render();
  });
  els.appBack.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (appReturn === null || appReturn >= navIdx) return;   // sin catálogo detrás: navega a #/apps
    e.preventDefault();
    history.go(appReturn - navIdx);
  });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  /* navegar dentro de la app con una nota a medias: pedir confirmación */
  els.app.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#/"]');
    if (a && dirty && !window.confirm('Hay cambios sin guardar. ¿Salir sin guardar?')) e.preventDefault();
  }, true);

  /* Arrastrar y soltar archivos en cualquier parte de la app */
  var dragDepth = 0;
  function hasFiles(e) { return e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') > -1; }
  els.app.addEventListener('dragenter', function (e) { if (!hasFiles(e)) return; e.preventDefault(); dragDepth++; els.drop.hidden = false; });
  els.app.addEventListener('dragover', function (e) { if (hasFiles(e)) e.preventDefault(); });
  els.app.addEventListener('dragleave', function () { if (--dragDepth <= 0) { dragDepth = 0; els.drop.hidden = true; } });
  els.app.addEventListener('drop', function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    els.drop.hidden = true;
    uploadFiles(e.dataTransfer.files);
  });

  /* ═══════════ NAVEGACIÓN MÓVIL ═══════════
     En pantallas estrechas las pestañas (.ap-tabs, única fuente de las secciones) se sustituyen por una barra inferior
     con las cuatro de uso diario y «Más», que abre una hoja con el resto y «Cerrar sesión». Se genera a partir de
     .ap-tabs, así que una pestaña nueva aparece sola en la hoja. En modo app (ap-in-app) no se muestra. */
  var NAV_ICONS = {
    hoy: '<circle cx="12" cy="12" r="3.6"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M18 6l-1.4 1.4M7.4 16.6 6 18"/>',
    apps: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
    calendario: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    entrevistas: '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-7l-4.5 3.5V16.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5z"/>',
    portfolio: '<rect x="3.5" y="7.5" width="17" height="12" rx="2"/><path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5M3.5 13h17"/>',
    'second-brain': '<circle cx="12" cy="6" r="2.2"/><circle cx="5.5" cy="17.5" r="2.2"/><circle cx="18.5" cy="17.5" r="2.2"/><path d="M10.9 7.9 6.6 15.6M13.1 7.9l4.3 7.7M7.7 17.5h8.6"/>',
    mapa: '<rect x="9" y="3.5" width="6" height="4.5" rx="1"/><rect x="3.5" y="16" width="6" height="4.5" rx="1"/><rect x="14.5" y="16" width="6" height="4.5" rx="1"/><path d="M12 8v4M6.5 16v-4h11v4"/>',
    archivos: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    fichero: '<path d="M6.5 3.5h11v17L12 16.5l-5.5 4z"/>',
    configuracion: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    tarjeta: '<path d="M12 7v10M7 12h10"/>',
    mas: '<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>',
    salir: '<path d="M9.5 4.5h-4A1.5 1.5 0 0 0 4 6v12a1.5 1.5 0 0 0 1.5 1.5h4M15 8l4 4-4 4M19 12H9.5"/>',
    cerrar: '<path d="M6 6l12 12M18 6 6 18"/>'
  };
  /* Orden de la barra. «+tarjeta» no es una sección sino una acción: abre una tarjeta nueva (en Hoy) sin pantalla intermedia.
     Entrevistas y el resto quedan en la hoja «Más». */
  var BAR_TABS = ['hoy', '+tarjeta', 'calendario', 'apps'];
  function navIcon(id) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (NAV_ICONS[id] || '') + '</svg>';
  }
  var navMoreBtn = null;
  (function buildNav() {
    var tabs = [].map.call(els.tabs, function (a) { return { id: a.getAttribute('data-tab'), href: a.getAttribute('href'), label: a.textContent.trim() }; });
    BAR_TABS.forEach(function (id) {
      if (id === '+tarjeta') {
        return els.bar.appendChild(h('button', { type: 'button', class: 'ap-bar-a ap-bar-new', 'aria-label': 'Nueva tarjeta', onclick: function () { requestIntent('nueva-tarjeta'); } }, [
          h('span', { class: 'ap-bar-ico', html: navIcon('tarjeta') }), h('span', { text: 'Tarjeta', 'aria-hidden': 'true' })
        ]));
      }
      var t = tabs.filter(function (x) { return x.id === id; })[0];
      if (t) els.bar.appendChild(h('a', { class: 'ap-bar-a', href: t.href, 'data-tab': t.id }, [h('span', { class: 'ap-bar-ico', html: navIcon(t.id) }), h('span', { text: t.label })]));
    });
    navMoreBtn = h('button', { type: 'button', class: 'ap-bar-a ap-bar-more', 'aria-haspopup': 'dialog', 'aria-controls': 'ap-more', 'aria-expanded': 'false' }, [
      h('span', { class: 'ap-bar-ico', html: navIcon('mas') }), h('span', { text: 'Más' })
    ]);
    els.bar.appendChild(navMoreBtn);
    var closeBtn = h('button', { type: 'button', class: 'ap-more-x', 'aria-label': 'Cerrar', html: navIcon('cerrar') });
    var logoutBtn = h('button', { type: 'button', class: 'ap-more-a ap-more-out' }, [h('span', { class: 'ap-more-ico', html: navIcon('salir') }), h('span', { text: 'Cerrar sesión' })]);
    els.more.appendChild(h('div', { class: 'ap-more-card' }, [
      h('div', { class: 'ap-more-head' }, [h('h2', { class: 'ap-more-title', id: 'ap-more-title', text: 'Más secciones' }), closeBtn]),
      h('ul', { class: 'ap-more-list' }, tabs.filter(function (t) { return BAR_TABS.indexOf(t.id) < 0; }).map(function (t) {
        return h('li', null, [h('a', { class: 'ap-more-a', href: t.href, 'data-tab': t.id }, [h('span', { class: 'ap-more-ico', html: navIcon(t.id) }), h('span', { text: t.label })])]);
      })),
      logoutBtn
    ]));
    navMoreBtn.addEventListener('click', function () {
      els.more.showModal();
      navMoreBtn.setAttribute('aria-expanded', 'true');
    });
    els.more.addEventListener('close', function () { navMoreBtn.setAttribute('aria-expanded', 'false'); });
    closeBtn.addEventListener('click', function () { els.more.close(); });
    els.more.addEventListener('click', function (e) {
      if (e.target === els.more) return els.more.close();                      // clic en el fondo
      var a = e.target.closest && e.target.closest('a');
      if (a && !e.defaultPrevented) els.more.close();                           // navegar (si el aviso de cambios sin guardar no lo impide)
    });
    logoutBtn.addEventListener('click', function () { els.more.close(); els.logout.click(); });
    window.addEventListener('resize', function () { if (els.more.open && window.innerWidth >= 900) els.more.close(); });
  })();
  function syncNav(tab) {
    [].forEach.call(document.querySelectorAll('.ap-bar a[data-tab], .ap-more a[data-tab]'), function (a) {
      if (a.getAttribute('data-tab') === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    navMoreBtn.classList.toggle('is-on', BAR_TABS.indexOf(tab) < 0);
  }

  /* ═══════════ ARRANQUE ═══════════ */
  readSession();
  if (session && CONFIGURED) unlockScreen();
})();
