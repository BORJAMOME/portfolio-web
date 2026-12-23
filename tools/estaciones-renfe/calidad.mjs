/* ═══════════════════════════════════════════════
   tools/estaciones-renfe/calidad.mjs: revisión de calidad del listado de estaciones (la usa build.mjs)
   ─────────────────────────────────────────────────
   Corrige solo lo que se puede demostrar y deja constancia de todo en «avisos»:
   · CP vacío, «00000» o con un prefijo que no es el de su provincia → se sustituye por el CP que da CartoCiudad (IGN)
     en las coordenadas de la estación, SOLO si el municipio del IGN coincide con la población de Renfe.
   · Provincia distinta de la del IGN con el MISMO municipio → se corrige la provincia (p. ej. Salou está en Tarragona).
   · Municipio distinto del del IGN → se mide lo lejos que queda el término que publica Renfe (municipios.mjs). A más de
     LEJOS km y con el mismo CP en las dos fuentes, es un error y se corrige (San Rafael, en Segovia, figuraba en Castro del
     Río). Más cerca es una estación junto al límite entre términos: no se corrige y queda el aviso.
   · Correcciones manuales con motivo y fuente en correcciones.json (p. ej. estaciones fuera de España).
   · Avisos sin corrección: población «DESCONOCIDO», dirección vacía o solo «S/N», CP sin fuente para completarlo,
     coordenadas idénticas a las de otra estación.
   Resultado por estación: calidad = «Corregido» · «Revisar» (queda algo sin resolver) · «Corregido y revisar» · «Sin incidencias».
   Funciones puras: sin red ni disco (la caché de CartoCiudad la lee build.mjs).
   ═══════════════════════════════════════════════ */

const CP_PROV = { '01': 'ARABA/ÁLAVA', '02': 'ALBACETE', '03': 'ALICANTE/ALACANT', '04': 'ALMERÍA', '05': 'ÁVILA', '06': 'BADAJOZ', '07': 'BALEARS, ILLES', '08': 'BARCELONA', '09': 'BURGOS', '10': 'CÁCERES', '11': 'CÁDIZ', '12': 'CASTELLÓN/CASTELLÓ', '13': 'CIUDAD REAL', '14': 'CÓRDOBA', '15': 'CORUÑA, A', '16': 'CUENCA', '17': 'GIRONA', '18': 'GRANADA', '19': 'GUADALAJARA', '20': 'GIPUZKOA', '21': 'HUELVA', '22': 'HUESCA', '23': 'JAÉN', '24': 'LEÓN', '25': 'LLEIDA', '26': 'RIOJA, LA', '27': 'LUGO', '28': 'MADRID', '29': 'MÁLAGA', '30': 'MURCIA', '31': 'NAVARRA', '32': 'OURENSE', '33': 'ASTURIAS', '34': 'PALENCIA', '35': 'PALMAS, LAS', '36': 'PONTEVEDRA', '37': 'SALAMANCA', '38': 'SANTA CRUZ DE TENERIFE', '39': 'CANTABRIA', '40': 'SEGOVIA', '41': 'SEVILLA', '42': 'SORIA', '43': 'TARRAGONA', '44': 'TERUEL', '45': 'TOLEDO', '46': 'VALENCIA/VALÈNCIA', '47': 'VALLADOLID', '48': 'BIZKAIA', '49': 'ZAMORA', '50': 'ZARAGOZA', '51': 'CEUTA', '52': 'MELILLA' };

