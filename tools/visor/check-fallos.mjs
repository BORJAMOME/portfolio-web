/* Navegador: cada fichero de datos que falla (404) se dice en pantalla, con lo que cambia, y no rompe la página ni deja
   cifras a cero presentadas como dato (hallazgo Q-06, 24-12-2026).
     node tools/visor/check-fallos.mjs [visor|cabina]      sin argumento, las dos partes
   Con la red desordenada (T-04), los ficheros enlazados por posición no se usan; sin el manifiesto del relieve (T-08), se dice. */
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {encode} from './build-red.mjs';

const {chromium}=await import(process.env.VISOR_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),PARTE=process.argv[2];
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',(mime[path.extname(file)]||'application/octet-stream')+'; charset=utf-8');fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/visor-ferroviario/',ok=t=>console.log('✓ '+t);
let browser;
async function abrir(pagina,falla){
  const p=await browser.newPage({viewport:{width:1440,height:1000}});p.errores=[];p.pedidos=new Set();
  p.on('pageerror',e=>p.errores.push(e.message));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
  await p.route(u=>falla.test(u.pathname),r=>{p.pedidos.add(path.basename(new URL(r.request().url()).pathname));return r.fulfill({status:404,body:''});});
  await p.goto(base+pagina,{waitUntil:'domcontentloaded'});return p;
}
const espera=async(p,re,que,ms=20000)=>{try{await p.waitForFunction(([s,f])=>new RegExp(s,f).test(document.body.innerText),[re.source,re.flags],{timeout:ms});}catch{assert.fail(que+' falla y no se dice: falta «'+re.source+'»');}};

