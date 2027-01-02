/* Ficha de línea (U-01): capas/lineas.json contra el catálogo de Adif y la red, y la lógica de linea.js.
     node --test tools/visor/test-linea.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {comprobarRed} from '../rutas/huella-red.mjs';
import {loadRed} from '../rutas/red.mjs';
const V=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../visor-ferroviario'),J=f=>JSON.parse(fs.readFileSync(path.join(V,f),'utf8')),req=createRequire(import.meta.url);
const L=req(path.join(V,'linea.js')),{lineKey}=req(path.join(V,'line-identity.js')).AtlasLineIdentity;
const D=J('capas/lineas.json'),C=J('line-catalog.geojson').features,R=loadRed(V).datos.rail.features;
const largo=g=>g.slice(1).reduce((t,p,i)=>t+L.metres(g[i],p),0),linea=k=>L.decode(k,D.lineas[k]);
const todas=Object.keys(D.lineas).map(linea),porCodigo=Map.groupBy(C,f=>lineKey(f.properties));
// Distancia de un punto a un trazado, en metros.
const aTrazado=(p,g)=>{const k=Math.cos(p[1]*Math.PI/180);let m=Infinity;for(let i=1;i<g.length;i++){const a=g[i-1],b=g[i],x=(p[0]-a[0])*k,y=p[1]-a[1],dx=(b[0]-a[0])*k,dy=b[1]-a[1],l=dx*dx+dy*dy,u=l?Math.max(0,Math.min(1,(x*dx+y*dy)/l)):0;m=Math.min(m,Math.hypot(x-u*dx,y-u*dy)*111320);}return m;};

test('U-01 · están todas las líneas del catálogo de Adif, con su longitud y su nombre, y la huella de la red',()=>{
  comprobarRed(D,R,'lineas.json');
  assert.deepEqual(Object.keys(D.lineas).sort(),[...porCodigo.keys()].sort());
  for(const l of todas){const fs=porCodigo.get(l.code),km=fs.reduce((t,f)=>t+largo(f.geometry.coordinates),0);
    assert(Math.abs(l.length-km)<=Math.max(15,km*.002),l.code+': '+l.length+' frente a '+km);
    assert.equal(l.name,fs[0].properties.line_name);assert.equal(l.sections.length,fs.length,l.code);}
});
test('U-01 · el trazado sigue el orden de Adif sin inventar continuidad: cada salto queda como corte',()=>{
  for(const l of todas){
    l.parts.forEach((p,i)=>{if(i)assert(L.metres(l.parts[i-1].at(-1),p[0])>60,l.code+': corte donde hay continuidad');
      for(let j=1;j<p.length;j++)assert(Number.isFinite(p[j][0])&&Number.isFinite(p[j][1]));});
    assert(Math.abs(l.sections.at(-1).to-l.length)<1,l.code);
    // Todo el trazado publicado está sobre el del catálogo: ningún tramo recto añadido.
    const g=porCodigo.get(l.code).map(f=>f.geometry.coordinates);
    for(const p of l.parts)for(let j=1;j<p.length;j+=Math.max(1,Math.floor(p.length/25))){const m=[(p[j-1][0]+p[j][0])/2,(p[j-1][1]+p[j][1])/2];assert(Math.min(...g.map(x=>aTrazado(m,x)))<35,l.code+' se aparta del catálogo');}}
  for(const [k,desde,hasta] of [['02200',[-3.68,40.47],[2.18,41.38]],['04400',[-3.2,39.39],[-6.29,36.53]]]){const l=linea(k);assert.equal(l.parts.length,1,k);
    assert(L.metres(l.parts[0][0],desde)<2500,k+' empieza en '+l.parts[0][0]);assert(L.metres(l.parts[0].at(-1),hasta)<2500,k+' acaba en '+l.parts[0].at(-1));}
  assert.equal(todas.filter(l=>l.parts.length>1).length,10);assert(todas.filter(l=>l.loose).every(l=>/AJENOS AL CUADRO/.test(l.name)));
});
test('U-01 · el punto kilométrico sale de su sección, y no se da donde no cuadra con la longitud',()=>{
  const l=linea('02200');
  assert(Math.abs(L.pkAt(l,10000)-10)<.5);assert.equal(l.jumps.length,6,'los PK vuelven a empezar seis veces');
  for(const x of todas)for(const s of x.sections){if(!s.pk)continue;const d=Math.abs(s.pk[1]-s.pk[0]),k=(s.to-s.from)/1000;assert(Math.abs(d-k)<=Math.max(.25,.15*Math.max(d,k))+.01,x.code);}
  const malo=linea('02276'),s=malo.sections.find(x=>!x.pk);assert(s,'02276 tiene una sección de 95 km de PK y 10 de vía');assert.equal(L.pkAt(malo,(s.from+s.to)/2),null);
});
test('U-01 · los tramos del mapa asignados a cada línea están sobre ella y cubren el 99 % de los kilómetros',()=>{
  let cubierto=0,total=0;
  for(const l of todas){
    total+=l.length;const n=Math.round(l.length/50),hay=new Uint8Array(n+1);
    for(const [fid,a,b] of l.edges){assert(R[fid]&&a>=0&&b<=l.length+1&&b>a,l.code);for(let i=Math.round(a/50);i<Math.round(b/50);i++)hay[i]=1;}
    cubierto+=hay.reduce((a,b)=>a+b)*50;
    for(let i=0;i<l.edges.length;i+=40){const g=R[l.edges[i][0]].geometry.coordinates,[,a,b]=l.edges[i];assert(aTrazado(L.pointAt(l,(a+b)/2),g)<45,l.code+' tramo '+l.edges[i][0]);}}
  assert(cubierto/total>.99,'cobertura '+cubierto/total);
});
test('U-01 · electrificación y ancho por línea cuadran con una fuente que no se usa para calcularlos (Atlas Estratégico)',()=>{
  const A=J('capas/lineas-adif.json').lineas;let n=0,anchos=0;const mal=[],otro=[];
  for(const l of todas){const a=A[l.code];if(!a||l.length<5000)continue;
    const e=L.totals(L.band(l,i=>{const v=R[i].properties.electrified;return v==null?null:v?'si':'no';})),si=e.get('si')||0,no=e.get('no')||0;
    const g=[...L.totals(L.band(l,i=>R[i].properties.nominalgauge||null))].filter(x=>x[0]!==null).sort((x,y)=>y[1]-x[1])[0];
    if(a.ancho_via_mm&&g&&g[1]>l.length/2){anchos++;if(Number(g[0])!==a.ancho_via_mm)otro.push(l.code+' '+g[0]+' '+a.ancho_via_mm);}
    if(si+no>l.length/2&&a.electrificacion!=='parcial'){n++;const p=si/(si+no);if(a.electrificacion==='total'?p<.85:p>.15)mal.push(l.code+' '+a.electrificacion+' '+p.toFixed(2));}}
  assert(n>60,'líneas comparadas: '+n);assert(mal.length<=n*.06,mal.join(', '));
  assert(anchos>60,'anchos comparados: '+anchos);assert(otro.length<=anchos*.06,otro.join(', '));
});
test('U-01 · las bandas cubren la línea sin huecos ni solapes; sin dato y fuentes en desacuerdo se dicen, no se eligen',()=>{
  const l={length:1000,edges:[[0,0,400],[1,400,700],[2,400,700],[3,700,900]]},v=x=>L.band(l,i=>x[i]);
  assert.deepEqual(v(['a','a','a','b']),[{from:0,to:700,value:'a'},{from:700,to:900,value:'b'},{from:900,to:1000,value:null}]);
  assert.deepEqual(v(['a','a','b','b'])[1],{from:400,to:700,value:null},'dos vías con datos distintos');
  assert.deepEqual(v(['a',null,'a','a'])[0],{from:0,to:900,value:'a'},'una sin dato no borra la otra');
  for(const x of todas){const b=L.band(x,i=>R[i].properties.gauge_category);assert.equal(b[0].from,0);assert(Math.abs(b.at(-1).to-x.length)<1);b.forEach((s,i)=>{assert(s.to>s.from);if(i)assert.equal(s.from,b[i-1].to);});}
});
test('U-01 · se encuentra por código (con o sin el eje) y por nombre',()=>{
  const I=L.index(D),q=t=>L.search(I,t).map(x=>x.code);
  assert.equal(q('02200')[0],'02200');assert.equal(q('línea 02200')[0],'02200');assert(q('200').includes('02200'));assert(q('alcazar cadiz').includes('04400'));assert(q('Alcázar San Juan-Cádiz').includes('04400'));
  assert.deepEqual(q(''),[]);assert.deepEqual(q('zzzz'),[]);assert.deepEqual(q('a'),[]);
});
test('U-01 · estaciones de la línea: las pegadas al trazado y los extremos que da Adif, en orden',()=>{
  // Como en atlas.js: al catálogo de Renfe se le suman las estaciones que solo están en los horarios (Sitges, Sol…).
  const S=[...loadRed(V).datos.stations.features],ya=new Set(S.map(f=>String(f.properties.CODIGO)));
  for(const [CODIGO,DESCRIPCION,x,y] of J('capas/estaciones-oferta.json').estaciones)if(x!==null&&!ya.has(String(CODIGO)))S.push({geometry:{coordinates:[x,y]},properties:{CODIGO,DESCRIPCION}});
  const nombres=k=>L.stationsOn(linea(k),S).map(x=>x.feature.properties.DESCRIPCION);
  const n=nombres('02200');assert.match(n[0],/^MADRID-CHAMART/,'la coordenada de Chamartín está a 360 m de su vía');assert.match(n.at(-1),/FRAN[CÇ]A/);
  for(const e of [/^GUADALAJARA$/,/^CALATAYUD$/,/^LLEIDA/,/sitges/i])assert(n.some(x=>e.test(x)),String(e));
  const i=e=>n.findIndex(x=>e.test(x));assert(i(/^GUADALAJARA$/)<i(/^CALATAYUD$/)&&i(/^CALATAYUD$/)<i(/^LLEIDA/)&&i(/^LLEIDA/)<i(/sitges/i));
  assert(!n.some(x=>/ATOCHA/.test(x)),'Atocha no está en esta línea');
});
