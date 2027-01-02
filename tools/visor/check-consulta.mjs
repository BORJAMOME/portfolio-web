/* Navegador, con los datos reales: barra de consulta (vistas, color, capas, filtros, teclado, móvil) y mapa nocturno
   (ida y vuelta de tema, trenes, 3D, ficha de línea, ruta, exportación en claro) con axe-core en los dos temas.
     node tools/visor/check-consulta.mjs [--parte escritorio|noche|fichas|movil] [--out <carpeta de capturas>] */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.VISOR_PLAYWRIGHT_MODULE||'playwright');
const AXE=fs.readFileSync(process.env.VISOR_AXE||createRequire(import.meta.url).resolve('axe-core/axe.min.js'),'utf8');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const i=process.argv.indexOf('--out'),OUT=i>0?process.argv[i+1]:null;if(OUT)fs.mkdirSync(OUT,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const server=createServer((req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/visor-ferroviario/index.html',ok=t=>console.log('✓ '+t);
const hash=o=>'#'+encodeURIComponent(JSON.stringify({v:2,...o}));
const k=process.argv.indexOf('--parte'),parte=n=>k<0||process.argv[k+1]===n;
let browser,e;
try{
  browser=await chromium.launch({executablePath:process.env.VISOR_CHROME||undefined,headless:true,args:['--enable-unsafe-swiftshader']});
  const errors=[];
  const abre=async(o,h='')=>{const c=await browser.newContext({reducedMotion:'reduce',bypassCSP:true,acceptDownloads:true,...o}),p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());await p.goto(url+h);await p.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs&&document.querySelector('#loading').hidden,null,{timeout:120000});return p;};
  const foto=async(p,n)=>{if(OUT)await p.screenshot({path:path.join(OUT,n+'.png')});};
  const axe=async(p,t)=>{await p.evaluate(AXE);const r=await p.evaluate(async()=>(await axe.run('#consulta',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>v.id+': '+v.nodes.map(n=>n.target).join(', ')));assert.deepEqual(r,[],t);};
  const estado=p=>p.evaluate(()=>{const s=AtlasCapas.getCanonical();return {color:s.color,tren:s.tren.on,vias:s.vias.on,filtros:Object.values(s.vias.groups).filter(g=>g.mode==='sel').length,vista:document.querySelector('[data-view][aria-pressed=true]')?.dataset.view||null,
    capas:[...document.querySelectorAll('#qb-layers button')].map(b=>b.textContent),select:document.querySelector('#qb-color').value};});
  const pinta=(p,id,k)=>p.evaluate(([i,k])=>JSON.stringify(AtlasVisor.map.getPaintProperty(i,k)),[id,k]);
  const todo=p=>p.evaluate(()=>{const m=AtlasVisor.map;return Object.fromEntries(m.getStyle().layers.map(l=>[l.id,JSON.stringify([l.paint,l.minzoom,l.maxzoom])]));});

  // ── escritorio, de día
  if(parte('escritorio')){
  const p=await abre({viewport:{width:1440,height:900},colorScheme:'light'});
  const caja=()=>p.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();return {barra:r('#consulta').height,mapa:r('#map').bottom,lienzo:r('.maplibregl-canvas').bottom,pie:r('footer').top,alto:r('footer').bottom};});
  const a=await caja();assert(a.mapa<=a.pie+.5&&a.lienzo<=a.pie+.5,'el mapa no tapa el pie: '+JSON.stringify(a));assert(a.alto<=900.5,'el pie cabe en la ventana');
  assert.deepEqual(await estado(p),{color:'prestaciones',tren:false,vias:true,filtros:0,vista:'red',capas:[],select:'prestaciones'});
  await p.click('[data-view=anchos]');assert.equal((await estado(p)).color,'ancho');assert.equal((await estado(p)).vista,'anchos');
  await p.selectOption('#qb-color','velocidad');e=await estado(p);assert.equal(e.color,'velocidad');assert.equal(e.vista,null,'un color propio no es ninguna vista');
  assert(await p.evaluate(()=>document.querySelector('#tools').textContent.includes('Velocidad máxima de la vía')),'el panel sigue a la barra');
  ok('Vistas y color: la barra y los paneles cambian el mismo estado, y el mapa no tapa el pie');

  await p.focus('#qb-add');await p.keyboard.press('Enter');
  assert.equal(await p.getAttribute('#qb-add','aria-expanded'),'true');assert(await p.evaluate(()=>document.querySelector('#qb-menu').contains(document.activeElement)),'el foco entra en la lista');
  await axe(p,'barra con la lista abierta, tema claro');
  for(const id of ['airports-toggle','ports-toggle','demo-density-toggle'])await p.check('#qb-menu input[data-qb-capa='+id+']');
  assert(await p.isVisible('#qb-many'),'aviso con más de dos capas');assert(await p.isChecked('#airports-toggle'),'el interruptor del panel se enciende');
  await p.keyboard.press('Escape');assert(await p.isHidden('#qb-menu'));assert.equal(await p.evaluate(()=>document.activeElement.id),'qb-add','Escape devuelve el foco');
  e=await estado(p);assert.equal(e.capas.length,2);assert.equal(await p.textContent('#qb-add'),'+ 1 más');assert.deepEqual(await caja(),a,'la barra no cambia de alto');
  await p.locator('#qb-layers button').first().click();await p.locator('#qb-layers button').first().click();assert.equal(await p.textContent('#qb-add'),'+ Capa');await foto(p,'capas');
  ok('Superponer: lista con teclado, aviso a partir de la tercera capa y quitar desde la barra');

  // Con tres capas y dos filtros, «+ Filtro» sigue en pantalla a cualquier ancho y se lee al menos una etiqueta de filtro.
  const w=await abre({viewport:{width:1440,height:900},colorScheme:'light'},hash({vi:{on:1,g:{ancho:['1435'],tipo:['rail']}}}));
  for(const id of ['airports-toggle','ports-toggle','demo-density-toggle'])await w.evaluate(i=>document.querySelector('#'+i).click(),id);
  for(const ancho of [1920,1440,1280,1120,1024,920,800,768]){await w.setViewportSize({width:ancho,height:800});await w.waitForTimeout(250);
    const r=await w.evaluate(()=>{const c=document.querySelector('#consulta'),b=document.querySelector('#qb-filter'),f=document.querySelector('#active-chips ul').getBoundingClientRect();return {sobra:Math.max(c.scrollWidth-c.clientWidth,...[...document.querySelectorAll('#qb-layers button')].map(e=>e.scrollWidth-e.clientWidth)),boton:b.getBoundingClientRect().right<=innerWidth,filtros:f.width>=110||/Filtros \(2\)/.test(b.textContent),hueco:Math.round(f.width),alto:c.offsetHeight};});
    assert(r.sobra<=0&&r.boton&&r.filtros&&r.alto===56,'barra llena a '+ancho+' px: '+JSON.stringify(r));await foto(w,'barra-'+ancho);}
  ok('Barra llena: todo a mano de 768 a 1920 px');await w.context().close();
  }

  // ── de noche, desde un enlace guardado con un filtro
  if(parte('noche')){
  const enlace=hash({vi:{on:1,g:{ancho:['1435']}},col:'ancho'});
  const q=await abre({viewport:{width:1440,height:900},colorScheme:'dark'},enlace);
  e=await estado(q);assert.equal(e.color,'ancho');assert.equal(e.filtros,1,'el enlace guardado conserva su filtro');
  await q.locator('#active-chips .chip',{hasText:'Ancho de vía'}).waitFor();
  await q.click('[data-view=servicio]');e=await estado(q);assert(e.tren&&e.vista==='servicio');assert.equal(e.filtros,1,'cambiar de vista conserva los filtros');
  await axe(q,'barra con filtros, tema oscuro');
  await q.locator('#active-chips .chip-remove').first().click();assert.equal((await estado(q)).filtros,0);
  ok('Filtrar: enlace guardado, vista que conserva los filtros y quitar desde la barra');

  await q.waitForFunction(()=>AtlasCapas.bandsReady()&&AtlasVisor.map.getLayer('cx-casing'),null,{timeout:90000});
  assert.equal(await q.evaluate(()=>document.documentElement.dataset.mapNight),'1');
  assert((await pinta(q,'cx-casing','line-color')).includes('#8b96a1'),'contorno fino de los trenes oscuros');
  const noche=await todo(q);
  await q.emulateMedia({colorScheme:'light'});await q.waitForFunction(()=>document.documentElement.dataset.mapNight==='0');await q.waitForTimeout(600);
  const dia=await todo(q);assert.equal(dia['cx-casing'].includes('#8b96a1'),false);assert(dia.stations!==noche.stations);
  await q.emulateMedia({colorScheme:'dark'});await q.waitForFunction(()=>document.documentElement.dataset.mapNight==='1');await q.waitForTimeout(600);
  await q.emulateMedia({colorScheme:'light'});await q.waitForFunction(()=>document.documentElement.dataset.mapNight==='0');await q.waitForTimeout(600);
  assert.deepEqual(await todo(q),dia,'de día el mapa vuelve exactamente a como estaba');
  await q.emulateMedia({colorScheme:'dark'});await q.waitForFunction(()=>document.documentElement.dataset.mapNight==='1');
  ok('Noche: se activa con el tema, trata los trenes y al volver al día no deja rastro');

  await q.click('[data-view=poblacion]');await q.waitForFunction(()=>AtlasVisor.map.getLayer('demo-density')&&AtlasVisor.map.getLayoutProperty('demo-density','visibility')!=='none',null,{timeout:60000});await q.waitForTimeout(500);
  const cuerpo=()=>q.evaluate(()=>AtlasVisor.map.getPaintProperty('rail-casing','line-width')[4]);
  const conDatos=await cuerpo();await q.click('[data-view=red]');await q.waitForTimeout(500);
  const sinDatos=await cuerpo();assert.notDeepEqual(conDatos,sinDatos,'sobre la densidad el contorno tiene más cuerpo');
  // Una selección hecha de noche y el contorno de los trenes recalculado de noche conservan su valor de día.
  const ida=await q.evaluate(()=>{const m=AtlasVisor.map,k='demo-selection-municipalities',n=m.getPaintProperty(k,'line-color');AtlasNight.setDay(m,k,'line-color','#123456');return [n,m.getPaintProperty(k,'line-color')];});
  assert.deepEqual(ida,['#e9e7de','#e9e7de']);await q.emulateMedia({colorScheme:'light'});await q.waitForFunction(()=>document.documentElement.dataset.mapNight==='0');
  assert.equal(await q.evaluate(()=>AtlasVisor.map.getPaintProperty('demo-selection-municipalities','line-color')),'#123456');
  await q.emulateMedia({colorScheme:'dark'});await q.waitForFunction(()=>document.documentElement.dataset.mapNight==='1');
  ok('Noche: el contorno de las vías crece sobre las capas que aclaran el suelo');

  await q.click('.rail button[data-cat=exportar]');await q.selectOption('#export-format','PNG');
  const [dl]=await Promise.all([q.waitForEvent('download',{timeout:90000}),q.click('#export-map')]);
  if(OUT)await dl.saveAs(path.join(OUT,'exportado.png'));await q.waitForFunction(()=>!AtlasExport.busy(),null,{timeout:60000});
  const bytes=fs.readFileSync(await dl.path()).toString('base64');
  const claro=await q.evaluate(async b=>{const im=new Image();im.src='data:image/png;base64,'+b;await im.decode();const c=document.createElement('canvas');c.width=c.height=60;const x=c.getContext('2d');x.drawImage(im,0,0,60,60);const d=x.getImageData(0,0,60,60).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]+d[i+1]+d[i+2]>540)n++;return n/3600;},bytes);
  assert(claro>.8,'el mapa exportado es claro: '+claro);await q.waitForFunction(()=>document.documentElement.dataset.mapNight==='1');
  ok('Exportar desde el tema oscuro da un mapa claro y la pantalla vuelve a la noche');

  }

  if(parte('fichas')){
  for(const [n,h] of [['linea',{r:'l:02200'}],['ruta',{r:'c:60000>c:71801'}]]){
    const r=await abre({viewport:{width:1440,height:900},colorScheme:'dark'},hash(h));
    await r.waitForFunction(()=>AtlasVisor.map.getLayer('route-line')&&!document.querySelector('#info').hidden,null,{timeout:90000});await r.waitForTimeout(600);
    assert.equal(await pinta(r,'route-veil','fill-color'),JSON.stringify(await r.evaluate(()=>AtlasNight.PAPER)),n+': el velo es oscuro');assert((await pinta(r,'route-line','line-color')).includes('#e9e7de'),n+': la tinta pasa a clara');
    assert.equal(await pinta(r,'route-labels','text-color'),'"#e9e7de"');await foto(r,n+'-noche');await r.context().close();}
  const t=await abre({viewport:{width:1440,height:900},colorScheme:'dark'},hash({m:1,c:[-4.1,40.85,10.5,20,60]}));
  const cielo=await t.evaluate(()=>JSON.stringify(AtlasVisor.map.getSky()));assert(cielo.includes('#0b1016'),'cielo nocturno: '+cielo);await foto(t,'3d-noche');await t.context().close();
  ok('Ficha de línea, ruta y vista 3D de noche');

  }

  // ── móvil
  if(parte('movil')){
  const m=await abre({viewport:{width:390,height:844},isMobile:true,hasTouch:true,colorScheme:'light'});
  const movil=()=>m.evaluate(()=>{const r=e=>e.getBoundingClientRect(),b=r(document.querySelector('#consulta')),z=r(document.querySelector('#map'));return {dentro:b.bottom<=z.bottom&&b.top>=z.top,ancho:document.documentElement.scrollWidth<=innerWidth,
    bajos:[...document.querySelectorAll('#consulta button,#consulta select')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<43.5).map(e=>e.id||e.textContent)};});
  assert.deepEqual(await movil(),{dentro:true,ancho:true,bajos:[]});
  await m.click('#qb-add');await m.check('#qb-menu input[data-qb-capa=airports-toggle]');await foto(m,'movil');
  const menu=await m.evaluate(()=>{const r=document.querySelector('#qb-menu').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&r.height<innerHeight*.5;});assert(menu,'la lista cabe y deja ver el mapa');
  await axe(m,'barra en móvil');await m.mouse.click(200,200);assert(await m.isHidden('#qb-menu'),'un toque fuera la cierra');
  await m.click('#toggle-panel');assert(await m.isHidden('#consulta'),'con el panel abierto no estorba');await m.click('#tools-close');assert(await m.isVisible('#consulta'));
  await m.setViewportSize({width:844,height:390});await m.waitForTimeout(500);assert.deepEqual(await movil(),{dentro:true,ancho:true,bajos:[]});
  ok('Móvil: barra dentro del mapa, botones de 44 px y lista que deja ver el mapa');

  }

  assert.deepEqual(errors,[]);ok('Sin errores de página');
}finally{await browser?.close();server.close();}
