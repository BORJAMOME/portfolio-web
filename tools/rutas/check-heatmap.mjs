/* Prueba de interfaz local: modos, filtros, vacío, móvil y CSP real. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {chromium} from 'playwright';
const root=fileURLToPath(new URL('../../',import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.pbf':'application/x-protobuf'};
const server=createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));if(!file.startsWith(root)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',(types[path.extname(file)]||'application/octet-stream')+'; charset=utf-8');res.end(fs.readFileSync(file));});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],violations=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.addEventListener('securitypolicyviolation',e=>{if(e.blockedURI!=='https://fonts.googleapis.com')console.error('CSP:',e.violatedDirective);});});
  page.on('console',m=>{if(m.text().startsWith('CSP:'))violations.push(m.text());});
  await page.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  await page.goto(`http://127.0.0.1:${server.address().port}/visor-ferroviario/cabina-rutas.html`);
  await page.waitForFunction(()=>window.RutasHeatmapSelection?.rows.length>0);
  const initialCount=await page.evaluate(()=>window.RutasHeatmapSelection.rows.length);
  // Una fila = mismo borde superior. Los filtros ocupan dos; los KPI, una.
  const tops=sel=>page.evaluate(sel=>[...new Set([...document.querySelectorAll(sel)].filter(e=>e.offsetParent).map(e=>Math.round(e.getBoundingClientRect().bottom/6)))].length,sel);
  assert.equal(await tops('#filters :is(input[type=search],input[type=number],select)'),2,'Filtros en dos filas');
  assert.equal(await tops('#kpis .kpi'),1,'KPI generales en una fila');
  // El mapa se carga solo al acercarse.
  const ready=p=>p.waitForFunction(()=>window.RutasHeatmapData?.mode==='coverage',null,{timeout:60000});
  const show=p=>p.evaluate(()=>document.querySelector('.rh-panel').scrollIntoView());
  await show(page);await ready(page);
  assert.equal(await tops('#rh-kpis>div'),1,'KPI del mapa en una fila');
  assert(await page.evaluate(()=>{scrollTo(0,document.documentElement.scrollHeight);return new Promise(r=>setTimeout(()=>r(Math.abs(document.querySelector('#filtros').getBoundingClientRect().top)<2),300));}),'Filtros anclados arriba al bajar');
  const wide=await page.evaluate(()=>[document.querySelector('#rh-stage').offsetWidth,document.querySelector('#filtros').offsetWidth,!!window.RutasHeatmapData.map]);
  assert(wide[0]>wide[1],'El mapa es más ancho que la página');assert(wide[2],'WebGL disponible en la prueba');
  const choose=(name,value)=>page.evaluate(([n,v])=>document.querySelector(`[name=${n}][value="${v}"]`).click(),[name,value]);
  const data=fn=>page.evaluate(fn);
  for(const mode of ['frequency','connectivity','routes','potential','coverage']){
    await choose('rh-mode',mode);await page.waitForFunction(m=>window.RutasHeatmapData.mode===m,mode);
    assert((await page.locator('#rh-headline').textContent()).length>20);assert.equal(await page.locator('#rh-kpis>div').count(),4);
    assert(await page.locator('#rh-tbody tr button').count()>0,mode);assert(await data(()=>window.RutasHeatmapData.items.some(i=>i.value>0)),mode+' debe contener valores reales');
    console.log(mode,await page.locator('#rh-headline').textContent());
  }
  // Regresión geográfica: estación existente y territorio sin red se distinguen.
  const geo=await data(()=>({canary:window.RutasHeatmapData.items.some(i=>['Las Palmas','Santa Cruz de Tenerife'].includes(i.province)),galicia:window.RutasHeatmapData.items.filter(i=>i.community==='Galicia'&&i.stationCount>0).map(i=>({value:i.value,served:i.servedCount})),comma:window.RutasHeatmapData.items.filter(i=>/, (A|La|El|O|Las|Los)$/.test(i.label)).length}));
  assert.equal(geo.canary,false);assert.equal(geo.comma,0,'Artículo pospuesto en los nombres');assert(geo.galicia.length>20);assert(geo.galicia.filter(i=>i.served>0).every(i=>i.value===0));
  // Ficha de zona: municipio con nombre, provincia, comunidad y habitantes.
  await page.fill('#rh-goto','miranda de eb');await page.press('#rh-goto','ArrowDown');await page.press('#rh-goto','Enter');
  assert.match(await page.locator('#rh-detail').innerText(),/Municipio · Burgos · Castilla y León[\s\S]*Miranda de Ebro[\s\S]*Habitantes/);
  await page.fill('#rh-goto','coruña');assert((await page.locator('#rh-goto-list').innerText()).includes('Provincia'));await page.press('#rh-goto','Escape');
  await page.click('#rh-close');assert(await page.locator('#rh-inspector').isHidden());
  // Tramo: ficha con rutas y salto a la tabla.
  await choose('rh-mode','routes');
  // Trenes por tramo: da lo mismo que el mapa de la Cabina; el sábado hay menos trenes; cada parte suma el total.
  const flow=()=>data(()=>{const i=window.RutasHeatmapData.items;return {ld:Math.max(...i.map(x=>x.ld)),top:Math.max(...i.map(x=>x.value)),sum:i.every(x=>x.ld+x.cer===x.value&&x.value>0)};}),work=await flow();
  const cabina=JSON.parse(fs.readFileSync(path.join(root,'visor-ferroviario/capas/analisis-mapa.json'),'utf8')).resumen;
  assert.equal(work.ld,cabina.max_ld,'Máximo de media y larga distancia');assert.equal(work.top,cabina.max_total,'Máximo total: Rutas y Cabina dan la misma cifra');assert(work.sum);
  await choose('rh-day','5');const saturday=await flow();assert(saturday.sum&&saturday.top<work.top,'Sábado');await choose('rh-day','2');
  await page.locator('#rh-tbody button').first().click();assert(await page.locator('#rh-inspector details').count()>0);
  await page.locator('#rh-inspector summary').first().click();await page.locator('#rh-inspector a').first().click();
  assert.equal(await page.locator('.rt-exp[aria-expanded=true]').count(),1,'La ruta se abre en la tabla');
  await page.fill('#rh-search','no-hay-ningun-tramo');assert.equal(await page.locator('#rh-tbody button').count(),0);await page.fill('#rh-search','');
  const downloadPromise=page.waitForEvent('download');await page.click('#rh-csv');assert((await downloadPromise).suggestedFilename().startsWith('mapa-routes-'));
  // Filtros, día y vacío.
  await choose('rh-mode','frequency');await page.selectOption('#f-op','OUIGO');
  assert(await data(()=>window.RutasHeatmapSelection.rows.every(r=>r.op==='OUIGO')));
  await choose('rh-day','5');
  // La fecha del día 5 sale de los datos (semana de referencia), no de un valor fijo que caduca al regenerar.
  const day5=JSON.parse(fs.readFileSync(path.join(root,'visor-ferroviario/capas/rutas-actividad.json'),'utf8')).referencia[5];
  assert((await page.locator('#rh-status').textContent()).includes(day5));
  await page.fill('#f-q','no-existe-esta-estacion');await page.waitForFunction(()=>window.RutasHeatmapSelection.rows.length===0);
  assert.equal(await data(()=>window.RutasHeatmapData.items.length),0);
  await choose('rh-mode','coverage');assert(await data(()=>window.RutasHeatmapData.items.every(i=>i.value===null)));
  await page.click('#f-reset');await page.waitForFunction(n=>window.RutasHeatmapSelection.rows.length===n,initialCount);
  for(const [ca,pr] of [['País Vasco','Álava'],['Comunitat Valenciana','Castellón'],['Comunitat Valenciana','Valencia']]){
    if(!await page.locator('#f-ca option').evaluateAll((o,v)=>o.some(x=>x.value===v),ca)){assert.notEqual(ca,'País Vasco');continue;}
    await page.selectOption('#f-ca',ca);await page.selectOption('#f-pr',pr);
    assert(await data(()=>window.RutasHeatmapData.items.length>0),'Equivalencia de nombre: '+pr);await choose('rh-mode','potential');assert.equal(await data(()=>window.RutasHeatmapData.items.length),1,pr);await choose('rh-mode','coverage');}
  await page.click('#f-reset');await page.waitForFunction(n=>window.RutasHeatmapSelection.rows.length===n,initialCount);
  // Tabla de rutas: tres lecturas, sin desplazamiento horizontal.
  for(const [tab,col] of [['viaje','Velocidad media'],['fiabilidad','Cancelados'],['oferta','Salidas a lo largo del día']]){await choose('rt-tab',tab);assert((await page.locator('#thead').innerText()).includes(col),tab);
    assert(await page.evaluate(()=>{const t=document.querySelector('.rt-table'),w=document.querySelector('.rt-wrap');return t.scrollWidth<=w.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth;}),'Desbordamiento: '+tab);}
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(400);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Desbordamiento móvil');
  // La tabla se ajusta al procesar «resize», que en un equipo cargado puede tardar más que una espera fija.
  assert.equal(await page.locator('.rt-detail').count(),1,'Sigue abierta la ficha de la ruta');
  await page.waitForFunction(()=>document.querySelector('.rt-row .rt-c-ruta').offsetWidth>150,null,{timeout:15000}).catch(()=>assert.fail('Con una ficha abierta, el nombre de la ruta se lee en móvil'));
  await page.click('#f-toggle');assert(await page.locator('#f-op').isVisible());
  // En móvil el mapa se dibuja entero y el aviso de carga se retira.
  const phone=await browser.newPage({viewport:{width:390,height:844}});await phone.goto(page.url().split('#')[0]);await phone.waitForFunction(()=>window.RutasHeatmapSelection?.rows.length>0);await show(phone);await ready(phone);
  await phone.waitForFunction(()=>!document.querySelector('#rh-map').classList.contains('is-drawing'),null,{timeout:60000});
  assert(await phone.evaluate(()=>{const m=window.RutasHeatmapData.map;return m.loaded()&&new Set(m.queryRenderedFeatures().filter(f=>f.source==='muni').map(f=>f.id)).size>4000;}),'Mapa incompleto en móvil');await phone.close();
  // axe se inyecta solo en contexto de prueba, con CSP desactivada para la auditoría.
  const context=await browser.newContext({bypassCSP:true,viewport:{width:1440,height:1000}});const audit=await context.newPage();
  await audit.goto(page.url().split('#')[0]);await audit.waitForFunction(()=>window.RutasHeatmapSelection?.rows.length>0);await show(audit);await ready(audit);
  await audit.fill('#rh-goto','Zaragoza Delicias');await audit.press('#rh-goto','Enter');await audit.locator('.rt-exp').first().click();
  const require=createRequire(import.meta.url);await audit.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  const axe=await audit.evaluate(async()=>window.axe.run('main',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}));
  assert.deepEqual(axe.violations.map(x=>({id:x.id,nodes:x.nodes.slice(0,5).map(n=>n.target+' '+(n.any[0]?.message||''))})),[]);
  assert.deepEqual(errors,[]);assert.deepEqual(violations,[]);
  console.log('OK: filas y barra fija, cinco lecturas, ficha de zona, salto a la tabla, día, filtros, provincias bilingües, vacío, tabla, móvil, CSP y accesibilidad.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
