/* Habitantes de la capa Población (visor-ferroviario/capas/poblacion.json) con el mismo censo que el resto del visor.
   Lee la población municipal del INE de capas/demografia.json y la composición de las áreas de tools/visor/areas-urbanas.json;
   nombres, posición y delimitación no cambian. Así no puede haber dos cifras para la misma ciudad.
     node tools/visor/build-poblacion.mjs [--check] */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),OUT=path.join(ROOT,'visor-ferroviario/capas/poblacion.json');
const read=f=>JSON.parse(fs.readFileSync(path.join(ROOT,f),'utf8'));

// «Alicante/Alacant» y «Alacant/Alicante» son el mismo municipio, y «Castelló de la Plana», una de sus dos formas.
const mismo=(a,b)=>a.split('/').some(x=>b.split('/').includes(x));

export function build(actual,demografia,areas){
  const muni=new Map(demografia.municipalities.features.map(f=>[f.properties.id,f.properties])),fecha=demografia.meta.municipalityDate;
  const habitantes=codes=>codes.reduce((t,c)=>{const m=muni.get(c);if(!m||m.date!==fecha||m.provisional)throw new Error('Sin censo definitivo de '+fecha+' para el municipio '+c);return t+m.population;},0);
  const units=actual.units.map(u=>{
    const codes=u.kind==='area'?areas[u.id]:[u.ine];
    if(!codes?.length)throw new Error('Área sin municipios: '+u.id);
    if(u.kind==='area'&&!codes.some(c=>mismo(muni.get(c).name,u.anchor)))throw new Error(u.name+': '+u.anchor+' no está entre sus municipios');
    return {...u,population:habitantes(codes),municipalities:codes.length};
  });
  const [y,m,d]=fecha.split('-').map(Number),dia=d+' de '+['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'][m-1]+' de '+y;
  const {published,...meta}=actual.meta;   // la fecha de publicación era la del censo anterior
  return {meta:{...meta,reference_date:fecha,label:'Población a '+dia+' · Censo anual de población (INE), definitivo',
    series:'INE · Censo anual de población',series_url:demografia.meta.municipalitySource,api_url:undefined,consulted:demografia.meta.consulted,
    areas:{...meta.areas,note:'Delimitación del Atlas 2025 (datos de 1-1-2024). Población recalculada con el censo a '+d+'-'+m+'-'+y+' sumando todos sus municipios por código INE; cobertura completa en las 76 áreas peninsulares.',
      anchor_rule:'El círculo se ancla en el municipio que era el más poblado del área con el censo a 1-1-2025; no reproduce su perímetro.'}},units};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const out=JSON.stringify(build(read('visor-ferroviario/capas/poblacion.json'),read('visor-ferroviario/capas/demografia.json'),read('tools/visor/areas-urbanas.json').areas));
  if(process.argv.includes('--check')){
    if(fs.readFileSync(OUT,'utf8').trim()!==out){console.error('poblacion.json no sale del censo de demografia.json: node tools/visor/build-poblacion.mjs');process.exit(1);}
    console.log('✓ poblacion.json al día con el censo del visor');
  }else{fs.writeFileSync(OUT,out);const u=JSON.parse(out);console.log(u.meta.label+' · '+u.units.length+' ámbitos');}
}
