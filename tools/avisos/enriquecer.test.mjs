// Pruebas de tipos, territorio y dimensiones de los avisos (sin red): node --test tools/avisos/enriquecer.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {clasificar} from './tipos.mjs';
import {construir,localizador,FUERA} from './territorio.mjs';
import {enriquecer,lineaDe} from './enriquecer.mjs';

/* Textos reales del feed (noviembre y diciembre de 2026), resumidos. */
const casos=[
  ['Ascensor de la estación de Sueca, sentido Gandia de vía 1, se encuentra fuera de servicio.','accesibilidad',null],
  ['GROS. 1. trenbideko igogailua zerbitzuz kanpo dago. // GROS. Ascensor de vía 1 se encuentra fuera de servicio.','accesibilidad',null],
  ['Renfe Cercanías Málaga informa que la estación Los Boliches no es accesible temporalmente para PMR por avería de ascensor.','accesibilidad',null],
  ['Cercanías València informa. Desconvocada la huelga prevista por el sindicato de maquinistas SEMAF para el día 23 de noviembre.','huelga',null],
  ['#MadC4 Subsanada la incidencia operativa. Se restablece el servicio de trenes y sus frecuencias de paso habituales.','restablecido','operativa'],
  ['Línea C-1. Tren con salida a las 19:20h de la estación de AEROPUERTO DE JEREZ y con destino CÁDIZ, efectúa dicha salida con una demora.','tren',null],
  ['Tren 77331 Sant Martí de Centelles 19:58 - Vic 20:22 hoy no presta servicio por causas operativas.','tren','operativa'],
  ['#MadC2c. Trenes civis con salida de Chamartín y destino Guadalajara, excepcionalmente, no circularán.','tren',null],
  ['Por las obras de Adif en el entorno de Montcada, la circulación de la línea R11 queda interrumpida entre Sant Andreu y Granollers.','obras','obras'],
  ['SERVICIO POR AUTOBÚS C-3: Plan alternativo de transporte por carretera.','obras',null],
  ['Circulación interrumpida entre Barcelona-Fabra i Puig y Montcada Bifurcació por presencia de una persona en la zona de vías.','interrupcion','persona'],
  ['#BilbaoC4 Debido al robo de cable en la infraestructura, queda interrumpida la circulación entre las estaciones de Aranguren y Zalla.','interrupcion','vandalismo'],
  ['#SanSebastianC1 Debido a que los ejes de un tren se han salido de la vía, queda interrumpida la circulación.','interrupcion','descarrilamiento'],
  ['#MadC5 Por avería en la infraestructura entre las estaciones de Aluche y Laguna. Los trenes están sufriendo demoras.','incidencia','infraestructura'],
  ['Atención: Por una incidencia técnica derivada del temporal, la estación de Cortadura se encuentra cerrada.','incidencia','meteorologia'],
  ['#BilbaoC3 A partir del 14 de diciembre entrarán en vigor pequeñas modificaciones en los horarios de algunos trenes.','horarios',null],
  ['Circulación normalizada.','restablecido',null]
];
test('tipo y causa de textos reales', ()=>{
  for(const [t,tipo,causa] of casos){const c=clasificar(t);assert.equal(c.tipo,tipo,t);assert.equal(c.causa,causa,t);}
});
test('texto vacío o desconocido: «otros», sin causa', ()=>{
  assert.deepEqual(clasificar(''),{tipo:'otros',tipoLabel:'Información y otros',causa:null,causaLabel:null});
});

