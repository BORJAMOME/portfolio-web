/* Trazado de los trenes por la red del IGN: sin saltos, por vías de su ancho y sin rodeos que delaten un corte.
   Datos del repositorio, sin red.  node --test tools/visor/test-red-conectada.mjs */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),J=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));
const S=J('visor-ferroviario/capas/servicios.json'),R=J('tools/visor/servicios/fuentes/red-ign.geojson').features,C=J('tools/visor/servicios/fuentes/conexiones-red.json').conexiones;
const metros=(a,b)=>Math.hypot((a[0]-b[0])*Math.cos((a[1]+b[1])*Math.PI/360),a[1]-b[1])*111195;
const ext=f=>{const c=R[f].geometry.coordinates;return [c[0],c.at(-1)];},largo=l=>l.reduce((s,f)=>s+R[f].properties.length_m,0);
const salto=(f,g)=>Math.min(...ext(f).flatMap(a=>ext(g).map(b=>metros(a,b))));
const ancho=new Map();for(const [k,ids] of Object.entries(J('visor-ferroviario/capas/ancho.json').groups))for(const id of ids)ancho.set('FFCC_TR'+id,k.split('|')[0]);
const via=f=>ancho.get(R[f].properties.id)||String(R[f].properties.nominalgauge||'');   // ancho.json solo completa lo que el IGN no da
const trenes=S.variants.filter(v=>v.legs),nombre=v=>v.origin+'–'+v.destination+' ('+v.id+')';
const est=(v,i)=>S.stations[v.calls[i].s];
const REDONDEO=.05;   // el IGN escribe 13 extremos con la última cifra distinta en cada tramo (1 cm)

