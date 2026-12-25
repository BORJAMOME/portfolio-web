/* Pruebas de los cálculos de Análisis de la oferta. Uso: node --test tools/analisis/test-modelo.mjs */
import fs from 'node:fs';import test from 'node:test';import assert from 'node:assert/strict';
await import('../../visor-ferroviario/cabina-analisis-modelo.js');
const M=globalThis.AN_MODELO,lee=f=>JSON.parse(fs.readFileSync(new URL('../../visor-ferroviario/capas/'+f,import.meta.url)));
const T=lee('analisis-trenes.json'),D=lee('analisis.json').demanda,trenes=M.abrir(T),L=n=>T.lugares.findIndex(l=>l[0].startsWith(n)),cerca=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,`${a} ≠ ${b}`);

test('los horarios de cada tren avanzan y tienen una hora por estación',()=>{
  for(const t of trenes){assert.equal(t.lle.length,t.est.length);for(let i=1;i<t.est.length;i++)assert.ok(t.lle[i]>=t.sal[i-1]&&t.sal[i]>=t.lle[i],t.marca+' '+t.num);}
});
test('el tren sin tocar dura lo mismo que hoy, y quitar paradas no lo alarga',()=>{
  const A=M.aprende(trenes),V=M.directos(T,trenes,L('Madrid'),L('Barcelona'));assert.ok(V.length>20);
  for(const v of V){const p=M.plan(T,trenes,A,v),hoy=p.paradas.filter(x=>x.hoy);assert.equal(hoy.length,v.paradas);
    const r=M.recorrido(p.limpio,hoy);if(p.limpio>1)cerca(r.total,v.min,.01);assert.ok(M.recorrido(p.limpio,[]).total<=r.total);}
});
test('añadir una parada predice trenes reales con un error mediano menor de 3 minutos en alta velocidad',()=>{
  const A=M.aprende(trenes),e=[];
  for(const [a,b] of [['Madrid','Barcelona'],['Madrid','Sevilla'],['Madrid','València'],['Madrid','Málaga']]){
    const g={};for(const x of M.directos(T,trenes,L(a),L(b),{fams:['Alta velocidad']}))if(!x.t.sinLlegada)(g[x.t.marca+x.t.est[x.i]+'>'+x.t.est[x.j]]??=[]).push(x);
    for(const v of Object.values(g)){const base=v.reduce((m,x)=>x.paradas<m.paradas?x:m),p=M.plan(T,trenes,A,base);
      for(const y of v){if(y.paradas===base.paradas)continue;const S=new Set(y.t.est.slice(y.i+1,y.j)),act=p.paradas.filter(q=>S.has(q.s));if(act.length===S.size)e.push(Math.abs(M.recorrido(p.limpio,act).total-y.min));}}}
  assert.ok(e.length>=10,'pocas parejas: '+e.length);assert.ok(M.med(e)<3,'error mediano '+M.med(e));
});
test('punta, llano y valle se deciden frente a la media de la ventana',()=>{
  const n=new Array(24).fill(0);n[7]=6;n[8]=3;n[9]=0;n[10]=3;const f=M.franjas(n);
  assert.deepEqual([f.horas,f.total,f.media,f.coef],[4,12,3,2]);assert.deepEqual(f.tipo.slice(6,12),[null,'punta','llano','valle','llano',null]);
});
test('la demanda reparte a todos y mover trenes conserva el total sin empeorar',()=>{
  const n=M.porHora(M.directos(T,trenes,L('Madrid'),L('Barcelona'))),f=M.franjas(n),d=M.demandaHoras(f,1000,.4);cerca(d.reduce((a,b)=>a+b),1000,1e-6);
  const dem=M.demandaHoras(f,f.total*400*.8,.4),a=M.reparto(n,400,dem),m=M.mueve(n,400,dem,5),b=M.reparto(m.n,400,dem);
  assert.equal(m.n.reduce((x,y)=>x+y),f.total);assert.ok(b.fuera<=a.fuera);cerca(a.horas.reduce((s,h)=>s+h.sube,0)+a.fuera,f.total*320,1e-6);
});
test('sin cambios, el corredor se queda como hoy; más precio o más tiempo restan viajeros',()=>{
  for(const c of D.corredores){const hoy={precio:c.precio,minutos:c.minutos,frecuencias:c.frecuencias},e=M.escenario(c,D.modelo,hoy);cerca(e.viajeros,c.viajeros,1e-3);cerca(e.cuota,c.cuota);cerca(e.ocupacion,c.ocupacion);
    for(const x of [{precio:c.precio+10},{minutos:c.minutos+20},{frecuencias:c.frecuencias/2}])assert.ok(M.escenario(c,D.modelo,{...hoy,...x}).viajeros<c.viajeros);}
});
test('ida y vuelta: el que llega antes y el último de vuelta',()=>{
  const v=(sale,llega)=>({sale,llega}),j=M.jornada([v(300,400),v(370,500),v(380,470)],[v(1000,1100),v(1300,1400),v(1400,1500)]);assert.deepEqual([j.ida.sale,j.vuelta.sale,j.util],[380,1300,830]);
  assert.equal(M.jornada([],[v(1,2)]),null);
});
test('el índice estacional promedia 100 y solo usa años completos',()=>{
  const m=[];for(let k=1;k<=12;k++)m.push([`2024-${String(k).padStart(2,'0')}`,k]);m.push(['2025-01',9]);const e=M.estacional(m,[2024,2025]);
  assert.deepEqual(e.anios,[2024]);cerca(e.idx.reduce((a,b)=>a+b)/12,100);cerca(e.idx[11],100*12/6.5);
});
