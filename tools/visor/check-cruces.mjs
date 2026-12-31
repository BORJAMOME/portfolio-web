/* Prueba real de Cruces: mapa, dispersión, selección, filtros, URL, CSV y móvil.
   node tools/visor/check-cruces.mjs [--channel msedge] [--only escritorio] [--out .cache/evidencia-cruces] */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),args=process.argv.slice(2),opt=(key,fallback)=>args.includes(key)?args[args.indexOf(key)+1]:fallback;
const out=path.resolve(root,opt('--out','.cache/evidencia-cruces'));fs.mkdirSync(out,{recursive:true});
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.geojson':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(pathname==='/__axe.js'){res.setHeader('content-type','text/javascript');return fs.createReadStream(require.resolve('axe-core/axe.min.js')).pipe(res);}let file=path.join(root,pathname);if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');if(!fs.existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port+'/visor-ferroviario/';
const idle=page=>page.evaluate(()=>new Promise(resolve=>{let timer;const finish=()=>{clearTimeout(timer);AtlasVisor.map.off('idle',finish);requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()));};AtlasVisor.map.once('idle',finish);timer=setTimeout(finish,12000);AtlasVisor.map.triggerRepaint();}));
let browser;const report=[];
try{
  const channel=opt('--channel',process.env.VISOR_BROWSER_CHANNEL);
  browser=await chromium.launch({...channel?{channel}:{},args:['--no-proxy-server']});
  for(const [name,width,height]of [['escritorio',1440,960],['movil',390,844],['estrecho',320,640],['horizontal',844,390]].filter(([name])=>!opt('--only')||name===opt('--only'))){
    const ctx=await browser.newContext({viewport:{width,height},isMobile:width<=760,hasTouch:width<=760,reducedMotion:'reduce',acceptDownloads:true});
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|net::|ERR_|Failed to fetch/.test(m.text()))errors.push(m.text());});
    page.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)errors.push(r.status()+' '+r.url());});
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
    await page.goto(base);await page.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs,null,{timeout:120000});
    if(await page.locator('#tools').isHidden())await page.locator('#toggle-panel').click();
    await page.locator('#rail [data-cat="demografia"]').click();
    await page.locator('#cross-toggle').check();
    await page.waitForFunction(()=>AtlasCross.state()?.on&&AtlasCross.rows().length===8132,null,{timeout:120000});
    await page.locator('#cross-show-chart').click();
    await page.waitForFunction(()=>AtlasCross.plotPoints().length>7000,null,{timeout:60000});
    await page.waitForFunction(()=>AtlasVisor.map.isSourceLoaded('demo-municipalities'),null,{timeout:120000});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Sin desbordamiento');
    const initial=await page.evaluate(()=>({state:AtlasCross.state(),rows:AtlasCross.rows().length,points:AtlasCross.plotPoints().length,visible:AtlasVisor.map.getLayoutProperty('cross-fill','visibility')}));
    assert.equal(initial.state.year,2024);assert.equal(initial.visible,'visible');
    if(width>760&&height>520){
      await page.locator('#cross-x').selectOption('older');await page.locator('#cross-year').selectOption('2026');
      await page.waitForFunction(()=>AtlasCross.state().x==='older'&&AtlasCross.state().year===2026&&AtlasCross.plotPoints().length>7000);
      await idle(page);await page.screenshot({path:path.join(out,name+'-inicial.png')});
      const pair=await page.evaluate(()=>['28079','08019'].map(id=>AtlasCross.plotPoints().find(p=>p.id===id))),canvasBox=await page.locator('#cross-canvas').boundingBox();
      await page.mouse.move(canvasBox.x+Math.min(...pair.map(p=>p.x))-4,canvasBox.y+Math.min(...pair.map(p=>p.y))-4);await page.mouse.down();
      await page.mouse.move(canvasBox.x+Math.max(...pair.map(p=>p.x))+4,canvasBox.y+Math.max(...pair.map(p=>p.y))+4,{steps:8});await page.mouse.up();
      await page.waitForFunction(()=>AtlasCross.selection().includes('28079')&&AtlasCross.selection().includes('08019'));
      const madrid=await page.evaluate(()=>AtlasCross.plotPoints().find(p=>p.id==='28079'));
      assert.ok(madrid);const box=await page.locator('#cross-canvas').boundingBox();await page.mouse.click(box.x+madrid.x,box.y+madrid.y);
      await page.waitForFunction(()=>AtlasCross.selection().includes('28079'));
      assert.equal(await page.evaluate(()=>AtlasVisor.map.getFeatureState({source:'demo-municipalities',id:'28079'}).crossSelected),true);
      const before=await page.evaluate(()=>AtlasVisor.map.getFeatureState({source:'demo-municipalities',id:'28079'}).crossBin);
      await page.locator('#cross-province').selectOption('28');
      assert.equal(await page.evaluate(()=>AtlasVisor.map.getFeatureState({source:'demo-municipalities',id:'28079'}).crossBin),before,'Los cortes de color no cambian al filtrar provincia');
      await page.evaluate(()=>AtlasVisor.persistHash());
      const saved=await page.evaluate(()=>JSON.parse(decodeURIComponent(location.hash.slice(1))).cross);
      assert.ok(saved.selected.includes('28079'));assert.equal(saved.year,2026);
      await page.reload();await page.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs&&AtlasCross.selection().includes('28079'),null,{timeout:120000});
      assert.equal(await page.evaluate(()=>AtlasCross.state().province),'28');
      if(await page.locator('#tools').isHidden())await page.locator('#rail [data-cat="demografia"]').click();
      else if(await page.locator('#tools').getAttribute('data-cat')!=='demografia')await page.locator('#rail [data-cat="demografia"]').click();
      await page.locator('#cross-day').selectOption('saturday');
      const csv=await page.evaluate(()=>AtlasCross.exportCSV());const saturday=JSON.parse(fs.readFileSync(new URL('../../visor-ferroviario/capas/cruces-oferta.json',import.meta.url),'utf8')).meta.reference.sabado;assert.ok(csv.includes(saturday),'El CSV lleva el sábado de referencia de cruces-oferta.json ('+saturday+')');assert.equal(csv.trim().split('\r\n').length,2,'CSV de la selección');
      const download=page.waitForEvent('download');await page.locator('#cross-csv').click();const file=await download;await file.saveAs(path.join(out,'seleccion-madrid.csv'));
      await page.locator('#cross-clear').click();assert.equal(await page.evaluate(()=>AtlasCross.selection().length),0);
      await page.locator('#cross-province').selectOption('07');
      await page.waitForFunction(()=>AtlasCross.plotPoints().length===0);assert.ok((await page.locator('#cross-status').textContent()).includes('sin dato'));
      await page.locator('#cross-province').selectOption('');
      await page.locator('#cross-day').selectOption('weekday');
      await page.evaluate(()=>{const row=AtlasCross.rows().find(r=>r.id==='01059');AtlasVisor.map.jumpTo({center:row.center,zoom:8,pitch:0});});
      await page.waitForFunction(()=>{const p=AtlasVisor.map.project(AtlasCross.rows().find(r=>r.id==='01059').center);return AtlasVisor.map.queryRenderedFeatures(p,{layers:['cross-fill']}).some(f=>f.properties.id==='01059');},null,{timeout:60000});
      const municipality=await page.evaluate(()=>AtlasVisor.map.project(AtlasCross.rows().find(r=>r.id==='01059').center)),mapBox=await page.locator('#map').boundingBox();
      await page.mouse.click(mapBox.x+municipality.x,mapBox.y+municipality.y);await page.waitForFunction(()=>AtlasCross.selection().includes('01059'));
      assert.equal(await page.locator('#info').isHidden(),true,'El modo de cruces da prioridad a seleccionar el municipio');
      await page.locator('#cross-clear').click();await page.evaluate(()=>{AtlasVisor.map.jumpTo({center:[-3.5,40.5],zoom:5,pitch:0});});
    }
    await page.locator('#cross-chart').evaluate(n=>n.scrollTop=0);
    await page.waitForFunction(()=>AtlasCross.plotPoints().length>1000);
    // Las fuentes externas se bloquean en la prueba; retirar su enlace evita que
    // el auditor intente recuperarlas por XHR, fuera de la política connect-src.
    await page.evaluate(()=>document.querySelectorAll('link[href^="https://fonts.googleapis.com/"]').forEach(n=>n.remove()));
    // El servidor de pruebas sirve el auditor en su propio origen: se mantiene la CSP real.
    // axe copia los estilos del Shadow DOM del menú en un <style> y la CSP lo rechaza: se exige cero errores antes y no se cuentan los suyos.
    assert.deepEqual(errors,[],'Sin errores de JS o de estilo antes de axe');
    await page.addScriptTag({url:new URL('/__axe.js',base).href});
    const axe=await page.evaluate(async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});return r.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)}));});
    assert.deepEqual(axe,[],'Accesibilidad: '+JSON.stringify(axe));
    errors.splice(0,errors.length,...errors.filter(e=>!/Refused to apply inline style|Applying inline style/.test(e)));
    await idle(page);
    await page.screenshot({path:path.join(out,name+'.png')});
    const layout=await page.locator('#cross-chart').boundingBox();assert.ok(layout.x>=0&&layout.x+layout.width<=width+1&&layout.y>=0&&layout.y+layout.height<=height+1,'Gráfico dentro de la pantalla');
    await page.locator('#cross-chart-close').click();assert.equal(await page.locator('#cross-chart').isVisible(),false);
    assert.deepEqual(errors,[],'Sin errores de JS o de estilo del mapa');
    report.push({name,initial,layout,axe,errors});console.log('✓',name,initial.points,'municipios con datos');await ctx.close();
  }
  fs.writeFileSync(path.join(out,'resultados.json'),JSON.stringify(report,null,2));
}catch(error){if(browser)for(const ctx of browser.contexts())for(const p of ctx.pages()){if(!p.url().startsWith(base))continue;await p.screenshot({path:path.join(out,'fallo.png')}).catch(()=>{});console.error(await p.evaluate(()=>({url:location.href,status:document.querySelector('#cross-status')?.textContent,loading:document.querySelector('#loading')?.textContent})).catch(()=>null));}throw error;}
finally{if(browser)await browser.close();server.close();}
