/* Trenes publicados en los dos GTFS de Renfe (nacional y Cercanías) o en varios viajes en el nacional: se cuentan una sola
   vez (withoutDuplicates y trenesUnicos). */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {withoutDuplicates} from '../build-rutas.mjs';
import {trenesUnicos} from './trenes-unicos.mjs';

const train=(src,trip,number,stops,times,days)=>({src,trip,number,stops,times,dep:times[0],arr:times.at(-1),days:new Set(days)});
const nat=[train('renfe','renfe:1','15045',['A','B','C','D'],[600,610,620,630],['L','M'])];

test('mismo número y una parada a la misma hora: el de Cercanías se descarta',()=>{
  const r=withoutDuplicates(nat,[train('cercanias','cercanias:5142X15045R15',null,['B','C'],[610,620],['L','M'])]);
  assert.equal(r.trains.length,0);assert.deepEqual([...r.dropped[0]],['L','M']);
});
test('otro número pero las mismas paradas a la misma hora (al menos 3 y la mitad del recorrido): mismo tren',()=>{
  const r=withoutDuplicates(nat,[train('cercanias','cercanias:4042X30716C6',null,['A','B','C'],[600,610,620],['L'])]);
  assert.equal(r.trains.length,0);
});
test('solo se quitan los días en que circula el nacional',()=>{
  const r=withoutDuplicates(nat,[train('cercanias','cercanias:5142X15045R15',null,['B','C'],[610,620],['L','M','X'])]);
  assert.equal(r.trains.length,1);assert.deepEqual([...r.trains[0].days],['X']);assert.deepEqual([...r.dropped[0]],['L','M']);
});
test('un Cercanías distinto que coincide en una sola parada y hora se conserva',()=>{
  const r=withoutDuplicates(nat,[train('cercanias','cercanias:1042X25000C1',null,['A','Z','Y','W'],[600,605,611,617],['L'])]);
  assert.equal(r.trains.length,1);assert.equal(r.dropped.length,0);
});
test('el mismo número en otro recorrido y a otras horas no es el mismo tren',()=>{
  const r=withoutDuplicates(nat,[train('cercanias','cercanias:1042X15045C2',null,['P','Q'],[900,910],['L'])]);
  assert.equal(r.trains.length,1);
});

// Estaciones en línea recta, a 0,1° una de otra (A, B, C…); R es una rama: queda lejos de la línea.
const coord=k=>k==='R'?[-3.75,41]:[-4+.1*(k.charCodeAt(0)-65),40],unicos=t=>trenesUnicos(t,coord);
const viaje=(trip,number,days,x={})=>({marca:'Intercity',board:[true,true,false],alight:[false,true,true],lleg:x.times||[600,609,620],...train('renfe','renfe:'+trip,number,x.stops||['A','B','C'],x.times||[600,610,620],days),...x});
const largo=(x={})=>viaje('largo','622',['L'],{stops:['A','B','D','E','F'],times:[600,610,630,640,650],lleg:[600,608,628,638,650],board:[true,true,true,true,false],alight:[false,false,true,true,true],...x});
test('dos viajes iguales el mismo día son un tren, con los permisos de los dos',()=>{
  const r=unicos([viaje('a','190',['L','M'],{board:[true,false,false]}),viaje('b','190',['L','M'])]);
  assert.equal(r.trains.length,1);assert.deepEqual(r.trains[0].board,[true,true,false]);
  assert.equal(r.trains[0].gemelos[0].trip,'renfe:b');assert.deepEqual(r.dropped.map(d=>[...d]),[['L','M']]);
});
test('la copia conserva los días que no comparte, y los calendarios partidos no cambian',()=>{
  const r=unicos([viaje('a','190',['L','M']),viaje('b','190',['M','X']),viaje('c','190',['J'])]);
  assert.deepEqual(r.trains.map(t=>[...t.days].sort()),[['L','M'],['X'],['J']]);
});
test('un trozo se une al recorrido más largo aunque solo conste la llegada donde acaba',()=>{
  const r=unicos([viaje('trozo','622',['L','M'],{stops:['A','B','D'],times:[600,610,628],lleg:[600,608,628]}),largo()]);
  const L=r.trains.filter(t=>t.days.has('L')),M=r.trains.filter(t=>t.days.has('M'));
  assert.deepEqual(L.map(t=>t.trip),['renfe:largo']);assert.deepEqual(L[0].stops,['A','B','D','E','F']);assert.deepEqual(L[0].times,[600,610,630,640,650]);
  assert.deepEqual([...r.relaciones],['Intercity|A|D']);
  assert.deepEqual(M.map(t=>t.trip),['renfe:trozo'],'el día que no circula el largo, el trozo cuenta');
});
test('una parada que solo hace el trozo se añade en su sitio, con su hora y sus permisos',()=>{
  const r=unicos([largo(),viaje('c','622',['L'],{stops:['A','C','E'],times:[600,620,638],lleg:[600,619,638]})]);
  assert.equal(r.trains.length,1);assert.deepEqual(r.trains[0].stops,['A','B','C','D','E','F']);assert.deepEqual(r.trains[0].lleg,[600,608,619,628,638,650]);
  for(const k of ['times','board','alight'])assert.equal(r.trains[0][k].length,6);
  assert.equal(r.trains[0].board[2],true);
});
test('no se unen: otra rama, horas incompatibles, extremos más allá del largo ni una sola parada común',()=>{
  for(const x of [{stops:['R','D','F'],times:[620,630,650]},{stops:['A','B','D'],times:[600,610,640]},{stops:['D','E','G'],times:[630,640,655]},{stops:['F','G'],times:[650,660]}]){
    const r=unicos([largo(),viaje('x','622',['L'],{board:undefined,alight:undefined,...x})]);
    assert.equal(r.trains.length,2,x.stops.join());assert.equal(r.dropped.length,0);
  }
});
test('otro número, otra marca o sin número no son el mismo tren',()=>{
  const r=unicos([viaje('a','190',['L']),viaje('c','191',['L']),viaje('d','190',['L'],{marca:'AVE'}),viaje('f',null,['L']),viaje('g',null,['L'])]);
  assert.equal(r.trains.length,5);assert.equal(r.dropped.length,0);
});
test('el orden de la fuente no cambia el resultado y los viajes de entrada no se modifican',()=>{
  const v=()=>[largo(),viaje('c','622',['L'],{stops:['A','C','E'],times:[600,620,638]}),viaje('t','622',['L'],{stops:['D','F'],times:[630,650],lleg:[630,650],board:[true,false],alight:[false,true]})];
  const a=v(),x=unicos(a),y=unicos(v().reverse());
  assert.deepEqual(x.trains.map(t=>[t.trip,t.stops,t.times]),y.trains.map(t=>[t.trip,t.stops,t.times]));assert.deepEqual(a,v());
});
