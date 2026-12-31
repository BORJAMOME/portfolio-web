/* Navegador: la capa Tren no bloquea la página, no reaparece tras apagarla y conserva foco y listas abiertas
   (hallazgos T-02, T-03, U-08 y U-09, 29-12-2026).
     node tools/visor/check-tren.mjs [mapa|panel]      sin argumento, las dos partes */
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const {chromium}=await import(process.env.VISOR_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),PARTE=process.argv[2];
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=createServer((req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(req.url.split('?')[0]));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',(mime[path.extname(file)]||'application/octet-stream')+'; charset=utf-8');fs.createReadStream(file).pipe(res);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/visor-ferroviario/',ok=t=>console.log('✓ '+t);
let browser;
async function abrir(antes,bandas){
  const p=await browser.newPage({viewport:{width:1440,height:1000}});p.errores=[];p.on('pageerror',e=>p.errores.push(e.message));
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());if(antes)await p.addInitScript(antes);
  if(bandas)await p.route(/service-bands\.js/,async r=>{const q=await r.fetch();return r.fulfill({response:q,body:bandas(await q.text())});});
  await p.goto(base+'index.html',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs,null,{timeout:120000});
  await p.evaluate(()=>AtlasPanel.show('tren'));return p;
}
const dibujado=p=>p.waitForFunction(()=>AtlasCapas.getCanonical().tren.on&&AtlasCapas.scene3d().overlay.length>0&&AtlasCapas.bandsReady()&&AtlasVisor.map.queryRenderedFeatures({layers:['cx-line']}).length>0,null,{timeout:120000});
const INTERRUPTOR='[data-capa="tren"]';

