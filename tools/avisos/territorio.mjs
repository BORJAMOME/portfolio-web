#!/usr/bin/env node
/* Referencia territorial de los avisos de Cercanías y Rodalies: de cada línea (route_id del GTFS) y cada estación (stop_id),
   su núcleo, nombre, municipio, provincia y comunidad.

     node tools/avisos/territorio.mjs            descarga el GTFS de Cercanías y escribe visor-ferroviario/capas/avisos/referencia.json
     node tools/avisos/territorio.mjs --gtfs X   usa un GTFS ya descargado (zip)

   Reglas:
   · núcleo: los dos primeros dígitos del route_id (10 = Madrid…), con el nombre de visor-ferroviario/transit-catalog.json;
   · estaciones de una línea: todas las paradas de sus viajes en el GTFS (stop_times);
   · municipio, provincia y comunidad: el municipio del INE (visor-ferroviario/capas/demografia.json, polígonos de 2026) que
     contiene las coordenadas GTFS de la estación; si la generalización del litoral la deja fuera, el más cercano a ≤ 2 km;
     tools/rutas/municipios-estaciones.json corrige los casos revisados a mano contra los polígonos originales. Una estación sin
     municipio a ≤ 2 km (La Tor de Querol, en Francia) queda «Fuera de España». No se deduce nada del nombre de la estación. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {cachedGtfs} from '../rutas/fuentes.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','..');
const V=path.join(ROOT,'visor-ferroviario');
export const OUT=path.join(V,'capas','avisos','referencia.json');
const GTFS_URL='https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip';
export const FUERA='Fuera de España';
// Terminales en Francia a menos de 2 km de un municipio español: el radio del litoral/frontera las asignaría a Guils de
// Cerdanya y a Portbou. Lista cerrada por stop_id (revisada a mano), no por el nombre.
export const EXTRANJERO={'77310':'La Tor de Querol-Enveig (Francia)','79316':'Cerbère (Francia)'};

const inRing=(p,ring)=>{let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j];
  if((yi>p[1])!==(yj>p[1])&&p[0]<(xj-xi)*(p[1]-yi)/(yj-yi)+xi)c=!c;}return c;};
const metres=(a,b)=>{const R=6371e3,r=Math.PI/180,dl=(b[1]-a[1])*r,dn=(b[0]-a[0])*r,x=Math.sin(dl/2)**2+Math.cos(a[1]*r)*Math.cos(b[1]*r)*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(x));};

/* Localizador de municipios: punto → {id, name, province, community} o null. */
export function localizador(features){
  const items=features.map(f=>{const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
    let b=[180,90,-180,-90];for(const p of polys)for(const [x,y] of p[0])b=[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)];
    return {polys,b,p:f.properties};});
  const porId=new Map(items.map(i=>[i.p.id,i.p]));
  const at=pt=>{
    for(const i of items){if(pt[0]<i.b[0]||pt[0]>i.b[2]||pt[1]<i.b[1]||pt[1]>i.b[3])continue;
      for(const poly of i.polys)if(inRing(pt,poly[0])&&!poly.slice(1).some(h=>inRing(pt,h)))return {...i.p,metodo:'dentro'};}
    let best=null,bm=2000;
    for(const i of items){if(pt[0]<i.b[0]-0.03||pt[0]>i.b[2]+0.03||pt[1]<i.b[1]-0.03||pt[1]>i.b[3]+0.03)continue;
      for(const poly of i.polys)for(const v of poly[0]){const m=metres(pt,v);if(m<bm){bm=m;best=i;}}}
    return best?{...best.p,metodo:'cercano'}:null;};
  return {at,porId};
}

