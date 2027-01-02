/* cabina.html y cabina-analisis.html se dividieron en analisis-oferta.html y analisis-demanda.html (enero de 2027).
   Lleva los enlaces antiguos a la página que tiene ahora esa sección; la vista del visor (#{…}) se conserva. */
(function(){
  'use strict';
  const DEMANDA=['uso','competencia','demanda','meses','coche','c-demanda','c-cuota','c-cuota-t','c-ocupacion','c-precio','c-meses','c-coche','c-punta-dem','c-paradas-vale'];
  const NUEVO={'c-demanda':/analisis/.test(location.pathname)?'c-palancas':'c-viajeros','c-mapa':/analisis/.test(location.pathname)?'c-tramos':'c-cobertura','c-mapa-top':'c-tramos-top'};
  const id=location.hash.slice(1);
  location.replace((DEMANDA.includes(id)?'analisis-demanda.html':'analisis-oferta.html')+(id?'#'+(NUEVO[id]||id):''));
})();
