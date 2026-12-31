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
test('mover trenes conserva el total, no vacía ninguna hora y no empeora la más llena',()=>{
  const via=[0,40,90,60,50,30],n=[0,2,3,4,4,2],peor=m=>Math.max(...m.map((x,h)=>x?via[h]/x:0)),m=M.mueve(via,n,3);
  assert.equal(m.n.reduce((a,b)=>a+b),15);assert.ok(m.hechos>0&&peor(m.n)<peor(n));n.forEach((x,h)=>assert.equal(x>0,m.n[h]>0));
  assert.deepEqual(M.mueve([10,10],[1,1],2),{n:[1,1],hechos:0});
});
test('la carga por tren es 1 cuando los trenes siguen a los viajeros, y nula sin trenes',()=>{
  assert.deepEqual(M.carga([10,20,0],[1,2,0]),[1,1,null]);
});
test('el coste de cada parada es la frenada más el andén, y ninguna sale negativa',()=>{
  const c=M.comparaciones(trenes);assert.equal(c.length,4);for(const f of c)for(const e of f.est){cerca(e.total,e.frenar+e.anden);assert.ok(e.frenar>=0&&e.anden>=0);}
});
test('una parada hace perder más viajeros cuanto menor es la cuota del tren',()=>{
  const m=D.modelo,x=M.compensa({min:5,abordo:300,cuota:60,mod:m});cerca(x.van,300*m.lambda*m.valor_tiempo/60*5*.4);cerca(x.faltan,2*x.van);assert.ok(M.compensa({min:5,abordo:300,cuota:30,mod:m}).van>x.van);
});
test('el adelantamiento cae donde los dos trenes llevan los mismos km',()=>{
  const p=[['a',0,0,0],['b',100,30,50],['c',200,80,80]],a=M.adelantamientos(p,130);assert.deepEqual(a.map(x=>x.quien),['tuyo','real']);for(const x of a)cerca(M.posicion(p,x.t).km,x.km,1e-6);cerca(a[0].km,100);assert.equal(a[0].parada,1);
  assert.equal(M.adelantamientos(p,120).length,0,'igualar sin pasar no es adelantar');
});
test('tu tren, si para, hace las mismas paradas y los mismos minutos que el de hoy',()=>{
  const p=[['a',0,600,600],['b',100,630,650],['c',200,680,680]],q=M.tuTren(p,120,true),d=M.tuTren(p,120,false);
  assert.deepEqual(q,[['a',0,0,0],['b',100,50,70],['c',200,120,120]]);assert.deepEqual(d,[['a',0,0,0],['c',200,100,100]]);
  assert.equal(M.posicion(q,60).parada,1);cerca(M.llegaA(p,50),15);cerca(M.llegaA(p,150),65);cerca(M.llegaA(q,100),50);cerca(M.llegaA(d,100),50);
  assert.deepEqual(M.adelantamientos(p,d),M.adelantamientos(p,120).map(x=>x),'el que no para, igual que con su velocidad');
  assert.equal(M.adelantamientos(p,q).length,0,'más lento y con las mismas paradas, nunca adelanta');
  // Con todas las rutas reales: donde se cruzan, los dos llevan los mismos km.
  for(const r of lee('analisis-recorridos.json').rutas){if(!r?.p)continue;for(const v of [90,160]){const t=M.tuTren(r.p,v,true);for(const x of M.adelantamientos(r.p,t))cerca(M.posicion(r.p,x.t).km,M.posicion(t,x.t).km,1e-4);}}
});
test('los viajeros de cada mes suman los de su trimestre, y la ocupación coincide con la de la CNMC',()=>{
  const C=lee('cnmc.json').trimestral;
  for(const k of Object.keys(C).filter(x=>x.startsWith('Madrid'))){const m=M.porMeses(C[k],D.meses.av.meses,500,2025);assert.equal(m.length,12);
    for(let q=0;q<4;q++){const x=C[k].find(t=>t[0]==='2025T'+(q+1)),ms=m.slice(q*3,q*3+3);cerca(ms.reduce((a,y)=>a+y.v*2*y.dias,0)*500,x[2]*1e6,1);
      cerca(100*ms.reduce((a,y)=>a+y.v*y.dias,0)/ms.reduce((a,y)=>a+y.reales*y.plazas*y.dias,0),100*x[2]/x[3],1e-6);}}
});
test('el avión y el autobús solo salen donde se pueden calcular',()=>{
  const r={fam:'Alta velocidad',n:'Madrid',min:150,km:600};assert.deepEqual(M.medios(r,500,[600,360],true).map(x=>x.k),['tren','coche','bus','avion']);assert.deepEqual(M.medios(r,500,null,false).map(x=>x.k),['tren']);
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
