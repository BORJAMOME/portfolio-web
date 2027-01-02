/* Navegador, con los datos reales: ficha de una línea de Adif (U-01). Se abre desde el buscador (código y nombre), desde la
   ficha de un tramo y desde un enlace; cifras, perfil con bandas, estaciones, cortes, teclado, móvil, tema oscuro y cierre.
     node tools/visor/check-linea.mjs [--out <carpeta de capturas>] */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.VISOR_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),i=process.argv.indexOf('--out'),OUT=i>0?process.argv[i+1]:null;if(OUT)fs.mkdirSync(OUT,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const server=createServer((req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/visor-ferroviario/index.html',ok=t=>console.log('✓ '+t);
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.VISOR_CHROME||undefined,headless:true,args:['--enable-unsafe-swiftshader']});
  const errors=[],abrir=async(o={},hash='')=>{const c=await browser.newContext({viewport:{width:1440,height:900},...o}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());await p.goto(base+hash,{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs&&document.querySelector('#loading').hidden,null,{timeout:120000});return p;};
  const foto=async(p,n)=>{if(OUT)await p.screenshot({path:path.join(OUT,n+'.png')});};
  const lista=p=>p.waitForFunction(()=>!document.querySelector('#info').hidden&&/^Línea \d{5}$/.test(document.querySelector('#name').textContent)&&document.querySelector('#info .profile-svg .pf-frame'),null,{timeout:60000});
  const ficha=p=>p.evaluate(()=>({nombre:document.querySelector('#name').textContent,sub:document.querySelector('#info-subtitle').textContent,cifras:[...document.querySelectorAll('#info-facts div')].map(d=>d.textContent),
    datos:Object.fromEntries([...document.querySelectorAll('#attributes dt')].map(d=>[d.textContent,d.nextElementSibling.textContent])),bandas:[...document.querySelectorAll('#info .line-segments h4')].map(h=>h.textContent),
    marcos:document.querySelectorAll('#info .pf-frame').length,trazo:AtlasVisor.map.getSource('route').serialize().data.features.filter(f=>f.geometry.type==='LineString').length,hash:decodeURIComponent(location.hash)}));
  const buscar=async(p,t)=>{await p.locator('#rb-origin').focus();await p.evaluate(()=>AtlasLine.load());await p.locator('#rb-origin').fill(t);return p.locator('#rb-list .rb-option.line .rb-name').allTextContents();};

  // Accesibilidad de la ficha, con sus desplegables abiertos.
  const axe=async p=>{await p.evaluate(()=>document.querySelectorAll('#info details').forEach(d=>d.open=true));await p.evaluate(fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'),'utf8')+';0');
    const r=await p.evaluate(()=>axe.run('#info',{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}));assert.deepEqual(r.violations.map(v=>v.id+': '+v.nodes.slice(0,3).map(n=>n.target.join(' ')).join(', ')),[]);};
  const p=await abrir();
  // ── buscador
  assert.deepEqual((await buscar(p,'alcazar cadiz')),['Línea 04400']);
  assert.equal((await buscar(p,'madrid')).length,3,'las líneas se suman, sin quitar sitio a las estaciones');assert.equal(await p.locator('#rb-list .rb-option:not(.line)').count(),8);
  await p.locator('#rb-destination').fill('02200');await p.waitForTimeout(200);assert.equal(await p.locator('#rb-list .rb-option.line').count(),0,'una línea no es un destino');await p.locator('#rb-destination').fill('');
  assert.equal((await buscar(p,'02200'))[0],'Línea 02200');await foto(p,'buscador');await p.keyboard.press('Enter');await lista(p);
  const f=await ficha(p);await p.waitForTimeout(1500);await foto(p,'linea-02200');
  assert.equal(f.nombre,'Línea 02200');assert.match(f.sub,/^Madrid-Chamartin/);assert.match(f.cifras[0],/^699 kmde trazado$/);assert.match(f.cifras[1],/^1\.?668 mmancho de vía/);assert.match(f.cifras[2],/^(9\d|100) %electrificada/);
  assert.match(f.datos['Velocidad máxima de la vía'],/^De \d+ a \d+ km\/h/);assert.match(f.datos['Punto kilométrico'],/No es seguido/);assert(+f.datos['Estaciones junto al trazado']>80);
  assert.equal(f.trazo,1);assert.match(f.hash,/"r":"l:02200"/);assert.equal(await p.locator('#rb-origin').inputValue(),'');
  // El corte Guadalajara–Jalón va por esta línea: se avisa, sale en su banda y no borra la infraestructura.
  const corte=await p.evaluate(async()=>{await AtlasCapas.loadCuts();return AtlasCapas.cutAtStation('70300')?.nombre||null;});
  if(corte){assert.match(f.datos['Cortes de servicio'],/^\d+.* km sin trenes de viajeros$/);assert.equal(f.marcos,4);assert(await p.locator('#info .route-cut').count()>0);}else assert.equal(f.marcos,3);
  assert.deepEqual(f.bandas.slice(0,3),['Ancho de vía','Velocidad máxima de la vía (km/h)','Electrificación']);
  ok('Buscador: por código y por nombre; la ficha da km, anchos, electrificación, estaciones, cortes y perfil con bandas');

  // ── perfil: cada banda ocupa todo el ancho y el cursor lee los mismos valores que el tramo del mapa
  const geo=await p.evaluate(()=>{const s=document.querySelector('#info .profile-svg'),m=[...s.querySelectorAll('.pf-frame')].map(r=>[+r.getAttribute('x'),+r.getAttribute('width'),+r.getAttribute('y')+14]);return {m,alto:+s.getAttribute('height')};});
  assert(geo.m.every(x=>x[0]===geo.m[0][0]&&x[1]===geo.m[0][1]&&x[2]<=geo.alto));
  await p.locator('#info .profile-svg').focus();for(let n=0;n<4;n++)await p.keyboard.press('PageUp');
  const lee=await p.locator('#info .profile-readout').textContent();assert.match(lee,/^Km \d+,\d( · PK \d+,\d)? · [\d.]+ m · .*(mm|sin dato) · .*(km\/h|sin dato) · (Electrificada|Sin electrificar|electrificación sin dato)/,lee);
  assert(await p.evaluate(()=>AtlasVisor.map.getSource('profile-cursor').serialize().data.type==='Feature'),'el punto se marca en el mapa');
  ok('Perfil: las bandas comparten escala y el cursor, con teclado, lee km, PK, altitud y los datos de la vía');

  await axe(p);await p.evaluate(()=>document.querySelectorAll('#info details').forEach(d=>d.open=false));
  // ── una estación de la lista; después, atrás no queda nada de la línea
  await p.locator('#info .line-stations summary').click();await p.locator('#info .line-stations button',{hasText:'Calatayud'}).click();
  await p.waitForFunction(()=>/Calatayud/i.test(document.querySelector('#name').textContent),null,{timeout:30000});
  assert.equal(await p.evaluate(()=>document.querySelector('#info').scrollTop),0,'la ficha nueva empieza arriba');
  await p.waitForFunction(()=>!/"r":/.test(decodeURIComponent(location.hash)),null,{timeout:5000});
  assert.equal(await p.evaluate(()=>AtlasVisor.map.getLayoutProperty('route-veil','visibility')),'none');
  ok('Estaciones: cada una abre su ficha y la línea se retira del mapa y del enlace');

  // ── desde la ficha de un tramo, y ruta después de línea
  const fid=await p.evaluate(async()=>{await AtlasLine.load();const r=await fetch('capas/lineas.json').then(r=>r.json()),l=AtlasLine.decode('04400',r.lineas['04400']);const match=await AtlasVisor.loadLineCatalog();return l.edges.find(e=>e[2]-e[1]>2000&&match(AtlasVisor.dataset.rail.features[e[0]].geometry.coordinates)?.code==='04400')[0];});
  await p.evaluate(async f=>{const x=AtlasVisor.dataset.rail.features[f],c=x.geometry.coordinates,m=c[Math.floor(c.length/2)];await AtlasVisor.sectionInfo({id:f,properties:x.properties},{lng:m[0],lat:m[1]});},fid);
  await p.waitForFunction(()=>!document.querySelector('#info-open').hidden,null,{timeout:60000});await foto(p,'tramo');assert.match(await p.locator('#info-open').textContent(),/04400/);
  await p.locator('#info-open').focus();await p.keyboard.press('Enter');await lista(p);const g=await ficha(p);assert.equal(g.nombre,'Línea 04400');assert.equal(g.trazo,1);assert(await p.locator('#info-open').isHidden());
  await p.evaluate(()=>{AtlasRoute.restore('c:60000>c:03216');});await p.locator('.rt-option, .rt-distance').first().waitFor({timeout:90000});
  await p.waitForFunction(()=>/"r":"c:60000>c:03216/.test(decodeURIComponent(location.hash)),null,{timeout:10000});
  // Una ruta a medio calcular no pisa la línea que se abre después.
  await p.evaluate(()=>{AtlasRoute.restore('c:60000>c:71801');return new Promise(r=>setTimeout(r,30)).then(()=>AtlasLine.open('02200'));});await p.waitForTimeout(6000);
  assert.equal(await p.locator('#name').textContent(),'Línea 02200');assert.equal(await p.evaluate(()=>AtlasLine.state()),'l:02200');
  await p.locator('#close').click();assert.equal(await p.evaluate(()=>AtlasLine.state()),undefined);
  ok('Ficha de tramo: abre su línea; buscar una ruta después la sustituye, también en el enlace');

  // ── una línea que no es un recorrido, y un código que no existe
  await p.evaluate(()=>AtlasLine.open('04000'));await p.waitForFunction(()=>document.querySelector('#name').textContent==='Línea 04000');
  assert.match(await p.locator('#info .line-card').textContent(),/vías sueltas de sitios distintos/);assert.equal(await p.locator('#info .profile-svg').count(),0);
  await p.evaluate(()=>AtlasLine.open('99999'));await p.waitForFunction(()=>!document.querySelector('#toast').hidden);assert.match(await p.locator('#toast').textContent(),/99999 no está/);
  ok('Códigos que reúnen vías sueltas: se dice y no se dibuja un perfil; uno inexistente avisa');
  await p.evaluate(()=>AtlasRoute.restore('l:constructor'));assert.match(await p.locator('#toast').textContent(),/constructor no está/);
  const rotas=await p.evaluate(async()=>{const mal=[],r=await fetch('capas/lineas.json').then(r=>r.json()),perfil=AtlasProfile.forRoute;AtlasProfile.forRoute=async()=>null;
    for(const k of Object.keys(r.lineas)){try{await AtlasLine.open(k);}catch(e){mal.push(k+': '+e.message);continue;}if(document.querySelector('#name').textContent!=='Línea '+k||/undefined|NaN/.test(document.querySelector('#info').textContent))mal.push(k);}
    AtlasProfile.forRoute=perfil;return {n:Object.keys(r.lineas).length,mal};});
  assert.equal(rotas.n,268);assert.deepEqual(rotas.mal,[]);ok('Las 268 líneas abren su ficha');
  await p.context().close();

  // ── enlace, oscuro y móvil
  const o=await abrir({colorScheme:'dark'},'#'+encodeURIComponent(JSON.stringify({v:2,r:'l:04400'})));await lista(o);await o.waitForTimeout(1500);await foto(o,'linea-oscuro');
  assert.equal((await ficha(o)).nombre,'Línea 04400');await axe(o);await o.context().close();
  const m=await abrir({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  assert(await m.evaluate(()=>{const i=document.querySelector('#rb-origin');const ctx=document.createElement('canvas').getContext('2d'),s=getComputedStyle(i);ctx.font=s.font;return ctx.measureText(i.placeholder).width<=i.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight);}),'el texto de ayuda del buscador cabe');
  await buscar(m,'02200');await foto(m,'movil-buscador');await m.locator('#rb-list .rb-option.line').first().click();await lista(m);await m.waitForTimeout(1500);await foto(m,'movil');
  const mm=await m.evaluate(()=>{const i=document.querySelector('#info').getBoundingClientRect();return {mapa:i.top/innerHeight,ancho:document.documentElement.scrollWidth<=innerWidth,svg:document.querySelector('#info .profile-svg').getBoundingClientRect().right<=innerWidth};});
  assert(mm.mapa>=.5,'el mapa ocupa al menos la mitad: '+mm.mapa);assert(mm.ancho&&mm.svg);
  ok('Enlace, tema oscuro y móvil: la misma ficha, con el mapa en media pantalla y sin desbordar');
  // ── con los ficheros lentos o caídos no se afirma lo que no se sabe
  const c=await abrir();let soltar;const espera=new Promise(r=>soltar=r);let modo='lento';
  await c.route('**/capas/lineas.json*',async r=>{if(modo==='lento')await espera;return modo==='roto'?r.abort():r.continue();});
  await c.locator('#rb-origin').focus();await c.locator('#rb-origin').fill('02200');assert.match(await c.locator('.rb-empty').textContent(),/Cargando las líneas…$/);
  modo='roto';soltar();await c.waitForFunction(()=>/no se han podido cargar/.test(document.querySelector('.rb-empty')?.textContent),null,{timeout:10000});
  modo='bien';await c.locator('#rb-destination').focus();await c.locator('#rb-origin').focus();await c.locator('#rb-list .rb-option.line').first().waitFor({timeout:20000});
  await c.locator('#rb-origin').fill('zzzz');assert.match(await c.locator('.rb-empty').textContent(),/ni en las líneas\.$/);
  await c.evaluate(()=>{AtlasOffer.loadStations=()=>Promise.reject(new Error('caído'));});await c.evaluate(()=>AtlasLine.open('02200'));
  assert.match((await ficha(c)).datos['Estaciones junto al trazado'],/^\d+ en el catálogo de Renfe\. Faltan/);
  ok('Ficheros lentos o caídos: el buscador y la ficha lo dicen, y volver al campo lo reintenta');
  assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close();}
