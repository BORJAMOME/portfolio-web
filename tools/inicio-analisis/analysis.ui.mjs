/* Pruebas sobre ambos motores reales. Solo la sesión y la consulta actual se
   simulan; los gráficos y las tablas leen la edición publicable. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createPreview} from '../inicio/preview.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.INICIO_PLAYWRIGHT||'playwright');
const axePath=process.env.INICIO_AXE||require.resolve('axe-core/axe.min.js');
const arg=k=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3);
const manual=arg('manual'),out=arg('out');if(out)mkdirSync(out,{recursive:true});
const data=JSON.parse(readFileSync(new URL('../../inicio-analisis/datos.json',import.meta.url)));
const preview=await createPreview({manual,axePath}),browser=await chromium.launch({executablePath:process.env.INICIO_BROWSER||undefined,headless:true}),results=[];
async function check(name,run){if(process.env.INICIO_ONLY&&!new RegExp(process.env.INICIO_ONLY).test(name))return;try{await run();results.push({name,ok:true});console.log('OK · '+name);}catch(e){results.push({name,ok:false,error:e.stack});console.log('FALLO · '+name+' · '+e.message.slice(0,2000));}}
async function contextFor(width=1440,theme='light'){
 const context=await browser.newContext({viewport:{width,height:1000},colorScheme:theme,reducedMotion:'reduce'});
 await context.addInitScript(theme=>{localStorage.setItem('ferro_theme',theme);localStorage.setItem('bm_me_theme',JSON.stringify(theme));document.addEventListener('securitypolicyviolation',e=>(window.__analysisCsp||=[]).push(e.violatedDirective+' '+e.blockedURI));},theme);
 await context.route(/fonts\.(googleapis|gstatic)|googletagmanager|google-analytics|wikimedia/,r=>r.abort());return context;
}
async function open(page,mode='privado',expand=true){
 await page.goto(preview.base+(mode==='local'?'/index.html':'/portfolio/area-privada.html#/estudio'));
 await page.locator('.ferro-home__analysis').scrollIntoViewIfNeeded();
 const panel=page.locator('.ferro-analysis');await panel.waitFor();
 // Los bloques arrancan con su tarjeta principal; para revisar todas, se abren los cuatro.
 const closed=panel.locator('.fa-more-toggle[aria-expanded="false"]');if(expand)while(await closed.count())await closed.first().click();
 if(expand)await page.waitForTimeout(150);return panel;
}
const control=(panel,key)=>panel.locator('[data-fa-control="'+key+'"]');
const card=(panel,id)=>panel.locator('[aria-labelledby="fa-title-'+id+'"]');
try{
 for(const mode of manual?['local','privado']:['privado'])for(const width of [1440,768,390,320])for(const theme of ['light','dark']){
  await check(mode+' · '+width+' px · '+theme,async()=>{
   const context=await contextFor(width,theme),page=await context.newPage(),errors=[],failed=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().startsWith(preview.base)&&r.status()>=400)failed.push(r.status()+' '+r.url());});
   try{
    const panel=await open(page,mode);assert.equal(await panel.locator('.fa-card').count(),21);assert.equal(await panel.locator('[data-fa-chart]').count(),6);
    assert.equal(await panel.evaluate(e=>e.closest('.ferro-home__analysis').previousElementSibling.classList.contains('ferro-home__stations')),true);
    for(const id of ['highspeed','passengers','services','air','punctuality']){
     const chart=panel.locator('[data-fa-chart="'+id+'"]');await chart.focus();await chart.press('Home');const first=await chart.locator('[data-fa-readout]').textContent();await chart.press('ArrowRight');assert.notEqual(await chart.locator('[data-fa-readout]').textContent(),first);await chart.press('End');assert.ok(await chart.locator('[data-fa-readout]').textContent());assert.equal(await chart.evaluate(e=>e.getRootNode().activeElement===e),true);assert.notEqual(await chart.evaluate(e=>getComputedStyle(e).outlineStyle),'none');
     assert.ok(await chart.locator('path').count()>0);assert.ok(await chart.locator('svg').evaluate(e=>e.viewBox.baseVal.width<=e.getBoundingClientRect().width+25));
    }
    await control(panel,'mode:services').selectOption('annual');
    const lastMonth=['av','rest_ld','md'].map(k=>data.ine[k].points.filter(p=>p[1]!==null).at(-1)[0]).sort()[0],lastComplete=Number(lastMonth.slice(0,4))-(lastMonth.endsWith('-12')?0:1);
    assert.ok((await panel.locator('[data-fa-chart="services"] [data-fa-readout]').textContent()).includes(String(lastComplete)));
    await control(panel,'mode:services').selectOption('monthly');await control(panel,'range:services').selectOption('5');
    await control(panel,'airSeries').selectOption('air_domestic');assert.ok((await card(panel,'air').innerText()).includes('Avión interior total'));
    await control(panel,'countryYear').selectOption('2024');assert.ok((await card(panel,'inhabitant').innerText()).includes('España'));
    await control(panel,'offerPeriod').selectOption(data.offer.dates[5]);
    assert.equal(await panel.locator('[data-fa-offer="madrid"] tbody tr').count(),data.offer.days[data.offer.dates[5]].connections.filter(c=>c.from==='Madrid'||c.to==='Madrid').length);
    await control(panel,'offerPeriod').selectOption('month');assert.match(await card(panel,'stations').innerText(),/Trenes \/ mes/);
    if(data.corridors){await control(panel,'airView').selectOption('corridor');assert.match(await card(panel,'air').innerText(),/Cuota del tren por corredor/);assert.equal(await panel.locator('[data-fa-air-extra] tbody tr').count(),data.corridors.rows.length+1);await control(panel,'airView').selectOption('national');}
    await control(panel,'offerQuery').fill('cordoba');assert.ok(await panel.locator('[data-fa-offer="madrid"] tbody tr').count()===1);assert.match(await panel.locator('[data-fa-offer="madrid"]').innerText(),/Córdoba/);
    await control(panel,'offerQuery').fill('zzznocapital');assert.match(await panel.locator('[data-fa-offer="madrid"]').innerText(),/No hay datos/);await control(panel,'offerQuery').fill('');
    await control(panel,'monthlyScope').selectOption('nucleus');assert.equal(await panel.locator('[data-fa-monthly] tbody tr').count(),13);
    await control(panel,'monthlyThreshold').selectOption('15');assert.match(await panel.locator('[data-fa-monthly]').innerText(),/15 min/);await control(panel,'monthlyScope').selectOption('service');assert.equal(await panel.locator('[data-fa-monthly] tbody tr').count(),4);
    await control(panel,'cityQuery').fill('alcobendas');for(const key of ['public','walking','long','car'])assert.equal(await panel.locator('[data-fa-city="'+key+'"] tbody tr').count(),1);
    await control(panel,'citySex').selectOption('Mujer');await control(panel,'cityAge').selectOption('De 30 a 49 años');assert.match(await panel.locator('[data-fa-city="car"]').innerText(),/Mujer/);await control(panel,'cityQuery').fill('');
    const downloadPromise=page.waitForEvent('download');await panel.locator('[data-fa-export="highspeed"]').click();const download=await downloadPromise;const csv=readFileSync(await download.path(),'utf8');assert.ok(csv.includes('Periodo')&&csv.includes('alta velocidad'));assert.ok(csv.includes('\r\n'));assert.equal(download.suggestedFilename(),'ferrocarril-highspeed.csv');
    if(mode==='privado'){
     await card(panel,'current').scrollIntoViewIfNeeded();await panel.locator('[data-fa-live] .fa-stats').waitFor();
     assert.deepEqual(await panel.locator('[data-fa-live] .fa-stats dd').allTextContents(),['7','3','7,6 min']);
     await control(panel,'liveThreshold').selectOption('15');assert.equal(await panel.locator('[data-fa-live] .fa-stats dd').nth(1).textContent(),'1');
     const refresh=panel.locator('[data-fa-refresh]');await refresh.focus();await refresh.press('Enter');await page.waitForFunction(()=>window.__analysisLiveCalls>=2);await page.waitForTimeout(100);assert.equal(await refresh.evaluate(e=>e.getRootNode().activeElement===e),true);
     await control(panel,'liveFamily').selectOption('Cercanías');assert.equal(await panel.locator('[data-fa-live] .fa-stats dd').first().textContent(),'3');
    }else{assert.match(await panel.locator('[data-fa-live-status]').textContent(),/versión en línea/);}
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
    const overflow=await panel.evaluate(e=>[e,...e.querySelectorAll('p,dl,table,input,select,button')].filter(n=>!n.closest('.fa-sr-only')&&n.scrollWidth>n.clientWidth+2).map(n=>n.className||n.tagName));assert.deepEqual(overflow,[]);
    assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);assert.deepEqual(await page.evaluate(()=>window.__analysisCsp||[]),[]);
    // El encabezado fijo no debe ocluir un control durante la medición de axe.
    await page.evaluate(()=>window.scrollTo(0,0));await page.addScriptTag({url:preview.base+'/__inicio_axe.js'});
    const violations=await page.evaluate(async mode=>(await axe.run({include:mode==='local'?['.ferro-analysis']:[['.me-host','.ferro-analysis']]},{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,nodes:v.nodes.slice(0,5).map(n=>n.target)})),mode);assert.deepEqual(violations,[]);
    if(out&&[1440,390].includes(width)){await card(panel,'services').screenshot({path:resolve(out,mode+'-'+width+'-'+theme+'-series.png')});await card(panel,'monthly').screenshot({path:resolve(out,mode+'-'+width+'-'+theme+'-mensual.png')});}
   }finally{await context.close();}
  });
 }
 // La página tal como carga: cuatro tarjetas principales y el resto plegado. Axe con los mismos criterios que arriba.
 for(const width of [1440,768,390,320])for(const theme of ['light','dark']){
  await check('Plegado · axe al cargar · '+width+' px · '+theme,async()=>{
   const context=await contextFor(width,theme),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   try{
    const panel=await open(page,'privado',false);await panel.locator('.fa-summary__item').first().waitFor();
    assert.equal(await panel.locator('.fa-card:visible').count(),4,'solo las cuatro principales a la vista');
    assert.equal(await panel.locator('.fa-more-toggle[aria-expanded="false"]').count(),4,'los cuatro bloques plegados');
    for(const b of await panel.locator('.fa-more-toggle').all()){const id=await b.getAttribute('aria-controls');assert.equal(await panel.locator('#'+id).isHidden(),true,id+' oculto');}
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'sin desbordamiento horizontal');
    await page.evaluate(()=>window.scrollTo(0,0));await page.addScriptTag({url:preview.base+'/__inicio_axe.js'});
    const violations=await page.evaluate(async()=>(await axe.run({include:[['.me-host','.ferro-analysis']]},{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,nodes:v.nodes.slice(0,5).map(n=>n.target)})));
    assert.deepEqual(violations,[]);assert.deepEqual(errors,[]);
   }finally{await context.close();}
  });
 }
 await check('Tiempo real: ausencia, fallo parcial, reintento y foco',async()=>{
  const context=await contextFor(),page=await context.newPage();
  try{
   const panel=await open(page);await card(panel,'current').scrollIntoViewIfNeeded();await panel.locator('[data-fa-live] .fa-stats').waitFor();
   await page.evaluate(()=>{window.__analysisLiveMode='missing';});await panel.locator('[data-fa-refresh]').click();await page.waitForTimeout(100);assert.deepEqual(await panel.locator('[data-fa-live] .fa-stats dd').allTextContents(),['7','—','—']);
   await page.evaluate(()=>{window.__analysisLiveMode='partial';});await panel.locator('[data-fa-refresh]').click();await page.waitForTimeout(100);assert.match(await panel.locator('[data-fa-live-status]').textContent(),/sin datos actuales de Cercanías/);assert.equal(await panel.locator('[data-fa-live] .fa-stats dd').first().textContent(),'4');
   await page.evaluate(()=>{window.__analysisLiveMode='error';});await panel.locator('[data-fa-refresh]').click();await page.waitForTimeout(100);assert.match(await panel.locator('[data-fa-live-status]').textContent(),/consulta anterior/);
   await page.evaluate(()=>{window.__analysisLiveMode='';});await panel.locator('[data-fa-refresh]').click();await page.waitForTimeout(100);assert.equal(await panel.locator('[data-fa-live] .fa-stats dd').first().textContent(),'7');
   const button=panel.locator('[data-fa-toggle="liveAll"]');await button.focus();await button.press('Enter');assert.equal(await panel.locator('[data-fa-toggle="liveAll"]').evaluate(e=>e.getRootNode().activeElement===e),true);
  }finally{await context.close();}
 });
 await check('Resize: el gráfico se adapta y conserva el foco del teclado',async()=>{
  const context=await contextFor(),page=await context.newPage();try{const panel=await open(page);let chart=panel.locator('[data-fa-chart="highspeed"]');await chart.focus();await page.setViewportSize({width:390,height:900});await page.waitForTimeout(300);chart=panel.locator('[data-fa-chart="highspeed"]');assert.equal(await chart.evaluate(e=>e.getRootNode().activeElement===e),true);assert.ok(await chart.locator('svg').evaluate(e=>e.viewBox.baseVal.width<400));await chart.press('Home');assert.ok((await chart.locator('[data-fa-readout]').textContent()).startsWith(data.eurostat.highspeed.find(p=>p[1]!==null)[0]));}finally{await context.close();}
 });
 await check('Resumen: cuatro cifras iguales a su tarjeta, etiqueta de periodo y salto con foco',async()=>{
  const context=await contextFor(),page=await context.newPage();try{const panel=await open(page);
   assert.equal(await panel.locator('.fa-card .fa-meta').count(),21,'cada tarjeta lleva tipo de dato y periodo');
   const items=panel.locator('.fa-summary__item');assert.equal(await items.count(),4);
   const value=async i=>(await items.nth(i).locator('.fa-summary__value').textContent()).trim();
   // Cada cifra del resumen aparece tal cual en la tarjeta a la que lleva.
   for(const [i,id] of [[0,'inhabitant'],[1,'viajeros'],[2,'madrid'],[3,'monthly']])assert.ok((await card(panel,id).textContent()).includes(await value(i)),'resumen '+i+' = tarjeta '+id);
   // Y la de puntualidad se recalcula aquí desde datos.json, sin pasar por la página.
   const lastM=[...new Set(data.monthly.rows.map(r=>r.month))].sort().at(-1),av=data.monthly.rows.find(r=>r.month===lastM&&r.kind==='av');
   assert.equal(await value(3),new Intl.NumberFormat('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1}).format(100*av.onTime[0]/av.trains)+' %');
   await items.nth(3).getByRole('button',{name:'Ver la tarjeta'}).click();
   assert.equal(await card(panel,'monthly').evaluate(e=>e.getRootNode().activeElement===e),true,'el foco pasa a la tarjeta');
  }finally{await context.close();}
 });
 await check('Oferta: un solo origen para mapa, matriz y barra; la barra acompaña y nada salta',async()=>{
  for(const width of [1440,390]){const context=await contextFor(width),page=await context.newPage();try{const panel=await open(page),origin=control(panel,'origin'),bar=panel.locator('[data-fa-filterbar]');
   const top=id=>card(panel,id).evaluate(e=>e.getBoundingClientRect().top);
   await panel.locator('[data-n="Sevilla"]').click();assert.equal(await origin.inputValue(),'Sevilla','clic en el mapa');
   const matrix=panel.locator('[data-fa-offer="matrix"] [data-fa-mx]');await matrix.evaluate(e=>window.scrollBy({top:e.getBoundingClientRect().top-200,behavior:'instant'}));
   const box=await bar.evaluate(e=>{const r=e.getBoundingClientRect();return [r.top,r.bottom];});assert.ok(box[0]<=1&&box[1]>50,'barra a la vista junto a la matriz');
   const before=await top('matrix');await origin.selectOption('Ávila');assert.ok(Math.abs(await top('matrix')-before)<=2,'la matriz no se mueve al cambiar de origen');
   const reach=(await panel.locator('[data-fa-offer="matrix"] .fa-insight strong').nth(1).textContent()).trim(),numbers=await matrix.locator('.fa-mx__count').allTextContents(),row=await matrix.locator('.fa-mx__left [data-r]').evaluateAll(list=>list.findIndex(e=>e.classList.contains('is-origin')));
   assert.equal(numbers[row],reach,'destinos del margen = frase');assert.equal((await panel.locator('.fa-net__facts dd').first().textContent()).split(' ')[0],reach,'y = panel del mapa');
   await matrix.focus();await matrix.press('ArrowRight');await matrix.press('ArrowDown');assert.match(await matrix.locator('[data-fa-mx-read]').textContent(),/ a .+Sentido contrario/);await matrix.press('Enter');assert.notEqual(await origin.inputValue(),'Ávila','Intro fija la fila');
   await panel.locator('[data-fa-clear]').click();assert.equal(await origin.inputValue(),'');assert.equal(await panel.locator('[data-fa-clear]').isVisible(),false);
   await panel.locator('[data-fa-act="3"]').evaluate(e=>window.scrollBy({top:e.getBoundingClientRect().top-10,behavior:'instant'}));assert.ok(await bar.evaluate(e=>e.getBoundingClientRect().bottom)<=10,'la barra se va al terminar el bloque');
  }finally{await context.close();}}
 });
 await check('Bloques: pregunta, conclusión calculada y tarjeta principal; el resto se abre con el botón',async()=>{
  const context=await contextFor(),page=await context.newPage();try{const panel=await open(page,'privado',false);
   assert.equal(await panel.locator('.fa-card:visible').count(),4,'una tarjeta principal por bloque');
   for(const id of ['viajeros','connmap','monthly','cityrail'])assert.ok(await card(panel,id).isVisible(),id+' a la vista');
   assert.equal(await panel.locator('.fa-act__conclusion').count(),4);
   for(const t of await panel.locator('.fa-act__conclusion').allTextContents())assert.ok(t.trim().length>40,'conclusión vacía');
   // La conclusión de puntualidad se recalcula aquí desde datos.json.
   const months=[...new Set(data.monthly.rows.map(r=>r.month))].sort(),row=m=>data.monthly.rows.find(r=>r.month===m&&r.kind==='av'&&r.scope==='service'),f=new Intl.NumberFormat('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1});
   assert.ok((await panel.locator('[data-fa-conclusion="3"]').textContent()).includes(f.format(100*row(months.at(-1)).onTime[0]/row(months.at(-1)).trains)+' %'));
   const toggle=panel.locator('[data-fa-more="1"]');assert.equal(await toggle.getAttribute('aria-expanded'),'false');
   await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');assert.ok(await card(panel,'highspeed').isVisible());
   await page.waitForTimeout(200);assert.ok(await panel.locator('[data-fa-chart="highspeed"] svg').evaluate(e=>e.viewBox.baseVal.width>300),'se redibuja al abrir');
   // «Ver la tarjeta» del resumen abre el bloque plegado de su tarjeta.
   await panel.locator('.fa-summary__item').nth(2).getByRole('button',{name:'Ver la tarjeta'}).click();
   assert.equal(await card(panel,'madrid').evaluate(e=>e.getRootNode().activeElement===e),true);
   assert.equal(await panel.locator('[data-fa-more="2"]').getAttribute('aria-expanded'),'true');
  }finally{await context.close();}
 });
 await check('Reparto AV/avión y operadores por estación: cifras recalculadas desde datos.json y límite escrito',async()=>{
  const context=await contextFor(),page=await context.newPage();try{const panel=await open(page,'privado');
   const f=new Intl.NumberFormat('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1});
   const air=new Map(data.ine.air_peninsula.points.filter(p=>p[1]!=null)),pts=data.ine.av.points.filter(p=>p[1]!=null&&air.has(p[0])).map(p=>[p[0],p[1],air.get(p[0])]);
   const share=l=>{const a=l.reduce((s,p)=>s+p[1],0),b=l.reduce((s,p)=>s+p[2],0);return 100*a/(a+b);};
   const extra=card(panel,'air').locator('[data-fa-air-extra]'),text=await extra.textContent();
   assert.ok(text.includes('Reparto entre los dos modos'));
   assert.ok(text.includes(f.format(share(pts.slice(-1)))+' %'),'reparto del último mes');
   assert.ok(text.includes(f.format(share(pts.slice(-12)))+' %'),'reparto de 12 meses');
   assert.ok(text.includes(f.format(share(pts.filter(p=>p[0].startsWith('2019'))))+' %'),'reparto de 2019');
   assert.match(text,/No es una cuota de mercado/);
   await card(panel,'air').locator('[data-fa-control="airView"]').selectOption('corridor');
   assert.match(await extra.textContent(),/Cuota del tren por corredor/);
   await card(panel,'air').locator('[data-fa-control="airView"]').selectOption('national');
   assert.match(await extra.textContent(),/Reparto entre los dos modos/);
   // Operadores: presencia por estación en la semana del horario.
   const ops=new Map();Object.values(data.offer.days).forEach(d=>d.stations.forEach(s=>{const o=ops.get(s.id)||new Set();s.operators.forEach(x=>o.add(x));ops.set(s.id,o);}));
   const multi=[...ops.values()].filter(o=>o.size>1),every=new Set([...ops.values()].flatMap(o=>[...o])).size;
   const box=card(panel,'stations').locator('[data-fa-operators]');
   assert.equal(await box.locator('[aria-label="Estaciones con trenes de más de un operador"] tbody tr').count(),multi.length);
   // Capital × operador: presencia por capital con el campo capital de cada estación (generador, 12 km).
   const byCap=new Map();Object.values(data.offer.days).forEach(d=>d.stations.forEach(s=>{if(!s.capital)return;const c=byCap.get(s.capital)||new Set();s.operators.forEach(x=>c.add(x));byCap.set(s.capital,c);}));
   assert.ok(byCap.size>0,'datos.json trae la capital de cada estación');
   assert.equal(await box.locator('[aria-label="Estaciones de cada capital donde para cada operador"] tbody tr').count(),byCap.size);
   const fullCaps=[...byCap.values()].filter(c=>c.size===every).length;
   assert.ok((await box.textContent()).includes('De las '+byCap.size+' capitales con alguna estación con tren, '+fullCaps+' tienen trenes de los tres'),'capitales con los tres operadores');
   assert.ok((await box.textContent()).includes('Otras '+(data.offer.capitals-byCap.size)+' no tienen'),'capitales sin estación');
   assert.equal(await box.locator('[data-fa-export="operadores"]').count(),1);
   const t=await box.textContent();
   assert.ok(t.includes(multi.length+' de '+ops.size.toLocaleString('es-ES')+' estaciones'),'conteo de estaciones');
   assert.ok(t.includes(multi.filter(o=>o.size===every).length+' con los tres'),'estaciones con los tres');
   assert.match(t,/No dice cuántos trenes son de cada uno/);
  }finally{await context.close();}
 });
 await check('Títulos-mensaje: en todas las tarjetas salvo el tiempo real, calculados desde datos.json y coherentes con su tarjeta; tabla del mapa',async()=>{
  const context=await contextFor(),page=await context.newPage();try{const panel=await open(page,'privado',false);
   const f=new Intl.NumberFormat('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1}),f2=new Intl.NumberFormat('es-ES',{maximumFractionDigits:2});
   const msg=async id=>(await card(panel,id).locator('.fa-message').textContent());
   assert.equal(await panel.locator('.fa-message:visible').count(),4,'al cargar solo se ven los de las cuatro principales');
   for(const id of ['viajeros','connmap','monthly','cityrail'])assert.ok(await card(panel,id).locator('.fa-card__head .fa-message').isVisible(),id+': mensaje visible al cargar');
   const t=data.ine.total.points.filter(p=>p[1]!=null),hi=t.reduce((a,b)=>b[1]>a[1]?b:a);
   assert.ok((await msg('viajeros')).includes(f2.format(hi[1])+' millones'),'máximo de la serie');
   const av=data.monthly.rows.filter(r=>r.kind==='av'&&r.scope==='service').map(r=>100*r.onTime[0]/r.trains);
   const m=await msg('monthly');assert.ok(m.includes(f.format(Math.min(...av))+' %')&&m.includes(f.format(Math.max(...av))+' %'),'peor y mejor mes');
   // Madrid: la misma cifra que la tarjeta del resumen.
   const reach=(await panel.locator('.fa-summary__item').nth(2).locator('.fa-summary__value').textContent()).split(' de ');
   assert.ok((await msg('connmap')).includes('con '+reach[0]+' de las otras '+reach[1]),'alcance de Madrid igual que el resumen');
   // Spearman: la misma cifra que el indicador de la tarjeta.
   const rho=(await card(panel,'cityrail').locator('.fa-stats dd, .fa-stats .fa-stat__value').allTextContents()).find(x=>/^-?\d,\d+$/.test(x.trim()));
   assert.ok(rho&&(await msg('cityrail')).includes('Spearman '+rho.trim()),'Spearman igual que la tarjeta');
   assert.match(await msg('cityrail'),/asociación, no causa/);
   // Tarjetas plegadas: todas con mensaje salvo las dos del tiempo real, que cambian con cada captura.
   for(let n=1;n<=4;n++){const b=panel.locator(`[data-fa-more="${n}"]`);if(await b.count())await b.click();}
   await card(panel,'hours').locator('.fa-message').waitFor();
   const ids=await panel.locator('.fa-card').evaluateAll(cs=>cs.map(c=>[c.getAttribute('aria-labelledby').slice(9),!!c.querySelector('.fa-card__head .fa-message')]));
   for(const [id,has] of ids)assert.equal(has,!['history','current'].includes(id),id+': mensaje');
   const capsP=new Set(),wk=data.offerWeeks&&data.offerWeeks.length?data.offerWeeks.slice().sort((a,b)=>a.week.localeCompare(b.week)).at(-1):null;
   if(wk){wk.connections.forEach(c=>{capsP.add(c[0]);capsP.add(c[1]);});assert.ok((await msg('matrix')).startsWith(wk.connections.length+' de los '+new Intl.NumberFormat('es-ES',{useGrouping:'always'}).format(capsP.size*(capsP.size-1)/2)),'pares conectados');}
   const ps=data.eurostat.passengers.filter(p=>p[1]!=null).at(-1);assert.ok((await msg('passengers')).includes(new Intl.NumberFormat('es-ES',{useGrouping:'always'}).format(Math.round(ps[1]))+' millones'),'viajeros Eurostat');
   const g=data.cities.groups['Ambos Sexos|Total'],topPub=g.slice().sort((a,b)=>b.public-a.public)[0];assert.ok((await msg('public')).includes(f.format(topPub.public)+' %'),'municipio con más transporte público');
   // Mapa de conectividad: tabla alternativa con una fila por capital del mapa y CSV.
   const mapRows=await card(panel,'connmap').locator('.fa-data tbody tr').count();assert.ok(mapRows>=40,'tabla del mapa');
   assert.equal(await card(panel,'connmap').locator('[data-fa-export="connmap"]').count(),1);
  }finally{await context.close();}
 });
 await check('Descomposición del retraso: efectos recalculados desde datos.json, suman la variación y cambian con servicio y mes',async()=>{
  const context=await contextFor(),page=await context.newPage();try{const panel=await open(page,'privado',false);
   const nf=new Intl.NumberFormat('es-ES',{maximumFractionDigits:0,useGrouping:'always'}),sh=v=>{const r=Math.round(v);return (r>0?'+':r<0?'−':'')+nf.format(Math.abs(r))+' h';};
   const months=[...new Set(data.monthly.rows.map(r=>r.month))].sort(),row=(m,k)=>data.monthly.rows.find(r=>r.month===m&&r.kind===k&&r.scope==='service');
   const dec=(a,b)=>{const d0=a.trains*a.meanAll/60,d1=b.trains*b.meanAll/60,w=(d1-d0)/(Math.log(d1)-Math.log(d0));return {d0,d1,v:w*Math.log(b.trains/a.trains),f:w*Math.log((b.meanAll/b.meanDelayed)/(a.meanAll/a.meanDelayed)),m:w*Math.log(b.meanDelayed/a.meanDelayed)};};
   const box=card(panel,'monthly').locator('[data-fa-decomp]');
   for(const k of ['av','cercanias']){
    await card(panel,'monthly').locator('[data-fa-control="monthlyDecomp"]').selectOption(k);
    const x=dec(row(months.at(-2),k),row(months.at(-1),k));assert.ok(Math.abs(x.v+x.f+x.m-(x.d1-x.d0))<1e-6,'los efectos suman la variación');
    const vals=await box.locator('.fa-wf__value').allTextContents();
    assert.deepEqual(vals,[nf.format(Math.round(x.d0))+' h',sh(x.v),sh(x.f),sh(x.m),nf.format(Math.round(x.d1))+' h'],k+': cascada');
   }
   assert.equal(await box.locator('tbody tr').count(),4);
   assert.match(await box.textContent(),/no sus causas/);
   assert.equal(await box.locator('[data-fa-export="puntualidad-cascada"]').count(),1);
   await card(panel,'monthly').locator('[data-fa-control="monthlyMonth"]').selectOption(months[0]);
   assert.match(await box.textContent(),/primer mes del informe/);
  }finally{await context.close();}
 });
 await check('Puntualidad por tramos y ciudades por grupos: cifras recalculadas desde datos.json',async()=>{
  const context=await contextFor(),page=await context.newPage();try{const panel=await open(page,'privado',false);
   const last=[...new Set(data.monthly.rows.map(r=>r.month))].sort().at(-1),rows=data.monthly.rows.filter(r=>r.month===last&&r.scope==='service');
   const f=new Intl.NumberFormat('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1}),late=r=>100-100*r.onTime[0]/r.trains;
   const late0=panel.locator('.fa-late__row');assert.deepEqual(await late0.locator('.fa-late__value').allTextContents(),rows.map(late).sort((a,b)=>b-a).map(v=>f.format(v)+' %'));
   const ends=await late0.evaluateAll(els=>els.map(e=>[...e.querySelectorAll('.fa-late__seg')].reduce((s,x)=>s+Number(x.dataset.w),0)));
   const ordered=rows.map(late).sort((a,b)=>b-a);ends.forEach((w,i)=>assert.ok(Math.abs(w/ends[0]-ordered[i]/ordered[0])<1e-3,'los tramos suman el total'));
   await card(panel,'monthly').locator('[data-fa-decomp-pick="cercanias"]').click();assert.equal(await control(panel,'monthlyDecomp').inputValue(),'cercanias');assert.equal(await panel.locator('[data-fa-decomp-pick="cercanias"]').getAttribute('aria-pressed'),'true');
   const pub=new Map(data.cities.groups['Ambos Sexos|Total'].map(r=>[r.name,r.public])),city=data.citiesRail.rows.filter(r=>r.population&&Number.isFinite(pub.get(r.name))).map(r=>[r.calls/r.population*1e4,pub.get(r.name)]);
   const med=v=>{v=v.sort((a,b)=>a-b);const m=v.length>>1;return v.length%2?v[m]:(v[m-1]+v[m])/2;};
   assert.deepEqual(await panel.locator('.fa-scatter__median-value').allTextContents(),[[0,0],[0,5],[5,10],[10,20],[20,40],[40,Infinity]].map(([a,b],i)=>f.format(med(city.filter(c=>i?c[0]>0&&c[0]>=a&&c[0]<b:c[0]===0).map(c=>c[1])))+' %'));
   assert.equal(await panel.locator('.fa-scatter__dot').count(),city.length);
  }finally{await context.close();}
 });
 // Datos con huecos (copia en memoria, la edición real no se toca): un mes vacío dentro de los últimos 12 del INE,
 // el último mes del avión sin dato y un mes de Renfe sin medias. La página omite lo que no puede afirmar y no inventa ventanas.
 await check('Huecos en los datos: sin ventanas de 12 meses falsas ni cambio de servicio silencioso',async()=>{
  const d=JSON.parse(JSON.stringify(data)),gap=(s,m)=>{const p=s.points.find(p=>p[0]===m);if(p)p[1]=null;};
  const last=data.ine.total.points.filter(p=>p[1]!=null).at(-1)[0],mid=(()=>{const t=(+last.slice(0,4))*12+(+last.slice(5))-1-6;return Math.floor(t/12)+'-'+String(t%12+1).padStart(2,'0');})();
  ['total','av','ld','rest_ld','md'].forEach(k=>gap(d.ine[k],mid));gap(d.ine.air_peninsula,d.ine.air_peninsula.points.filter(p=>p[1]!=null).at(-1)[0]);
  const months=[...new Set(d.monthly.rows.map(r=>r.month))].sort(),r=d.monthly.rows.find(r=>r.month===months.at(-1)&&r.kind==='av'&&r.scope==='service');r.meanAll=null;r.meanDelayed=null;
  const context=await contextFor(),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await context.route(/\/inicio-analisis\/datos\.js(\?|$)/,rt=>rt.fulfill({contentType:'text/javascript',body:'window.FerroAnalysisData='+JSON.stringify(d)+';'}));
  await context.route(/\/inicio-analisis\/datos\.json(\?|$)/,rt=>rt.fulfill({contentType:'application/json',body:JSON.stringify(d)}));
  try{const panel=await open(page);
   assert.equal((await panel.locator('[data-fa-conclusion="1"]').textContent()).trim(),'','sin conclusión de 12 meses con un mes vacío');
   for(const id of ['services','air'])assert.equal(await card(panel,id).locator('.fa-message').count(),0,id+': sin mensaje de 12 meses');
   assert.ok(!/últimos 12 meses/.test(await card(panel,'air').locator('[data-fa-air-extra]').textContent()),'reparto sin ventana de 12 meses');
   assert.ok((await card(panel,'viajeros').locator('.fa-message').textContent()).length>20,'lo que no depende del hueco se mantiene');
   const box=card(panel,'monthly').locator('[data-fa-decomp]');assert.match(await box.textContent(),/Faltan datos de AVE y Larga Distancia/);
   assert.equal(await box.locator('.fa-wf').count(),0);assert.equal(await box.locator('tbody tr').count(),3);
   assert.deepEqual(errors,[]);
  }finally{await context.close();}
 });
 await check('Carga fallida del módulo de datos y recuperación',async()=>{
  const context=await contextFor(),page=await context.newPage();let fail=true;await context.route(/\/inicio-analisis\/datos\.js/,r=>fail?r.fulfill({status:503,body:'Error de prueba'}):r.continue());
  try{await page.goto(preview.base+'/portfolio/area-privada.html#/estudio');await page.locator('.ferro-home__analysis').scrollIntoViewIfNeeded();await page.getByRole('button',{name:'Reintentar indicadores'}).waitFor();fail=false;await page.getByRole('button',{name:'Reintentar indicadores'}).click();await page.locator('.ferro-analysis').waitFor();assert.equal(await page.locator('.fa-card').count(),21);}finally{await context.close();}
 });
 if(manual)await check('Archivo local file://: gráficos, ciudades y oferta sin red',async()=>{
  const context=await contextFor(),page=await context.newPage();try{await page.goto(pathToFileURL(resolve(manual,'index.html')).href);await page.locator('.ferro-home__analysis').scrollIntoViewIfNeeded();const panel=page.locator('.ferro-analysis');await panel.waitFor();assert.equal(await panel.locator('[data-fa-chart]').count(),6);assert.equal(await panel.locator('[data-fa-offer="madrid"] tbody tr').count(),49);assert.match(await panel.locator('[data-fa-live-status]').textContent(),/versión en línea/);}finally{await context.close();}
 });
}finally{await browser.close();await new Promise(r=>preview.server.close(r));if(out)writeFileSync(resolve(out,'resultados.json'),JSON.stringify(results,null,2));console.log(results.filter(r=>r.ok).length+'/'+results.length+' comprobaciones correctas.');if(results.some(r=>!r.ok))process.exitCode=1;}
