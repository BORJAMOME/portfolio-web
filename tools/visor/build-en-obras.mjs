#!/usr/bin/env node
/* Tramos del IGN que aún no están abiertos (visor-ferroviario/capas/en-obras.json).
   El IGN dibuja como vía, con ancho y electrificación, trazados en obras o en proyecto y no publica su estado.
   Aquí se separan de la red existente:
     1. candidatos: sin línea ni red identificada (sin `st`), de ancho estándar o mixto y SIN NINGÚN TREN en los
        horarios publicados (trafico-tramos.json);
     2. los que siguen, en paralelo y a menos de 300 m, un corredor en obras o en proyecto de Hermes (Ministerio);
     3. el resto de un trazado continuo de candidatos cuando al menos un tercio ya cumple el punto 2 y no se aleja más de
        2 km (el IGN y Hermes no dibujan igual algunas variantes);
     4. los de la lista con fuente oficial de tools/visor/obras.json. El trazador de rutas no pasa por ellos
        (servicios/red_grafo.py), así que aquí no se mira si llevan trenes: la prueba falla si los llevan;
     5. los trozos sin atributos que cuelgan de un tramo marcado, a menos de 100 m del corredor.
   El visor no los dibuja como vía abierta: los de los puntos 2 y 3 ya están representados por la línea de Hermes y los del 4
   se dibujan con el mismo trazo de obra. No se cuentan dos veces.
     node tools/visor/build-en-obras.mjs [--check] */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {huella} from '../rutas/huella-red.mjs';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),V=path.join(ROOT,'visor-ferroviario');
const OUT=path.join(V,'capas/en-obras.json'),J=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const MAX=.3,MAX_SIN=.1,MAX_CONTINUO=2,ANGULO=25,CELDA=.02,RAD=Math.PI/180,KY=111.195;

