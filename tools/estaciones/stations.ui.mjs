/* Dos motores reales, CSP de producción, teclado y accesibilidad.
   Red externa de imágenes simulada: el fallo de una foto también se comprueba.
   node tools/estaciones/stations.ui.mjs --manual=../manual-ferrocarriles --out=../manual-ferrocarriles/validacion/estaciones */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createPreview } from '../inicio/preview.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.INICIO_PLAYWRIGHT || 'playwright');
const axePath = process.env.INICIO_AXE || require.resolve('axe-core/axe.min.js');
const arg = key => process.argv.find(a => a.startsWith('--' + key + '='))?.slice(key.length + 3);
const manual = arg('manual'), out = arg('out');
const data = JSON.parse(readFileSync(new URL('../../estaciones/catalogo.json', import.meta.url)));
const preview = await createPreview({manual, axePath});
const browser = await chromium.launch({executablePath:process.env.INICIO_BROWSER || undefined, headless:true});
const results = [];
if (out) mkdirSync(out, {recursive:true});
async function check(name, run) {
  if (process.env.INICIO_ONLY && !new RegExp(process.env.INICIO_ONLY).test(name)) return;
  try { await run(); results.push({name,ok:true}); console.log('OK · ' + name); }
  catch(error) { results.push({name,ok:false,error:error.stack}); console.log('FALLO · ' + name + ' · ' + error.message.slice(0,1600)); }
}
async function contextFor(width=1440,theme='light') {
  const context = await browser.newContext({viewport:{width,height:1000},colorScheme:theme,reducedMotion:'reduce'});
  await context.addInitScript(theme => {
    localStorage.setItem('ferro_theme',theme); localStorage.setItem('bm_me_theme',JSON.stringify(theme));
    document.addEventListener('securitypolicyviolation',e => (window.__stationCsp ||= []).push(e.violatedDirective + ' ' + e.blockedURI));
  }, theme);
  await context.route(/fonts\.(googleapis|gstatic)|googletagmanager|google-analytics/, r=>r.abort());
  // Imagen de prueba local ya existente; no crea ni publica una foto ficticia.
  await context.route(/^https:\/\/(upload|thumb)\.wikimedia\.org\//,r=>r.fulfill({contentType:'image/png',body:readFileSync(new URL('../../img/manuales/trenes-renfe/ave-transparent.png',import.meta.url))}));
  return context;
}
async function open(page, mode='privado') {
  await page.goto(preview.base + (mode==='local'?'/index.html':'/portfolio/area-privada.html#/estudio'));
  await page.locator('.ferro-home__stations').scrollIntoViewIfNeeded();
  await page.locator('.station-browser').waitFor();
  return page.locator('.station-browser');
}
const field=(card,name)=>card.locator('[data-station-filter="'+name+'"]');
const count=async card=>Number((await card.locator('[data-station-count]').textContent()).match(/[\d.]+/)[0].replaceAll('.',''));
try {
  for (const mode of manual?['local','privado']:['privado']) {
    for (const width of [1440,768,390,320]) for (const theme of ['light','dark']) {
      await check(mode+' · '+width+' px · '+theme,async()=>{
        const context=await contextFor(width,theme), page=await context.newPage();
        const errors=[],failed=[];
        page.on('pageerror',e=>errors.push(e.message));
        page.on('response',r=>{if(r.url().startsWith(preview.base)&&r.status()>=400)failed.push(r.status()+' '+r.url());});
        try {
          const card=await open(page,mode);
          assert.equal(await card.evaluate(e=>e.closest('.ferro-home__stations').previousElementSibling.classList.contains('ferro-home__fleet')),true);
          assert.equal(await count(card),data.count);
          assert.equal(await card.locator('.station-result').count(),12);
          assert.equal(await card.locator('.station-result[aria-pressed="true"] .station-result__name').textContent(),await card.locator('h3').textContent());
          assert.ok(!(await card.locator('.station-sheet__connections').innerText()).includes('metro-'));
          await card.locator('[data-station-page="1"]').click();
          assert.match(await card.locator('[data-station-page-status]').textContent(),/^2 \/ /);
          await card.locator('[data-station-page="-1"]').click();
          await field(card,'query').fill('chamartin');
          assert.equal(await count(card),1);
          assert.match(await card.locator('h3').textContent(),/Chamartín/);
          const detail=card.locator('.station-sheet');
          const summary=detail.locator('summary');
          await summary.focus();await summary.press('Enter');
          assert.equal(await detail.locator('details').evaluate(e=>e.open),true);
          assert.equal(await summary.evaluate(e=>e.getRootNode().activeElement===e),true);
          assert.notEqual(await summary.evaluate(e=>getComputedStyle(e).outlineStyle),'none');
          assert.match(await detail.locator('.ferro-home__train-specs').innerText(),/Coordenadas/);
          const expected=data.stations.find(s=>s.id==='adif:17000');
          assert.equal(await detail.locator('[data-station-jump]').count(),expected.destinations.length);
          const target=data.stations[expected.destinations[0]].name;
          await detail.locator('[data-station-destination-search]').fill(target.normalize('NFD').replace(/[\u0300-\u036f]/g,''));
          assert.ok(await detail.locator('[data-station-jump]').count()>0);
          assert.ok((await detail.locator('[data-station-destinations]').innerText()).includes(target));
          await detail.locator('[data-station-jump]').first().click();
          assert.equal(await card.locator('h3').textContent(),target);
          await field(card,'query').fill('zzzzestacioninexistente');
          assert.equal(await count(card),0);assert.equal(await card.locator('.station-sheet').count(),0);
          await card.locator('[data-station-clear]').click();
          await field(card,'community').selectOption('Illes Balears');
          await field(card,'operator').selectOption('SFM');
          assert.equal(await count(card),data.stations.filter(s=>s.community==='Illes Balears'&&s.operators.includes('SFM')).length);
          assert.deepEqual(await field(card,'province').locator('option').allTextContents(),['Todas las provincias','Illes Balears']);
          await card.locator('[data-station-clear]').click();
          // Índice cero es un destino válido y no equivale a «sin filtro».
          await field(card,'destination').selectOption('0');
          assert.equal(await count(card),data.stations.filter(s=>s.destinations.includes(0)).length);
          await card.locator('[data-station-clear]').click();
          await field(card,'operator').selectOption('FGC');
          await field(card,'service').selectOption('Cremallera');
          assert.ok(await count(card)>0);
          await card.locator('[data-station-clear]').click();
          const noPhoto=data.stations.find(s=>!s.photo);
          await field(card,'query').fill(noPhoto.id);
          assert.equal(await card.locator('.station-map').count(),1);
          assert.equal(await card.locator('[data-station-photo]').count(),0);
          await card.locator('details.station-sheet__technical summary').click();
          assert.ok(await card.locator('.station-sheet__map-link').isVisible());
          assert.equal(await card.locator('a:not(.station-sheet__viewer)').evaluateAll(nodes=>nodes.every(a=>a.protocol==='https:'&&a.rel.includes('noopener'))),true);
          // Enlace interno al visor con la estación preseleccionada («r»: e:código~nombre~lon~lat).
          assert.equal(await card.locator('.station-sheet__viewer').evaluate(a=>a.origin===location.origin&&a.pathname.endsWith('/visor-ferroviario/index.html')&&JSON.parse(decodeURIComponent(a.hash.slice(1))).r.startsWith('e:')&&a.rel.includes('noopener')),true);
          const overflow=await card.evaluate(e=>[e,...e.querySelectorAll('input,select,p,dl,summary,button')].filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.className||n.tagName));
          assert.deepEqual(overflow,[],'Desbordamiento del catálogo');
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
          assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);assert.deepEqual(await page.evaluate(()=>window.__stationCsp||[]),[]);
          await page.addScriptTag({url:preview.base+'/__inicio_axe.js'});
          const violations=await page.evaluate(async mode=>(await axe.run({include:mode==='local'?['.station-browser']:[['.me-host','.station-browser']]},{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),mode);
          assert.deepEqual(violations,[]);
          if(out&&[1440,390].includes(width)) {
            // Mapa y diseño real; la foto simulada no se utiliza en evidencias.
            await card.scrollIntoViewIfNeeded();await card.screenshot({path:resolve(out,mode+'-'+width+'-'+theme+'-mapa.png')});
          }
        } finally {await context.close();}
      });
    }
  }
  await check('Carga fallida · reintento y caída de imagen a mapa',async()=>{
    const context=await contextFor(),page=await context.newPage();let fail=true;
    await context.route(/\/estaciones\/catalogo\.js/,r=>fail?r.fulfill({status:503,body:'Error de prueba'}):r.continue());
    await context.route(/^https:\/\/(upload|thumb)\.wikimedia\.org\//,r=>r.abort());
    try {
      await page.goto(preview.base+'/portfolio/area-privada.html#/estudio');
      await page.locator('.ferro-home__stations').scrollIntoViewIfNeeded();
      await page.getByRole('button',{name:'Reintentar catálogo'}).waitFor();
      fail=false;
      await page.getByRole('button',{name:'Reintentar catálogo'}).click();
      const card=page.locator('.station-browser');await card.waitFor();
      await field(card,'query').fill('adif:60000');
      await card.locator('.station-map').waitFor();
      assert.equal(await card.locator('[data-station-photo]').count(),0);
      assert.equal(await count(card),1);
    } finally {await context.close();}
  });
  await check('Datos con etiquetas y enlaces no permitidos',async()=>{
    const context=await contextFor(),page=await context.newPage();
    const fixture={...data,stations:[{...data.stations[0],name:'<img src=x onerror=alert(1)>',destinations:[],photo:{url:'https://example.invalid/x.png',page:'javascript:alert(1)',licenseUrl:'javascript:alert(1)'}}]};
    await context.route(/\/estaciones\/catalogo\.js/,r=>r.fulfill({contentType:'text/javascript',body:'window.FerroStationsData='+JSON.stringify(fixture)+';'}));
    try {
      const card=await open(page);assert.equal(await card.locator('h3').textContent(),fixture.stations[0].name);
      assert.equal(await card.locator('[onerror]').count(),0);assert.equal(await card.locator('.station-map').count(),1);
      assert.equal(await card.locator('a[href^="javascript:"]').count(),0);
    } finally {await context.close();}
  });
  if(manual) await check('Catálogo completo desde file://',async()=>{
    const context=await contextFor(),page=await context.newPage();
    try {
      await page.goto(pathToFileURL(resolve(manual,'index.html')).href);
      await page.locator('.ferro-home__stations').scrollIntoViewIfNeeded();
      const card=page.locator('.station-browser');await card.waitFor();
      assert.equal(await count(card),data.count);await field(card,'query').fill('queralbs');
      assert.equal(await count(card),1);assert.match(await card.locator('h3').textContent(),/Queralbs/);
    } finally {await context.close();}
  });
} finally {
  await browser.close();await new Promise(r=>preview.server.close(r));
  if(out) writeFileSync(resolve(out,'resultados.json'),JSON.stringify(results,null,2));
  console.log(results.filter(r=>r.ok).length+'/'+results.length+' comprobaciones correctas.');
  if(results.some(r=>!r.ok))process.exitCode=1;
}