test('ningún tren salta de una vía a otra, salvo en las conexiones comprobadas',()=>{
  // Una conexión une dos puntos: vale para cualquier pareja de tramos que acabe en ellos.
  const unida=(f,g)=>C.some(({nodos:[a,b]})=>[[f,g],[g,f]].some(([x,y])=>ext(x).some(p=>metros(p,a)<REDONDEO)&&ext(y).some(p=>metros(p,b)<REDONDEO)));
  const mal=new Map();let uniones=0;
  for(const v of trenes){let antes=null;
    for(const leg of v.legs){if(leg===null){antes=null;continue;}
      for(const f of leg){if(antes!==null&&antes!==f){uniones++;if(salto(antes,f)>REDONDEO&&!unida(antes,f))mal.set(antes+'-'+f,nombre(v)+' '+Math.round(salto(antes,f))+' m');}antes=f;}}}
  assert(uniones>100000,'uniones revisadas: '+uniones);assert.deepEqual([...mal],[]);
});
test('las conexiones son cortas, enlazan extremos reales, citan su prueba y algún tren las usa',()=>{
  const usados=new Set(trenes.flatMap(v=>v.edges));
  for(const c of C){
    c.nodos.forEach((n,i)=>assert(ext(c.tramos[i]).some(p=>metros(p,n)<REDONDEO),c.id+': el nodo '+i+' no es un extremo del tramo '+c.tramos[i]));
    const d=metros(...c.nodos);assert(d>REDONDEO&&d<20,c.id+': '+d+' m');
    assert(c.motivo&&c.lugar&&c.osm.length&&c.osm.every(Number.isInteger),c.id);
    assert(c.nodos.every(n=>[...usados].some(f=>ext(f).some(p=>metros(p,n)<REDONDEO))),c.id+' no la usa ningún tren');
  }
});
test('los Media Distancia no van por vía de 1.435 mm, salvo los que su horario obliga, ni mezclan red ibérica y métrica',()=>{
  const md=trenes.filter(v=>v.published_brand==='Regional');assert(md.length>400,'Regional: '+md.length);
  const H=J('visor-ferroviario/capas/horarios.json'),rapidos=[];
  for(const v of md){
    // Ancho variable: más de 130 km/h en línea recta en una etapa de más de 60 km no cabe en la vía convencional.
    const min=i=>Math.min(...(H.trips[v.id]||[]).map(t=>{const p=H.patterns[t[1]];return p[2*i]-(i?p[2*i-1]:0);}));
    const largas=v.legs.map((l,i)=>[l,metros(est(v,i).coordinates,est(v,i+1).coordinates)/1000,min(i)]).filter(([,km,t])=>km>60&&km/t*60>130);
    if(largas.length){rapidos.push(v);for(const [l] of largas)assert(largo(l.filter(f=>via(f)==='1435'))>.7*largo(l),nombre(v)+' no va por alta velocidad');continue;}
const a=new Set(v.edges.map(via));
    assert(a.has('1668')||a.has('1000')||a.has('narrow')||a.has('mixed'),nombre(v)+' sin ancho conocido');
    assert(!a.has('1435'),nombre(v)+' pasa por vía de 1.435 mm');
    assert(!((a.has('1000')||a.has('narrow'))&&a.has('1668')),nombre(v)+' mezcla anchos');}
  assert(rapidos.length&&rapidos.length<30,'de ancho variable: '+rapidos.length);
});
test('los 15 huecos de la auditoría: en las estaciones contiguas la vía mide menos de 1,5 veces la recta',()=>{
  const huecos=['Catoira','Córdoba-Julio Anguita','Campus Universitario de Rabanales','Vila-seca','Ateca','València-Cabanyal','Callosa de Segura','Matapozuelos','Ávila','Madrid-Nuevos Ministerios','Basurto Hospital','Maçanet-Massanes','Astorga','Xàtiva','Paracuellos-Sabiñán'];
  // Justificadas: la vía real da ese rodeo. Kilómetros por OpenStreetMap, 25-12-2026.
  const reales=new Map([['Astorga – Bembibre',57.9],['Córdoba-Julio Anguita – Jaén',133.8],['València-Cabanyal – València-Estació del Nord',10]]);
  const vistas=new Set(),mal=new Map();
  for(const v of trenes)v.legs.forEach((l,i)=>{const [a,b]=[est(v,i),est(v,i+1)],h=[a.name,b.name].filter(n=>huecos.includes(n));if(!h.length||l===null)return;h.forEach(n=>vistas.add(n));
    const recta=metros(a.coordinates,b.coordinates),par=[a.name,b.name].sort().join(' – ');
    if(reales.has(par))assert(Math.abs(largo(l)/1000-reales.get(par))<1.5,par+': '+largo(l)/1000+' km');
    else if(largo(l)>1.5*recta+1000)mal.set(par,(recta/1000).toFixed(1)+' → '+(largo(l)/1000).toFixed(1)+' km');});
  assert.deepEqual(huecos.filter(n=>!vistas.has(n)),[]);assert.deepEqual([...mal],[]);
});
test('el buscador de rutas mide todos los recorridos sobre la vía, sin rectas',()=>{
  const ctx=vm.createContext({console,atob,Intl,AtlasConfig:{brands:[],services:[]}});ctx.window=ctx;
  for(const f of ['oferta.js','ruta.js'])vm.runInContext(fs.readFileSync(path.join(ROOT,'visor-ferroviario',f),'utf8'),ctx);
  const graph={services:S,rail:J('visor-ferroviario/datos.json').rail.features},mal=[];
  for(const v of trenes)if(v.legs.every(l=>l!==null)){const t=ctx.AtlasRouteCore.legTrace(graph,v,0,v.calls.length-1);if(!t.exact)mal.push(nombre(v)+' '+t.gapKm.toFixed(2)+' '+t.detourKm.toFixed(1));}
  assert.deepEqual(mal,[]);
});
test('ninguna etapa da un rodeo de los que delatan un corte',()=>{
  const mal=new Map();
  for(const v of trenes)v.legs.forEach((l,i)=>{if(!l?.length)return;const r=metros(est(v,i).coordinates,est(v,i+1).coordinates);if(largo(l)>2.2*r+7000)mal.set([est(v,i).name,est(v,i+1).name].sort().join(' – '),(r/1000).toFixed(1)+' → '+(largo(l)/1000).toFixed(1)+' km');});
  assert.deepEqual([...mal],[]);
});