/* Distancia (km) y ángulo (0–90°) de un tramo al corredor más próximo, medidos en su punto medio. */
export function buscador(corredores){
  const segs=[],grid=new Map();
  for(const f of corredores)for(const l of f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates)for(let i=1;i<l.length;i++){
    const a=l[i-1],b=l[i],n=segs.push([a,b,f])-1,c=(k,s)=>Math.floor(Math[s](a[k],b[k])/CELDA);
    for(let x=c(0,'min')-1;x<=c(0,'max')+1;x++)for(let y=c(1,'min')-1;y<=c(1,'max')+1;y++){const k=x+','+y;(grid.get(k)??grid.set(k,[]).get(k)).push(n);}
  }
  return coords=>{
    const m=Math.max(1,Math.floor(coords.length/2)),q0=coords[m-1],q1=coords[m],p=[(q0[0]+q1[0])/2,(q0[1]+q1[1])/2],kx=KY*Math.cos(p[1]*RAD);
    let best={km:Infinity};
    for(const n of grid.get(Math.floor(p[0]/CELDA)+','+Math.floor(p[1]/CELDA))||[]){
      const [a,b,f]=segs[n],ax=(a[0]-p[0])*kx,ay=(a[1]-p[1])*KY,dx=(b[0]-a[0])*kx,dy=(b[1]-a[1])*KY,L=dx*dx+dy*dy;
      const t=L?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/L)):0,km=Math.hypot(ax+t*dx,ay+t*dy);
      if(km>=best.km)continue;
      const ux=(q1[0]-q0[0])*kx,uy=(q1[1]-q0[1])*KY,n2=Math.hypot(ux,uy)*Math.sqrt(L);
      best={km,f,angulo:n2?Math.acos(Math.min(1,Math.abs(ux*dx+uy*dy)/n2))/RAD:0};
    }
    return best;
  };
}
export function construir({rail,corredores,trafico,obras}){
  const near=buscador(corredores.filter(f=>f.properties.status!=='service')),conTrenes=new Set(trafico.tramos.filter(t=>t.slice(1).some(n=>n>0)).map(t=>t[0]));
  const candidatos=new Map(),porNodo=new Map(),hermes=new Set(),propias=obras.map(()=>new Set()),libre=i=>!rail[i].properties.st&&!conTrenes.has(i);
  const en=(c,[x0,y0,x1,y1])=>c.every(p=>p[0]>=x0&&p[0]<=x1&&p[1]>=y0&&p[1]<=y1),nodo=c=>c[0].toFixed(5)+','+c[1].toFixed(5),nodos=new Set(),ext=c=>[nodo(c[0]),nodo(c.at(-1))];
  rail.forEach((f,i)=>{
    const p=f.properties,c=f.geometry.coordinates;
    if(p.st||!p.attr||!['standard','notApplicable'].includes(p.gauge_category))return;
    const k=obras.findIndex(o=>en(c,o.caja));
    if(k>=0){propias[k].add(i);return;}
    if(!libre(i))return;
    const n=near(c);candidatos.set(i,n.km);
    for(const e of ext(c))(porNodo.get(e)??porNodo.set(e,[]).get(e)).push(i);
    if(n.km<=MAX&&n.angulo<=ANGULO)hermes.add(i);
  });
  const largo=l=>l.reduce((t,i)=>t+rail[i].properties.length_m,0),visto=new Set();
  for(const i of candidatos.keys()){
    if(visto.has(i))continue;
    const grupo=[i];visto.add(i);
    for(let k=0;k<grupo.length;k++)for(const e of ext(rail[grupo[k]].geometry.coordinates))for(const o of porNodo.get(e))if(!visto.has(o)){visto.add(o);grupo.push(o);}
    if(largo(grupo.filter(x=>hermes.has(x)))>=largo(grupo)/3)for(const x of grupo)if(candidatos.get(x)<=MAX_CONTINUO)hermes.add(x);
  }
  for(const s of [hermes,...propias])for(const i of s)for(const e of ext(rail[i].geometry.coordinates))nodos.add(e);
  // Trozos sin atributos (nudos y ramales de la propia obra), encadenados a lo ya marcado.
  const sueltos=rail.map((f,i)=>i).filter(i=>libre(i)&&!rail[i].properties.attr);
  for(let cambia=true;cambia;){cambia=false;for(const i of sueltos){const c=rail[i].geometry.coordinates;if(hermes.has(i)||!ext(c).some(e=>nodos.has(e))||near(c).km>MAX_SIN)continue;hermes.add(i);for(const e of ext(c))nodos.add(e);cambia=true;}}
  const saltos=s=>{let a=0;return [...s].sort((x,y)=>x-y).map(i=>{const d=i-a;a=i;return d;});};
  const km=s=>Math.round([...s].reduce((t,i)=>t+(rail[i].properties.attr?rail[i].properties.length_m:0),0)/100)/10;
  return {version:1,generado_con:'tools/visor/build-en-obras.mjs',red:rail.length,network:huella(rail),
    nota:'Tramos del IGN sin abrir, por su posición en datos.json (saltos acumulados). `hermes`: ya representados por la línea de obra o proyecto de capas/corredores.geojson. `obras`: solo en el IGN, con su fuente.',
    hermes:{km:km(hermes),tramos:saltos(hermes)},obras:obras.map(({caja,...o},k)=>({...o,km:km(propias[k]),tramos:saltos(propias[k])}))};
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
  const r=construir({rail:J(path.join(V,'datos.json')).rail.features,corredores:J(path.join(V,'capas/corredores.geojson')).features,trafico:J(path.join(V,'capas/trafico-tramos.json')),obras:J(path.join(ROOT,'tools/visor/obras.json')).obras});
  const txt=JSON.stringify(r)+'\n';
  if(process.argv.includes('--check')){if(!fs.existsSync(OUT)||fs.readFileSync(OUT,'utf8').replace(/\r\n/g,'\n')!==txt){console.error('✖ capas/en-obras.json no está al día: node tools/visor/build-en-obras.mjs');process.exit(1);}console.log('✓ capas/en-obras.json al día');}
  else fs.writeFileSync(OUT,txt);
  console.log('Hermes '+r.hermes.km+' km en '+r.hermes.tramos.length+' tramos · '+r.obras.map(o=>o.nombre+' '+o.km+' km en '+o.tramos.length).join(' · '));
}
