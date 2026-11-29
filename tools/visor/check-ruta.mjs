/* Navegador: recomendación, detalle de conexión, móvil y última copia válida.
   Los cuatro trenes de control solo se inyectan en las peticiones de esta prueba. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.VISOR_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const S=JSON.parse(fs.readFileSync(path.join(root,'visor-ferroviario/capas/servicios.json'),'utf8'));
const station=name=>Object.entries(S.stations).find(([id,s])=>id.startsWith('renfe-national:')&&name.test(s.name));
const O=station(/Madrid-Puerta de Atocha/),D=station(/Sevilla-Santa Justa/),X=station(/Córdoba/),Y=station(/Puertollano/);
assert(O&&D&&X&&Y,'Estaciones de control disponibles');
const defs=[['directo',O,D,480,600],['primero',O,X,480,510],['segundo',X,Y,520,550],['tercero',Y,D,560,595]];
const H={meta:{start:'2026-11-28',end:'2026-11-28',sources:{prueba:'Control sintético'}},days:['AQ=='],patterns:[],trips:{}};
for(const [id,a,b,dep,arr] of defs){
  const vid='test-ruta:'+id,p=H.patterns.length;H.patterns.push([arr-dep]);H.trips[vid]=[[dep,p,0,id,vid,vid]];
  S.variants.push({id:vid,source:'renfe-national',published_brand:'Prueba '+id,categories:['highspeed'],operator:'Prueba',
    calls:[{s:a[0]},{s:b[0]}],edges:[],origin:a[1].name,destination:b[1].name,validity:{from:'2020-01-01',to:'2099-12-31'}});
}
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',(mime[path.extname(file)]||'application/octet-stream')+'; charset=utf-8');fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.VISOR_CHROME||undefined,headless:true,args:['--enable-unsafe-swiftshader']});
  for(const mode of ['normal','fallback','error']){
    const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.protocol!=='http:'||u.hostname!=='127.0.0.1')return route.abort();
      if(u.pathname.endsWith('/servicios.json'))return route.fulfill({json:S});
      if(u.pathname.endsWith('/horarios.json'))return mode==='error'?route.fulfill({status:500,body:'error simulado'}):route.fulfill({json:H});
      if(u.pathname.endsWith('/actualizacion-horarios.json'))return route.fulfill({json:mode==='fallback'
        ?{fallback:['renfe-national'],sources:{'renfe-national':{title:'Renfe',downloaded:'2026-11-27T12:00:00Z'}}}:{fallback:[],sources:{}}});
      return route.continue();
    });
    await page.goto('http://127.0.0.1:'+server.address().port+'/visor-ferroviario/index.html',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#loading')?.hidden===true,null,{timeout:90000});
    await page.evaluate(value=>AtlasRoute.restore(value),'c:'+O[1].official_id+'>c:'+D[1].official_id+'@2026-11-28T08:00');
    const card=page.locator('.route-card');await card.waitFor();
    if(mode==='normal'){
      assert.match(await page.locator('.rt-option').first().innerText(),/Recomendada/);
      assert.match(await page.locator('.itinerary').innerText(),/Prueba directo/);
      await page.locator('.rt-option').filter({hasText:'2 transbordos'}).click();
      assert.match(await page.locator('.itinerary').innerText(),/mínimo de conexión estimado: 10 min/);
      assert.match(await page.locator('.itinerary').innerText(),/Prueba tercero/);
      await page.setViewportSize({width:390,height:844});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.locator('.rt-option').first().focus();await page.keyboard.press('Enter');
      assert.equal(await page.locator('.rt-option').first().getAttribute('aria-pressed'),'true');
    }else if(mode==='fallback'){
      assert.match(await card.innerText(),/última actualización no pudo completarse/);assert.match(await card.innerText(),/2026-11-27/);
    }else{
      assert.match(await card.innerText(),/No se han podido cargar los horarios/);assert.match(await card.innerText(),/ruta estimada/);
    }
    assert.deepEqual(errors,[]);console.log('OK navegador: '+mode);await page.close();
  }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
