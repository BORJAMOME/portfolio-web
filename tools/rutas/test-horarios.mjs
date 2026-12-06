import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readGtfs} from './gtfs.mjs';
import {buildTimetable} from './horarios.mjs';
import {files,gtfsFixture} from './fixture-gtfs.mjs';

const source='renfe-national',sid=s=>source+':'+s;
const variant={id:'v',source,published_brand:'AVE',calls:[{s:sid('O'),d:1},{s:sid('D'),p:1}]};
const services=()=>({stations:{[sid('O')]:{},[sid('D')]:{}},variants:[structuredClone(variant)]});
const feeds=overrides=>({[source]:readGtfs(gtfsFixture(overrides))});
test('02075 conserva su número y horarios y excluye el paso sin parada comercial',()=>{
  const h=buildTimetable(services(),feeds());
  assert.equal(h.trips.v[0][3],'02075');assert.equal(h.trips.v[0][4],sid('t'));
  assert.deepEqual(h.calls.v,[[sid('O'),0,1],[sid('D'),1,0]]);
  assert.deepEqual(h.patterns[h.trips.v[0][1]],[60]);assert.equal(h.trips.v[0][0],480);
});
test('un calendario solo por excepciones conserva el día exacto',()=>{
  const h=buildTimetable(services(),feeds());
  assert.equal(h.meta.start,'2026-11-28');assert.equal(h.meta.end,'2026-11-28');
  assert.equal(Buffer.from(h.days[h.trips.v[0][2]],'base64')[0],1);
});
test('las bajas de calendario eliminan la programación de ese día',()=>{
  const h=buildTimetable(services(),feeds({
    'calendar.txt':'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\ns,0,0,0,0,0,1,1,20261128,20261129\n',
    'calendar_dates.txt':'service_id,date,exception_type\ns,20261129,2\n'}));
  assert.equal(h.meta.end,'2026-11-28');
});
test('las restricciones y los identificadores de transbordo se conservan con su fuente',()=>{
  const transfers='from_stop_id,to_stop_id,transfer_type,min_transfer_time,from_trip_id,to_route_id\nD,O,2,1200,t,r\nO,D,3,,,\n';
  const h=buildTimetable(services(),feeds({'transfers.txt':transfers}));
  assert.deepEqual(h.transfers[0],{type:2,source,from:sid('D'),to:sid('O'),fromTrip:sid('t'),toRoute:sid('r'),minutes:20});
  assert.equal(h.transfers[1].type,3);assert.equal(h.parents[sid('D')],sid('P'));
});
test('un mínimo oficial malformado no se activa como margen cero',()=>{
  assert.throws(()=>buildTimetable(services(),feeds({'transfers.txt':'from_stop_id,to_stop_id,transfer_type,min_transfer_time\nD,O,2,\n'})),/inválido/);
});
test('un recorrido nuevo queda pendiente y no recibe el trazado de otro',()=>{
  const h=buildTimetable(services(),feeds({'trips.txt':files['trips.txt']+'r,s,otro,99999\n',
    'stop_times.txt':files['stop_times.txt']+'otro,10:00:00,10:00:00,D,1,0,0\notro,11:00:00,11:00:00,O,2,0,0\n'}));
  assert.equal(h.meta.coverage[source].unmatched,1);assert.equal(h.trips.v.length,1);
});
test('si no coincide ninguna variante se conserva el derivado anterior mediante un error',()=>{
  const s=services();s.variants[0].calls.reverse();assert.throws(()=>buildTimetable(s,feeds()),/ninguna variante/);
});
test('OUIGO conserva sus fechas originales al cambiar el origen de los bits',()=>{
  const old={meta:{start:'2026-11-15',end:'2026-11-30',sources:{ouigo:'PDF original'},ouigo_end:'2027-06-14'},
    days:[Buffer.from([0,128]).toString('base64')],patterns:[[100]],ouigo:[[[sid('O'),sid('D')],600,0,0,0]]};
  const h=buildTimetable(services(),feeds(),old),row=h.ouigo[0],bits=Buffer.from(h.days[row[3]],'base64');
  assert.equal(h.meta.start,'2026-11-28');assert.equal(bits[0]&(1<<2),4);
  assert.equal(h.meta.sources.ouigo,'PDF original');assert.deepEqual(h.patterns[row[2]],[100]);
});
test('las horas posteriores a 24 conservan el día de servicio',()=>{
  const text=files['stop_times.txt'].replace(/08:00:00/g,'23:30:00').replace(/08:30:00/g,'24:00:00').replace(/09:00:00/g,'25:10:00');
  const h=buildTimetable(services(),feeds({'stop_times.txt':text}));
  assert.equal(h.trips.v[0][0],1410);assert.deepEqual(h.patterns[h.trips.v[0][1]],[100]);
});
test('un viaje con horas imposibles se descarta y se cuenta, sin detener la actualización',()=>{
  const h=buildTimetable(services(),feeds({
    'trips.txt':'route_id,service_id,trip_id,trip_short_name\nr,s,t,02075\nr,s,mal,15045\n',
    'stop_times.txt':'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type,drop_off_type\nt,08:00:00,08:00:00,O,1,0,1\nt,09:00:00,09:00:00,D,3,1,0\nmal,08:00:00,08:00:00,O,1,0,1\nmal,07:50:00,07:50:00,D,2,1,0\n'}));
  assert.equal(h.trips.v.length,1);assert.equal(h.trips.v[0][3],'02075');
  assert.equal(h.meta.coverage[source].incoherent,1);assert.deepEqual(h.meta.coverage[source].incoherent_trips,['mal']);
});
