/* Fiabilidad de lo que afirma el visor: vías sin abrir, estaciones mal situadas, semana de referencia, calendarios vencidos y
   enlaces de los trenes turísticos. Datos del repositorio, sin red.
   node --test tools/visor/test-fiabilidad.mjs */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {loadRed} from '../rutas/red.mjs';
import {festivosNacionales} from '../build-rutas.mjs';
import {createRequire} from 'node:module';
import {encode} from './build-red.mjs';
import {POR_POSICION,comprobarRed,huella} from '../rutas/huella-red.mjs';
const V=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../visor-ferroviario'),J=f=>JSON.parse(fs.readFileSync(path.join(V,f),'utf8'));
const {datos,rail,obras}=loadRed(V),R=datos.rail.features;
const fids=l=>{let i=0;return l.tramos.map(d=>i+=d);},km=l=>l.reduce((t,f)=>t+f.properties.length_m,0)/1000;
const caja=(f,[x0,y0,x1,y1])=>{const c=f.geometry.coordinates[0];return c[0]>=x0&&c[0]<=x1&&c[1]>=y0&&c[1]<=y1;};
const metros=(a,b)=>Math.hypot((a[0]-b[0])*Math.cos((a[1]+b[1])*Math.PI/360),a[1]-b[1])*111195;

