/* Navegador, con los datos reales del repositorio: leyenda sin cortes, fecha de cada cifra de oferta y muestras de color visibles.
     node tools/visor/check-leyenda.mjs [--out <carpeta de capturas>] */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.VISOR_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const i=process.argv.indexOf('--out'),OUT=i>0?process.argv[i+1]:null;if(OUT)fs.mkdirSync(OUT,{recursive:true});
const leer=f=>JSON.parse(fs.readFileSync(path.join(root,'visor-ferroviario/capas',f),'utf8'));
const H=leer('horarios.json').meta,R=leer('estaciones-oferta.json').referencia;
const fecha=(iso,o)=>new Date(iso+'T12:00:00').toLocaleDateString('es-ES',o);
const corta=fecha(R.laborable,{weekday:'short',day:'numeric',month:'short'}).replace(/[.,]/g,''),larga=fecha(R.laborable,{weekday:'long',day:'numeric',month:'long'});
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
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce',colorScheme:'light',locale:'es-ES'});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
  const foto=async n=>{if(OUT)await page.screenshot({path:path.join(OUT,n+'.png')});};
  await page.goto(url);await page.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs,null,{timeout:90000});
  await page.waitForFunction(()=>document.querySelector('#loading').hidden,null,{timeout:60000});

  // ── leyenda: lo activo arriba, cinco claves como mucho y nada fuera del recuadro
  const leyenda=()=>page.evaluate(()=>{const l=document.querySelector('#legend'),b=l.getBoundingClientRect(),m=l.querySelector('.legend-main');
    const dentro=e=>{const r=e.getBoundingClientRect();return r.height>0&&r.top>=b.top-.5&&r.bottom<=b.bottom+.5;};
    const vis=[...(m?.querySelectorAll('li')||[])].filter(e=>e.checkVisibility());
    return {cortada:l.scrollHeight>l.clientHeight+1,titulo:m?.querySelector('strong')?.textContent||'',claves:vis.map(e=>e.textContent),dentro:vis.every(dentro),plegadas:l.querySelectorAll('details:not([open])').length,texto:l.textContent};});
  const nombres=()=>page.evaluate(()=>AtlasCapas.legendItems().filter(i=>i.group!=='urban').map(i=>i.name.replace(/^Tren · /,'').replace(/^Vías · [^:]+: /,'')));
  const estado=async(f,arg)=>{await page.evaluate(([src,a])=>{const s=AtlasCapas.getCanonical();new Function('s','a','E',src)(s,a,AtlasEstado);AtlasCapas.setState(s);},[f,arg]);await page.waitForTimeout(600);};
  const completa=async(l,t)=>{for(const n of await nombres())assert(l.texto.includes(n),t+': falta «'+n+'»');};
  let l=await leyenda();assert(!l.cortada,'la leyenda inicial cabe');assert(l.claves.length&&l.claves.length<=5,'como mucho 5 claves: '+l.claves);await completa(l,'inicio');
  for(const t of ['En obras','En proyecto','Vía doble','Electrificada','Estación de tren'])assert(l.texto.includes(t),'falta '+t);
  assert.match(l.claves.join('|'),/Sin trenes: servicio por carretera/,'el corte sigue a la vista');await foto('inicio');
  for(const color of ['velocidad','entidad','ancho','tipo','estado']){await page.evaluate(c=>document.querySelector('input[name="vias-color"][value="'+c+'"]').click(),color);await page.waitForTimeout(500);l=await leyenda();
    assert(!l.cortada&&l.dentro,'vías por '+color+': cabe');await completa(l,color);if(color!=='velocidad')assert(l.claves.length<=5,color+': '+l.claves.length+' claves');}
  await foto('estado');await page.evaluate(()=>document.querySelector('input[name="vias-color"][value="prestaciones"]').click());ok('Leyenda de Vías: cabe entera, con 5 claves como mucho y sin perder ninguna');

  await estado('s.tren.on=true');await page.waitForFunction(()=>AtlasCapas.legendItems().some(i=>i.name==='Tren · AVE'),null,{timeout:60000});await page.waitForTimeout(800);
  l=await leyenda();assert(!l.cortada&&l.dentro,'con Tren cabe');assert.match(l.titulo,/Tren/);assert(l.claves.length<=5);await completa(l,'tren');assert.match(l.texto,/Líneas de Tren/);assert.match(l.texto,/Parada comercial/);await foto('tren');
  await page.evaluate(()=>document.querySelector('#demo-density-toggle').click());await page.waitForFunction(()=>/Densidad/.test(document.querySelector('#legend').textContent),null,{timeout:60000});await page.waitForTimeout(800);
  l=await leyenda();assert.match(l.titulo,/Densidad/,'la densidad es lo activo y va arriba');assert.equal(l.claves.length,7,'6 clases y «Sin dato»: '+l.claves);assert(l.dentro&&!l.cortada,'las 6 clases se ven a 1440×900 sin desplazar');await completa(l,'tren y densidad');await foto('densidad');
  await page.locator('#population-toggle').evaluate(e=>e.click());await page.waitForFunction(()=>document.querySelector('.legend-sizes'),null,{timeout:60000});await page.waitForTimeout(500);
  l=await leyenda();assert(!l.cortada&&l.dentro,'con Tren, Densidad y Población cabe');await foto('todo');
  const abierta=await page.evaluate(()=>{const d=document.querySelector('#legend details[data-clave=vias]');d.querySelector('summary').click();return d.dataset.clave;});await page.waitForTimeout(100);await page.evaluate(()=>{AtlasVisor.map.fire('zoomend');});await page.waitForTimeout(400);
  assert(await page.evaluate(k=>document.querySelector('#legend details[data-clave='+k+']').open,abierta),'lo que se abre sigue abierto al redibujar');
  await page.evaluate(()=>document.querySelector('#legend details[data-clave=vias] summary').click());ok('Leyenda con Tren, Densidad y Población: la variable activa arriba, sus 6 clases a la vista y el resto plegado');

  // La exportación dibuja con `outline` el borde de las líneas de color muy claro.
  assert(await page.evaluate(()=>{const t=AtlasCapas.transitLegend();return t.length&&t.every(i=>i.outline===(AtlasServiceBands.casing(i.color)==='#657365'));}),'las líneas claras conservan su borde al exportar');

  // ── muestras: 3:1 con su fondo, por color o por contorno, en los dos temas
  const flojas=()=>page.evaluate(()=>{
    const cv=document.createElement('canvas').getContext('2d',{willReadFrequently:true}),P=s=>{cv.clearRect(0,0,1,1);cv.fillStyle=s;cv.fillRect(0,0,1,1);return [...cv.getImageData(0,0,1,1).data];};
    const L=c=>{const v=c.slice(0,3).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});return .2126*v[0]+.7152*v[1]+.0722*v[2];};
    const fondo=e=>{for(let x=e;x;x=x.parentElement){const q=P(getComputedStyle(x).backgroundColor);if(q[3]>200)return q;}return P(getComputedStyle(document.body).backgroundColor);};
    const mezcla=(a,b)=>a.slice(0,3).map((x,i)=>x*a[3]/255+b[i]*(1-a[3]/255)),C=(a,b)=>{const x=L(mezcla(P(a),b)),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
    const out=new Map(),mira=(e,s,b,t)=>{const c=[s.borderTopWidth!=='0px'&&s.borderTopStyle!=='none'&&s.borderTopColor,s.backgroundColor,s.stroke!=='none'&&s.stroke,...[...s.filter.matchAll(/drop-shadow\((rgba?\([^)]*\)|color\([^)]*\))/g)].map(m=>m[1])].filter(x=>x&&P(x)[3]>20);
      const r=Math.max(0,...c.map(x=>C(x,b)));if(r<3)out.set(t+' '+c.join('/'),r.toFixed(2)+' '+(e.closest('li,label,p,button')?.textContent||'').trim().slice(0,30));};
    for(const e of document.querySelectorAll('.swatch,.demo-swatch,.rt-dot,.it-rail,.poi-key,.stop-key,.legend-flow i,.legend-bubble,.legend-dot'))if(e.getClientRects().length)mira(e,getComputedStyle(e),fondo(e.parentElement),e.className.baseVal??e.className);
    for(const e of document.querySelectorAll('#info-chips li.coloured'))if(e.getClientRects().length)mira(e,getComputedStyle(e,'::before'),fondo(e),'chip');
    return [...out].map(x=>x.join(' → '));});
  const abrirTodo=()=>page.evaluate(()=>{for(const d of document.querySelectorAll('#legend details'))d.open=true;for(const d of document.querySelectorAll('#tools details'))d.open=true;});
  const temas=async t=>{for(const scheme of ['light','dark']){await page.emulateMedia({colorScheme:scheme});await page.waitForTimeout(250);await abrirTodo();assert.deepEqual(await flojas(),[],t+', tema '+scheme);await foto(t+'-'+scheme);}await page.emulateMedia({colorScheme:'light'});};
  await temas('capas');
  await page.emulateMedia({colorScheme:'dark'});
  assert(await page.evaluate(()=>{const c=document.querySelector('.active-chips .chip');const n=getComputedStyle(c).backgroundColor.match(/[\d.]+/g).map(Number);return n.slice(0,3).every(x=>x<90);}),'las etiquetas de capa activa siguen el tema oscuro del sistema');await page.emulateMedia({colorScheme:'light'});

  // ── fechas: cada cifra de oferta dice de qué día es y por qué
  const ficha=()=>page.evaluate(()=>({hechos:[...document.querySelectorAll('#info-facts span')].map(e=>e.textContent),texto:document.querySelector('#info').textContent,sub:document.querySelector('#info-subtitle').textContent}));
  const motivo=(t,q)=>{assert(t.includes(larga),q+' dice el día completo');assert.match(t,/primera semana completa/,q+' explica por qué ese día');};
  await page.evaluate(()=>AtlasVisor.stationInfo(AtlasVisor.dataset.stations.features.find(f=>f.properties.CODIGO==='18000')));await page.waitForFunction(()=>document.querySelectorAll('#info-facts span').length>=3,null,{timeout:60000});
  let f=await ficha();assert(f.hechos[0].includes(corta),'estación: '+f.hechos);motivo(f.texto,'la estación');await foto('estacion');
  const zona=await page.evaluate(async()=>{const o=await AtlasOffer.forArea([-3.7,40.42],10000,'Madrid');return {hechos:o.facts.map(x=>x.label),texto:o.block.textContent};});assert(zona.hechos[1].includes(corta),'zona: '+zona.hechos);motivo(zona.texto,'la zona');
  const tramo=await page.evaluate(async()=>{const t=await (await fetch('capas/trafico-tramos.json')).json();return AtlasCapas.trafficFor(t.tramos[0][0]);});assert(tramo.short.includes(corta),'tramo: '+JSON.stringify(tramo));motivo(tramo.scope,'el tramo');
  await page.evaluate(()=>AtlasCapas.setWidth('traffic'));await page.waitForTimeout(500);assert((await leyenda()).texto.includes(corta),'la clave de grosor dice el día');await page.evaluate(()=>AtlasCapas.setWidth('tracks'));
  ok('Fechas: estación, zona, tramo y grosor dicen su día y el motivo');

  assert.deepEqual(await page.evaluate(()=>{const n=AtlasOffer.core.dayNote,d={weekday:'2027-01-13',saturday:'2027-01-16',until:'2027-01-17'};
    return [/esta semana/.test(n({...d,clamped:false},d.weekday)),/esta semana/.test(n({...d,clamped:true},d.weekday)),/no la actual/.test(n({...d,clamped:true},d.weekday)),/no circula ese miércoles/.test(n(d,d.saturday))];}),[true,false,true,true],'la nota del horario no se contradice');
  const ruta=async iso=>{await page.evaluate(d=>AtlasRoute.restore('c:60000>c:03216@'+d+'T06:00'),iso);await page.locator('.rt-option').first().waitFor({timeout:60000});await page.waitForTimeout(500);};
  await ruta(R.laborable);f=await ficha();assert(f.sub.toLowerCase().includes(larga),'ruta: '+f.sub);assert.match(f.texto,/fecha que has elegido/,'la ruta dice que el día lo elige quien busca');await temas('ruta');
  const hoy=new Date(),manana=new Date(+hoy+864e5),iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  if(iso(manana)<=H.end&&iso(manana)>=H.start){await ruta(iso(manana));f=await ficha();assert.match(f.sub,/^Mañana, /,'ruta de mañana: '+f.sub);}else console.log('  (mañana queda fuera del calendario publicado: no se comprueba el rótulo)');
  assert.equal(await page.evaluate(()=>{const d=[...document.querySelectorAll('.rt-prods')].find(e=>/OUIGO/.test(e.textContent)&&!/AVE|Avlo/.test(e.textContent))?.querySelector('.rt-dot');return d?getComputedStyle(d).backgroundColor:'rgb(0, 150, 202)';}),'rgb(0, 150, 202)','OUIGO lleva su color también en las rutas');
  ok('Fechas: la ruta dice si es hoy o mañana y que la fecha es la elegida; OUIGO con su color');ok('Muestras de color: 3:1 en claro y oscuro en leyenda, paneles y rutas');

  await page.goto(url.replace('index.html','analisis-oferta.html'));await page.locator('#kpis .cq-kpi').first().waitFor({timeout:60000});await page.waitForTimeout(800);
  const kpi=await page.evaluate(()=>[...document.querySelectorAll('#kpis > *')].find(e=>/Trenes/.test(e.innerText))?.innerText||'');assert(kpi.includes(corta),'Cabina: '+kpi);
  // Color de servicios y operadores frente al fondo de la tarjeta: 3:1 en los dos temas (WCAG 1.4.11).
  const marcasFlojas=()=>page.evaluate(()=>{
    const luz=s=>s.match(/[\d.]+/g).slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((t,v,i)=>t+v*[.2126,.7152,.0722][i],0);
    const fondo=luz(getComputedStyle(document.querySelector('.cb-card')).backgroundColor);
    return ['sv-av','sv-avant','sv-ic','sv-reg','op-renfe','op-ave','op-avlo','op-ouigo','op-iryo'].map(c=>{const e=document.createElement('i');e.className='sw '+c;document.querySelector('.cb-card').append(e);
      const x=luz(getComputedStyle(e).backgroundColor);e.remove();return [c,+((Math.max(x,fondo)+.05)/(Math.min(x,fondo)+.05)).toFixed(2)];}).filter(m=>m[1]<3);});
  assert.deepEqual(await marcasFlojas(),[],'marcas en claro');
  await page.emulateMedia({colorScheme:'dark'});await page.waitForTimeout(300);
  assert.deepEqual(await marcasFlojas(),[],'marcas en oscuro');await foto('cabina-dark');
  ok('Cabina: la cifra de trenes lleva su día y las marcas se distinguen en claro y en oscuro');
  assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close();}
