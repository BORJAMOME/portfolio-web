/* Localiza un conjunto del catálogo de datos de la CNMC (CKAN) por su título, no por su número.
   La CNMC renumera los conjuntos al publicar un trimestre (ds_24408 → ds_24521 el 21-12-2026) y la URL guardada daba 404:
   la tarea semanal no publicaba nada. El título se mantuvo. Se busca por título exacto y, si la API no responde o no hay
   exactamente un conjunto con ese título, se usa el volcado guardado (con aviso). Pruebas: tools/cnmc-catalogo.test.mjs */
const API = 'https://catalogodatos.cnmc.es/api/3/action/package_search';
const UA = {'user-agent': 'borjamora.es visor ferroviario (portfolio)'};
const norma = s => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

// De los resultados de package_search: el único conjunto con ese título y su volcado CSV del datastore. null si no es único.
export function elegirRecurso(resultados, titulo) {
  const c = (resultados || []).filter(p => norma(p.title) === norma(titulo));
  if (c.length !== 1) return null;
  const r = (c[0].resources || []).find(x => x.datastore_active && String(x.format).toUpperCase() === 'CSV');
  return r ? {paquete: c[0].name, recurso: r.id, url: 'https://catalogodatos.cnmc.es/datastore/dump/' + r.id} : null;
}

// {titulo, url?} → {paquete, recurso, url, via}. Con url (el último volcado conocido) como respaldo; sin ella, falla si no se encuentra.
export async function resolver({titulo, url}, {fetchJson = defaultFetch, aviso = m => console.warn(m)} = {}) {
  try {
    const hallado = elegirRecurso((await fetchJson(API + '?rows=10&q=' + encodeURIComponent('title:"' + titulo.replace(/"/g, '') + '"'))).result?.results, titulo);
    if (hallado) return {...hallado, via: 'título'};
    aviso('CNMC: no hay un único conjunto titulado «' + titulo + '».');
  } catch (e) { aviso('CNMC: la búsqueda por título falló (' + e.message + ').'); }
  if (!url) throw new Error('CNMC: no se encuentra «' + titulo + '» y no hay URL de respaldo');
  aviso('CNMC: se usa el volcado guardado de «' + titulo + '».');
  return {paquete: null, recurso: url.split('/').pop().split('?')[0], url, via: 'guardado'};
}
async function defaultFetch(url) {
  const r = await fetch(url, {headers: UA});
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