/* Territorio con un mundo mínimo: dos municipios cuadrados y un GTFS de juguete. */
const sq=(x,y,id,name,province,community)=>({properties:{id,name,province,community},geometry:{type:'Polygon',coordinates:[[[x,y],[x+1,y],[x+1,y+1],[x,y+1],[x,y]]]}});
const muni=[sq(0,40,'28079','Madrid','Madrid','Comunidad de Madrid'),sq(1,40,'19130','Guadalajara','Guadalajara','Castilla-La Mancha')];
const G={stops:[{stop_id:'A',stop_name:'Atocha',stop_lat:'40.5',stop_lon:'0.5'},{stop_id:'B',stop_name:'Guadalajara',stop_lat:'40.5',stop_lon:'1.5'},
    {stop_id:'C',stop_name:'Lejos',stop_lat:'45',stop_lon:'5'},{stop_id:'77310',stop_name:'La Tor de Querol',stop_lat:'40.5',stop_lon:'1.6'}],
  routes:[{route_id:'10T0001C2',route_short_name:'C2',route_long_name:'Guadalajara - Chamartín',route_type:'2'},{route_id:'10T0002C5',route_short_name:'C5',route_long_name:'Móstoles - Humanes',route_type:'2'},
    {route_id:'10T0900BUS',route_short_name:'BUS',route_long_name:'Autobús',route_type:'3'}],
  trips:[{trip_id:'t1',route_id:'10T0001C2'},{trip_id:'t2',route_id:'10T0002C5'}],
  stop_times:{trip_id:['t1','t1','t2'],stop_id:['A','B','A']}};
const ref=construir(G,muni,{},{'10':'Madrid'});

test('localizador: punto dentro, cerca de un vértice del borde (≤ 2 km) y lejos', ()=>{
  const L=localizador(muni);
  assert.equal(L.at([0.5,40.5]).id,'28079');assert.equal(L.at([2.01,40.001]).id,'19130');assert.equal(L.at([5,45]),null);
});
test('referencia: municipio por polígono, estaciones por línea, sin autobuses y Francia fuera', ()=>{
  assert.equal(ref.estaciones.B.mn,'Guadalajara');assert.equal(ref.estaciones.B.ca,'Castilla-La Mancha');
  assert.equal(ref.estaciones.C.p,FUERA);assert.equal(ref.estaciones['77310'].p,FUERA);
  assert.deepEqual(ref.lineas['10T0001C2'].estaciones,['A','B']);assert.equal(ref.lineas['10T0900BUS'],undefined);
  assert.deepEqual(ref.estaciones.A.nucleos,['10']);
});
test('aviso de línea: territorio de todas sus estaciones; ámbito Línea', ()=>{
  const e=enriquecer({lineas:['10T0001C2'],estaciones:[],textos:[{texto:'#MadC2 Por obras...'}]},ref);
  assert.equal(e.ambito,'Línea');assert.deepEqual(e.lineas,['C2 · Madrid']);assert.deepEqual(e.servicio,['Cercanías']);
  assert.deepEqual(e.provincias,['Guadalajara','Madrid']);assert.deepEqual(e.comunidades,['Castilla-La Mancha','Comunidad de Madrid']);
  assert.equal(e.tipo,'obras');
});
test('aviso con todas las líneas con viajes del núcleo: ámbito Núcleo', ()=>{
  assert.equal(enriquecer({lineas:['10T0001C2','10T0002C5'],estaciones:[],textos:[{texto:'x'}]},ref).ambito,'Núcleo');
});
test('aviso de estación: solo esa estación y su municipio', ()=>{
  const e=enriquecer({lineas:[],estaciones:['B'],textos:[{texto:'Ascensor fuera de servicio'}]},ref);
  assert.equal(e.ambito,'Estación');assert.deepEqual(e.estaciones,['Guadalajara']);assert.deepEqual(e.municipios,['Guadalajara (Guadalajara)']);
  assert.deepEqual(e.nucleos,['Madrid']);
});
test('route_id que ya no está en el GTFS: se lee por su forma y toma las estaciones de la misma línea', ()=>{
  const l=lineaDe('10T0099C2',ref);
  assert.equal(l.fueraGtfs,true);assert.equal(l.l,'C2');assert.deepEqual(l.estaciones,['A','B']);
  const e=enriquecer({lineas:['10T0099C2'],estaciones:[],textos:[{texto:'x'}]},ref);
  assert.equal(e.sinUbicar,1);assert.deepEqual(e.provincias,['Guadalajara','Madrid']);
  assert.deepEqual(lineaDe('51T0001R3',ref).estaciones,[]);
});
test('Rodalies: núcleo 51', ()=>{
  assert.deepEqual(enriquecer({lineas:['51T0192R3'],estaciones:[],textos:[{texto:'x'}]},{...ref,nucleos:{...ref.nucleos,'51':'Rodalies de Catalunya'}}).servicio,['Rodalies']);
});