async function visor(){
  // Todos los ficheros de datos menos la red: una sola carga, y cada uno tiene que nombrarse.
  const p=await abrir('index.html',/\/visor-ferroviario\/(capas\/|transit-catalog\.json|line-catalog\.geojson)/);
  await p.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs,null,{timeout:120000});
  for(const [f,re] of Object.entries({ancho:/anchos completados/,'lineas-adif':/datos de la línea de Adif/,ejes:/ejes de Adif/,velocidades:/velocidad máxima;/,electrificacion:/electrificación corregida/,
    'correcciones-estaciones':/ubicaciones corregidas/,'en-obras':/salen como vía existente/,'sin-tren':/no se avisa de los tramos sin trenes/}))await espera(p,re,f);
  ok('Mapa: los ocho ficheros que completan la red se nombran en la barra de estado, con lo que cambia');
  // Capas que se descargan al activarlas: el aviso sale junto a su interruptor, que vuelve a quedar apagado.
  for(const [f,id,aviso,re] of [['mercancias','#freight-toggle','#infrastructure-status',/No se ha podido cargar el inventario de mercancías/],['transporte','#ports-toggle','#transport-status',/No se han podido cargar los puertos y aeropuertos/],
    ['demografia','#demo-density-toggle','#demo-status',/No se ha podido cargar la demografía/],['poblacion','#population-toggle','#population-note',/No se ha podido cargar la capa de población/],['cruces-ine y cruces-oferta','#cross-toggle','#cross-status',/No se ha podido cargar el cruce/]]){
    await p.evaluate(i=>document.querySelector(i).click(),id);
    try{await p.waitForFunction(([s,x])=>new RegExp(x).test(document.querySelector(s)?.textContent),[aviso,re.source],{timeout:10000});}catch{assert.fail(f+' falla y no se dice en '+aviso);}
    assert.equal(await p.locator(id).isChecked(),false,f+': el interruptor queda encendido sin capa');
  }
  ok('Capas a petición: mercancías, puertos y aeropuertos, demografía, población y cruces avisan y quedan apagadas');
  await p.evaluate(()=>{const s=AtlasCapas.getCanonical();s.tren.on=true;AtlasCapas.setState(s);return AtlasCapas.setWidth('traffic');});
  const todo=re=>p.waitForFunction(x=>new RegExp(x).test(document.body.textContent),re.source,{timeout:10000}).catch(()=>assert.fail('Falta «'+re.source+'»'));
  for(const re of [/capas\/servicios\.json \(HTTP 404\)/,/capas\/turismo\.json \(HTTP 404\)/,/catálogo de líneas urbanas \(HTTP 404\)/,/no significa que no haya oferta/,/No se pudo cargar el tráfico por tramo/])await todo(re);
  assert.equal(await p.evaluate(()=>AtlasCapas.loadState('corridors')),'error');
  ok('Tren: servicios, trenes turísticos, líneas urbanas y trenes por tramo dicen que no han cargado y que eso no significa que no haya oferta');
  const ficha=()=>p.locator('#info').innerText();
  await p.evaluate(()=>AtlasVisor.stationInfo(AtlasVisor.dataset.stations.features.find(f=>f.properties.CODIGO==='18000')));
  await p.waitForFunction(()=>/No se han podido cargar los horarios/.test(document.querySelector('#info').innerText),null,{timeout:10000});assert.doesNotMatch(await ficha(),/Ningún tren/);
  await p.evaluate(()=>{const f=AtlasVisor.dataset.rail.features[100];return AtlasVisor.sectionInfo({id:100,geometry:f.geometry,properties:f.properties},{lng:f.geometry.coordinates[0][0],lat:f.geometry.coordinates[0][1]});});
  await p.waitForFunction(()=>/No se ha podido cargar el catálogo de Adif/.test(document.querySelector('#info').innerText),null,{timeout:10000});assert.doesNotMatch(await ficha(),/NaN|undefined/);
  ok('Fichas: la de estación no afirma que no haya trenes y la de vía dice que falta el catálogo de líneas');
  assert.deepEqual(p.errores,[]);await p.close();
}
async function red(){
  const p=await abrir('index.html',/\/red\.json$/);await espera(p,/No se ha podido cargar red\.json/,'red.json',60000);
  assert.deepEqual(await p.evaluate(()=>['#count','#km'].map(s=>document.querySelector(s).textContent)),['—','—'],'sin red, los contadores no dan cifras');
  // Tras el fallo, el panel no dice que siga cargando ni que la consulta dé cero.
  await p.evaluate(()=>AtlasPanel.sync());assert.deepEqual(await p.evaluate(()=>['Sin datos todavía','Cargando datos…','Cero tramos'].map(t=>[...document.querySelectorAll('#tools *')].some(e=>!e.children.length&&e.textContent.includes(t)))),[true,false,false],'texto del panel sin red');
  assert.deepEqual(p.errores,[]);await p.close();ok('Mapa: sin la red no hay mapa y se dice');
  // Un fichero que llega entero pero no cuadra (un trazado de menos) no se dibuja a medias.
  const q=await abrir('index.html',/\/nada$/),R=JSON.parse(fs.readFileSync(path.join(root,'visor-ferroviario/red.json'),'utf8'));R.xy.pop();
  await q.route(u=>u.pathname.endsWith('/red.json'),r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(R)}));await q.reload({waitUntil:'domcontentloaded'});
  await espera(q,/red\.json no es válido \(trazados\)/,'red.json dañado',60000);assert.equal(await q.evaluate(()=>document.querySelector('#count').textContent),'—');
  assert.deepEqual(await q.evaluate(()=>[Boolean(AtlasVisor.map.getLayer('previa')),Boolean(AtlasVisor.map.getSource('previa'))]),[false,false],'sin red no queda la vista previa');
  assert.deepEqual(q.errores,[]);await q.close();ok('Mapa: una red dañada no se dibuja y se dice');
}
async function previa(){
  // La red se retiene para ver lo que hay mientras tanto; la vista previa es un dibujo, no un dato.
  const p=await abrir('index.html',/\/nada$/);let soltar;const retenida=async()=>{const espera=new Promise(r=>{soltar=r;});await p.unroute(u=>u.pathname.endsWith('/red.json'));await p.route(u=>u.pathname.endsWith('/red.json'),async r=>{await espera;return r.continue().catch(()=>{});});};
  const cargar=async hash=>{await retenida();await p.goto('about:blank');await p.goto(base+'index.html'+(hash?'#'+encodeURIComponent(JSON.stringify(hash)):''),{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.AtlasVisor?.map&&AtlasVisor.map?.loaded(),null,{timeout:60000,polling:100});};
  const lista=()=>p.waitForFunction(()=>document.querySelector('#map').dataset.readyMs,null,{timeout:120000}),hay=()=>p.evaluate(()=>Boolean(AtlasVisor.map.getSource('previa')||AtlasVisor.map.getLayer('previa')));
  await cargar();await p.waitForFunction(()=>AtlasVisor.map.getLayer('previa')&&AtlasVisor.map.queryRenderedFeatures({layers:['previa']}).some(f=>f.properties.tipo==='hs'),null,{timeout:30000,polling:100});
  const v=await p.evaluate(()=>{const f=AtlasVisor.map.queryRenderedFeatures({layers:['previa']}).find(f=>f.properties.tipo==='hs'),c=f.geometry.type==='LineString'?f.geometry.coordinates:f.geometry.coordinates[0],q=AtlasVisor.map.project(c[c.length>>1]);
    for(const t of ['mousemove','click'])AtlasVisor.map.fire(t,{point:q,lngLat:AtlasVisor.map.unproject(q),originalEvent:new MouseEvent(t)});
    return {aviso:!document.querySelector('#loading').hidden,datos:['#count','#km'].map(s=>document.querySelector(s).textContent),panel:/Cero tramos/.test(document.body.innerText),ficha:document.querySelector('#info')?.hidden??true};});
  assert.deepEqual(v,{aviso:true,datos:['—','—'],panel:false,ficha:true},'la vista previa no da cifras, no abre fichas y mantiene el aviso de carga');
  // Con las vías añadidas pero sin dibujar, sigue debajo de ellas y encima del fondo; si se cambia la consulta, sobra.
  await p.evaluate(()=>{const f=AtlasVisor.map.isSourceLoaded.bind(AtlasVisor.map);window.dibujada=false;AtlasVisor.map.isSourceLoaded=s=>s==='rail'&&!window.dibujada?false:f(s);});soltar();await lista();
  const orden=await p.evaluate(()=>{const l=AtlasVisor.map.getStyle().layers.map(x=>x.id);return ['land','outside','previa','rail-casing','rail'].map(x=>l.indexOf(x));});
  assert(orden.every((x,i)=>x>=0&&(!i||x>orden[i-1])),'orden de capas: '+orden);
  await p.evaluate(()=>AtlasCapas.setState(AtlasEstado.setColor(AtlasCapas.getCanonical(),'ancho')));assert.equal(await hay(),false,'la vista previa no acompaña a otro color');
  await cargar();await p.waitForFunction(()=>AtlasVisor.map.getLayer('previa'),null,{timeout:30000});await p.evaluate(()=>{const f=AtlasVisor.map.isSourceLoaded.bind(AtlasVisor.map);AtlasVisor.map.isSourceLoaded=s=>s!=='rail'&&f(s);AtlasExport.run=()=>{window.exporta=Boolean(AtlasVisor.map.getLayer('previa'));};});soltar();await lista();
  assert.equal(await hay(),true);await p.evaluate(()=>document.querySelector('#export-map').click());assert.equal(await p.evaluate(()=>window.exporta),false,'la vista previa no se exporta');
  await cargar();soltar();await lista();await p.waitForFunction(()=>AtlasVisor.map.isSourceLoaded('rail')&&!AtlasVisor.map.getSource('previa')&&!AtlasVisor.map.getLayer('previa'),null,{timeout:60000,polling:100});
  assert.equal(await p.evaluate(()=>document.querySelector('#count').textContent),'59.621');
  // Un enlace con otra consulta no enseña lo que no se ha pedido.
  const E=createRequire(import.meta.url)('../../visor-ferroviario/estado.js'),i=E.initial();
  for(const [que,h] of Object.entries({color:E.serialize(E.setColor(i,'ancho')),filtro:E.serialize(E.setGroup(i,'vias','ancho',E.sel(['1000']))),tren:E.serialize(E.setLayer(i,'tren',true)),apagada:E.serialize(E.setLayer(i,'vias',false)),tresD:{...E.serialize(i),m:1}})){
    await cargar(h);await p.waitForTimeout(400);assert.equal(await hay(),false,'vista previa con '+que+' en el enlace');}
  await p.route(u=>u.pathname.endsWith('/previa.json'),r=>r.fulfill({status:404,body:''}));await cargar();soltar();await lista();assert.equal(await hay(),false);
  assert.deepEqual(p.errores,[]);await p.close();ok('Vista previa: sale mientras carga la red, sin cifras ni fichas, solo con la consulta inicial, y se quita al terminar; si falta, no pasa nada');
}
async function otraRed(){
  // La misma red con dos tramos cambiados de sitio: lo que se enlaza por posición iría a otro tramo, así que no se usa.
  const p=await abrir('index.html',/\/terrain-manifest\.js$/),fuera=[];p.on('request',r=>{if(!r.url().startsWith(base))fuera.push(r.url());});
  await p.unrouteAll();const D=JSON.parse(fs.readFileSync(path.join(root,'visor-ferroviario/datos.json'),'utf8')),F=D.rail.features;[F[0],F[1]]=[F[1],F[0]];const body=JSON.stringify(encode(D));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
  await p.route(u=>u.pathname.endsWith('/red.json'),r=>r.fulfill({status:200,contentType:'application/json',body}));
  await p.route(u=>u.pathname.endsWith('/terrain-manifest.js'),r=>r.fulfill({status:404,body:''}));
  await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs,null,{timeout:120000});
  for(const [f,re] of Object.entries({ejes:/ejes de Adif/,velocidades:/velocidad máxima;/,electrificacion:/electrificación corregida/,'en-obras':/salen como vía existente/,'sin-tren':/no se avisa de los tramos sin trenes/}))await espera(p,re,f+' de otra red');
  const r=await p.evaluate(async()=>{const s=AtlasCapas.getCanonical();s.tren.on=true;AtlasCapas.setState(s);await AtlasCapas.setWidth('traffic');await AtlasCapas.loadServices().catch(()=>{});
    return {servicios:AtlasCapas.loadState('services'),texto:document.body.textContent};});
  assert.equal(r.servicios,'error');
  for(const f of ['servicios','turismo','trafico-tramos'])await p.waitForFunction(x=>document.body.textContent.includes(x),'capas/'+f+'.json se generó con otra versión de la red',{timeout:10000}).catch(()=>assert.fail(f+' de otra red se usa o no se avisa'));
  ok('Otra red: los ocho ficheros enlazados por posición no se usan y se dice');
  await espera(p,/relieve del IGN \(sin sombreado ni vista 3D\)/,'terrain-manifest.js');
  assert.deepEqual(await p.evaluate(()=>document.querySelector('#mode').disabled),true);
  assert.match(await p.evaluate(()=>document.querySelector('#terrain-controls').textContent),/No se ha podido cargar el relieve del IGN/);
  await p.evaluate(()=>document.querySelector('#territory-reset').click());await p.waitForTimeout(500);
  assert.deepEqual(fuera.filter(u=>/amazonaws|elevation-tiles/.test(u)),[]);
  assert.deepEqual(p.errores,[]);await p.close();ok('Relieve: sin su manifiesto no se pide a un servidor ajeno, sus botones se apagan y se dice');
}
async function cabina(){
  const casos=[['cabina.html','cabina',/No se han podido cargar los gráficos/],['cabina.html','analisis',/No se ha podido cargar el análisis de la oferta/],['cabina.html','incidencias',/No se ha podido cargar el histórico/],
    ['cabina-rutas.html','rutas',/No se han podido cargar los datos de las rutas/],['cabina-rutas.html','cnmc',/No se han podido cargar algunos datos: los de la CNMC/],['cabina-rutas.html','retrasos',/algunos datos: los de cancelaciones y retrasos/],
    ['cabina-analisis.html','analisis',/No se han podido cargar los datos del análisis/],['cabina-analisis.html','analisis-trenes',/No se ha podido pintar.*«simuladores por tren»/],['cabina-analisis.html','analisis-mercado',/No se ha podido pintar.*«precio y demanda»/],
    ['cabina-analisis.html','carburante',/No se ha podido pintar «tren o coche»/],['cabina-analisis.html','analisis-recorridos',/No se ha podido cargar el recorrido|No se ha podido cargar el mapa de rodeos/],['cabina-analisis.html','analisis-mapa',/No se ha podido cargar el mapa/]];
  // De tres en tres: son páginas ligeras, y una por fichero.
  const uno=async([pag,f,re])=>{
    const p=await abrir(pag,new RegExp('/capas/'+f+'\\.json$'));
    // Los bloques que se cargan al acercarse necesitan recorrer la página.
    for(let i=0;i<12&&!p.pedidos.size;i++){await p.waitForTimeout(250);await p.mouse.wheel(0,1500);}
    await espera(p,re,pag+' · '+f);assert(p.pedidos.size,pag+' ya no pide '+f);assert.deepEqual(p.errores,[],pag+' · '+f);await p.close();
  };
  while(casos.length)await Promise.all(casos.splice(0,3).map(uno));
  ok('Cabina: los doce ficheros de sus tres páginas avisan si fallan');
}
try{
  browser=await chromium.launch({executablePath:process.env.VISOR_CHROME||undefined,headless:true,args:['--enable-unsafe-swiftshader']});
  if(PARTE!=='cabina'){await visor();await red();await previa();await otraRed();}
  if(PARTE!=='visor')await cabina();
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