test('F-02 · la Y vasca no cuenta como vía existente',()=>{
  // Ancho estándar sin línea ni red identificada en Álava, Gipuzkoa y Bizkaia: los más de 100 km de plataforma en obras.
  const y=l=>km(l.filter(f=>f.properties.nominalgauge===1435&&!f.properties.st&&caja(f,[-2.95,42.85,-1.75,43.35])));
  assert(y(R)>100,'el IGN sigue dibujándola: '+y(R));assert.equal(y(rail),0);
});
test('F-02 · tampoco Pulpí–Almería, Palencia–Alar del Rey ni Talayuela–Plasencia',()=>{
  const sin=c=>km(rail.filter(f=>f.properties.attr&&!f.properties.st&&['standard','notApplicable'].includes(f.properties.gauge_category)&&caja(f,c)));
  assert(sin([-2.45,36.9,-1.7,37.4])<2,'Almería '+sin([-2.45,36.9,-1.7,37.4]));
  for(const o of J('../tools/visor/obras.json').obras)assert.equal(sin(o.caja),0,o.nombre);
});
test('F-02 · ningún tramo sin abrir lleva trenes, y las obras fuera de Hermes citan un anuncio oficial',()=>{
  const con=new Set(J('capas/trafico-tramos.json').tramos.filter(t=>t.slice(1).some(n=>n>0)).map(t=>t[0]));
  for(const l of [obras.hermes,...obras.obras])assert.deepEqual(fids(l).filter(i=>con.has(i)),[]);
  for(const o of obras.obras){assert.match(o.url,/^https:\/\/www\.boe\.es\//);assert.match(o.fecha,/^\d{4}-\d\d-\d\d$/);assert(o.km>10,o.nombre);}
});
test('G-01 · cada corrección de coordenadas mueve la estación más de 200 m y la deja sobre una vía',()=>{
  const C=J('capas/correcciones-estaciones.json'),S=new Map(datos.stations.features.map(f=>[String(f.properties.CODIGO),f.geometry.coordinates]));
  const k=Object.entries(C.estaciones).filter(([,x])=>x.coordenadas);assert(k.length>=30);
  const via=p=>{let b=Infinity;const kx=111195*Math.cos(p[1]*Math.PI/180);for(const f of R){const c=f.geometry.coordinates;if(Math.abs(c[0][0]-p[0])>.2||Math.abs(c[0][1]-p[1])>.2)continue;
    for(let i=1;i<c.length;i++){const ax=(c[i-1][0]-p[0])*kx,ay=(c[i-1][1]-p[1])*111195,dx=(c[i][0]-c[i-1][0])*kx,dy=(c[i][1]-c[i-1][1])*111195,L=dx*dx+dy*dy,t=L?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/L)):0;b=Math.min(b,Math.hypot(ax+t*dx,ay+t*dy));}}return b;};
  for(const [c,x] of k){assert(S.has(c),c);assert(metros(S.get(c),x.coordenadas)>200,c);assert(via(x.coordenadas)<60,c+' a '+via(x.coordenadas)+' m de la vía');assert(!C.excepciones[c],c);}
  for(const [c,x] of Object.entries(C.excepciones)){assert(S.has(c),c);assert(x.metros>200&&x.motivo,c);}
});
test('G-01 · el mapa, el buscador y la tabla de rutas usan la misma posición corregida',()=>{
  const C=J('capas/correcciones-estaciones.json').estaciones,sv=Object.values(J('capas/servicios.json').stations),rt=new Map(J('capas/rutas.json').estaciones.map(e=>[e.k,e.c]));let n=0;
  for(const [c,x] of Object.entries(C)){if(!x.coordenadas)continue;
    for(const s of sv)if(s.official_id===c&&s.source.startsWith('renfe')){n++;assert(metros(s.coordinates,x.coordenadas)<5,c);}
    if(rt.get(c))assert(metros(rt.get(c),x.coordenadas)<5,'rutas '+c);}
  assert(n>25,'estaciones con servicio corregidas: '+n);
});
test('Q-06 · la provincia de cada estación es la del polígono en el que está, y las de fuera de España no tienen',()=>{
  const P=J('capas/demografia.json').provinces.features,C=J('capas/correcciones-estaciones.json').estaciones,S=datos.stations.features;
  const dentro=(p,g)=>(g.type==='Polygon'?[g.coordinates]:g.coordinates).some(pol=>{let i=false;for(const a of pol)for(let k=0,j=a.length-1;k<a.length;j=k++){const [x,y]=a[k],[u,v]=a[j];if(y>p[1]!==v>p[1]&&p[0]<(u-x)*(p[1]-y)/(v-y)+x)i=!i;}return i;});
  // «ALICANTE/ALACANT», «CORUÑA (A)» y «A Coruña» son la misma: basta con que coincida una de las formas, sin artículos ni tildes.
  const formas=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split('/').map(x=>x.split(/[^a-z]+/).filter(w=>w&&!['a','la','las','el','illes','islas'].includes(w)).sort().join(' '));
  const mal=[],fuera=[];
  for(const f of S){const c=C[f.properties.CODIGO]||{},p=P.find(q=>dentro(c.coordenadas||f.geometry.coordinates,q.geometry)),dice='PROVINCIA' in c?c.PROVINCIA:f.properties.PROVINCIA;
    if(!p){fuera.push(String(f.properties.CODIGO));continue;}
    const a=formas(dice),b=formas(p.properties.name);if(!a.some(x=>b.includes(x)))mal.push(f.properties.CODIGO+' '+f.properties.DESCRIPCION+': '+dice+' ≠ '+p.properties.name);}
  assert(S.length>1000);assert.deepEqual(mal,[]);assert.deepEqual(fuera.sort(),['22402','79316']);   // Valença (Portugal) y Cerbère (Francia)
});
test('D-02 · festivos nacionales, con el Viernes Santo de cada año',()=>{
  assert.deepEqual(festivosNacionales(['2026-04-03','2027-03-26','2028-04-14','2027-01-01','2027-01-06','2027-01-13','2026-12-24']),['2026-04-03','2027-03-26','2028-04-14','2027-01-01','2027-01-06']);
});
test('D-02 · la semana de referencia no tiene festivos nacionales o lo declara y no estima mes ni año',()=>{
  const T=J('capas/rutas.json'),W=[...Array(7)].map((_,i)=>new Date(Date.parse(T.referencia.semana+'T00:00:00Z')+i*864e5).toISOString().slice(0,10)),f=festivosNacionales(W);
  assert.deepEqual(T.referencia.festivos,f);
  for(const r of T.rutas){if(f.length)assert(r.mes===null&&r.anio===null,r.id);else assert.equal(r.anio,r.sem*52);}
  for(const o of ['oferta','estaciones-oferta'])assert.deepEqual(J('capas/'+o+'.json').referencia.festivos,f,o);
});
test('D-08 · un calendario vence al día siguiente de su última fecha, diga lo que diga el estado guardado',()=>{
  const src=fs.readFileSync(path.join(V,'themes.js'),'utf8'),L=[];
  const ver=(hoy,l,s)=>{class D extends Date{constructor(...a){a.length?super(...a):super(hoy+'T12:00:00');}}
    const w={document:{querySelector:()=>null}};vm.runInNewContext(src,{window:w,globalThis:w,Date:D,Intl,document:w.document,fetch:()=>new Promise(()=>{})});return w.AtlasThemes.calendarExpired(l,{sources:{a:s}});};
  const l={source_id:'a',status:'current'};
  assert.equal(ver('2026-12-17',l,{valid_to:'2026-12-17'}),false);assert.equal(ver('2026-12-18',l,{valid_to:'2026-12-17'}),true);
  assert.equal(ver('2026-12-18',{...l,status:'reference'},{valid_to:'2026-05-27'}),true);assert.equal(ver('2026-12-18',{...l,status:'calendar-expired'},{}),true);
});
test('D-06 · los trenes de lujo enlazan la temporada a la venta y sus precios llevan fecha',()=>{
  const T=J('capas/turismo.json'),l=T.experiences.filter(e=>/spanishluxurytrain/.test(e.url||''));assert.equal(l.length,4);
  for(const e of l){assert.match(e.url,/\/itinerarios-2027$/);assert.match(e.price_checked,/2027, comprobada el \d\d\/\d\d\/\d{4}/);}
  assert(!JSON.stringify(T).includes('itinerarios-2026'));
});
test('D-05 · la capa Población usa el mismo censo que Demografía y cada área suma sus municipios',()=>{
  const P=J('capas/poblacion.json'),D=J('capas/demografia.json'),muni=new Map(D.municipalities.features.map(f=>[f.properties.id,f.properties.population]));
  const A=JSON.parse(fs.readFileSync(path.join(V,'../tools/visor/areas-urbanas.json'),'utf8')).areas,vistos=new Set();
  assert.equal(P.meta.reference_date,D.meta.municipalityDate);assert(P.meta.label.includes(P.meta.reference_date.slice(0,4)));
  for(const u of P.units){const l=u.kind==='area'?A[u.id]:[u.ine];assert.equal(u.population,l.reduce((t,c)=>t+muni.get(c),0),u.name);assert.equal(u.municipalities,l.length,u.name);
    if(u.kind==='area')for(const c of l){assert(!vistos.has(c),c+' en dos áreas');vistos.add(c);}}
  assert.equal(vistos.size,720);
});
test('F-05 · los ejes declaran cuántos km tienen línea conocida y cuántos son deducidos',()=>{
  const E=J('capas/ejes.json'),k=m=>km(R.filter((f,i)=>E.metodo[i]===m&&/^adif/.test(f.properties.net))),c=E.meta.cobertura;
  assert(Math.abs(k(1)-c.km_adif_directo)<1);assert(Math.abs(k(1)+k(2)-c.km_adif_con_eje)<1);assert(k(2)>k(1),'la mayoría es deducida: la nota del filtro debe decirlo');
});
test('F-03 · la electrificación solo cambia donde RINF y OpenStreetMap coinciden, y la discrepancia queda anotada',()=>{
  const E=J('capas/electrificacion.json'),red=e=>loadRed(V,{electrificacion:e}).datos.rail.features,A=red(false),B=red(true);
  const ids=l=>{let i=0;return l.map(d=>i+=d);},de=(F,i)=>F[i].properties.filter_electric,toca=new Set([...ids(E.tramos.yes),...ids(E.tramos.no)]);
  for(const v of ['yes','no']){for(const i of ids(E.tramos[v])){assert.notEqual(de(A,i),v);assert.equal(de(B,i),v);}
    for(const i of ids(E.discrepan[v])){assert(!toca.has(i));assert.equal(de(B,i),de(A,i),'una discrepancia no cambia el dato');}}
  A.forEach((f,i)=>{if(!toca.has(i))assert.equal(de(B,i),de(A,i));});
  // Alta velocidad de Extremadura (línea 026): con catenaria salvo unos km junto a Peñas Blancas que el RINF no permite situar.
  const av=(F,e)=>F.reduce((t,f)=>{const p=f.properties;return t+(p.line==='026'&&p.perf==='hs'&&p.filter_electric===e?p.length_m/1000:0);},0);
  assert(av(A,'no')>50&&av(B,'no')<6,av(A,'no')+' → '+av(B,'no'));
  // Torralba–Soria: el RINF declara catenaria, OpenStreetMap no. Sigue sin electrificar y anotada.
  const soria=ids(E.discrepan.yes).filter(i=>A[i].properties.line==='202');assert(soria.length&&soria.every(i=>de(B,i)!=='yes'));
  for(const s of Object.values(E.fuentes))assert.match(s.consultado,/^\d{4}-\d\d-\d\d$/);
});
test('D-09 · cada fuente de las redes urbanas cita titular y licencia, o dice que no la hay, y sale en la atribución del mapa y en Cabina',()=>{
  const c=J('transit-catalog.json'),credito=fs.readFileSync(path.join(V,'themes.js'),'utf8').match(/const URBAN_CREDIT='([^\n]+)';/)[1],https=/^https:\/\//;
  for(const [id,s] of Object.entries({...c.sources,...J('capas/urbano.json').sources})){
    assert(s.attribution,id);assert.match(s.attribution_url,https,id);assert.match(s.license_checked,/^\d{4}-\d\d-\d\d$/,id);
    if(s.license)assert.match(s.license_url,https,id);else assert(s.license_note,id+': sin licencia y sin decirlo');
    if(id!=='renfe')assert(credito.includes(s.attribution.split(' · ')[0]),id+' falta en la atribución del mapa');
    // Condición expresa del CRTM, el MITRAMS y TRAM: la frase «Powered by …» enlazada a su web.
    if(s.attribution.startsWith('Powered by'))assert(credito.includes('<a href="'+s.attribution_url+'">'+s.attribution+'</a>'),id);
  }
  const usadas=new Set(c.lines.map(l=>l.source_id)),F=J('capas/cabina.json').urbano.fuentes;for(const id of usadas)assert(c.sources[id],id);assert.equal(F.length,usadas.size);
});
test('Calendarios urbanos · el que no se puede renovar dice por qué, y líneas, trazados y paradas siguen encajando',()=>{
  const c=J('transit-catalog.json'),E=J('capas/urbano.json').stations.features.map(f=>f.properties),L=new Map(c.lines.map(l=>[l.id,l]));
  for(const [id,s] of Object.entries(c.sources))if(s.valid_to&&s.valid_to<s.retrieved)assert(s.calendar_note,id+': vencido al descargarlo y sin explicación');
  const formas=new Set(c.geometry.features.map(f=>f.properties.line_id));
  for(const l of c.lines)assert(formas.has(l.id)||!l.shape_ids.length,l.id+' cita trazados que no están');
  for(const f of c.geometry.features)assert(L.has(f.properties.line_id),f.properties.line_id);
  for(const p of E)for(const l of p.lines)assert(L.has(l),p.name+' → '+l);
  assert(E.some(p=>p.sid==='fgv-valencia:100'),'Fira València solo abre con ferias: se conserva');
  assert(!E.some(p=>p.sid==='ets:ES:Euskotren:StopPlace:2581:'),'la terminal de Easo Plaza cerró el 21-11-2026');
});
test('Q-04 · el GTFS del TRAM de Alacant se cita con su dominio actual',()=>{
  for(const f of ['transit-catalog.json','../tools/estaciones/sources.json','../tools/estaciones/download.py'])assert(!fs.readFileSync(path.join(V,f),'utf8').includes('tramalicante.es'),f);
});
test('T-04 · los ficheros que señalan tramos por su posición llevan la huella de esta red, y una reordenada se rechaza',()=>{
  const girada=[R[1],R[0],...R.slice(2)];assert.notEqual(huella(girada).order_sha256,huella(R).order_sha256);
  for(const f of Object.keys(POR_POSICION)){const j=J('capas/'+f);comprobarRed(j,R,f);assert.throws(()=>comprobarRed(j,girada,f),/otra red/,f);}
  assert.throws(()=>comprobarRed({meta:{}},R,'ejes.json'),/no lleva la huella/);
});
test('T-04 · los trenes turísticos van por vías unidas entre sí en esta red (su generador no comprueba la huella)',()=>{
  // Con la red desplazada una posición, menos de la mitad de los tramos toca a otro del mismo tren.
  const punto=c=>c[0].toFixed(5)+','+c[1].toFixed(5),unidos=d=>{let si=0,total=0;
    for(const e of J('capas/turismo.json').experiences){const cabos=(e.edges||[]).map(i=>{const g=R[(i+d)%R.length].geometry.coordinates;return [punto(g[0]),punto(g.at(-1))];}),n=new Map();
      for(const p of cabos.flat())n.set(p,(n.get(p)||0)+1);total+=cabos.length;si+=cabos.filter(([a,b])=>n.get(a)>1||n.get(b)>1).length;}
    return si/total;};
  assert(unidos(0)>.99,'unidos: '+unidos(0));assert(unidos(1)<.5,'desplazados: '+unidos(1));
});
test('T-05 · red.json, lo que descarga el visor, reproduce datos.json: mismos valores, atributos y tramos, en el mismo orden',()=>{
  const {decode}=createRequire(import.meta.url)(path.join(V,'red.js')),D=J('datos.json'),R=J('red.json');
  assert(JSON.stringify(decode(R))===JSON.stringify(D),'red.json no reproduce datos.json: node tools/visor/build-red.mjs');
  // Valores que hoy no aparecen o son raros: nulos, listas, claves en otro orden, un tramo sin atributos e identificadores con ceros delante.
  const linea=(...c)=>({type:'LineString',coordinates:c}),f=(id,g,properties)=>({type:'Feature',id,geometry:g,properties}),caso={rail:{type:'FeatureCollection',features:[
    f(0,linea([-18.16117,27.63],[0,0]),{id:'X007',a:null,b:[1,2]}),f(1,linea([3.1,43.99999],[3.1,43.99999],[-0.00001,40]),{b:false,id:'X012',a:0}),f(2,linea([1,1],[2,2]),{})]},stations:{x:1},meta:{y:'é'}};
  assert.equal(JSON.stringify(decode(JSON.parse(JSON.stringify(encode(caso))))),JSON.stringify(caso));
  // Un fichero que no cuadra se rechaza entero.
  for(const [que,romper] of Object.entries({versión:r=>{r.version=2;},trazados:r=>{r.puntos.pop();},atributos:r=>{r.forma[1]--;},line:r=>{delete r.columnas.line;},length_m:r=>{r.columnas.length_m.v?.pop();},perf:r=>{r.columnas.perf.r[1]++;}})){
    const r=structuredClone(R);romper(r);assert.throws(()=>decode(r),new RegExp('red\\.json no es válido \\('+que),que);}
});
test('T-07 · ninguna línea del código del visor pasa de 300 caracteres',()=>{
  // Fuera: lo generado (terrain-manifest.js; capas/ y vendor/ son carpetas) y URBAN_CREDIT, que la prueba D-09 lee en una sola línea.
  const largas=fs.readdirSync(V).filter(f=>/\.(js|mjs|css|html)$/.test(f)&&f!=='terrain-manifest.js').flatMap(f=>
    fs.readFileSync(path.join(V,f),'utf8').split(/\r?\n/).flatMap((l,i)=>l.length>300&&!l.startsWith(" const URBAN_CREDIT='")?[f+':'+(i+1)+' ('+l.length+')']:[]));
  assert.deepEqual(largas,[]);
});
test('T-06 · los módulos del visor enlazan: cada import existe y exporta lo que se le pide',()=>{
  // Node solo da acceso al enlazador de módulos con esta opción; se enlaza sin ejecutar nada.
  const codigo=`import vm from 'node:vm';import fs from 'node:fs';import path from 'node:path';
    const V=process.argv[1],M=new Map(),carga=f=>{if(!M.has(f))M.set(f,new vm.SourceTextModule(fs.readFileSync(f,'utf8'),{identifier:f}));return M.get(f);};
    const entradas=[...fs.readFileSync(path.join(V,'index.html'),'utf8').matchAll(/<script type="module" src="([^"?]+)/g)].map(m=>m[1]);
    for(const e of [...entradas,'terrain-scene.mjs']){const m=carga(path.join(V,e));if(m.status==='unlinked')await m.link((s,p)=>carga(path.join(path.dirname(p.identifier),s.split('?')[0])));}
    console.log(JSON.stringify({entradas,modulos:[...M.keys()].map(f=>path.basename(f))}));`;
  const r=spawnSync(process.execPath,['--no-warnings','--experimental-vm-modules','--input-type=module','-e',codigo,V],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);const {entradas,modulos}=JSON.parse(r.stdout);
  assert.deepEqual(entradas,['atlas.js']);assert(modulos.includes('terrain-data.mjs'),'el explorador 3D trae los suyos');
  // Sin su modulepreload, un módulo no se descarga hasta que llega el que lo importa.
  const precarga=[...fs.readFileSync(path.join(V,'index.html'),'utf8').matchAll(/rel="modulepreload" href="([^"?]+)/g)].map(m=>m[1]);
  assert.deepEqual(precarga.sort(),modulos.filter(m=>/^atlas-/.test(m)).sort());
});
