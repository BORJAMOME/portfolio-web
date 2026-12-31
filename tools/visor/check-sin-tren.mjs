/* Navegador, con los datos reales del repositorio: tramos sin trenes en mapa, fichas y buscador, fechas sin horario
   publicado, ubicaciones corregidas y cambio de color sin rehacer Tren.
     node tools/visor/check-sin-tren.mjs [--out <carpeta de capturas>] */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.VISOR_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),V=path.join(root,'visor-ferroviario');
const i=process.argv.indexOf('--out'),OUT=i>0?process.argv[i+1]:null;if(OUT)fs.mkdirSync(OUT,{recursive:true});
const J=f=>JSON.parse(fs.readFileSync(path.join(V,f),'utf8'));
const H=J('capas/horarios.json').meta,CUT=J('capas/sin-tren.json').tramos.find(t=>t.id==='zaragoza-teruel-sagunt');
const add=(iso,n)=>new Date(Date.parse(iso+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
// Un miércoles dentro del horario publicado, para no depender de los servicios de fin de semana.
let laborable=add(H.start,1);while(new Date(laborable+'T12:00:00Z').getUTCDay()!==3)laborable=add(laborable,1);
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',(mime[path.extname(file)]||'application/octet-stream')+'; charset=utf-8');fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/visor-ferroviario/index.html';
let browser;const diagnostico=[];   // caídas y recargas inesperadas
try{
  browser=await chromium.launch({executablePath:process.env.VISOR_CHROME||undefined,headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // Playwright da el mismo mensaje («Execution context was destroyed») para una recarga y para otros fallos del protocolo:
  // aquí se apuntan las caídas y las recargas de verdad, que nunca son válidas fuera de abrir().
  let opening=false;const fatal=diagnostico;
  page.on('crash',()=>fatal.push('la página se ha caído'));
  page.on('request',q=>{if(q.isNavigationRequest()&&q.frame()===page.mainFrame()&&!opening)fatal.push('recarga inesperada: '+q.url().slice(0,120));});
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
  const abrir=async()=>{opening=true;await page.goto('about:blank');await page.goto(url,{waitUntil:'domcontentloaded'});opening=false;await page.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs,null,{timeout:120000});await page.evaluate(async()=>{await AtlasCapas.loadCuts();});};
  const foto=async n=>{if(OUT)await page.screenshot({path:path.join(OUT,n+'.png')});};
  const ok=t=>console.log('✓ '+t);
  await abrir();

  // ── mapa y leyenda
  await page.evaluate(()=>{AtlasVisor.map.jumpTo({center:[-1.05,40.6],zoom:8});});
  await page.waitForFunction(()=>AtlasVisor.map.getLayer('sin-tren')&&AtlasVisor.map.getLayoutProperty('sin-tren','visibility')==='visible'&&AtlasVisor.map.queryRenderedFeatures({layers:['sin-tren']}).some(f=>f.properties.id==='zaragoza-teruel-sagunt'),null,{timeout:60000});
  assert.match(await page.locator('#legend').innerText().catch(()=>'')||await page.evaluate(()=>AtlasCapas.legendItems().map(x=>x.name).join('\n')),/Sin trenes: servicio por carretera/);
  await page.waitForFunction(()=>AtlasVisor.map.queryRenderedFeatures({layers:['sin-tren-label']}).length>0,null,{timeout:60000});await foto('mapa-teruel');ok('Mapa: el corte de Teruel se dibuja y sale en la leyenda');

  const vias=on=>page.evaluate(v=>{const c=document.querySelector('[data-layer="rail"]');c.checked=v;c.dispatchEvent(new Event('change',{bubbles:true}));const s=AtlasCapas.getCanonical();s.vias.on=v;AtlasCapas.setState(s);return AtlasVisor.map.getLayoutProperty('sin-tren','visibility');},on);
  assert.equal(await vias(false),'none','con Vías y Tren apagados no queda la marca suelta');assert.equal(await vias(true),'visible');
  await page.waitForFunction(()=>AtlasVisor.map.queryRenderedFeatures({layers:['sin-tren']}).length&&AtlasVisor.map.queryRenderedFeatures({layers:['rail-hit']}).length,null,{timeout:60000});ok('Apagar Vías oculta la marca y encenderla la devuelve');

  // ── ficha de tramo
  const punto=await page.evaluate(()=>{const f=AtlasVisor.map.queryRenderedFeatures({layers:['sin-tren']}).find(f=>f.properties.id==='zaragoza-teruel-sagunt');
    const g=AtlasVisor.map.getCanvas().getBoundingClientRect(),cs=f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates;
    for(const l of cs)for(const c of l){const p=AtlasVisor.map.project(c);if(p.x>500&&p.x<950&&p.y>250&&p.y<750&&AtlasVisor.map.queryRenderedFeatures([p.x,p.y],{layers:['rail-hit']}).length)return [p.x+g.x,p.y+g.y];}return null;});
  assert(punto,'hay un punto del corte en pantalla');
  await page.mouse.click(...punto);
  await page.waitForFunction(()=>Boolean(document.querySelector('#info-extra .route-cut')),null,{timeout:30000});
  await page.waitForTimeout(1500);
  const tramo=await page.locator('#info').innerText();
  assert.match(tramo,/Sin trenes: servicio por carretera/i);assert.match(tramo,/17 de febrero de 2025/);
  assert(!/trenes al día\s*$/mi.test(tramo),'la cifra de trenes dice que es la del horario');
  await foto('ficha-tramo');ok('Ficha del tramo: corte, fecha y servicio por carretera');

  // ── fichas de estación
  const ficha=async sid=>{await page.evaluate(s=>{AtlasCapas.stationInfo(s);},sid);await page.waitForTimeout(2500);return page.locator('#info').innerText();};
  const teruel=await ficha('renfe-national:67200');
  assert.match(teruel,/Sin trenes: servicio por carretera/i);assert.match(teruel,/17 de febrero de 2025/);assert.match(teruel,/según el horario/i);
  assert(teruel.indexOf('Sin trenes entre')<teruel.indexOf('Trenes que paran aquí'),'el aviso va antes que los trenes');assert.equal(await page.locator('.route-cut').count(),1);await foto('ficha-teruel');
  assert.doesNotMatch(await ficha('renfe-national:04040'),/Sin trenes: servicio/i);
  ok('Ficha de estación: aviso en Teruel y no en Zaragoza Delicias');
  const lugar=code=>page.evaluate(async c=>{const f=JSON.parse(JSON.stringify(AtlasVisor.map.getSource('stations')._data?.geojson||AtlasVisor.map.getSource('stations')._data)).features.find(f=>String(f.properties.CODIGO)===c);return [f.properties.PROVINCIA,f.properties.PAIS];},code);
  assert.deepEqual(await lugar('97015'),['TARRAGONA','ESPAÑA']);assert.deepEqual(await lugar('97004'),['TARRAGONA','ESPAÑA']);
  assert.deepEqual(await lugar('79316'),['','FRANCIA']);assert.deepEqual(await lugar('22402'),['','PORTUGAL']);
  ok('PortAventura y Portave.Ferrari en Tarragona, Cerbère en Francia y Valença en Portugal');

  // ── buscador
  const ruta=async(a,b,iso)=>{await page.evaluate(v=>{window.__ruta=null;AtlasRoute.restore(v).then(()=>{window.__ruta='ok';},e=>{window.__ruta=String(e);});},'c:'+a+'>c:'+b+'@'+iso+'T06:00');
    await page.waitForFunction(()=>window.__ruta,null,{timeout:60000});assert.equal(await page.evaluate(()=>window.__ruta),'ok');await page.locator('.route-card').waitFor({timeout:60000});await page.waitForTimeout(300);return page.locator('#info').innerText();};
  const zt=await ruta('04040','67200',laborable);
  assert.match(zt,/Sin trenes entre Zaragoza, Teruel y Sagunt/);assert.match(zt,/17 de febrero de 2025/);assert.match(zt,/por carretera/i);
  assert.doesNotMatch(zt,/Recomendada/);assert.doesNotMatch(zt,/\d:\d\d?\.\d/,'horas sin decimales');assert.doesNotMatch(zt,/hasta el 29-11-2026/);
  assert(await page.evaluate(()=>{const a=document.querySelector('.route-cut a');return a.href.startsWith('https://')&&a.rel.includes('noopener');}));
  await foto('ruta-zaragoza-teruel');ok('Buscador: Zaragoza–Teruel avisa del corte, con fecha y fuente, y no se recomienda');
  const mv=await ruta('60000','03216',laborable);
  assert.match(mv,/Recomendada/);assert.doesNotMatch(mv,/aún no ha publicado|Sin trenes entre/);
  ok('Buscador: Madrid–València dentro del horario sigue con su recomendada y sin avisos');
  const tarde=add(H.end,-20)>'2027-03-01'?'2027-02-10':add(H.end,-1);
  const mvl=await ruta('60000','03216',tarde>laborable?tarde:laborable);
  assert.match(mvl,/Renfe \(alta velocidad, larga y media distancia\) aún no ha publicado los horarios de ese día/);assert.doesNotMatch(mvl,/Recomendada/);
  await foto('ruta-sin-publicar');ok('Buscador: pasada la cobertura de Renfe avisa y no recomienda ('+tarde+')');
  await page.setViewportSize({width:390,height:844});await ruta('04040','67200',laborable);await page.waitForTimeout(600);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'sin desbordamiento en móvil');await foto('movil-ruta');ok('Móvil: el aviso cabe a 390 px');

  // ── cambio de color con Tren encendido
  await page.setViewportSize({width:1440,height:1000});await abrir();
  await page.evaluate(()=>{const s=AtlasCapas.getCanonical();s.tren.on=true;s.vias.on=true;AtlasCapas.setState(s);});
  await page.waitForFunction(()=>AtlasCapas.result().tren.ids.length>0&&AtlasCapas.scene3d().overlay.length>0,null,{timeout:120000});await page.waitForTimeout(3000);
  const c=await page.evaluate(async()=>{
    const src=AtlasVisor.map.getSource('cx-lines'),set=src.setData;let n=0;src.setData=function(...a){n++;return set.apply(this,a);};
    const antes=AtlasCapas.legendItems().filter(x=>x.name.startsWith('Tren')).length,E=AtlasEstado;
    const t0=performance.now();for(const k of ['titular','tipo','ancho'])AtlasCapas.setState(E.setColor(AtlasCapas.getCanonical(),k));const ms=(performance.now()-t0)/3,color=n;
    const despues=AtlasCapas.legendItems().filter(x=>x.name.startsWith('Tren')).length,leyenda=AtlasCapas.legendItems().filter(x=>x.name.startsWith('Vías')).map(x=>x.name).join('|');
    const s=AtlasCapas.getCanonical();s.tren.groups.familia=E.sel(['alta']);AtlasCapas.setState(s);
    const fin=performance.now()+60000;while(!AtlasCapas.bandsReady()&&performance.now()<fin)await new Promise(r=>setTimeout(r,50));   // las bandas se calculan en un Worker
    return {ms,color,antes,despues,leyenda,filtro:n,solo:AtlasCapas.legendItems().filter(x=>x.name.startsWith('Tren')).length};});
  assert.equal(c.color,0,'cambiar el color no rehace Tren');assert.equal(c.antes,c.despues);assert.match(c.leyenda,/ancho/i);
  assert(c.filtro>0,'un filtro de Tren sí la rehace');assert(c.solo<c.antes);
  console.log('✓ Cambiar «Colorear por» no rehace Tren ('+Math.round(c.ms)+' ms por cambio) y un filtro de Tren sí');
  assert.deepEqual(errors,[]);assert.deepEqual(fatal,[]);
  await page.close();
}catch(e){
  if(diagnostico.length)console.error('Causa: '+diagnostico.join(' · '));
  throw e;
}finally{await browser?.close();await new Promise(r=>server.close(r));}
