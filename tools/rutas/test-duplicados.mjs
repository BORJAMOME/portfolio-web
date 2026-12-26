/* Trenes publicados en los dos GTFS de Renfe (nacional y Cercanías) o dos veces en el nacional: se cuentan una sola vez
   (withoutDuplicates y sinRepetidos). */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sinRepetidos,withoutDuplicates} from '../build-rutas.mjs';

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

const viaje=(trip,number,days,x={})=>({...train('renfe','renfe:'+trip,number,['A','B','C'],[600,610,620],days),marca:'Intercity',lleg:[600,609,620],board:[true,true,false],alight:[false,true,true],...x});
test('dos viajes nacionales iguales el mismo día son un tren, con los permisos de los dos',()=>{
  const r=sinRepetidos([viaje('a','190',['L','M'],{board:[true,false,false]}),viaje('b','190',['L','M'])]);
  assert.equal(r.trains.length,1);assert.deepEqual(r.trains[0].board,[true,true,false]);
  assert.equal(r.trains[0].gemelos[0].trip,'renfe:b');assert.deepEqual(r.dropped.map(d=>[...d]),[['L','M']]);
});
test('la copia conserva los días que no comparte, y los calendarios partidos no cambian',()=>{
  const r=sinRepetidos([viaje('a','190',['L','M']),viaje('b','190',['M','X']),viaje('c','190',['J'])]);
  assert.deepEqual(r.trains.map(t=>[...t.days]),[['L','M'],['X'],['J']]);
});
test('otra hora, otro número, otra marca u otro recorrido no son el mismo tren',()=>{
  const r=sinRepetidos([viaje('a','190',['L']),viaje('b','190',['L'],{times:[600,611,620]}),viaje('c','191',['L']),viaje('d','190',['L'],{marca:'AVE'}),viaje('e','190',['L'],{stops:['A','B','D']}),viaje('f',null,['L']),viaje('g',null,['L'])]);
  assert.equal(r.trains.length,7);assert.equal(r.dropped.length,0);
});
