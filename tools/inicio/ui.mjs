/* Pruebas de integración: reutiliza Playwright y axe instalados para las comprobaciones del portfolio.
   --manual=<fuente privada opcional> --out=<carpeta de evidencias fuera del sitio público> */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createPreview } from './preview.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.INICIO_PLAYWRIGHT || 'playwright');
const axePath=process.env.INICIO_AXE || require.resolve('axe-core/axe.min.js');
const arg=name=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3);
const manual=arg('manual'),out=arg('out');
if(out) mkdirSync(out,{recursive:true});
const preview=await createPreview({manual,axePath});
const data=JSON.parse(readFileSync(resolve(root,'visor-ferroviario/capas/inicio-resumen.json')));
// Los valores esperados salen del propio resumen (se regenera cada semana) con el mismo formato que ferro-home.js.
const fmtInt=new Intl.NumberFormat('es-ES',{useGrouping:'always',maximumFractionDigits:0}),fmtDec=new Intl.NumberFormat('es-ES',{useGrouping:'always',minimumFractionDigits:1,maximumFractionDigits:1});
const expected=data.metrics.map(m=>m.id==='viajeros'?fmtDec.format(m.value/1e6):m.id==='cuota'?fmtDec.format(m.value):fmtInt.format(m.value));
const browser=await chromium.launch({executablePath:process.env.INICIO_BROWSER || undefined,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results=[];
async function step(name,fn){if(process.env.INICIO_ONLY&&!new RegExp(process.env.INICIO_ONLY).test(name))return;try{await fn();results.push({name,ok:true});console.log('OK · '+name);}catch(error){results.push({name,ok:false,error:error.message});console.log('FALLO · '+name+' · '+error.message.slice(0,600));}}
const modes=manual?['local','privado']:['privado'];
const pageUrl=mode=>preview.base+(mode==='local'?'/index.html':'/portfolio/area-privada.html#/estudio');
async function open(mode,{width=1440,height=1000,theme='light',summary,failSummary=false,realMap=false}={}){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
  await context.route(/fonts\.(googleapis|gstatic)|googletagmanager|google-analytics/,r=>r.abort());
  if(!realMap) await context.route(/\/(?:mapa|visor-ferroviario)\/index.html(?:\?.*)?$/,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><title>Visor de prueba</title><div id="map" data-ready-ms="1">Mapa simulado para las pruebas de portada</div></html>'}));
  if(summary || failSummary){
    await context.route(/\/inicio-resumen\.(js|json)(?:\?.*)?$/,r=>failSummary?r.fulfill({status:503,body:'Error de prueba'}):r.fulfill({contentType:r.request().url().includes('.json')?'application/json':'text/javascript',body:r.request().url().includes('.json')?JSON.stringify(summary):'window.FerroHomeSummary='+JSON.stringify(summary)+';'}));
  }
  await context.addInitScript(theme=>{
    localStorage.setItem('ferro_theme',JSON.stringify(theme));
    // El bootstrap local espera el nombre sin JSON; el privado usa lsGet.
    localStorage.setItem('ferro_theme',theme);localStorage.setItem('bm_me_theme',JSON.stringify(theme));
    document.addEventListener('securitypolicyviolation',e=>{(window.__inicioCsp ||= []).push(e.violatedDirective+' '+e.blockedURI);});
  },theme);
  const page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>requests.push({url:r.url(),main:r.frame()===page.mainFrame()}));
  await page.goto(pageUrl(mode));
  await page.locator('.ferro-home').waitFor();
  if(!failSummary) await page.locator('[data-home-metrics][aria-busy="false"]').waitFor();
  return {page,context,errors,requests};
}
try{
 for(const mode of modes){
  for(const [width,height] of [[1440,1000],[1280,800],[768,1024],[390,844],[320,740]]){
   for(const theme of ['light','dark']) await step(mode+' '+width+' '+theme+' · composición y WCAG',async()=>{
    const {page,context,errors}=await open(mode,{width,height,theme});
    try{
      assert.deepEqual(await page.locator('.ferro-home__value').allTextContents(),expected);
      assert.equal(await page.locator('.ferro-home iframe').count(),1);
      assert.equal(await page.locator('.ferro-home').getByText(/Ruta de lectura|Para estudiar/).count(),0);
      assert.ok(await page.locator('.ferro-home__art img').evaluate(img=>img.complete&&img.naturalWidth===1600));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'Desbordamiento horizontal');
      const overlap=await page.locator('.brand').evaluate(e=>{const bar=e.closest('.appbar-in'),a=e.getBoundingClientRect(),b=bar.querySelector('.appbar-r').getBoundingClientRect();return a.right>b.left+1&&a.bottom>b.top+1&&b.bottom>a.top+1;});
      assert.equal(overlap,false,'La marca y las acciones se solapan');
      // axe prueba estilos y lee hojas remotas; esas operaciones pueden generar
      // sus propios eventos CSP. Se comprueba la aplicación antes de ejecutarlo.
      assert.deepEqual(await page.evaluate(()=>window.__inicioCsp||[]),[]);
      await page.addScriptTag({url:preview.base+'/__inicio_axe.js'});
      const a11y=await page.evaluate(async mode=>axe.run({include:mode==='local'?['.ferro-home']:[['.me-host','.ferro-home']]},{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}),mode);
      assert.deepEqual(a11y.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[]);
      assert.deepEqual(errors,[]);
      if(out && [1440,320].includes(width)) await page.screenshot({path:resolve(out,mode+'-'+width+'-'+theme+'.png'),fullPage:false});
    } finally {await context.close();}
   });
  }
  await step(mode+' · navegación, búsqueda, lectura, foco y ampliación',async()=>{
    const {page,context}=await open(mode,{width:1280,height:800});
    try{
      const homeHash=await page.evaluate(()=>location.hash);
      await page.getByRole('button',{name:'Explorar el visor',exact:true}).click();
      assert.equal(await page.evaluate(()=>location.hash),homeHash);
      assert.ok(await page.locator('#ferro-map-title').evaluate(e=>e.getRootNode().activeElement===e));
      assert.ok(await page.locator('#ferro-map-title').evaluate(e=>e.getBoundingClientRect().top>=e.getRootNode().querySelector('.appbar').getBoundingClientRect().bottom),'El foco del mapa queda detrás de la navegación');
      const full=page.getByRole('link',{name:'Abrir el visor a pantalla completa (otra pestaña)',exact:true});
      const href=await full.getAttribute('href');assert.ok(href.endsWith('index.html'));
      const newPageP=context.waitForEvent('page');await full.click();const newPage=await newPageP;await newPage.waitForLoadState();assert.ok(newPage.url().endsWith(href));await newPage.close();
      await page.getByRole('button',{name:'Qué mide cada cifra',exact:true}).click();
      assert.equal(await page.locator('.ferro-home__methodology').getAttribute('open'),'');
      assert.equal(await page.locator('.ferro-home__method').count(),data.metrics.length);
      await page.getByRole('link',{name:'Capítulos',exact:true}).click();
      await page.locator('#tq').waitFor();await page.locator('#tq').fill('');
      await page.locator('#tcards .card').first().click();await page.locator('#detail').waitFor({state:'visible'});
      assert.ok(await page.locator('#detail').innerText());
      await page.getByRole('button',{name:/Buscar (en el manual|Ctrl K)/}).click();
      await page.locator('.qk input').fill('tren');assert.ok(await page.locator('.qk-res').innerText());await page.locator('.qk input').press('Escape');
      await page.getByRole('link',{name:'Indicadores',exact:true}).first().click();await page.locator('#view-indicadores, #view').getByRole('heading').first().waitFor();
      await page.getByRole('link',{name:'Glosario',exact:true}).first().click();await page.locator('#view-glosario, #view').getByRole('heading').first().waitFor();
      await page.getByRole('link',{name:'Inicio',exact:true}).click();await page.locator('.ferro-home__value').first().waitFor();
      await page.evaluate(()=>{document.documentElement.style.zoom='2';});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'Desbordamiento con ampliación CSS 200 %');
      await page.getByRole('button',{name:'Explorar el visor',exact:true}).press('Tab');
      assert.ok(await page.locator('.ferro-home').evaluate(e=>{const a=e.getRootNode().activeElement;return getComputedStyle(a).outlineStyle!=='none';}));
      if(out) await page.screenshot({path:resolve(out,mode+'-zoom-200.png'),fullPage:false});
    }finally{await context.close();}
  });
  await step(mode+' · cero, ausente, cifra larga y ausencia completa',async()=>{
    const altered=structuredClone(data);altered.metrics[0].value=0;altered.metrics[1].value=null;altered.metrics[2].value=123456789012345;
    const {page,context}=await open(mode,{width:320,height:740,summary:altered});
    try{assert.deepEqual((await page.locator('.ferro-home__value').allTextContents()).slice(0,3),['0','—','123.456.789.012.345']);assert.ok(await page.getByText('Sin dato para este periodo',{exact:true}).isVisible());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));}finally{await context.close();}
    const empty=await open(mode,{summary:{version:1,metrics:[]}});try{assert.ok(await empty.page.getByText('No hay indicadores disponibles en este resumen.',{exact:true}).isVisible());}finally{await empty.context.close();}
  });
  await step(mode+' · error de resumen y recuperación',async()=>{
    const {page,context}=await open(mode,{failSummary:true});
    try{await page.getByRole('button',{name:'Reintentar',exact:true}).waitFor();await context.unroute(/\/inicio-resumen\.(js|json)(?:\?.*)?$/);await page.getByRole('button',{name:'Reintentar',exact:true}).click();await page.locator('.ferro-home__value').first().waitFor();assert.deepEqual(await page.locator('.ferro-home__value').allTextContents(),expected);}finally{await context.close();}
  });
 }
 await step('Visor sin WebGL: espera, reintento y carga tardía',async()=>{
   const {page,context}=await open('privado',{height:400});
   try{
     await context.unroute(/\/(?:mapa|visor-ferroviario)\/index.html(?:\?.*)?$/);
     let calls=0;
     await context.route('**/visor-ferroviario/index.html',r=>r.fulfill({contentType:'text/html',body:'<html lang="es"><title>Prueba de fallo</title><div id="map"'+(++calls>1?' data-ready-ms="8"':'')+'></div><p id="loading">WebGL no disponible</p></html>'}));
     await page.clock.install();await page.getByRole('button',{name:'Explorar el visor',exact:true}).click();await page.locator('iframe').evaluate(f=>f.contentDocument?.readyState==='complete');
     await page.clock.fastForward(21000);await page.getByRole('button',{name:'Reintentar visor',exact:true}).waitFor();await page.getByRole('button',{name:'Reintentar visor',exact:true}).click();
     await page.clock.fastForward(1000);await page.getByText('Visor preparado. Las capas muestran sus propias fuentes y fechas.',{exact:true}).waitFor();
     assert.equal(await page.locator('.ferro-home iframe').count(),1);
   }finally{await context.close();}
 });
 if(manual) await step('Apertura file:// del manual local sin descargar JSON',async()=>{
   const context=await browser.newContext();const page=await context.newPage();const json=[];page.on('request',r=>{if(r.url().includes('inicio-resumen.json'))json.push(r.url());});
   try{await page.goto(pathToFileURL(resolve(manual,'index.html')).href);await page.locator('.ferro-home__value').first().waitFor();assert.deepEqual(await page.locator('.ferro-home__value').allTextContents(),expected);assert.deepEqual(json,[]);}finally{await context.close();}
 });
 await step('Otro manual conserva su portada y no monta el componente ferroviario',async()=>{
   const other=await createPreview({title:'Manual de prueba'});
   const context=await browser.newContext(),page=await context.newPage();
   try{await page.goto(other.base+'/portfolio/area-privada.html#/estudio');await page.locator('.cover-hero').waitFor();assert.equal(await page.locator('.ferro-home').count(),0);assert.equal(await page.locator('.me-host[data-ferro-home]').count(),0);assert.equal(await page.locator('.me-host').evaluate(e=>e.shadowRoot.querySelectorAll('link[href*="ferro-home"]').length),0);}finally{await context.close();await new Promise(r=>other.server.close(r));}
 });
 for(const mode of modes) await step(mode+' · visor real conservado y resumen independiente',async()=>{
   const {page,context,requests}=await open(mode,{realMap:true,height:500});
   try{
     assert.deepEqual(requests.filter(r=>r.main&&/rutas-actividad|\.geojson|gtfs|capas\/cabina\.json/.test(r.url)),[],'La portada descarga un archivo pesado');
     await page.getByRole('button',{name:'Explorar el visor',exact:true}).click();
     await page.frameLocator('.ferro-home__frame').locator('#map[data-ready-ms]').waitFor({timeout:60000});
     assert.equal(await page.locator('.ferro-home iframe').count(),1);
     assert.deepEqual(await page.locator('.ferro-home__value').allTextContents(),expected);
     const mapDocuments=requests.filter(r=>/\/(mapa|visor-ferroviario)\/index.html$/.test(r.url));
     assert.equal(mapDocuments.length,1,'Se ha creado una segunda instancia del visor');
     if(out) await page.screenshot({path:resolve(out,mode+'-visor-real.png'),fullPage:false});
   }finally{await context.close();}
 });
}finally{
 await browser.close();await new Promise(r=>preview.server.close(r));
 if(out) writeFileSync(resolve(out,'resultados-ui.json'),JSON.stringify(results,null,2));
 console.log(results.filter(r=>r.ok).length+'/'+results.length+' comprobaciones correctas.');
 if(results.some(r=>!r.ok))process.exitCode=1;
}
