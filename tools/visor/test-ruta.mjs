import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx=vm.createContext({console,atob,Intl,AtlasConfig:{brands:[],services:[]}});
vm.runInContext(fs.readFileSync(new URL('../../visor-ferroviario/ruta.js',import.meta.url),'utf8'),ctx);
const core=ctx.AtlasRouteCore,source='renfe-national:',sid=s=>source+s;
function fixture(defs,transfers=[],extra={}){
  const stations={},variants=[],patterns=[],trips={};
  for(const [id,stops,times,flags={}] of defs){
    stops.forEach((s,i)=>{stations[sid(s)]??={name:s,official_id:s,coordinates:[Object.keys(stations).length*2,40]};});
    const calls=stops.map(s=>({s:sid(s),...flags[s]}));
    variants.push({id,source:'renfe-national',published_brand:id,categories:['highspeed'],operator:'Prueba',
      validity:{from:'2026-11-01',to:'2027-01-31'},calls,edges:[],destination:stops.at(-1)});
    const p=patterns.length,prof=[];for(let i=1;i<times.length;i++){prof.push(times[i]-times[0]);if(i<times.length-1)prof.push(times[i]-times[0]);}
    patterns.push(prof);trips[id]=[[times[0],p,0,id,source+id,source+'route-'+id]];
  }
  const services={stations,variants},graph=core.build(services,[]),h={meta:{start:'2026-11-28',end:'2026-11-30',sources:{}},
    days:[Buffer.from([7]).toString('base64')],patterns,trips,transfers,...extra};
  return {services,graph,h,run:(from='O',to='D',time=480)=>core.planTimed(graph,core.timetable(h),
    {key:'c:'+from,coords:stations[sid(from)].coordinates},{key:'c:'+to,coords:stations[sid(to)].coordinates},'2026-11-28',time)};
}

