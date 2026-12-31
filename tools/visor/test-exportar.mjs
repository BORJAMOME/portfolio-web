/* Descargas reales en Chromium. Servir el repositorio y ejecutar:
   node tools/visor/test-exportar.mjs --base http://127.0.0.1:8765/visor-ferroviario/ [--channel chrome] [--out carpeta] */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const args=process.argv.slice(2),opt=(key,fallback)=>{const n=args.indexOf(key);return n<0?fallback:args[n+1];};
const BASE=opt('--base','http://127.0.0.1:8765/visor-ferroviario/'),OUT=opt('--out',path.join(os.tmpdir(),'visor-exportar'));
fs.mkdirSync(OUT,{recursive:true});
const channel=opt('--channel',process.env.VISOR_BROWSER_CHANNEL),browser=await chromium.launch(channel?{channel}:{});
let failures=0;
async function open({mobile=false,delayDemo=false,blockPdf=false,manual=false}={}){
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:950},acceptDownloads:true,isMobile:mobile,hasTouch:mobile});
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{const url=r.request().url();return /^https?:/.test(url)&&new URL(url).origin!==new URL(BASE).origin?r.abort():r.continue();});
 if(delayDemo)await page.route('**/capas/demografia.json',async r=>{await new Promise(resolve=>setTimeout(resolve,2200));await r.continue().catch(()=>{});});
 if(blockPdf)await page.route('**/vendor/jspdf.umd.min.js',r=>r.abort());
 const view={v:2,b:'simple',tr:{on:1,g:{familia:['alta'],marca:['ave','ouigo']}},vi:{on:1,g:{entidad:['adifav']}},gr:'traffic',c:[-3.69,40.45,9,0,0]};
 await page.goto(BASE+'#'+encodeURIComponent(JSON.stringify(view)));
 await page.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs&&AtlasCapas.bandsReady()&&AtlasVisor.map.isSourceLoaded('rail'),null,{timeout:120000});
 await page.evaluate(()=>{AtlasPanel.show('exportar');window.__newMaps=0;maplibregl.Map=new Proxy(maplibregl.Map,{construct(t,a,n){window.__newMaps++;return Reflect.construct(t,a,n);}});});
 if(manual)await page.evaluate(()=>document.addEventListener('click',e=>{if(!e.isTrusted&&e.target.closest?.('a[download]'))e.preventDefault();},true));
 return {ctx,page,errors};
}
async function download(page,format,name){
 await page.selectOption('#export-format',format);
 const promised=page.waitForEvent('download',{timeout:60000}).catch(e=>({error:e.message}));
 await page.locator('#export-map').click();
 await page.waitForFunction(()=>!AtlasExport.busy(),null,{timeout:65000});
 const message=await page.locator('#action-message').textContent();assert.ok(!message.startsWith('No se ha exportado'),message);
 const dl=await promised;assert.ok(!dl.error,dl.error);const file=path.join(OUT,name);await dl.saveAs(file);
 const bytes=fs.readFileSync(file);assert.ok(bytes.length>1000,'archivo vacío');
 if(format==='PDF'){assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert.ok(bytes.subarray(-30).toString().includes('%%EOF'));}
 if(format==='PNG')assert.equal(bytes.subarray(1,4).toString(),'PNG');
 if(format==='JPG')assert.equal(bytes.readUInt16BE(0),0xffd8);
 assert.equal(await page.evaluate(()=>window.__newMaps),0,'la exportación ha creado otro mapa');
 assert.equal(await page.locator('#export-options').isDisabled(),false);
 return {file,message,check:await page.evaluate(()=>AtlasExport.lastCheck)};
}
async function run(name,fn){let t;try{t=await open(fn.options||{});await fn(t);assert.deepEqual(t.errors,[]);console.log('✓ '+name);}catch(e){failures++;console.error('✗ '+name+': '+e.message);if(t)console.error(JSON.stringify({message:await t.page.locator('#action-message').textContent().catch(()=>''),errors:t.errors}));}finally{await t?.ctx.close();}}
try{
 await run('PNG, PDF y JPG preservan el estado y restauran la resolución',async({page})=>{
   const before=await page.evaluate(()=>({ratio:AtlasVisor.map.getPixelRatio(),state:AtlasCapas.result().state}));
   await page.fill('#export-title','Ávila · León → España: vías y estaciones');
   for(const format of ['PNG','PDF','JPG']){const r=await download(page,format,'mapa.'+format.toLowerCase());assert.equal(r.check.method,'current-map');assert.equal(r.check.mismatches,0);assert.ok(r.check.withTrains>0);}
   assert.deepEqual(await page.evaluate(()=>({ratio:AtlasVisor.map.getPixelRatio(),state:AtlasCapas.result().state})),before);
 });
 const density=async({page})=>{
   await page.evaluate(()=>document.querySelector('#demo-density-toggle').click());const started=Date.now();
   const r=await download(page,'PNG','densidad.png');assert.ok(Date.now()-started>1500,'no se esperó a la capa demográfica');
   assert.equal(await page.evaluate(()=>AtlasDemography.ready()),true);assert.ok(r.check.pages>=1);
 };density.options={delayDemo:true};await run('densidad recién activada: espera y descarga',density);
 await run('3D y cartela seleccionada conservan cámara y etiquetas',async({page})=>{
   await page.evaluate(()=>{const f=AtlasVisor.dataset.stations.features.find(f=>/CHAMART/i.test(f.properties.DESCRIPCION));AtlasVisor.selectStation(f);AtlasVisor.terrainController.setEnabled(true,{camera:false});AtlasVisor.map.jumpTo({pitch:55,bearing:25});});
   await page.waitForFunction(()=>AtlasCapas.bandsReady()&&AtlasVisor.map.isSourceLoaded('ign-terrain'),null,{timeout:60000});
   await page.locator('.station-cartela[aria-current=true]').waitFor();
   const before=await page.evaluate(()=>({pitch:AtlasVisor.map.getPitch(),bearing:AtlasVisor.map.getBearing(),ratio:AtlasVisor.map.getPixelRatio()}));
   await download(page,'PDF','mapa-3d.pdf');
   assert.deepEqual(await page.evaluate(()=>({pitch:AtlasVisor.map.getPitch(),bearing:AtlasVisor.map.getBearing(),ratio:AtlasVisor.map.getPixelRatio()})),before);
 });
 await run('leyenda de redes múltiples: PDF paginado y enlaces de todas las imágenes',async({page})=>{
   await page.evaluate(async()=>{AtlasVisor.terrainController.setEnabled(false,{camera:false});await AtlasCapas.restore({v:2,tr:{on:1,g:{familia:['cercanias','urbano']}},vi:{on:0}});});
   await page.evaluate(()=>AtlasPopulation.setEnabled(true));
   const keys=await page.evaluate(()=>AtlasVisor.exportSnapshot().legend.map(i=>i.name+'|'+i.color));assert.equal(keys.length,new Set(keys).size,'leyenda duplicada');
   const pdf=await download(page,'PDF','leyenda-completa.pdf');assert.ok(pdf.check.pages>1);
   const bytes=fs.readFileSync(pdf.file).toString('latin1');assert.ok(bytes.includes('/Count '+pdf.check.pages),'el PDF no contiene todas las hojas');
   const png=await download(page,'PNG','mapa-redes.png');assert.equal(await page.locator('#export-files a').count(),png.check.pages);
 });
 const cancel=async({page})=>{
   await page.evaluate(()=>document.querySelector('#demo-density-toggle').click());
   const ratio=await page.evaluate(()=>AtlasVisor.map.getPixelRatio());await page.locator('#export-map').click();await page.locator('#export-cancel').click();
   await page.waitForFunction(()=>!AtlasExport.busy(),null,{timeout:3000});assert.equal(await page.locator('#action-message').textContent(),'Exportación cancelada.');assert.equal(await page.evaluate(()=>AtlasVisor.map.getPixelRatio()),ratio);
 };cancel.options={delayDemo:true};await run('cancelación durante la preparación',cancel);
 const manual=async({page})=>{
   await page.locator('#export-map').click();await page.waitForFunction(()=>!AtlasExport.busy(),null,{timeout:60000});
   const a=page.locator('#export-files a').first();await a.waitFor();
   const [dl]=await Promise.all([page.waitForEvent('download'),a.click()]);await dl.saveAs(path.join(OUT,'descarga-manual.png'));
 };manual.options={manual:true};await run('descarga manual aunque se bloquee la automática',manual);
 const mobile=async({page})=>{
   await page.selectOption('#export-paper','A3');await page.selectOption('#export-quality','300');await page.selectOption('#export-orientation','portrait');
   const r=await download(page,'PNG','movil-a3.png'),bytes=fs.readFileSync(r.file);assert.ok(bytes.readUInt32BE(16)<=4096&&bytes.readUInt32BE(20)<=4096);assert.ok(r.check.dpi<=300);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#export').click()]);await dl.saveAs(path.join(OUT,'consulta.geojson'));
   assert.equal(JSON.parse(fs.readFileSync(path.join(OUT,'consulta.geojson'),'utf8')).type,'FeatureCollection');
 };mobile.options={mobile:true};await run('móvil: A3 de alta calidad y GeoJSON',mobile);
 const failedPdf=async({page})=>{
   await page.selectOption('#export-format','PDF');await page.locator('#export-map').click();await page.waitForFunction(()=>!AtlasExport.busy(),null,{timeout:20000});
   assert.match(await page.locator('#action-message').textContent(),/generador de PDF/);await download(page,'PNG','alternativa-png.png');
 };failedPdf.options={blockPdf:true};await run('fallo del generador PDF: mensaje y alternativa PNG',failedPdf);
}finally{await browser.close();}
if(failures)process.exitCode=1;
