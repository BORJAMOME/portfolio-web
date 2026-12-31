/* Navegador, con los datos reales del repositorio: vías sin abrir, km de obras y leyenda, estaciones corregidas, calendarios
   vencidos, trenes de lujo y semana de referencia en Cabina.
     node tools/visor/check-fiabilidad.mjs [--out <carpeta de capturas>] */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.VISOR_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),V=path.join(root,'visor-ferroviario');
const i=process.argv.indexOf('--out'),OUT=i>0?process.argv[i+1]:null;if(OUT)fs.mkdirSync(OUT,{recursive:true});
const J=f=>JSON.parse(fs.readFileSync(path.join(V,f),'utf8')),O=J('capas/en-obras.json');
const extra=[...J('capas/corredores.geojson').features.map(f=>f.properties).filter(p=>p.status!=='service'),...O.obras.map(o=>({status:o.estado,km:o.km}))];
const kmDe=s=>Math.round(extra.filter(p=>p.status===s).reduce((t,p)=>t+(p.km||0),0));
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',(mime[path.extname(file)]||'application/octet-stream')+'; charset=utf-8');fs.createReadStream(file).pipe(res);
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
  const pintado=()=>page.waitForFunction(()=>AtlasVisor.map.loaded()&&AtlasVisor.map.areTilesLoaded(),null,{timeout:60000});
  // ── globales (T-06): de más frente a la misma página sin atlas.js, AtlasVisor y los dos que otros scripts crean al recibir el mapa
  {
    const nombres=async p=>{const c=await p.context().newCDPSession(p),{names}=await c.send('Runtime.globalLexicalScopeNames');return [...names,...await p.evaluate(()=>Object.getOwnPropertyNames(window))];};
    const p=await browser.newPage();await p.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());await p.route(/\/atlas\.js/,r=>r.abort());
    await p.goto(base+'index.html',{waitUntil:'domcontentloaded'});const sin=new Set(await nombres(p));await p.close();
    assert.deepEqual((await nombres(page)).filter(n=>!sin.has(n)).sort(),['AtlasBandsForTest','AtlasStationCartelas','AtlasVisor'],'atlas.js solo publica AtlasVisor');
    ok('Globales: atlas.js solo publica AtlasVisor');
  }

  // ── tamaño: la cabecera puede cambiar la altura del mapa nada más crearlo (antes del primer aviso de tamaño, que MapLibre
  // ignora) o poco después. Aquí se cambia siempre en esos dos momentos: el lienzo la sigue y el centro de la vista no se mueve.
  for(const [width,height] of [[390,900],[1440,1000]]){
    const centros=[];
    for(const espera of [0,80]){
      const p=await browser.newPage({viewport:{width,height}});await p.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());await p.route(/\/(red|previa)\.json/,()=>{});
      await p.addInitScript(ms=>new MutationObserver((_,o)=>{
        const m=document.querySelector('#map');if(!m?.querySelector('canvas'))return;
        o.disconnect();const cambia=()=>{m.style.height='500px';};if(ms)setTimeout(cambia,ms);else cambia();
      }).observe(document,{childList:true,subtree:true}),espera);
      await p.goto(base+'index.html',{waitUntil:'domcontentloaded'});await p.waitForSelector('#map canvas');await p.waitForTimeout(1200);
      const [mapa,lienzo]=await p.evaluate(()=>['#map','#map canvas'].map(s=>{const e=document.querySelector(s);return [e.clientWidth,e.clientHeight];}));
      centros.push(await p.evaluate(()=>AtlasVisor.map.getCenter().lat.toFixed(2)));
      await p.close();assert.equal(mapa[1],500);assert.deepEqual(lienzo,mapa,'lienzo y mapa a '+width+' px');
    }
    assert.equal(centros[0],centros[1],'mismo centro a '+width+' px');
  }
  ok('Tamaño: el lienzo ocupa el mapa y la vista no se desplaza, a 390 y a 1440 px');

  // ── vías sin abrir: ni dibujadas como vía ni contadas
  await page.evaluate(()=>{const s=AtlasCapas.getCanonical();s.tren.on=false;s.vias.on=true;AtlasCapas.setState(AtlasEstado.setColor(s,'estado'));AtlasVisor.map.jumpTo({center:[-2.5,43.05],zoom:9.5});});
  await page.waitForFunction(()=>AtlasVisor.map.queryRenderedFeatures({layers:['vias-extra-construction']}).length>0,null,{timeout:60000});await pintado();
  const y=await page.evaluate(()=>({abiertas:AtlasVisor.map.queryRenderedFeatures({layers:['rail','rail-hit','rail-double','rail-electric']}).filter(f=>f.properties.sin_abrir).length,vias:AtlasVisor.map.queryRenderedFeatures({layers:['rail']}).length,
    fuente:AtlasVisor.map.querySourceFeatures('rail').filter(f=>f.properties.sin_abrir).length,color:AtlasVisor.map.getPaintProperty('vias-extra-construction','line-color')}));
  assert.equal(y.abiertas,0);assert(y.vias>50,'el resto de la red sigue');assert(y.fuente>10,'hay tramos marcados en pantalla');assert.equal(y.color,'#C45C00');
  await foto('y-vasca');ok('Y vasca: ningún tramo sin abrir se dibuja como vía; la obra va discontinua');
  const id=O.obras[0].id;
  await page.evaluate(()=>{AtlasVisor.map.jumpTo({center:[-4.45,42.35],zoom:9});});
  await page.waitForFunction(x=>AtlasVisor.map.queryRenderedFeatures({layers:['vias-extra-construction']}).some(f=>f.properties.id===x),id,{timeout:60000});await pintado();
  const punto=await page.evaluate(x=>{const g=AtlasVisor.map.getCanvas().getBoundingClientRect();for(const f of AtlasVisor.map.queryRenderedFeatures({layers:['vias-extra-construction']}).filter(f=>f.properties.id===x))for(const l of f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates)for(const c of l){
    const p=AtlasVisor.map.project(c);if(p.x>480&&p.x<950&&p.y>200&&p.y<800&&!AtlasVisor.map.queryRenderedFeatures([[p.x-8,p.y-8],[p.x+8,p.y+8]],{layers:['rail-hit','stations']}).length)return [p.x+g.x,p.y+g.y];}return null;},id);
  assert(punto,'punto de la obra en pantalla');await page.mouse.click(...punto);
  await page.waitForFunction(()=>!document.querySelector('#info').hidden,null,{timeout:20000});const obra=await page.locator('#info').innerText();
  assert.match(obra,/Palencia – Alar del Rey/);assert.match(obra,/En construcción/);assert.match(obra,/BOE-B-2026-35110/);await foto('palencia-alar');ok('Palencia–Alar del Rey: ficha «en construcción» con su anuncio del BOE');

  // ── km de obras y proyectos, y leyenda
  for(const [estado,color] of [['construction','#C45C00'],['project','#AA4499']]){
    const r=await page.evaluate(e=>{const s=AtlasCapas.getCanonical();s.vias.groups.estado=AtlasEstado.sel([e]);AtlasCapas.setState(s);
      return {km:Number(document.querySelector('#km').textContent.replace(/\D/g,'')),n:Number(document.querySelector('#count').textContent.replace(/\D/g,'')),metros:AtlasCapas.result().vias.metros,leyenda:AtlasCapas.legendItems(),pintura:AtlasVisor.map.getPaintProperty('vias-extra-'+e,'line-color')};},estado);
    assert(Math.abs(r.km-kmDe(estado))<=1,estado+': '+r.km+' frente a '+kmDe(estado));assert.equal(r.km,Math.round(r.metros/1000),'indicador y exportación');assert.equal(r.n,extra.filter(p=>p.status===estado).length);
    assert.equal(r.pintura,color);assert(r.leyenda.some(x=>x.color===color),'la leyenda lleva el color del mapa');console.log('✓ '+estado+': '+r.km+' km en el indicador, el resultado y la leyenda');}
  await foto('estado-proyecto');

  // ── estaciones corregidas
  const est=J('capas/correcciones-estaciones.json').estaciones,mal=await page.evaluate(e=>{const d=AtlasVisor.map.getSource('stations')._data,F=(d.geojson||d).features,by=new Map(F.map(f=>[String(f.properties.CODIGO),f.geometry.coordinates]));
    return Object.entries(e).filter(([k,x])=>x.coordenadas&&JSON.stringify(by.get(k))!==JSON.stringify(x.coordenadas)).map(x=>x[0]);},est);
  assert.deepEqual(mal,[]);
  await page.evaluate(()=>AtlasCapas.loadServices().then(()=>{AtlasCapas.stationInfo('renfe-national:08240');}));await page.waitForFunction(()=>/MEDINA DEL CAMPO|Medina del Campo/.test(document.querySelector('#info').innerText),null,{timeout:60000});await page.waitForTimeout(1500);
  assert.match(await page.locator('#info').innerText(),/Renfe la publica a 3,1 km de su sitio/);
  await page.evaluate(()=>{AtlasVisor.map.jumpTo({center:[-4.9166,41.304],zoom:12.5});});await page.waitForTimeout(2500);await foto('medina-av');ok('Medina del Campo AV en su sitio, con la corrección explicada en la ficha');

  // ── calendarios vencidos
  const linea=async src=>{await page.evaluate(async s=>{const c=await (await fetch('transit-catalog.json')).json();await AtlasThemes.loadTransit?.();await AtlasThemes.prepareConnections();const l=c.lines.find(l=>l.source_id===s);AtlasThemes.lineCard({line_id:l.id,...l});},src);await page.waitForTimeout(300);return page.locator('#info').innerText();};
  const metro=await linea('metro');assert.match(metro,/Calendario vencido/i);assert.match(metro,/terminó el 27 de mayo de 2026/);assert.match(metro,/ha retirado el archivo público/);await foto('metro-vencido');
  const credito=()=>page.$$eval('#info dt',l=>l.filter(d=>d.textContent==='Atribución y licencia').flatMap(d=>[...d.nextElementSibling.querySelectorAll('a')].map(a=>a.textContent+' → '+a.href)));
  assert.deepEqual(await credito(),['Powered by CRTM → https://www.crtm.es/','Licencia de datos abiertos del CRTM → https://www.crtm.es/licencia-de-uso/']);
  await linea('zaragoza-tranvia');assert.equal((await credito())[0],'Powered by MITRAMS → https://www.transportes.gob.es/');await foto('zaragoza-licencia');
  assert.match(await linea('fgv-valencia'),/no indica licencia/);ok('Cada línea urbana enlaza a su titular y su licencia, y la de FGV dice que no consta');
  assert.doesNotMatch(await linea('sfm'),/vencido|terminó/i);ok('Metro de Madrid sale con el calendario vencido; el de Mallorca (hasta 2036), no');

  // ── trenes de lujo
  await page.evaluate(async()=>{const t=await (await fetch('capas/turismo.json')).json();await AtlasCapas.restore({v:2,tr:{on:1,g:{familia:['turistico']}},sel:{x:t.experiences.find(e=>e.name==='Al Ándalus').id}});});
  await page.waitForFunction(()=>/Al Ándalus/.test(document.querySelector('#info h2')?.innerText||document.querySelector('#info').innerText),null,{timeout:60000});
  assert.match(await page.locator('#info').innerText(),/temporada 2027, comprobada el 24\/12\/2026/);
  assert.match(await page.locator('.tour-links a').first().getAttribute('href'),/itinerarios-2027$/);await foto('al-andalus');ok('Al Ándalus: enlace a la temporada 2027 y precio con fecha');

  // ── semana de referencia en Cabina, con y sin festivos
  const rutas=J('capas/rutas.json'),abrir=async(d,n)=>{const p=await browser.newPage({viewport:{width:1440,height:1000}});p.on('pageerror',e=>errors.push(e.message));await p.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
    await p.route('**/capas/rutas.json*',r=>r.fulfill({json:d}));await p.goto(base+'cabina-rutas.html',{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>document.querySelectorAll('#kpis > *').length>3,null,{timeout:60000});
    const t=await p.evaluate(()=>[document.querySelector('#ref').innerText,document.querySelector('#kpis').innerText,document.querySelector('#thead').innerText].join('\n'));if(OUT)await p.screenshot({path:path.join(OUT,n+'.png')});await p.close();return t;};
  const con=structuredClone(rutas);con.referencia.festivos=['2027-01-01'];for(const r of con.rutas)r.mes=r.anio=null;
  const sin=structuredClone(rutas);sin.referencia.festivos=[];for(const r of sin.rutas)r.anio=r.sem*52;
  const a=await abrir(con,'rutas-festivo'),b=await abrir(sin,'rutas-tipo');
  assert.match(a,/con festivos nacionales: no es una semana tipo/);assert.doesNotMatch(a,/al año|Año \(estimado\)/i);
  assert.match(b,/al año, unos/);assert.match(b,/Año \(estimado\)/i);assert.doesNotMatch(b,/festivos/);ok('Rutas: con festivos lo declara y no estima el año; sin ellos, sí');
  assert.deepEqual(errors,[]);
}finally{await browser?.close();await new Promise(r=>server.close(r));}
