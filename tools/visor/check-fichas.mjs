/* Navegador, con los datos reales: ficha de tramo (bloques, procedencia, velocidad de diseño), nombres de los filtros de Vías,
   procedencia en la exportación, perfil de elevación, nota de la vista aérea y censo de Población.
     node tools/visor/check-fichas.mjs [--out <carpeta de capturas>] */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.VISOR_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),V=path.join(root,'visor-ferroviario');
const i=process.argv.indexOf('--out'),OUT=i>0?process.argv[i+1]:null;if(OUT)fs.mkdirSync(OUT,{recursive:true});
const J=f=>JSON.parse(fs.readFileSync(path.join(V,f),'utf8'));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const server=createServer((req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/visor-ferroviario/';
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.VISOR_CHROME||undefined,headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
  const foto=async n=>{if(OUT)await page.screenshot({path:path.join(OUT,n+'.png')});},ok=t=>console.log('✓ '+t);
  await page.goto(base+'index.html',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs,null,{timeout:120000});

  // ── ficha de tramo
  const abrir=async fid=>{
    await page.evaluate(async f=>{const x=AtlasVisor.dataset.rail.features[f],c=x.geometry.coordinates,m=c[Math.floor(c.length/2)];await AtlasVisor.sectionInfo({id:f,properties:x.properties},{lng:m[0],lat:m[1]});await AtlasCapas.trafficFor(f);},fid);
    await page.waitForFunction(()=>!/Buscando en el catálogo/.test(document.querySelector('#info').textContent),null,{timeout:30000});
    return page.evaluate(()=>{const dl=e=>Object.fromEntries([...e?.querySelectorAll('dt')||[]].map(d=>[d.textContent,d.nextElementSibling.textContent]));
      const how=[...document.querySelectorAll('#info .info-how')];
      return {propio:document.querySelector('#info-own').textContent,tramo:dl(document.querySelector('#attributes')),linea:document.querySelector('#info-more h3')?.textContent||null,deLinea:dl(document.querySelector('#info-more > dl')),
        fuentes:how.map(d=>dl(d)),abiertas:how.filter(d=>d.open).length};});
  };
  // Un tramo cuya línea declara menos velocidad de diseño que la velocidad máxima de su vía.
  const cand=await page.evaluate(async()=>{const match=await AtlasVisor.loadLineCatalog(),out=[];
    AtlasVisor.dataset.rail.features.forEach((f,i)=>{if(out.length>=3||!f.properties.vmax||!(f.properties.length_m>1500))return;const id=match?.(f.geometry.coordinates),l=id&&AtlasVisor.adifLines[id.code];if(l?.velocidad_diseno_kmh>0&&l.velocidad_diseno_kmh<f.properties.vmax)out.push({fid:i,code:id.code,dis:l.velocidad_diseno_kmh,vmax:f.properties.vmax});});return out;});
  assert(cand.length,'hay tramos con más velocidad que la de diseño de su línea');
  const c=cand[0],f=await abrir(c.fid);await foto('ficha-tramo');
  assert.equal(f.propio,'Este tramo');assert.equal(f.linea,'Su línea: '+c.code);
  assert.equal(f.tramo['Velocidad máxima de la vía'],new Intl.NumberFormat('es-ES').format(c.vmax)+' km/h');
  assert.match(f.deLinea['Velocidad de diseño de la línea'],/en este tramo se queda corto: vale la velocidad máxima de la vía/);
  for(const k of Object.keys(f.tramo))assert(!/de la línea$/.test(k),k+' es de la línea');
  assert(f.tramo['Estado de la vía']&&f.tramo['Tipo de línea']&&!f.tramo.Prestaciones&&!f.tramo.Estado);
  assert.equal(f.fuentes.length,2);assert.equal(f.abiertas,0,'la procedencia va plegada');
  assert.match(f.fuentes[0]['Velocidad máxima de la vía'],/RINF, consultado el \d\d-\d\d-\d{4}/);assert.match(f.fuentes[0]['Trazado, ancho, vías y electrificación'],/descargada el \d\d-\d\d-\d{4}/);
  assert.match(f.fuentes[0]['Estado de la vía'],/no si hoy pasan trenes/);
  ok('Ficha de tramo: lo suyo y lo de su línea ('+c.code+') por separado, y '+c.dis+' km/h de diseño frente a '+c.vmax+' explicados');
  await page.locator('#info .info-how summary').first().click();assert(await page.locator('#info .info-how dl').first().isVisible());
  assert((await page.locator('#info .info-how summary').first().boundingBox()).height>=44);await foto('ficha-procedencia');
  const menor=await page.evaluate(()=>AtlasVisor.adifLineFields({velocidad_diseno_kmh:300},200)['Velocidad de diseño de la línea']);assert.equal(menor,'300 km/h · no es la velocidad comercial');

  // ── electrificación: corregida con RINF, en discrepancia y sin cambios
  const EL=J('capas/electrificacion.json'),RF=J('datos.json').rail.features,ids=l=>{let i=0;return l.map(d=>i+=d);};
  const el=(l,t)=>{const i=ids(l).find(x=>RF[x].properties.length_m>1000&&t(RF[x].properties));assert(i!==undefined);return abrir(i);};
  const av=await el(EL.tramos.yes,p=>p.line==='026');await foto('ficha-electrificada');
  assert.equal(av.tramo['Electrificación'],'Sí, según el registro europeo RINF');
  assert.match(av.fuentes[0]['Electrificación'],/^El IGN la da sin electrificar\. Se usa el registro europeo RINF, consultado el \d\d-\d\d-\d{4}, porque OpenStreetMap coincide con él\.$/);
  const dis=await el(EL.discrepan.yes,p=>p.line==='202');await foto('ficha-discrepa');
  assert.equal(dis.tramo['Electrificación'],'No. El registro europeo RINF la declara con catenaria, y OpenStreetMap no lo confirma');
  ok('Electrificación: la alta velocidad de Extremadura sale con catenaria y Torralba–Soria avisa de que RINF discrepa');

  // ── eje deducido frente a eje de su línea
  const E=J('capas/ejes.json'),R=J('datos.json').rail.features,con=m=>E.metodo.findIndex((x,i)=>x===m&&R[i].properties.length_m>1500&&R[i].properties.st);
  assert.match((await abrir(con(2))).tramo['Eje de Adif'],/ · deducido$/);assert.doesNotMatch((await abrir(con(1))).tramo['Eje de Adif'],/deducido/);
  ok('El eje dice si es deducido');

  // ── filtros: definiciones y una sola fórmula para lo desconocido
  const vias=await page.evaluate(()=>{const s=AtlasCapas.getCanonical();s.vias.on=true;AtlasCapas.setState(s);return document.querySelector('#vias-panel').textContent;});
  assert.match(vias,/Tipo de línea/);assert.match(vias,/Vía existente/);assert.match(vias,/Describe la infraestructura, no si hoy pasan trenes/);assert.match(vias,/Solo 2\d{3} de 18\.\d{3} km tienen línea conocida/);
  assert.doesNotMatch(vias,/Prestaciones|Sin determinar|Sin identificar|Sin acreditar|Sin información|RFIG|En servicio|Sin dato · Sin dato/);ok('Filtros de Vías: cada estado definido y «Sin dato» como única fórmula');

  // ── exportación
  const x=await page.evaluate(()=>{const s=AtlasCapas.getCanonical();s.tren.on=false;s.vias.on=true;AtlasCapas.setState(s);
    const P=AtlasVisor.logicalExport().features.map(f=>f.properties),cuenta=k=>{const m={};for(const p of P)m[p[k]]=(m[p[k]]||0)+1;return m;};
    return {n:P.length,eje:cuenta('eje_origen'),ent:cuenta('entidad_origen'),ancho:cuenta('ancho_origen'),elec:cuenta('electrificacion_origen'),
      huecos:P.filter(p=>(p.eje!==null)!==(p.eje_origen!==null)||(p.electrificacion!=='unknown')!==(p.electrificacion_origen!==null)||(p.entidad!=='none')!==(p.entidad_origen!==null)||(p.ancho!=='unknown'&&!p.ancho_origen)).length};});
  assert.equal(x.huecos,0,'todo valor exportado lleva su origen');
  assert(x.eje['deducido: línea de Adif más próxima por la red']>30000&&x.eje['línea de Adif del tramo']>9000,JSON.stringify(x.eje));assert(x.elec['línea de Adif (Atlas Estratégico de España)']>5000&&x.elec.IGN>30000,JSON.stringify(x.elec));
  assert(x.ancho.Adif>10000&&x.ancho.IGN>20000&&x.ancho['inferido, sin confirmar: 1668']>5000&&x.ent['deducida: coincidencia de trazado (≤ 35 m)']>40000,JSON.stringify([x.ancho,x.ent]));ok('Exportación: '+x.n+' tramos con el origen de titularidad, ancho, electrificación y eje');

  // ── perfil: el máximo no depende de dónde caigan las muestras
  const perfil=await page.evaluate(async()=>{
    await AtlasCapas.loadServices();const S=AtlasCapas.variant?await (await fetch('capas/servicios.json')).json():null,g={services:S,rail:AtlasVisor.dataset.rail.features};
    const n=id=>S.stations[id]?.name||'',v=S.variants.filter(v=>v.legs?.every(Boolean)).map(v=>[v,v.legs.flat().reduce((t,f)=>t+(AtlasVisor.dataset.rail.features[f]?.properties.length_m||0),0)]).sort((a,b)=>b[1]-a[1])[0][0];
    const t=AtlasRouteCore.legTrace(g,v,0,v.calls.length-1),coords=t.coords||t.coordinates||t.parts?.flatMap(p=>p.coords);
    const todo=await AtlasProfile.build([{coords}]);let max=-1e9;const k=Math.ceil(coords.length/12);
    for(let i=0;i<coords.length-1;i+=k){const p=await AtlasProfile.build([{coords:coords.slice(i,i+k+1)}]);if(p)max=Math.max(max,p.top.h);}
    return {nombre:n(v.calls[0].s)+' – '+n(v.calls.at(-1).s),km:todo.total/1000,top:todo.top.h,max,step:todo.step,puntos:todo.samples.length,dibujado:todo.samples.some(s=>s.h===todo.top.h)};});
  assert(perfil.km>700,'viaje largo: '+perfil.km);assert(Math.abs(perfil.top-perfil.max)<=10,JSON.stringify(perfil));assert(perfil.dibujado&&perfil.puntos<900);
  ok('Perfil de '+perfil.nombre+' ('+Math.round(perfil.km)+' km): máximo de '+Math.round(perfil.top)+' m, estable al cambiar las muestras');

  // ── vista aérea y censo
  await page.evaluate(async()=>{await AtlasVisor.basemapController.set('pnoa');});assert.match(await page.locator('#basemap-note').innerText(),/Sentinel-2/);
  await page.evaluate(async()=>{await AtlasVisor.basemapController.set();});ok('La vista aérea nombra PNOA y Sentinel-2');
  const P=J('capas/poblacion.json'),madrid=P.units.find(u=>u.name==='Madrid'&&u.kind==='capital');
  await page.evaluate(()=>{const t=document.querySelector('#population-toggle');t.checked=true;t.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.waitForFunction(()=>document.querySelectorAll('#population-list li').length>0,null,{timeout:30000});
  assert.match(await page.locator('#population-note').innerText(),new RegExp('1 de enero de '+P.meta.reference_date.slice(0,4)));
  await page.evaluate(()=>{const r=document.querySelector('input[name="population-view"][value="capital"]');r.checked=true;r.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.waitForFunction(n=>document.querySelector('#population-list li')?.textContent.includes(n),new Intl.NumberFormat('es-ES').format(madrid.population),{timeout:20000});ok('Población: Madrid, '+madrid.population+' habitantes, el mismo censo que Demografía');
  assert.deepEqual(errors,[]);
}finally{await browser?.close();await new Promise(r=>server.close(r));}
