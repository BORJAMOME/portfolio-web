#!/usr/bin/env node
/* Dimensiones de cada aviso para la tabla: servicio, núcleo, líneas, estaciones, municipios, provincias, comunidades, ámbito, tipo y causa.

     node tools/avisos/enriquecer.mjs informe    cobertura de las reglas sobre los avisos guardados (no escribe nada)

   Territorio de un aviso:
   · avisos de estación (stopId): la estación y su municipio;
   · avisos de línea (routeId): todas las estaciones por las que pasa la línea según el GTFS. Un aviso de la C5 «afecta» a todos
     los municipios de la C5 aunque el texto hable de un tramo: el feed no dice el tramo y no se deduce del texto;
   · por eso las cuentas por municipio, provincia o comunidad NO son aditivas: un aviso cuenta en cada territorio que toca.
   Ámbito: «Estación» (solo estaciones), «Línea» (algunas líneas de un núcleo), «Núcleo» (todas las líneas del núcleo que tienen
   viajes en el GTFS) o «Varios núcleos». Un route_id que ya no está en el GTFS se interpreta por su forma (10T0017C5 → núcleo 10,
   línea C5) y queda sin estaciones. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {clasificar,TIPOS,OTROS,CAUSAS} from './tipos.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','..');
const DIR=path.join(ROOT,'visor-ferroviario','capas','avisos');
const uniq=a=>[...new Set(a.filter(Boolean))].sort((x,y)=>x.localeCompare(y,'es'));

export function lineaDe(routeId,ref){
  const l=ref.lineas[routeId];if(l)return {...l,id:routeId};
  const m=/^(\d\d)T\d{4}(.+)$/.exec(routeId);if(!m)return null;
  // Variante que ya no está en el GTFS: se toman las estaciones de las variantes vigentes de la misma línea del mismo núcleo.
  const misma=Object.values(ref.lineas).filter(x=>x.nucleo===m[1]&&x.l===m[2]);
  return {id:routeId,nucleo:m[1],l:m[2],nombre:misma[0]?.nombre||null,estaciones:[...new Set(misma.flatMap(x=>x.estaciones))].sort(),fueraGtfs:true};
}

export function enriquecer(aviso,ref){
  const texto=aviso.textos?.at(-1)?.texto||'';
  const lineas=(aviso.lineas||[]).map(r=>lineaDe(r,ref)).filter(Boolean);
  const estIds=new Set(aviso.estaciones||[]);for(const l of lineas)for(const e of l.estaciones)estIds.add(e);
  const est=[...estIds].map(id=>ref.estaciones[id]).filter(Boolean);
  const nucCod=uniq([...lineas.map(l=>l.nucleo),...(aviso.estaciones||[]).flatMap(id=>ref.estaciones[id]?.nucleos||[])]);
  const nucleo=c=>ref.nucleos[c]||('Núcleo '+c);
  // Líneas con viajes por núcleo, para saber si el aviso cubre el núcleo entero.
  const delNucleo=c=>uniq(Object.values(ref.lineas).filter(l=>l.nucleo===c&&l.estaciones.length).map(l=>l.l));
  let ambito='Sin ubicar';
  if(lineas.length){const porN=nucCod.map(c=>({c,todas:delNucleo(c),aqui:uniq(lineas.filter(l=>l.nucleo===c).map(l=>l.l))}));
    ambito=nucCod.length>1?'Varios núcleos':porN[0].todas.length&&porN[0].todas.every(x=>porN[0].aqui.includes(x))?'Núcleo':'Línea';}
  else if(estIds.size)ambito='Estación';
  const sinUbicar=(aviso.estaciones||[]).filter(id=>!ref.estaciones[id]).length+lineas.filter(l=>l.fueraGtfs).length;
  return {...clasificar(texto),
    servicio:uniq(nucCod.map(c=>c==='51'?'Rodalies':'Cercanías')),
    nucleos:uniq(nucCod.map(nucleo)),
    lineas:uniq(lineas.map(l=>l.l+' · '+nucleo(l.nucleo))),
    ambito,
    estaciones:uniq((aviso.estaciones||[]).map(id=>ref.estaciones[id]?.n||id)),
    estacionesAfectadas:est.length,
    municipios:uniq(est.filter(e=>e.mn).map(e=>e.mn+' ('+e.p+')')),
    provincias:uniq(est.map(e=>e.p)),
    comunidades:uniq(est.map(e=>e.ca)),
    sinUbicar};
}

function informe(){
  const ref=JSON.parse(fs.readFileSync(path.join(DIR,'referencia.json'),'utf8'));
  const avisos={};for(const f of fs.readdirSync(DIR).filter(f=>/^\d{4}-\d\d\.json$/.test(f)).sort())Object.assign(avisos,JSON.parse(fs.readFileSync(path.join(DIR,f),'utf8')).avisos);
  const filas=Object.values(avisos).map(a=>({a,e:enriquecer(a,ref)})),n=filas.length,pct=x=>(100*x/n).toFixed(1)+' %';
  const tabla=(titulo,lista,campo)=>{console.log('\n'+titulo);for(const [k,label] of lista){const c=filas.filter(f=>f.e[campo]===k).length;if(c)console.log('  '+label.padEnd(44)+String(c).padStart(5)+'  '+pct(c));}};
  console.log('Avisos guardados:',n);
  tabla('Tipo',[...TIPOS,OTROS],'tipo');
  tabla('Causa (cuando el texto la dice)',[...CAUSAS,[null,'Sin causa en el texto']],'causa');
  const cuenta=f=>filas.filter(f).length;
  console.log('\nTerritorio');
  console.log('  con núcleo'.padEnd(46)+String(cuenta(f=>f.e.nucleos.length)).padStart(5)+'  '+pct(cuenta(f=>f.e.nucleos.length)));
  console.log('  con provincia'.padEnd(46)+String(cuenta(f=>f.e.provincias.length)).padStart(5)+'  '+pct(cuenta(f=>f.e.provincias.length)));
  console.log('  con municipio'.padEnd(46)+String(cuenta(f=>f.e.municipios.length)).padStart(5)+'  '+pct(cuenta(f=>f.e.municipios.length)));
  console.log('  con algún código fuera del GTFS'.padEnd(46)+String(cuenta(f=>f.e.sinUbicar)).padStart(5));
  for(const k of ['Estación','Línea','Núcleo','Varios núcleos','Sin ubicar'])console.log('  ámbito '+k.padEnd(38)+String(cuenta(f=>f.e.ambito===k)).padStart(5));
  const otros=filas.filter(f=>f.e.tipo==='otros');
  if(otros.length){console.log('\nSin tipo (revisar reglas):');for(const f of otros.slice(0,30))console.log('  · '+f.a.textos.at(-1).texto.replace(/\s+/g,' ').slice(0,140));}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  if(process.argv[2]==='informe')informe();else{console.error('Uso: enriquecer.mjs informe');process.exit(2);}
}