test('un directo gana a dos cambios que solo ahorran cinco minutos',()=>{
  const f=fixture([['directo',['O','D'],[480,600]],['A',['O','X'],[480,510]],['B',['X','Y'],[520,550]],['C',['Y','D'],[560,595]]]);
  const options=f.run().options;
  assert.equal(options[0].rides[0].number,'directo');assert.equal(options[0].minutes,120);
  assert(options.some(o=>o.arr===595&&o.transfers===2));
});
test('un ahorro considerable puede justificar el transbordo',()=>{
  const r=fixture([['directo',['O','D'],[480,660]],['A',['O','X'],[480,510]],['B',['X','D'],[520,550]]]).run();
  assert.equal(r.options[0].arr,550);assert.equal(r.options[0].transfers,1);
});
test('se conserva una llegada intermedia algo posterior con menos trenes',()=>{
  const r=fixture([['A',['O','X'],[480,510]],['B',['X','Y'],[520,540]],
    ['directo',['O','Y'],[480,545]],['C',['Y','D'],[555,600]]]).run();
  assert.equal(r.options[0].rides[0].number,'directo');assert.equal(r.options[0].transfers,1);
});
test('el mínimo oficial de veinte minutos descarta una conexión de quince',()=>{
  const rule={from:sid('X'),to:sid('X'),type:2,minutes:20,source:'renfe-national'};
  const r=fixture([['A',['O','X'],[480,540]],['pronto',['X','D'],[555,590]],['valido',['X','D'],[565,600]]],[rule]).run();
  assert.equal(r.options[0].rides[1].number,'valido');
  assert.equal(r.options[0].rides[1].connection.estimated,false);
  assert.equal(r.options[0].rides[1].connection.minutes,20);
});
test('una conexión prohibida no reaparece por el margen estimado',()=>{
  const f=fixture([['A',['O','X'],[480,540]],['B',['X','D'],[560,600]]],[{from:sid('X'),to:sid('X'),type:3}]);
  assert.equal(f.run().error,'none');
});
test('sin dato oficial el margen queda identificado como estimado',()=>{
  const r=fixture([['A',['O','X'],[480,540]],['B',['X','D'],[550,600]]]).run();
  assert.equal(r.options[0].rides[1].connection.estimated,true);
  assert.equal(r.options[0].rides[1].connection.minutes,10);
});
test('la restricción por tren no elimina una llegada alternativa permitida',()=>{
  const f=fixture([['A',['O','X'],[480,540]],['B',['O','X'],[481,545]],['C',['X','D'],[560,600]]],
    [{from:sid('X'),to:sid('X'),fromTrip:sid('A'),toTrip:sid('C'),type:3}]);
  assert.equal(f.run().options[0].rides[0].number,'B');
});
test('una regla específica prevalece sobre la regla general de la estación',()=>{
  const rules=[{from:sid('X'),to:sid('X'),type:3},
    {from:sid('X'),to:sid('X'),fromTrip:sid('A'),toTrip:sid('B'),type:2,minutes:5}];
  assert(fixture([['A',['O','X'],[480,540]],['B',['X','D'],[545,600]]],rules).run().options);
});
test('se respetan las reglas publicadas en la estación principal de un andén',()=>{
  const f=fixture([['A',['O','X'],[480,540]],['B',['X','D'],[560,600]]],
    [{from:sid('parent'),to:sid('parent'),type:2,minutes:30}],{parents:{[sid('X')]:sid('parent')}});
  assert.equal(f.run().error,'none');
});
test('no se sube en un punto solo de bajada ni se baja en uno solo de subida',()=>{
  assert.equal(fixture([['A',['O','D'],[480,600],{O:{p:1}}]]).run().error,'none');
  assert.equal(fixture([['A',['O','D'],[480,600],{D:{d:1}}]]).run().error,'none');
});
test('seguir en el mismo tren no exige margen ni suma transbordo',()=>{
  const r=fixture([['A',['O','X','D'],[480,540,600],{X:{p:1,d:1}}]]).run();
  assert.equal(r.options[0].transfers,0);assert.equal(r.options[0].minutes,120);
});
test('las conexiones nocturnas usan el calendario del siguiente día de servicio',()=>{
  const f=fixture([['A',['O','X'],[1410,1445]],['B',['X','D'],[20,60]]]);
  f.h.days=[Buffer.from([1]).toString('base64'),Buffer.from([2]).toString('base64')];
  f.h.trips.B[0][2]=1;
  const r=f.run('O','D',1400).options[0];
  assert.equal(r.arr,1500);assert.equal(r.transfers,1);assert.equal(r.minutes,90);
});
test('cambiar de estación requiere tiempo para el desplazamiento',()=>{
  const f=fixture([['A',['O','X'],[480,540]],['pronto',['Y','D'],[541,590]],['valido',['Y','D'],[555,600]]]);
  f.services.stations[sid('Y')].coordinates=[...f.services.stations[sid('X')].coordinates];
  f.services.stations[sid('Y')].coordinates[0]+=.003;
  f.graph=core.build(f.services,[]);
  const r=core.planTimed(f.graph,core.timetable(f.h),{key:'c:O'},{key:'c:D'},'2026-11-28',480).options[0];
  assert.equal(r.rides[1].number,'valido');assert(r.legs.some(l=>l.type==='walk'));
});
test('desde el origen se cambia de estación sin dar un rodeo en tren para volver a él',()=>{
  // Caso Chamartín → Barcelona: el directo sale de otra estación próxima (Y), no del origen.
  const f=fixture([['ida',['O','X'],[482,500]],['vuelta',['X','O'],[515,540]],['pronto',['Y','D'],[530,600]],['tarde',['Y','D'],[590,660]]]);
  f.services.stations[sid('Y')].coordinates=[...f.services.stations[sid('O')].coordinates];
  f.services.stations[sid('Y')].coordinates[0]+=.003;
  f.graph=core.build(f.services,[]);
  const r=core.planTimed(f.graph,core.timetable(f.h),{key:'c:O'},{key:'c:D'},'2026-11-28',480).options[0];
  assert.equal(r.rides.length,1);assert.equal(r.rides[0].number,'pronto');
  assert.equal(r.legs[0].type,'walk');
  // El enlace se ajusta a la salida del tren: la duración no cuenta la espera previa y nunca se sale antes de lo pedido.
  assert.equal(r.legs[0].arr,527);assert(r.dep>=480);assert.equal(r.minutes,600-r.legs[0].dep);
});
test('con un enlace inicial nunca se propone salir antes de la hora pedida',()=>{
  let n=0;const f=fixture([['O-X',['O','X'],[900,960]],['justo',['Y','D'],[486,560]],['valido',['Y','D'],[498,570]]]);
  f.services.stations[sid('Y')].coordinates=[...f.services.stations[sid('O')].coordinates];
  f.services.stations[sid('Y')].coordinates[0]+=.003;
  f.graph=core.build(f.services,[]);
  for(let t0=470;t0<=490;t0++)for(const o of core.planTimed(f.graph,core.timetable(f.h),{key:'c:O'},{key:'c:D'},'2026-11-28',t0).options||[]){
    n++;assert(o.dep>=t0,t0+' → '+o.dep);assert(Number.isInteger(o.dep),'hora con decimales: '+o.dep);}
  assert(n);
});
test('un horario de otra secuencia de paradas no se utiliza con la variante actual',()=>{
  const f=fixture([['A',['O','D'],[480,600]]]);f.h.calls={A:[[sid('O'),0,0],[sid('X'),0,0]]};
  assert.equal(f.run().error,'none');
});
test('la recomendación coincide con una enumeración independiente de 40 redes pequeñas',()=>{
  let seed=4701;const rnd=n=>{seed=(1664525*seed+1013904223)>>>0;return seed%n;};
  const names=['O','A','B','C','D'];
  for(let sample=0;sample<40;sample++){
    const defs=[['directo',['O','D'],[900,1000]]];
    for(let i=0;i<18;i++){const a=rnd(4),b=a+1+rnd(4-a),dep=480+rnd(240);defs.push(['t'+i,[names[a],names[b]],[dep,dep+10+rnd(90)]]);}
    let best=Infinity;
    const enumerate=(stop,arr,n)=>{
      if(stop==='D'){best=Math.min(best,arr-480+15*(n-1));return;}
      for(const [,stops,times] of defs)if(stops[0]===stop&&times[0]>=arr+(n?10:0))enumerate(stops[1],times[1],n+1);
    };
    enumerate('O',480,0);
    const f=fixture(defs);f.h.days=[Buffer.from([1]).toString('base64')];f.h.meta.end='2026-11-28';
    assert.equal(f.run().options[0].recommendationScore,best,'red '+sample);
  }
});