async function mapa(){
  let p=await abrir(()=>{const W=window.Worker;window.__bandas=0;window.Worker=class extends W{constructor(u,o){super(u,o);if(/service-bands/.test(u))window.__bandas++;}};});
  // Apagar a media carga, en tres momentos: nunca se vuelve a dibujar nada de Tren.
  for(const ms of [100,1500,4000]){
    await p.evaluate(s=>document.querySelector(s).click(),INTERRUPTOR);await p.waitForTimeout(ms);
    const visto=await p.evaluate(async s=>{document.querySelector(s).click();let max=0;const fin=performance.now()+8000;
      while(performance.now()<fin){await new Promise(r=>setTimeout(r,250));max=Math.max(max,AtlasVisor.map.queryRenderedFeatures({layers:['cx-line','cx-line-dash','cx-casing','cx-stops'].filter(l=>AtlasVisor.map.getLayer(l))}).length);}return max;},INTERRUPTOR);
    assert.equal(visto,0,'Tren apagada a los '+ms+' ms y aun así se dibuja');
  }
  ok('Apagar Tren a media carga (0,1, 1,5 y 4 s): no reaparece en los 8 segundos siguientes');
  await p.evaluate(s=>{window.__aviso=0;new MutationObserver(()=>{const e=document.querySelector('#tren-drawing');if(e&&!e.hidden&&/Dibujando las rutas/.test(e.textContent))window.__aviso++;}).observe(document.querySelector('#tren-panel'),{childList:true,subtree:true,attributes:true});document.querySelector(s).click();},INTERRUPTOR);
  await dibujado(p);
  const r=await p.evaluate(async()=>{
    const cuenta=f=>f.reduce((a,x)=>a+x.geometry.coordinates.length,0),mapa3=AtlasCapas.scene3d().overlay,todo=await AtlasCapas.overlay3d();
    const src=AtlasVisor.map.getSource('cx-lines'),set=src.setData;let n=0;src.setData=function(...a){n++;return set.apply(this,a);};
    const sid=Object.keys((await AtlasCapas.loadServices()).stations)[0];AtlasCapas.stationInfo(sid);await new Promise(r=>setTimeout(r,1500));src.setData=set;
    return {worker:window.__bandas,aviso:window.__aviso,oculto:document.querySelector('#tren-drawing').hidden,bandas:[mapa3.length,todo.length],puntos:[cuenta(mapa3),cuenta(todo)],estacion:n,claves:[...new Set(mapa3.map(f=>f.properties.key))].length};});
  assert.equal(r.worker,1,'las bandas se calculan en un único Worker');assert(r.aviso>0,'mientras se calcula, el panel dice «Dibujando las rutas…»');assert.equal(r.oculto,true,'y el aviso se retira');
  assert.equal(r.bandas[0],r.bandas[1]);assert(r.puntos[0]<r.puntos[1]*.5,'el mapa recibe la geometría reducida y el 3D, la completa');
  assert.equal(r.estacion,0,'elegir una estación no rehace las rutas');
  ok('Las rutas se calculan en un Worker, con aviso; '+r.bandas[0]+' bandas, '+r.puntos[0]+' puntos en el mapa y '+r.puntos[1]+' en el 3D; elegir una estación no las rehace');
  assert.notEqual(await p.evaluate(()=>AtlasVisor.map.getLayoutProperty('cx-stop-labels','visibility')),'visible','los rótulos propios de la capa duplicarían las cartelas');
  // Pedir lo mismo mientras se calcula (con relieve pasa en cada fotograma) no descarta el resultado.
  const tandas=await p.evaluate(async()=>{
    const src=AtlasVisor.map.getSource('cx-lines'),set=src.setData;let n=0;src.setData=function(...a){n++;return set.apply(this,a);};
    AtlasVisor.map.jumpTo({zoom:7.3});const reloj=setInterval(()=>AtlasVisor.map.fire('pitchend'),160),fin=performance.now()+40000;await new Promise(r=>setTimeout(r,200));
    while(!n&&performance.now()<fin)await new Promise(r=>setTimeout(r,50));clearInterval(reloj);src.setData=set;return n;});
  assert.equal(tandas,1,'peticiones repetidas: el dibujo llega');
  ok('Repetir la misma petición mientras se calcula no reinicia el dibujo, y no se duplican los rótulos de estación');
  // Acercarse: se rehacen a la nueva escala y vuelven a verse.
  await p.evaluate(()=>{AtlasVisor.map.jumpTo({center:[-3.69,40.42],zoom:9});});await p.waitForTimeout(300);await dibujado(p);
  assert(await p.evaluate(()=>Math.abs(AtlasBandsForTest().zoom-AtlasVisor.map.getZoom())<.01));ok('Tras cambiar de escala, las rutas vuelven dibujadas para esa escala');
  assert.deepEqual(p.errores,[]);await p.close();
  p=await abrir(()=>{window.Worker=new Proxy(window.Worker,{construct(T,a){if(/service-bands/.test(a[0]))throw new Error('sin Worker');return new T(...a);}});});
  await p.evaluate(s=>document.querySelector(s).click(),INTERRUPTOR);await dibujado(p);
  assert.equal(await p.evaluate(()=>AtlasCapas.scene3d().overlay.length),r.bandas[0]);ok('Si el navegador no puede crear el Worker, se dibujan las mismas bandas');
  assert.deepEqual(p.errores,[]);await p.close();
  // Un fallo del cálculo se dice y no deja la exportación esperando.
  for(const paso of ['prepare','render']){
  p=await abrir(null,t=>{const roto=t.replace(new RegExp('(function '+paso+'\\([^\\n]*\\{)'),"$1throw new Error('fallo de prueba');");assert.notEqual(roto,t);return roto;});
  await p.evaluate(s=>document.querySelector(s).click(),INTERRUPTOR);
  await p.waitForFunction(()=>/No se han podido dibujar las rutas/.test(document.querySelector('#tren-drawing:not([hidden])')?.textContent),null,{timeout:60000});
  assert.equal(await p.evaluate(()=>AtlasCapas.bandsReady()),true);
  // La escena 3D se abre igualmente, con la red y sin rutas.
  await p.evaluate(()=>{const escena={open:async o=>{window.__red=[o.network.base.length,o.network.overlay.length];}};Object.defineProperty(window,'AtlasTerrainScene',{get:()=>escena,set(){}});document.querySelector('#terrain-open-scene').click();});
  await p.waitForFunction(()=>window.__red,null,{timeout:30000});const red=await p.evaluate(()=>window.__red);assert(red[0]>10000&&red[1]===0,'red para el 3D: '+red);
  await p.close();
  }
  ok('Si falla la preparación o el dibujo, el panel lo dice, el visor no se queda esperando y el 3D se abre con la red');
}
async function panel(){
  const p=await abrir(),lista='#tren-panel details[data-group="tren:marca:lista"]',foco=()=>p.evaluate(()=>{const a=document.activeElement;return a.tagName+':'+(a.value||a.textContent);});
  await p.evaluate(s=>document.querySelector(s).click(),INTERRUPTOR);await dibujado(p);
  await p.locator(lista+' summary').focus();await p.keyboard.press('Enter');assert.equal(await p.locator(lista).getAttribute('open'),'');
  const casilla=v=>p.locator(lista+' input[value="'+v+'"]');
  await p.locator(lista+' button',{hasText:'Ninguna'}).focus();await p.keyboard.press('Enter');
  assert.equal(await p.locator(lista).getAttribute('open'),'','la lista se cierra sola');assert.equal(await foco(),'BUTTON:Ninguna');
  for(const v of ['ouigo','iryo']){await casilla(v).focus();await p.keyboard.press('Space');assert.equal(await p.locator(lista).getAttribute('open'),'');assert.equal(await foco(),'INPUT:'+v);assert.equal(await casilla(v).isChecked(),true);}
  await p.locator(lista+' summary').focus();await p.keyboard.press('Enter');await p.evaluate(()=>AtlasCapas.setState(AtlasCapas.getCanonical()));
  assert.equal(await p.locator(lista).getAttribute('open'),null,'una lista cerrada por la persona no se reabre');
  ok('Marcas: tras tres cambios con teclado, la lista sigue abierta y el foco, en el control pulsado');
  await p.evaluate(()=>AtlasPanel.show('vias'));await p.locator('input[name="vias-color"][value="ancho"]').focus();await p.keyboard.press('Space');assert.equal(await foco(),'INPUT:ancho');
  ok('Vías: cambiar «Colorear por» con teclado conserva el foco');
  // Contorno del buscador: contraste de 3:1 o más con el fondo del campo y con el de la barra (WCAG 1.4.11).
  for(const tema of ['light','dark'])for(const campo of ['origin','destination']){
    await p.emulateMedia({colorScheme:tema});
    const c=await p.evaluate(async n=>{const f=[...document.querySelectorAll('.rb-field')][n==='origin'?0:1],i=f.querySelector('input');i.focus();await new Promise(r=>requestAnimationFrame(r));await Promise.all(f.getAnimations().map(a=>a.finished));   // el fondo cambia con una transición, que con el mapa dibujándose tarda más de lo que dice el CSS
      const rgb=x=>x.match(/[\d.]+/g).slice(0,3).map(Number),L=x=>{const v=rgb(x).map(c=>(c/=255)<=.04045?c/12.92:((c+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2];},k=(a,b)=>{const [x,y]=[L(a),L(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05);};
      const s=getComputedStyle(f),fondo=getComputedStyle(document.querySelector('.route-bar')).backgroundColor;
      return {contorno:s.outlineColor,campo:s.backgroundColor,fondo,estilo:s.outlineStyle,ancho:parseFloat(s.outlineWidth),contraste:Math.min(k(s.outlineColor,s.backgroundColor),k(s.outlineColor,fondo))};},campo);
    assert.equal(c.estilo,'solid');assert(c.ancho>=2);assert(c.contraste>=3,tema+' '+campo+': contraste del foco '+JSON.stringify(c));
  }
  ok('Origen y Destino: el foco lleva un contorno de 2 px con contraste de 3:1 o más, en claro y en oscuro');
  // Interruptor de capa, encendido y apagado: contorno sobre el panel y mando sobre el fondo del interruptor.
  for(const tema of ['light','dark'])for(const on of [false,true]){
    await p.emulateMedia({colorScheme:tema});
    const c=await p.evaluate(async([s,on])=>{const i=document.querySelector(s),antes=i.checked;i.checked=on;await new Promise(r=>requestAnimationFrame(r));await Promise.all(i.getAnimations({subtree:true}).map(a=>a.finished));
      const rgb=x=>x.match(/[\d.]+/g).map(Number),L=x=>{const v=rgb(x).slice(0,3).map(c=>(c/=255)<=.04045?c/12.92:((c+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2];},k=(a,b)=>{const [x,y]=[L(a),L(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05);};
      let e=i.parentElement;while(rgb(getComputedStyle(e).backgroundColor)[3]===0)e=e.parentElement;
      const t=getComputedStyle(i),panel=getComputedStyle(e).backgroundColor,mando=getComputedStyle(i,'::before').backgroundColor,r={contorno:t.borderTopColor,fondo:t.backgroundColor,panel,mando,contraste:Math.min(k(t.borderTopColor,panel),k(mando,t.backgroundColor))};i.checked=antes;return r;},[INTERRUPTOR,on]);
    assert(c.contraste>=3,tema+(on?' encendido':' apagado')+': contraste del interruptor '+JSON.stringify(c));
  }
  ok('Interruptor de capa: se distingue del panel con contraste de 3:1 o más, encendido y apagado, en claro y en oscuro');
  assert.deepEqual(p.errores,[]);await p.close();
}
try{
  browser=await chromium.launch(process.env.VISOR_GPU?{args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']}:{});
  if(PARTE!=='panel')await mapa();
  if(PARTE!=='mapa')await panel();
}finally{await browser?.close();server.closeAllConnections();server.close();}
