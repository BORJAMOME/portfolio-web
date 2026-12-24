import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx=vm.createContext({console,atob,Intl,AtlasConfig:{brands:[],services:[]}});
ctx.window=ctx;   // oferta.js cuelga de window
for(const f of ['oferta.js','ruta.js'])vm.runInContext(fs.readFileSync(new URL('../../visor-ferroviario/'+f,import.meta.url),'utf8'),ctx);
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

/* ── horas, distancias, fechas sin horario y tramos por carretera (auditoría de diciembre de 2026) ── */
test('las horas con decimales se redondean y nunca pasan de 59 minutos',()=>{
  assert.equal(core.hm(483.4),'08:03');
  assert.equal(core.hm(599.6),'10:00');                    // no «09:60» ni «09:59.6»
  assert.equal(core.hm(1439.7),'00:00 (+1)');
  assert.equal(core.hm(1500),'01:00 (+1)');
  assert.equal(core.hmInput(1439.7),'00:00');
  for(let m=0;m<1600;m+=.37)assert.match(core.hm(m),/^([01]\d|2[0-3]):[0-5]\d( \(\+1\))?$/);
});
const eje=(a,b,len)=>({geometry:{coordinates:[a,b]},properties:{length_m:len,nominalgauge:1668}});
function traza(sep){   // dos ejes con un hueco de `sep` grados entre ellos
  const rail=[eje([0,40],[.1,40],8528),eje([.1+sep,40],[.2+sep,40],8528)];
  const services={stations:{a:{name:'A',coordinates:[0,40]},b:{name:'B',coordinates:[.2+sep,40]}}};
  return core.legTrace({services,rail},{calls:[{s:'a'},{s:'b'}],edges:[0,1]},0,1);
}
test('un hueco unido en recta deja de ser una medida exacta y se cuantifica',()=>{
  const r=traza(.01);                                       // ≈ 853 m
  assert.equal(r.exact,false);assert(r.gapKm>.8&&r.gapKm<.9,String(r.gapKm));assert.equal(r.detourKm,0);
  assert.equal(core.gaps({rides:[r]}).gapKm,r.gapKm);
});
test('los ejes que se tocan, o casi, siguen siendo una medida exacta',()=>{
  assert.equal(traza(0).exact,true);assert.equal(traza(0).gapKm,0);
  const r=traza(.0003);assert.equal(r.exact,true);assert.equal(core.gaps({rides:[r]}).gapKm,0);   // ≈ 26 m
});
test('un tramo sin trazado declara los kilómetros estimados con rodeo',()=>{
  const services={stations:{a:{name:'A',coordinates:[0,40]},b:{name:'B',coordinates:[.5,40]}}};
  const r=core.legTrace({services,rail:[]},{calls:[{s:'a'},{s:'b'}],edges:[]},0,1);
  assert.equal(r.exact,false);assert.equal(r.detourKm,r.km);assert.equal(r.gapKm,0);
});
test('avisa cuando la fecha supera el horario publicado aunque queden viajes sueltos',()=>{
  // Veinte trenes los tres primeros días y uno solo el cuarto: el horario útil acaba el tercero.
  const f=fixture([['A',['O','D'],[480,600]]],[],{meta:{start:'2026-11-28',end:'2026-12-01',sources:{}},days:[Buffer.from([7]).toString('base64'),Buffer.from([8]).toString('base64')]});
  f.h.trips.A=[...Array.from({length:20},(_,i)=>[480+i,0,0,'t'+i,'t'+i,'r']),[480,0,1,'suelto','suelto','r']];
  const tt=core.timetable(f.h),e=k=>({key:'c:'+k,coords:f.services.stations[sid(k)].coordinates});
  const run=iso=>[...core.unpublished(f.graph,tt,e('O'),e('D'),iso)].map(x=>x.source+' '+x.until);
  assert.deepEqual(run('2026-11-30'),[]);
  assert.deepEqual(run('2026-12-01'),['national 2026-11-30']);
  assert.equal(core.planTimed(f.graph,tt,e('O'),e('D'),'2026-12-01',480).options.length,1);   // el tren suelto se sigue enseñando
});
const CORTE={id:'x',nombre:'A – B',desde:'2025-02-17',hasta:'2027-01-31',extremos:['1','9'],estaciones:'^5\\d$'};
const viaje=(codigos,i,j)=>({type:'ride',i,j,variant:{calls:codigos.map(c=>({s:'renfe-national:'+c}))}});
test('un tren va por carretera si para dentro del corte entre la subida y la bajada, y solo en sus fechas',()=>{
  const cut=(l,iso='2026-12-24')=>core.roadCuts(l,[CORTE],iso).length;
  assert.equal(cut(viaje(['1','51','9'],0,2)),1);
  assert.equal(cut(viaje(['51','3'],0,1)),1);               // directo con una sola parada en el corte (Soria–Madrid)
  assert.equal(cut(viaje(['1','9'],0,1)),0);                // los extremos no bastan
  assert.equal(cut(viaje(['2','1','51'],0,1)),0);           // se baja antes del corte
  assert.equal(cut(viaje(['1','51','9'],0,2),'2025-02-16'),0);
  assert.equal(cut(viaje(['1','51','9'],0,2),'2027-02-01'),0);
  assert.equal(core.roadCuts({type:'walk'},[CORTE],'2026-12-24').length,0);
  assert.equal(core.roadCuts(viaje(['1','51'],0,1),null,'2026-12-24').length,0);   // lista sin cargar
});
