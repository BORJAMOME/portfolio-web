/* Mapa nocturno: contraste de las vías y los trenes con el suelo de los seis diseños, y qué lleva contorno.
     node --test tools/visor/test-noche.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),V='../../visor-ferroviario/';
const D=require(V+'territory-design.js'),N=require(V+'noche.js');
// capas-config.js es un script de navegador: se ejecuta con lo mínimo que lee al cargar.
const ctx=vm.createContext({console,Intl,matchMedia:()=>({matches:false,addEventListener(){}}),innerWidth:1440,innerHeight:900,document:{documentElement:{dataset:{}}}});ctx.window=ctx;
for(const f of ['taxonomia.js','capas-config.js'])vm.runInContext(fs.readFileSync(new URL(V+f,import.meta.url),'utf8'),ctx);
const C=ctx.AtlasConfig,nights=D.ids.map(id=>D.night(D.styles[id]));
const suelos=nights.flatMap(n=>D.surfaces.map(k=>n[k])),calles=nights.flatMap(n=>[n.road,n.major]);

test('Los seis diseños de noche son oscuros, distintos entre sí y no tocan los de día',()=>{
  const antes=JSON.stringify(D.styles);assert.equal(new Set(nights.map(n=>n.paper+n.major+n.built+n.strength)).size,6);   // Editorial y Relieve claro se distinguen por la fuerza del relieve
  for(const s of suelos)assert(N.contrast(s,'#ffffff')>14,s+' es oscuro');
  for(const n of nights)for(const k of ['text','muted'])for(const s of suelos)assert(N.contrast(n[k],s)>=4.5,k+' sobre '+s);
  assert.equal(JSON.stringify(D.styles),antes);
});
test('El suelo de referencia es el más claro: quien llega a 3:1 con él llega con todos',()=>{
  for(const s of suelos)assert(N.luminance(s)<=N.luminance(N.GROUND));
  for(const s of calles)assert(N.luminance(s)<=N.luminance(N.ROAD));
});
test('Cada color de vía llega a 3:1 con cualquier suelo o lleva contorno claro; el oscuro lo separa de las carreteras',()=>{
  let n=0;
  for(const p of Object.values(C.viasColor))for(const i of p.items){n++;
    if(N.fails(i.color))for(const s of [...suelos,...calles])assert(N.contrast(N.CONTOUR,s)>=3,i.name+': contorno sobre '+s);
    else for(const s of [...suelos,N.PAPER])assert(N.contrast(i.color,s)>=3,i.name+' sobre '+s);}
  assert(n>20,'se han mirado todas las paletas: '+n);
});
test('El contorno de los trenes es más discreto que el de las vías y llega a 3:1 también sobre carreteras',()=>{
  for(const s of [...suelos,...calles])assert(N.contrast(N.TRAIN,s)>=3,s);
  assert(N.luminance(N.TRAIN)<N.luminance(N.CONTOUR)&&N.luminance(N.CONTOUR)<N.luminance(N.INK));
});
test('Los trazos discontinuos se aclaran solo lo necesario',()=>{
  for(const i of C.viasColor.estado.items){const c=N.lift(i.color);assert(N.contrast(c,N.ROAD)>=3,i.name);if(N.contrast(i.color,N.ROAD)>=3)assert.equal(c,i.color);}
  assert.equal(N.dashed('#001228'),'#001228','de día no cambia nada');
});