/* G: GTFS de Cercanías (cachedGtfs); features: municipios del INE; correcciones: {stop_id:{municipio}}; nucleos: {'10':'Madrid'}. */
export function construir(G,features,correcciones,nucleos){
  const loc=localizador(features),estaciones={},lineas={};
  for(const s of G.stops){const c=[+s.stop_lon,+s.stop_lat];if(!Number.isFinite(c[0])||!Number.isFinite(c[1])||(!c[0]&&!c[1]))continue;
    const fix=correcciones[s.stop_id]?.municipio,m=EXTRANJERO[s.stop_id]?null:fix?{...loc.porId.get(fix),metodo:'corregido'}:loc.at(c);
    estaciones[s.stop_id]={n:s.stop_name.trim(),c:c.map(x=>+x.toFixed(5)),
      ...(m?.id?{m:m.id,mn:m.name,p:m.province,ca:m.community,metodo:m.metodo}:{p:FUERA,ca:FUERA,metodo:'fuera'}),nucleos:[]};}
  const rutaDeViaje=new Map(G.trips.map(t=>[t.trip_id,t.route_id])),paradas=new Map();
  const st=G.stop_times;
  for(let i=0;i<st.trip_id.length;i++){const r=rutaDeViaje.get(st.trip_id[i]);if(!r)continue;let s=paradas.get(r);if(!s)paradas.set(r,s=new Set());s.add(st.stop_id[i]);}
  for(const r of G.routes){if(r.route_type==='3')continue;   // autobuses de sustitución: no son líneas ferroviarias
    const n=r.route_id.slice(0,2),est=[...(paradas.get(r.route_id)||[])].filter(x=>estaciones[x]).sort();
    lineas[r.route_id]={nucleo:n,l:r.route_short_name.trim(),nombre:r.route_long_name.replace(/\s+/g,' ').trim(),estaciones:est};
    for(const x of est)if(!estaciones[x].nucleos.includes(n))estaciones[x].nucleos.push(n);}
  for(const e of Object.values(estaciones))e.nucleos.sort();
  const usados=new Set(Object.values(lineas).map(l=>l.nucleo));
  return {version:1,nucleos:Object.fromEntries([...usados].sort().map(n=>[n,nucleos[n]||('Núcleo '+n)])),lineas,estaciones};
}

async function main(){
  const arg=process.argv.indexOf('--gtfs');let zip=arg>0?process.argv[arg+1]:null;
  if(!zip){zip=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'avisos-gtfs-')),'cercanias.zip');
    const r=await fetch(GTFS_URL,{headers:{'user-agent':'borjamora.es visor ferroviario (portfolio)'},signal:AbortSignal.timeout(120000)});
    if(!r.ok)throw new Error('HTTP '+r.status+' en '+GTFS_URL);fs.writeFileSync(zip,Buffer.from(await r.arrayBuffer()));}
  const G=cachedGtfs(zip);
  const features=JSON.parse(fs.readFileSync(path.join(V,'capas','demografia.json'),'utf8')).municipalities.features;
  const correcciones=JSON.parse(fs.readFileSync(path.join(ROOT,'tools','rutas','municipios-estaciones.json'),'utf8')).estaciones;
  const nucleos=Object.fromEntries(JSON.parse(fs.readFileSync(path.join(V,'transit-catalog.json'),'utf8')).networks.filter(n=>n.id.startsWith('renfe-')).map(n=>[n.id.slice(6),n.name]));
  const ref=construir(G,features,correcciones,nucleos);
  const fechas=(G.calendar||[]).flatMap(c=>[c.start_date,c.end_date]).filter(Boolean).sort();
  const out={...ref,fuente:{label:'Renfe · GTFS Cercanías',licence:'CC BY 4.0 · Origen de los datos: Renfe Operadora',url:GTFS_URL,
    vigencia:fechas.length?[fechas[0],fechas.at(-1)]:null,municipios:'INE · capas/demografia.json',generado_con:'tools/avisos/territorio.mjs'}};
  fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,JSON.stringify(out)+'\n');
  const est=Object.values(out.estaciones),cuenta=k=>est.filter(e=>e.metodo===k).length;
  console.log('Escrito',path.relative(ROOT,OUT),'·',Object.keys(out.lineas).length,'líneas ·',est.length,'estaciones (dentro',cuenta('dentro')+', cercano',cuenta('cercano')+', corregido',cuenta('corregido')+', fuera',cuenta('fuera')+')');
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1]))await main();
