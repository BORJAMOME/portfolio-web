/* Asigna estaciones a municipios por geometría y prepara la oferta municipal de la semana.
   node tools/visor/build-cruces.mjs [--check]. No llama a servicios externos. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=rel=>JSON.parse(fs.readFileSync(path.join(root,rel),'utf8'));
export const containsRing=(pt,ring)=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>pt[1])!==(b[1]>pt[1])&&pt[0]<(b[0]-a[0])*(pt[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;};
export const polygons=g=>g.type==='Polygon'?[g.coordinates]:g.coordinates;
export function bounds(g){const b=[Infinity,Infinity,-Infinity,-Infinity];for(const p of polygons(g))for(const [x,y]of p[0]){b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);}return b;}
export function contains(pt,g,b=bounds(g)){return pt[0]>=b[0]&&pt[0]<=b[2]&&pt[1]>=b[1]&&pt[1]<=b[3]&&polygons(g).some(p=>containsRing(pt,p[0])&&!p.slice(1).some(r=>containsRing(pt,r)));}
export function centroid(g){
  let best=null,largest=-1;
  for(const polygon of polygons(g)){
    let area=0,x=0,y=0;
    polygon.forEach((ring,index)=>{let a=0,cx=0,cy=0;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const d=ring[j][0]*ring[i][1]-ring[i][0]*ring[j][1];a+=d;cx+=(ring[j][0]+ring[i][0])*d;cy+=(ring[j][1]+ring[i][1])*d;}if(!a)return;const weight=(index===0?1:-1)*Math.abs(a)/2;area+=weight;x+=weight*cx/(3*a);y+=weight*cy/(3*a);});
    if(area>0&&area>largest){largest=area;best=[x/area,y/area];}
  }
  return best;
}
export function distance(a,b){const rad=Math.PI/180,dy=(b[1]-a[1])*rad,dx=(b[0]-a[0])*rad,h=Math.sin(dy/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dx/2)**2;return 6371*2*Math.atan2(Math.sqrt(Math.min(1,h)),Math.sqrt(Math.max(0,1-h)));}
export function build(){
  const demo=read('visor-ferroviario/capas/demografia.json'),offer=read('visor-ferroviario/capas/estaciones-oferta.json'),corrections=read('tools/rutas/municipios-estaciones.json').estaciones;
  const foreign=new Set(read('visor-ferroviario/capas/oferta.json').estaciones.filter(s=>s.ca==='Fuera de España').map(s=>String(s.k)));
  const excluded=new Set(['07','35','38','51','52']);
  const municipalities=demo.municipalities.features.map(f=>({p:f.properties,g:f.geometry,b:bounds(f.geometry),c:centroid(f.geometry)}));
  const rows=Object.fromEntries(municipalities.map(m=>[m.p.id,{center:m.c.map(v=>+v.toFixed(5)),covered:!excluded.has(m.p.id.slice(0,2)),calls:[0,0,0],stations:[0,0,0],nearest:[null,null,null]}]));
  const unmatched=[],stations=[],seen=new Set();
  for(const ficha of offer.fichas){
    const [code,name,lon,lat]=offer.estaciones[ficha[0]],point=[lon,lat],counts=ficha.slice(1,4);
    if(seen.has(String(code)))throw Error('Estación repetida: '+code);seen.add(String(code));
    if(foreign.has(String(code)))continue;
    let municipality=municipalities.find(m=>contains(point,m.g,m.b));
    const correction=corrections[String(code)];
    if(!municipality&&correction){if(distance(point,correction.coordenadas)>.001)throw Error('La estación ha cambiado de coordenadas: '+code);municipality=municipalities.find(m=>m.p.id===correction.municipio);}
    if(!municipality){if(lon>=-10&&lon<=4.5&&lat>=35.8&&lat<=44)unmatched.push({code,name,coordinates:point});continue;}
    stations.push({point,counts,id:municipality.p.id});
    const row=rows[municipality.p.id];if(!row.covered)continue;
    counts.forEach((n,k)=>{if(!Number.isInteger(n)||n<0)throw Error('Paradas inválidas: '+code);row.calls[k]+=n;if(n>0)row.stations[k]++;});
  }
  if(unmatched.length)throw Error('Estaciones sin municipio: '+JSON.stringify(unmatched));
  for(const m of municipalities){const row=rows[m.p.id];if(!row.covered)continue;for(let k=0;k<3;k++){let nearest=Infinity;for(const station of stations)if(station.counts[k]>0)nearest=Math.min(nearest,distance(m.c,station.point));row.nearest[k]=Number.isFinite(nearest)?+nearest.toFixed(3):null;}}
  const hash=rel=>createHash('sha256').update(fs.readFileSync(path.join(root,rel),'utf8').replace(/\r\n/g,'\n')).digest('hex').slice(0,16);
  return {meta:{version:1,reference:offer.referencia,universe:offer.universo,sources:offer.fuentes,assignedStations:stations.length,
    method:'Paradas programadas sumadas en las estaciones del término municipal, por día de referencia. Un tren puede contar en varias estaciones. Distancia en línea recta desde el centroide del polígono mayor a una estación con servicio. No es acceso por carretera ni distancia por residente.',
    scope:'Muestra peninsular de horarios integrados de Renfe, OUIGO e iryo. Fuera de la Península se conserva sin dato. Los ceros peninsulares significan cero paradas registradas en esta muestra; quedan fuera operadores autonómicos, metros y tranvías.',
    inputs:{offer:hash('visor-ferroviario/capas/estaciones-oferta.json'),scope:hash('visor-ferroviario/capas/oferta.json'),municipalities:hash('visor-ferroviario/capas/demografia.json'),corrections:hash('tools/rutas/municipios-estaciones.json')}},rows};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const target=path.join(root,'visor-ferroviario/capas/cruces-oferta.json'),content=JSON.stringify(build())+'\n';
  if(process.argv.includes('--check')){if(!fs.existsSync(target)||fs.readFileSync(target,'utf8').replace(/\r\n/g,'\n')!==content)throw Error('Regenera: node tools/visor/build-cruces.mjs');console.log('✓ oferta municipal de Cruces al día');}
  else{fs.writeFileSync(target,content);console.log('✓ cruces-oferta.json');}
}