const plain = (s) => String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9,/ ]/g, ' ').replace(/\s+/g, ' ').trim();
/* «CORUÑA, A» y «A Coruña», «Alacant/Alicante» y «ALICANTE/ALACANT» → mismas variantes */
function variants(s) {
  return plain(s).split('/').map((p) => {
    const m = /^(.*), (EL|LA|LOS|LAS|L|A|O|OS|AS|ELS|LES|SES|ES)$/.exec(p.trim());
    return (m ? m[2] + ' ' + m[1] : p).replace(/[,\s]+/g, '');
  });
}
export function same(a, b) { const va = variants(a); return variants(b).some((x) => x && va.includes(x)); }
/* municipio: Renfe escribe «ROMERAL (EL)» o «ELCHE/ELX»; el IGN «Elx/Elche» */
export function sameMuni(renfe, ign) { return same(String(renfe).replace(/\s*\((EL|LA|LOS|LAS|L'|A|O|OS|AS|ELS|LES)\)\s*$/i, (m, a) => ', ' + a), ign); }
/* nombre del IGN → forma de Renfe (para escribir la provincia corregida) */
function provRenfe(ign) { for (const p of Object.values(CP_PROV)) if (same(p, ign)) return p; return null; }

/**
 * @param rows   filas como objetos con las claves de las columnas (se modifican)
 * @param carto  { codigo: { found, cp, muni, prov } } (caché de CartoCiudad)
 * @param muni   { km(lon, lat, test) } de municipios.mjs
 * @param manual { codigo: { campo: valor, motivo, fuente } } (correcciones.json)
 */
const LEJOS = 3;
export function revisar(rows, carto, manual, muni) {
  const byPos = {};
  rows.forEach((r) => { const k = r.lat + ',' + r.lon; (byPos[k] = byPos[k] || []).push(r); });
  const resumen = { corregidas: 0, revisar: 0, porTipo: {} };
  const cuenta = (t) => { resumen.porTipo[t] = (resumen.porTipo[t] || 0) + 1; };

  rows.forEach((r) => {
    const fix = [], warn = [];
    const m = manual[r.codigo];
    if (m) {
      for (const [k, v] of Object.entries(m)) {
        if (k === 'motivo' || k === 'fuente') continue;
        if (!(k in r)) throw new Error('correcciones.json: campo desconocido «' + k + '» en ' + r.codigo);
        fix.push(label(k) + ' (Renfe publica «' + ((r._pub && r._pub[k]) || r[k] || 'vacío') + '»): ' + m.motivo + (m.fuente ? ' Fuente: ' + m.fuente + '.' : ''));
        r[k] = v; cuenta('manual');
      }
    }
    const c = r.pais === 'ESPAÑA' ? carto[r.codigo] : null;
    if (!r.provincia && r.pais === 'ESPAÑA') {   // las listas por servicio dejan a veces la provincia vacía
      const p = c && c.found ? provRenfe(c.prov) : null;
      if (p) { fix.push('Provincia completada (Renfe no la publica): ' + c.prov + ' según CartoCiudad (IGN) en las coordenadas de la estación.'); r.provincia = p; cuenta('provincia'); }
      else { warn.push('Sin provincia: Renfe no la publica y CartoCiudad (IGN) no encuentra dirección en sus coordenadas.'); cuenta('provincia-sin'); }
    }
    if (c && c.found) {
      let muniOk = sameMuni(r.poblacion, c.muni);
      if (!muniOk && r.poblacion && !/^DESCONOCID/.test(r.poblacion)) {
        const km = muni.km(r.lon, r.lat, (n) => sameMuni(r.poblacion, n)), p = provRenfe(c.prov), ign = c.muni.replace(/"/g, "'");
        if (km !== null && km > LEJOS && p && r.cp && r.cp === c.cp) {
          fix.push('Población corregida (Renfe publica «' + r.poblacion + (same(r.provincia, c.prov) ? '' : ', ' + r.provincia) + '», a ' + Math.round(km) + ' km): las coordenadas y el CP ' + c.cp + ' son de ' + ign + ' (' + c.prov + ') según CartoCiudad (IGN).');
          r.poblacion = ign.toUpperCase(); r.provincia = p; muniOk = true; cuenta('poblacion-corregida');
        } else if (same(r.provincia, c.prov)) {
          warn.push('Las coordenadas caen en ' + ign + ' según CartoCiudad (IGN), no en ' + r.poblacion + (km === null ? ': nombre que no coincide con ningún municipio actual.' : ': estación junto al límite entre términos o dato impreciso.')); cuenta(km === null ? 'municipio-nombre' : 'limite');
        }
      }
      if (!same(r.provincia, c.prov)) {
        const p = provRenfe(c.prov);
        if (muniOk && p) { fix.push('Provincia corregida (Renfe publica «' + r.provincia + '»): ' + c.muni + ' está en ' + c.prov + ' según CartoCiudad (IGN).'); r.provincia = p; cuenta('provincia'); }
        else { warn.push('Las coordenadas caen en ' + c.muni + ' (' + c.prov + '), no en ' + r.poblacion + ' (' + r.provincia + '): estación en el límite entre términos o coordenada imprecisa.'); cuenta('limite'); }
      }
      const cpMal = !r.cp || /^0+$/.test(r.cp) || CP_PROV[r.cp.slice(0, 2)] !== r.provincia;
      if (cpMal) {
        if (muniOk && c.cp && CP_PROV[c.cp.slice(0, 2)] === r.provincia) { fix.push('CP corregido (Renfe publica «' + (r.cp || 'vacío') + '»): ' + c.cp + ' según CartoCiudad (IGN) en las coordenadas de la estación.'); r.cp = c.cp; cuenta('cp'); }
        else { warn.push(r.cp ? 'CP «' + r.cp + '» que no corresponde a la provincia y sin fuente para corregirlo.' : 'Sin código postal: Renfe no lo publica y no hay fuente fiable para completarlo.'); cuenta('cp-sin'); }
      }
    } else if (r.pais === 'ESPAÑA' && (!r.cp || /^0+$/.test(r.cp))) {
      warn.push('Sin código postal: Renfe no lo publica y CartoCiudad (IGN) no encuentra dirección en sus coordenadas.'); cuenta('cp-sin');
    }
    if (/^DESCONOCID/.test(r.poblacion)) { warn.push('Población «' + r.poblacion + '» en el fichero de Renfe.'); cuenta('poblacion'); }
    if (!r.direccion || /^S\s*\/?\s*N\.?$/i.test(r.direccion)) { warn.push(r.direccion ? 'Dirección incompleta: solo «' + r.direccion + '».' : 'Sin dirección.'); cuenta('direccion'); }
    const twins = byPos[r.lat + ',' + r.lon].filter((x) => x !== r);
    if (twins.length) { warn.push('Mismas coordenadas que ' + twins.map((x) => x.estacion + ' (' + x.codigo + ')').join(', ') + ': probablemente otro punto comercial del mismo edificio.'); cuenta('coordenadas'); }

    r.calidad = fix.length && warn.length ? 'Corregido y revisar' : warn.length ? 'Revisar' : fix.length ? 'Corregido' : 'Sin incidencias';
    r.avisos = fix.concat(warn).join(' · ');
    if (fix.length) resumen.corregidas++;
    if (warn.length) resumen.revisar++;
  });
  return resumen;
}
function label(k) { return { pais: 'País corregido', provincia: 'Provincia corregida', poblacion: 'Población corregida', cp: 'CP corregido', direccion: 'Dirección corregida', lat: 'Latitud corregida', lon: 'Longitud corregida' }[k] || k + ' corregido'; }
