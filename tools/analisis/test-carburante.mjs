/* Pruebas del precio diario del carburante. Uso: node --test tools/analisis/test-carburante.mjs */
import test from 'node:test';import assert from 'node:assert/strict';
import {medias,anade} from './carburante.mjs';
const est=(n,g,a,c='13')=>Array.from({length:n},()=>({IDCCAA:c,'Precio Gasolina 95 E5':g,'Precio Gasoleo A':a}));
test('media con coma decimal, sin Canarias, Ceuta ni Melilla y sin huecos',()=>{
  assert.deepEqual(medias({ListaEESSPrecio:[...est(5000,'1,400','1,500'),...est(5000,'1,600','1,300'),...est(3000,'1,000','1,000','05'),...est(10,'','')]}),[1.5,1.4]);
});
test('una respuesta corta o vacía no da precio',()=>{for(const j of [{},{ListaEESSPrecio:est(100,'1,4','1,5')}])assert.throws(()=>medias(j),/gasolineras/);});
test('un día por fecha, y un salto imposible se rechaza',()=>{
  const d={semanal:[['2026-12-28',1.43,1.6]],diario:[]};assert.equal(anade(d,'2026-12-31',[1.45,1.6]),true);assert.equal(anade(d,'2026-12-31',[1.46,1.6]),false);
  assert.throws(()=>anade(d,'2027-01-01',[2,1.6]),/15 %/);assert.equal(d.diario.length,1);
});
