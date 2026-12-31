/* Navegador, con los datos reales del repositorio: reparto de la pantalla en móvil, vertical y apaisado.
     node tools/visor/check-movil.mjs [--out <carpeta de capturas>] */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.VISOR_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const i=process.argv.indexOf('--out'),OUT=i>0?process.argv[i+1]:null;if(OUT)fs.mkdirSync(OUT,{recursive:true});
const H=JSON.parse(fs.readFileSync(path.join(root,'visor-ferroviario/capas/horarios.json'),'utf8')).meta;
const add=(iso,n)=>new Date(Date.parse(iso+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
let laborable=add(H.start,1);while(new Date(laborable+'T12:00:00Z').getUTCDay()!==3)laborable=add(laborable,1);
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',(mime[path.extname(file)]||'application/octet-stream')+'; charset=utf-8');fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/visor-ferroviario/index.html';
const ok=t=>console.log('✓ '+t);
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.VISOR_CHROME||undefined,headless:true,args:['--enable-unsafe-swiftshader']});
  const errors=[];
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
  const foto=async n=>{if(OUT)await page.screenshot({path:path.join(OUT,n+'.png')});};
  const tam=async(width,height)=>{await page.setViewportSize({width,height});await page.waitForTimeout(400);};
  await page.goto(url);await page.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs,null,{timeout:90000});
  await page.waitForFunction(()=>document.querySelector('#loading').hidden,null,{timeout:60000});

  // ── cabecera: una fila, sin perder ningún control ni desbordar
  const controles=()=>page.evaluate(()=>[...document.querySelectorAll('.atlas-header nav :is(button,select,a)')].filter(e=>e.offsetParent).map(e=>{
    const b=e.getBoundingClientRect();return {id:e.id,nombre:(e.getAttribute('aria-label')||e.textContent).trim(),x:b.left,der:b.right,centro:Math.round(b.top+b.height/2),alto:b.height,ancho:b.width};}));
  for(const [w,h] of [[390,844],[360,740],[430,932]]){
    await tam(w,h);const c=await controles(),ids=c.map(x=>x.id);
    for(const id of ['home','view-jump','web-view','orient-landscape','flat','mode','atlas-theme'])assert(ids.includes(id),'falta '+id+' a '+w+' px');
    assert(Math.max(...c.map(x=>x.centro))-Math.min(...c.map(x=>x.centro))<=1,'una sola fila a '+w+' px: '+JSON.stringify(c));
    for(const x of c){assert(x.x>=0&&x.der<=w+.5,x.id+' se sale a '+w+' px ('+x.der+')');assert(x.alto>=43.5&&x.ancho>=43.5,x.id+' mide '+x.ancho+'×'+x.alto);assert(x.nombre,x.id+' sin nombre');}
    assert(await page.evaluate(()=>document.querySelector('#map').getBoundingClientRect().top)<=112,'el mapa empieza a 112 px o antes a '+w+' px');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'sin desbordamiento a '+w+' px');
  }
  assert.equal(await page.locator('h1').textContent(),'Atlas ferroviario de España');
  await tam(320,640);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'sin desbordamiento a 320 px');
  for(const x of await controles())assert(x.x>=0&&x.der<=320.5,x.id+' se sale a 320 px');
  // Pantalla vertical muy baja (móvil pequeño con las barras del navegador): también una cabecera compacta y con mapa.
  await tam(320,460);assert(await page.evaluate(()=>document.querySelector('.atlas-header').offsetHeight)<=104,'cabecera compacta a 320×460');await foto('vertical-baja');
  await tam(390,480);assert(await page.evaluate(()=>document.querySelector('#map').getBoundingClientRect().top)<=112,'cabecera de una fila a 390×480');
  await tam(390,844);await foto('vertical');ok('Cabecera: una fila con todos los controles a 360, 390 y 430 px');

  assert(await page.evaluate(()=>document.querySelector('#route-bar').getBoundingClientRect().right<=document.querySelector('.maplibregl-ctrl-top-right .maplibregl-ctrl').getBoundingClientRect().left),'el buscador no pisa los botones del mapa');
  // ── ficha: el mapa conserva el 45 % del alto y el buscador se pliega, sin dejar de estar a mano
  const libre=()=>page.evaluate(()=>{let n=0;const m=document.querySelector('#map').getBoundingClientRect();
    for(let y=Math.ceil(m.top);y<Math.min(m.bottom,innerHeight);y++)if(document.elementFromPoint(innerWidth/2,y)?.closest('.maplibregl-canvas-container'))n++;return n/innerHeight;});
  const alto=()=>page.evaluate(()=>document.querySelector('#info').getBoundingClientRect().height);
  const barra=()=>page.evaluate(()=>{const b=document.querySelector('#route-bar').getBoundingClientRect();return {ancho:b.width,alto:b.height};});
  const estacion=c=>page.evaluate(k=>AtlasVisor.stationInfo(AtlasVisor.dataset.stations.features.find(f=>f.properties.CODIGO===k)),c);
  await estacion('18000');await page.waitForTimeout(1500);await foto('vertical-ficha');
  const visto=await libre();assert(visto>=.45,'mapa visible con ficha: '+Math.round(visto*100)+' %');
  assert((await barra()).ancho<=52,'el buscador se pliega con la ficha abierta');
  await page.locator('#rb-origin').tap();await page.waitForTimeout(200);
  assert((await barra()).ancho>200,'al tocarlo, el buscador se despliega');assert(await page.locator('#rb-destination').isVisible());
  await page.locator('#rb-origin').fill('Toledo');await page.waitForSelector('#rb-list [role=option]');await page.locator('#rb-origin').fill('');
  await page.locator('#name').tap();await page.waitForTimeout(300);assert((await barra()).ancho<=52,'al volver a la ficha, se pliega');
  ok('Ficha: queda libre el '+Math.round(visto*100)+' % de la pantalla y el buscador se abre con un toque');

  // ── tres alturas: con toque, con teclado y arrastrando
  const asa=page.locator('#info-grip'),nivel=()=>page.evaluate(()=>document.querySelector('#info').dataset.alto);
  const media=await alto();assert.equal(await nivel(),'media');
  assert((await asa.boundingBox()).height>=43.5);
  await asa.tap();await page.waitForTimeout(100);const alta=await alto();assert.equal(await nivel(),'alta');assert(alta>media*1.5,'alta '+alta+' · media '+media);await foto('vertical-ficha-alta');
  await asa.focus();await page.keyboard.press('ArrowDown');assert.equal(await nivel(),'media');await page.keyboard.press('ArrowDown');assert.equal(await nivel(),'baja');await page.waitForTimeout(100);
  const baja=await alto();assert(baja<=130&&baja>=90,'baja '+baja);assert(await page.locator('#name').isVisible());await foto('vertical-ficha-baja');
  await page.keyboard.press('ArrowDown');assert.equal(await nivel(),'baja');assert.match(await asa.getAttribute('aria-label'),/altura/i);
  const b=await asa.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+20);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y-120,{steps:6});await page.mouse.move(b.x+b.width/2,150,{steps:8});await page.mouse.up();
  await page.waitForTimeout(100);assert.equal(await nivel(),'alta','arrastrar hacia arriba la amplía');assert(Math.abs(await alto()-alta)<=1,'encaja en su altura');
  // Arrastrar con el dedo no produce un clic: la pulsación siguiente, de teclado o de lector de pantalla, tiene que contar.
  await page.evaluate(()=>{const g=document.querySelector('#info-grip'),r=g.getBoundingClientRect(),x=r.left+r.width/2,e=(t,y)=>g.dispatchEvent(new PointerEvent(t,{pointerId:1,pointerType:'touch',bubbles:true,clientX:x,clientY:y}));
    g.setPointerCapture=()=>{};e('pointerdown',r.top+20);e('pointermove',r.top+60);e('pointermove',r.top+90);e('pointerup',r.top+90);});
  await page.waitForTimeout(50);assert.equal(await nivel(),'alta');await asa.focus();await page.keyboard.press('Enter');assert.equal(await nivel(),'media','tras arrastrar, Intro cambia la altura');
  await asa.tap();assert.equal(await nivel(),'alta');
  await asa.focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');await estacion('60000');await page.waitForTimeout(800);assert.equal(await nivel(),'media','otra ficha vuelve a verse');
  await page.locator('#close').tap();await page.waitForTimeout(200);assert(await page.locator('#info').isHidden());assert((await barra()).ancho>200,'sin ficha, el buscador vuelve');
  ok('Ficha: tres alturas ('+Math.round(baja)+', '+Math.round(media)+' y '+Math.round(alta)+' px) con toque, teclado y arrastre');

  // ── apaisado: las horas de la opción recomendada se ven al abrir la ruta
  const visible=s=>page.evaluate(q=>[...document.querySelectorAll(q)].map(e=>{const b=e.getBoundingClientRect(),x=b.left+b.width/2;
    return b.height>0&&[b.top+1,b.bottom-1].every(y=>{const t=document.elementFromPoint(x,y);return t&&(e.contains(t)||t.contains(e));});}),s);
  const ruta=async()=>{await page.evaluate(v=>AtlasRoute.restore(v),'c:60000>c:03216@'+laborable+'T06:00');await page.locator('.rt-option').first().waitFor({timeout:60000});await page.waitForTimeout(500);};
  // Los dos extremos de la ruta caen en el mapa libre: dentro del lienzo y sin quedar bajo la ficha ni el buscador.
  const encaja=async t=>{const p=await page.evaluate(()=>{const m=AtlasVisor.map,r=document.querySelector('#map').getBoundingClientRect();
    return [[-3.69,40.4],[-.38,39.46]].map(c=>{const q=m.project(c),x=q.x+r.left,y=q.y+r.top;return {x:Math.round(x),y:Math.round(y),libre:!!document.elementFromPoint(x,y)?.closest('.maplibregl-canvas-container')};});});
    assert(p.every(q=>q.libre),t+': la ruta cabe en el mapa libre '+JSON.stringify(p));};
  await tam(844,390);await ruta();await foto('apaisado-ruta');await encaja('apaisado');
  const elegida=await page.locator('.rt-option[aria-pressed=true]').innerText();assert.match(elegida,/Recomendada/);
  const horas=await page.locator('#info-facts strong').allInnerTexts();
  for(const h of horas.slice(0,2)){assert.match(h,/^\d\d:\d\d$/);assert(elegida.includes(h),h+' es de la opción recomendada: '+elegida);}
  assert.deepEqual((await visible('#info-facts strong')).slice(0,2),[true,true],'salida y llegada a la vista a 844×390');
  assert(await alto()>=300,'la ficha usa el alto del mapa: '+await alto());assert(await page.locator('#info-grip').isHidden());
  ok('Apaisado: las horas de la opción recomendada se ven sin desplazar');
  await page.locator('#close').tap();await tam(390,844);await ruta();await foto('vertical-ruta');await encaja('vertical');
  assert(await libre()>=.45,'mapa visible con ruta: '+await libre());ok('Ruta en vertical: el mapa conserva el 45 %');
  // Con la ficha a toda altura, elegir otra opción también encuadra la ruta en el mapa que se verá al bajarla.
  await page.locator('#info-grip').tap();await page.evaluate(()=>{AtlasVisor.map.jumpTo({center:[-8,43],zoom:9});});
  await page.locator('.rt-option[aria-pressed=false]').first().tap();await page.waitForTimeout(500);
  assert.equal(await nivel(),'alta');await page.locator('#info-grip').tap();await page.waitForTimeout(100);await encaja('otra opción con la ficha ampliada');ok('Ruta: elegir otra opción con la ficha ampliada encuadra el mapa');

  // ── escritorio: nada de esto aparece
  await tam(1440,900);assert(await page.locator('#info-grip').isHidden());assert((await barra()).ancho>400);assert(await page.locator('h1').evaluate(e=>e.getBoundingClientRect().height>20));
  assert.deepEqual(errors,[]);ok('Escritorio: sin asa, con el buscador completo y sin errores');
}finally{await browser?.close();server.close();}
