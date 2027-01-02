# Cabina: estado

Última revisión: 31-12-2026. Los indicadores vigentes se generan en `capas/cabina.json` desde las mismas fuentes que el visor y la tabla de rutas.
La tabla de rutas tiene su propio estado en `RUTAS_ESTADO.md`.

## Cabina y Análisis pasan a ser Oferta y Demanda (02-01-2027)

«Analizar» tiene tres páginas: `analisis-oferta.html`, `analisis-demanda.html` e Incidencias. Las secciones de más abajo hablan de las páginas antiguas: `cabina.html` y `cabina-analisis.html` ya solo redirigen, con su ancla (`cabina-traslado.js`).

- **Criterio:** oferta es lo que se pone (trenes, paradas, horarios, velocidad y vía); demanda, lo que hace el viajero (viajes, ocupación, cuota, precio y elección de medio).
- **Cómo se montan:** las dos páginas cargan los mismos scripts. Cada gráfico se registra con el id de su tarjeta y solo se pinta donde la tarjeta existe; para moverlo basta con cambiar su `<article>` de página.
- **Reparto:** lo fija la lista `REPARTO` de `tools/visor/check-cabina.mjs`. Una tarjeta nueva se apunta ahí.

## Rediseño: solo larga y media distancia (31-12-2026)

Sustituye a lo que cuentan las secciones de más abajo sobre la interfaz. Archivos: `cabina.html`, `cabina.js` (indicadores, cobertura, servicio), `cabina-red.js` (viajeros, competencia, red, método, catálogos), `cabina-piezas.js` (`window.CB`: tarjeta con «i», mandos, tablas y gráficos) y `cabina-cuadro.css` (prefijo `cq-`). `cabina.css` conserva solo lo que también usan Rutas y Análisis.

- **Alcance:** alta velocidad, Avant, Intercity y Regional. Cercanías queda fuera de `build-cabina.mjs`; solo aparece en el dato de accidentes, que el INE no separa por servicio.
- **Títulos fijos:** cada sección es una pregunta; la conclusión va debajo del gráfico y cambia con los mandos. El método, en el botón «i».
- **Cobertura:** un municipio cuenta los trenes que paran en su término o a 10 km o menos. Se suman varias estaciones solo si no comparten ninguna ruta (Bilbao: Abando y La Concordia); así un tren no cuenta dos veces.
- **Velocidad:** con dos variantes de recorrido, los km son los de la corta. A Coruña–Ourense pasa de 233 a 149 km (133 km/h, no 209).
- **Uso de la red (`red.ld`):** km de vía y trenes·km de un laborable por ancho, electrificación, tipo de línea, vías y titular.
- **Quitado:** avisos de Cercanías (están en la página Incidencias), logos SVG, titulares largos, salidas por hora y lo que ya estudia Análisis, que se enlaza.
- **Contraste con las fuentes (31-12-2026):** cuotas, viajeros, ocupación y precios coinciden con CNMC Data (ds_24521, ds_24519 y ds_24523); los viajeros, con la tabla 20239 del INE, salvo redondeos de menos de 0,5 miles.
- **Pruebas:** `node --test tools/rutas/test-cabina.mjs` y `node tools/visor/check-cabina.mjs` (cuatro anchos, desbordes, mandos y catálogos).

## Trazados sin abrir (24-12-2026)

- El IGN dibuja como vía plataformas en obras (Y vasca, Pulpí–Almería, Palencia–Alar del Rey, Talayuela–Plasencia). `tools/visor/build-en-obras.mjs` las marca en `capas/en-obras.json` y dejan de contar como red: 19.290 km de base, y 401 km excluidos (`red.sin_abrir_km`). Con las obras y proyectos (879 km en 36 geometrías), Vías sin filtros suma 20.169 km. La conciliación del 30-11-2026 queda sustituida por esta.

## Correcciones de coherencia (30-11-2026)

- **Actualización común:** `build-rutas.mjs --download-only` descarga y valida una sola instantánea de Renfe AV/LD/MD, Cercanías e iryo. El mapa y los horarios se generan antes de Rutas y todos leen esos mismos ZIP. La comprobación estricta contrasta sus SHA-256 y sigue conciliando cada relación; no se omiten las diferencias de iryo. Una descarga fallida conserva una copia anterior solo si es válida.
- **Velocidad por sentido:** cada origen → destino conserva el mínimo de su propio horario y sus estaciones. Barcelona → Zaragoza son 86 minutos y Zaragoza → Barcelona, 99 en la edición de referencia. Se publican 495 sentidos medibles. Los kilómetros proceden de recorridos inferidos (mediana de hasta cinco variantes), así que tanto la distancia como la velocidad se identifican como estimadas. El intercambio se desactiva si no hay medición inversa.
- **Cobertura municipal estimada:** se atribuye la población completa del municipio. Distancia cero si la estación está dentro del término y, en otro caso, desde el centroide en línea recta. No permite afirmar qué residentes viven a 5 km. El alcance se ve junto al gráfico y al listado: península, horarios de Renfe, OUIGO e iryo; pueden existir otros servicios autonómicos, metros o tranvías fuera de esta muestra. No figurar en ella no equivale a carecer de tren.
- **Kilómetros conciliados:** 19.690 km de base IGN con atributos, con todos sus estados, más 771 km de 34 geometrías de obras/proyectos = 20.461 km representados en Vías sin filtros. Los porcentajes de atributos siguen usando la base IGN. La suma de inventarios puede contener solapes físicos y no certifica kilómetros de red operativa. `red.cobertura_ancho` mide porcentaje de tramos y lleva su unidad explícita.
- **Colores comunes:** las marcas y familias toman sus colores de `taxonomia.js`; los anchos, de `AtlasConfig.viasColor.ancho`. OUIGO utiliza el mismo azul que sus bandas en el mapa. El agregado de alta velocidad conserva un tono neutro porque combina varias marcas.
- **TEN-T:** las barras estadísticas de Hermes 2024 no prometen un filtro inexistente. El enlace general indica expresamente que abre Vías sin filtro TEN-T. Los enlaces a ancho y prestaciones ya usan estado v2.
- **Municipio de Bordils-Juià:** el punto GTFS `[2.9153, 42.03706]`, que queda fuera de los polígonos simplificados, corresponde a Juià (`17087`) en la consulta espacial del INE original. La evidencia está en `tools/rutas/municipios-estaciones.json`; no se deduce del nombre ni de la dirección postal. Si el punto cambia más de un metro, la generación exige revisar esa asignación.
- **Tablas adaptables:** toda tabla que desborda horizontalmente tiene nombre accesible, foco visible y desplazamiento por teclado. Se recalcula al redimensionar, filtrar y abrir detalles o diálogos; las tablas que caben no añaden pasos de tabulación.
- **Regresiones:** `node --test tools/rutas/test-cabina.mjs` contrasta fuentes, oferta, fichas, tiempos dirigidos, kilómetros, cobertura y municipios. Se ejecuta en cada CI y actualización semanal. G04 compara la edición publicada con la instantánea actual, no con el GTFS histórico usado para la regresión del 02075.

La edición regenerada usa el miércoles 02-12-2026: 5.931 trenes, 1.441 estaciones españolas con servicio y 78.633 paradas. Estos totales cambian con la actualización semanal. Las comprobaciones de interfaz incluyen escritorio y móvil de 390 px, accesibilidad WCAG, ida/vuelta y exportación con fondos externos bloqueados.

## Historial de implementación

Las secciones siguientes documentan revisiones anteriores. Sus cifras y pendientes corresponden a las fechas indicadas, no a la edición actual de los datos.

## Ola 3 (22-11-2026): interacción, marcas y filtros

- **Cabecera:** fuera la pregunta rectora y el texto de referencia; título más grande y pastilla con el día de los horarios y la próxima regeneración (el lunes siguiente a `oferta.json · generado`, que es cuando corre `rutas-semanal.yml`). `build-cabina` la escribe en `#ref-date` y `#ref-next`.
- **KPIs (6):** sin frases; botón «i» con definición y fuente. Población servida con mini barras (≥ 1 / ≥ 10 / ≥ 30 trenes), huecos con habitantes y % en barra, y KPI nuevo «Viajeros en 12 meses» (suma de los cuatro tipos del INE, 12 meses frente a los 12 anteriores: `mercado.viajeros.total12`).
- **Quitado:** cuota del tren frente a la UE y Renfe Mercancías (los datos siguen en `mercado.json`). El titular de «uso» ya no habla de mercancías.
- **Interacción:** tooltip único (`TIP`) en curvas, columnas, barras, puntos y mapa de calor; `lineChart` con guía y lectura al pasar el ratón.
- **Población servida:** clic (o botones de umbral) para elegir umbrales → «Ver los datos» muestra solo los elegidos con % y habitantes; la tabla completa sale en una ventana (`<dialog>`). Datos nuevos: `cobertura.curva_pob`.
- **Servicio:** filtro laborable / sábado / domingo; logos de marca; alta velocidad desglosada en AVE (con Euromed), Avlo, OUIGO e iryo; tabla de lunes a domingo (`familias[].dias`, `marcas_av`, de `build-rutas.mjs`). Salidas por hora con tooltip y mapa de calor (escala por servicio o común; se gira en móvil).
- **Pareto:** calculado en el navegador desde `oferta.estaciones` (lista de las 1.448 estaciones con municipio INE), con la estación de cada punto y la tabla de paradas por estación.
- **Estaciones:** un solo ranking filtrable por servicio (Cercanías, Regional, Alta velocidad, Avant, Intercity), comunidad, provincia y municipio. Sustituye a `top_ld` y `top_cer`.
- **Velocidad:** origen y destino a elegir entre las 112 relaciones entre capitales.
- **Viajeros:** líneas mes a mes por año (2019 y desde 2022; 2020–2021 solo en la tabla), selector de servicio, interanual y frente a 2019; tabla con todos los meses. Se actualiza con la tarea semanal (`build-cabina-mercado.mjs`), que recoge el mes nuevo del INE.
- **Colores de operador** (de los logos oficiales): Renfe #5b064b, AVE #001f4c, Avlo #5fcbc6 (con borde #2a8a85), OUIGO #e3006a, iryo #cb151b. Los anchos de vía, que usaban los colores antiguos, pasan a `g-std`, `g-met` y `g-mix`.
- **Ocupación:** fichas por operador (ocupación y % de viajeros) y puntos por corredor con cuota y viajeros en el tooltip.
- **Logos:** `img/marcas/*.svg`, Wikimedia Commons (dominio público): Cercanías, AVE (2026), Avlo, Intercity, OUIGO (el que usa es.wikipedia) e iryo. Regional (dominio público) y Avant (Commons lo marca **CC BY-SA 3.0**, no dominio público) añadidos el 22-11-2026; SHA-1 idéntico al de Commons. El código oculta el logo si no existe.
- **Codificación:** el commit `78b0ee6` dejó `cabina.html` y `cabina.css` con doble codificación UTF-8 («DÃ³nde»); corregido en el commit siguiente. Antes de confirmar, buscar `Ã` o `Â` en los archivos tocados.

**Comprobado:** `build-rutas` sin descargas reproduce `oferta.json` y `rutas.json` idénticos salvo la fecha antes de añadir campos; total de la semana del miércoles = 5.909 (igual que el KPI); curva de población monótona y % = habitantes ÷ población; `check-a11y` sin infracciones en `cabina.html` y `cabina-rutas.html`; `build-cabina --check`, `check-links`, `version-assets --check` y `sanity`; sin scroll horizontal a 390 px; filtros probados (Andalucía · Sevilla · Regional = 22 estaciones).

**Siguiente:** revisar y fusionar el PR #165. Validación: CI en verde y Cabina publicada con acentos y los ocho logos de «Trenes por servicio».

## Qué es ahora

Cuadro de mando con una pregunta rectora: *¿qué servicio de tren recibe cada territorio de la España peninsular, con qué calidad y dónde están los huecos?*
- **Cabecera:** 5 KPIs (población servida, huecos, trenes un laborable, concentración y red electrificada). Cada uno lleva definición, referencia, fuente y fecha, y un enlace.
- **Capítulos:**
  1. ¿Dónde hay tren y dónde no?
  2. ¿Cuánto servicio y de qué calidad?
  3. ¿Quién compite en alta velocidad?
  4. ¿Qué red lo soporta?
  5. Método y límites (plegado).
- **Anexo plegado:** puertos y aeropuertos, turísticos, marcas, redes urbanas y catálogos.

**Cómo se genera:** todo se precalcula en `tools/build-cabina.mjs`, que también escribe los titulares en `cabina.html`. La página solo carga `capas/cabina.json` (76 KB); antes cargaba unos 5,5 MB de horarios y calculaba en el navegador. `cabina-datos.js` se ha eliminado.

## Decisiones que hay que mantener

- **Un solo universo de oferta:** todos los trenes de viajeros con horario público (Renfe AV/LD/MD, Cercanías de todos los núcleos, OUIGO e iryo), de `capas/oferta.json` (`tools/build-rutas.mjs`).
  - Adelanta el punto 4 de la ola 2: el GTFS de Cercanías de Renfe sí trae los horarios del ancho ibérico.
  - Las fichas de estación y de zona del visor (`oferta.js`) usan el mismo universo desde el 23-11-2026 (`capas/estaciones-oferta.json`). El horario de una ruta y los trenes por tramo siguen sin Cercanías de ancho ibérico ni iryo; el glosario lo dice.
- **Una cifra por concepto** (glosario en «Método y límites»):
  - km de alta velocidad = 3.681, por prestaciones. Los 3.357 de Hermes y los 4.199 de Adif AV se explican como otras medidas;
  - «alta velocidad» (trenes) = AVE, AVE Euromed, Avlo, iryo y OUIGO; Avant va aparte;
  - estaciones = 1.448 con tren, de 1.466 en los horarios; el catálogo de Renfe (1.020) y el de recorridos del visor (1.284) se citan como lo que son.
- **Ancho y electrificación sobre la misma base que la red** (19.559 km, ejes IGN con atributos), con las mismas correcciones que aplica el visor:
  - `capas/ancho.json`, que es `applyGauge`;
  - el relleno de `capas/lineas-adif.json`, que es `fillFromLine`.
  - Resultado: ancho conocido en el 98,5 % de los km, con la procedencia de cada km (IGN, Adif, inferido). La capa `ancho.json` suma 23.692 km porque incluye ejes sin atributos.
- **Población servida:** población municipal (INE, 1-1-2025) con una estación con ≥ N trenes al día a ≤ X km en línea recta. La distancia es 0 si la estación está dentro del término municipal y, si no, se mide desde el centroide. Con solo el centroide, Badajoz, Jerez o Cáceres salían «sin tren».
- **Huecos:** municipios de más de 20.000 habitantes sin estación con ≥ 10 trenes al día a ≤ 10 km.
- **Velocidad comercial** entre capitales:
  - tiempo: el del tren directo más rápido entre las dos ciudades (cualquier tren que pare en las dos);
  - distancia: camino más corto (Dijkstra) por los tramos IGN del recorrido inferido de una variante que pase por las dos estaciones;
  - si el recorrido tiene huecos y las estaciones son los extremos de la variante, la suma de sus tramos;
  - si no se pueden medir los km de ese tren, la pareja no sale.
- **OUIGO** (PDF): dos trayectos son el mismo tren si coinciden estación, hora y sentido (rumbo hacia la parada anterior o siguiente, a menos de 90°). Antes se fundían dos trenes de sentido contrario que se cruzan en Albacete a la misma hora. Corregido también en `oferta.js`, `build-rutas.mjs` y en la reconstrucción de la tabla de rutas.
- **Diseño:**
  - el color de énfasis va solo en lo que nombra el titular;
  - cada gráfico tiene «Ver los datos» con su tabla;
  - las tablas muestran 5–8 filas más «Ver las N»;
  - los colores de operador superan 3:1 sobre blanco (iryo, 3,24:1) y su luminancia es distinta entre vecinos;
  - «en proyecto» va con trama, porque el gris liso daba 1,54:1;
  - no queda texto en inglés.

## Cómo se comprobó

- **Cifras:**
  - el ancho suma 19.559 km;
  - los trenes un laborable (5.909) coinciden con la suma de familias de `oferta.json`;
  - OUIGO por estación es igual en el visor y en la tabla (Albacete 8, Chamartín 16, Alicante 6);
  - las distancias cuadran con las oficiales: Madrid–Barcelona 624 km, Madrid–València 395 y Madrid–Sevilla 469.
- **Página:**
  - 4.498 px en escritorio (objetivo, menos de 4.500; antes, 10.600) y 8.805 px en móvil (antes, 20.300);
  - sin scroll horizontal a 390 px;
  - sin errores de JavaScript ni «Calculando…».
- **Comprobaciones:** `check-a11y` sin infracciones en `cabina.html`, `cabina-rutas.html` e `index.html`; `check-links`, `version-assets --check`, `build-mapa --check`, `build-en --check` y `build-cabina --check`.

## Ola 2 (21-11-2026): uso, competencia en viajeros y precio

- **Capítulo nuevo «3 · ¿Cuánto se usa?»:**
  - viajeros por tipo de servicio (INE 20239): cuatro small multiples con la misma escala (índice 2019 = 100 sobre la suma móvil de 12 meses) y el énfasis solo en alta velocidad;
  - cuota del tren en el transporte por tierra, viajeros y mercancías, España frente a la UE y vecinos (Eurostat `tran_hv_psmod`, `tran_hv_frmod`);
  - mercancías: cuota de Renfe por año y total de t-km (CNMC `ds_24402`).
  - Datos: `capas/mercado.json`, de `node tools/build-cabina-mercado.mjs` (con red). Comprueba que larga distancia = alta velocidad + resto en todos los meses y, en mercancías, suma empresa a empresa (`TOTAL_EMPRESAS` solo trae ingresos).
- **Capítulo 4, «¿Quién compite en alta velocidad y a qué precio?»:** cuota de viajeros por corredor (barras al 100 %), cuota trimestral de Renfe, ocupación (viajeros-km ÷ plazas-km) y precio medio de 2025 en puntos.
  - Datos: `capas/cnmc.json` (`tools/build-cnmc.mjs`, de la sesión de la tabla de rutas; CC BY-SA 4.0).
  - El precio usa solo el año natural 2025, porque la CNMC cambió el método en el 1T 2026.
- **Cómo se integra:** `build-cabina.mjs` lee `mercado.json` y `cnmc.json` sin red, los incorpora a `cabina.json` y escribe los titulares de «uso» y «competencia» desde los datos. Si falta alguno, sus tarjetas no se pintan y el resto de la página funciona igual.
- **Comprobado:**
  - mismas cifras con dos implementaciones independientes: Node (este build) y pandas (`manual-ferrocarriles/mapa/investigacion-cabina/ola2/analisis.py`). Por ejemplo, AV +79,5 % frente a 2019, mercancías 9,82 mil millones de t-km con un 34,7 % de Renfe, y ocupación 75,4 / 71,3 / 82,6 %;
  - los viajeros 2025 por corredor cuadran con la nota de prensa de la CNMC del 17-07-2026;
  - `check-a11y` sin infracciones en `cabina.html` y `cabina-rutas.html` (corregido el contraste de las cifras de los paneles secundarios);
  - escritorio (1440) y móvil (390) sin errores ni scroll horizontal;
  - `build-cabina --check`, `check-links`, `version-assets --check`, `build-mapa --check` y `build-en --check`.
- **Coste:** la página pasa de 4.498 a unos 6.400 px en escritorio y de 8.805 a unos 13.100 en móvil.

## Pendientes de la ola 2 resueltos (21-11-2026)

- **Tasa de accidentes** (tarjeta «Accidentes significativos por millón de tren-km», capítulo de la red):
  - el INE da los tren-km (tabla 24365, series TF607 y TF605) como «Trenes-Km» sin escala, pero son **miles**: coinciden año a año con Eurostat `rail_tf_trainmv` (THS_TRKM). `build-cabina-mercado.mjs` lo comprueba en cada ejecución y falla si se separan más de un 1 %;
  - numerador: accidentes significativos de la tabla 24366 (suma de los seis tipos). 2025: 71 en 220,6 millones de tren-km = 0,32; media 2014–2019 = 0,25;
  - el INE y Eurostat (`tran_sf_railac`) no coinciden en todos los años (2019: 55 frente a 49; 2024: 63 frente a 57). Se usa el INE porque numerador y denominador salen de la misma fuente.
- **Caída de la alta velocidad en enero y febrero de 2026** (−23,4 %): ya no se dice «causa desconocida», sino dónde se concentra y con qué coincide:
  - CNMC `ds_24408`, 1T 2026 frente a 1T 2025: Madrid–Málaga/Granada −60,6 %, Madrid–Sevilla −27,0 %, Madrid–Barcelona −17,4 %, Madrid–Valencia −7,7 %, Madrid–Alicante −6,2 %;
  - coincide con el accidente de Adamuz (18-01-2026), tras el que se interrumpió la línea Madrid–Andalucía (comunicado del Ministerio de Transportes del 20-01-2026, enlazado en la nota);
  - ni el INE ni la CNMC atribuyen la causa, y la nota lo dice. Las limitaciones de velocidad en Madrid–Barcelona solo constan en prensa: no se citan.
- **Corredores (Hermes 2024):** revisados el 21-11-2026 con notas del Ministerio. Ningún tramo en obras o en proyecto se ha abierto. Murcia–Almería, Burgos–Vitoria y la Y vasca siguen en obras. València–La Encina tiene trenes a menos de 150 m porque va por la variante de ancho ibérico abierta en 2023, pero la línea de alta velocidad sigue en obras. La fecha de la revisión y su nota están en `build-cabina.mjs` (`corredores.verificado`) y se muestran en la tarjeta.
- **Comprobado:** `check-a11y` sin infracciones en `cabina.html`; escritorio (1440) y móvil (390) sin errores ni scroll horizontal; `build-cabina --check`, `check-links`, `version-assets --check`, `build-mapa --check` y `build-en --check`.

## Fichas del visor con el universo de Cabina (23-11-2026)

- **Qué cambia:** `tools/build-rutas.mjs` (tarea semanal) escribe también `capas/estaciones-oferta.json` (313 KB): por estación con trenes, laborable, sábado y domingo, primer tren en el que se puede subir y último que pasa (el día empieza a las 04:00), trenes por hora, trenes por servicio (Cercanías, Alta velocidad, Avant, Intercity, Regional, OUIGO, iryo) y los 8 destinos más servidos, con el total de destinos directos.
  - `oferta.js`: `forStation`, `forStationCode`, `forArea` y `nearest` leen ese archivo; `forVariant` y `forEdge` siguen con `horarios.json`, porque iryo y las Cercanías de ancho ibérico no tienen recorrido trazado sobre la red IGN.
  - `atlas.js`: 337 estaciones con trenes que no estaban en el catálogo de Renfe (Sol, Majadahonda, Hernani…) se añaden a la capa de estaciones con las coordenadas del GTFS; su ficha dice de dónde sale la ubicación. Las estaciones del catálogo sin rutas trazadas ya no dicen «sin parada comercial»: muestran sus trenes.
  - La ficha de zona ya no da destinos sin transbordo de toda la zona (necesitaría la lista completa de destinos por estación): da los de la estación mejor conectada.
- **Decisión:** no se ha tocado `manual-ferrocarriles/mapa/preparar_horarios.py`. Integrar los dos GTFS en `horarios.json` exigía trazar sus recorridos, multiplicaba el tamaño y seguía sin actualizarse cada semana. Las cifras por estación salen ahora de la misma tarea semanal que Cabina.
  - Ojo: `manual-ferrocarriles/mapa/exportar_visor_web.py` copia `oferta.js` y `atlas.js` desde el manual. Resuelto el 23-11-2026: el exportador ya no exporta esos archivos (ver «Pendiente»).
- **Comprobado:** las 1.471 estaciones del archivo coinciden con `oferta.json` en laborable, sábado, domingo y destinos directos (0 discrepancias); la suma de los trenes por hora es igual al laborable. Fichas en el navegador: Sol 369 trenes (04:57–00:40), Madrid-Chamartín 1225 (05:00–00:51), zona de Madrid a 15 km con 53 estaciones. `check-a11y` sin infracciones en `index.html`; `check-links`, `version-assets --check`, `build-mapa --check`, `build-en --check` y `build-cabina --check`.
- **Fusión (23-11-2026):** PR 167 fusionada en `main` como 02bd98c. Antes se fusionó `main` en la rama: conflicto solo en los `?v=` de `index.html`, y `estaciones-oferta.json` se regeneró con `--download` para la semana del 2026-11-23 (`rutas.json` y `oferta.json` salieron idénticos a los de `main`, 1.471 fichas sin discrepancias). CI en verde en `main` (040abe1, que ya incluye la PR 170) y en el último commit de la rama.
  - Se corrigieron de paso los `?v=` de `perfil.js` y `ruta.js`, que las PR 168 y 169 dejaron desactualizados. `version-assets --check` no revisa los `?v=` de `index.html` ni de `cabina.html`: hay que calcularlos a mano (`sha1sum` del archivo con finales LF, 8 caracteres).

## Pendiente

- **Mantenimiento:** si Hermes publica una versión nueva de la capa TEN-T, volver a revisar los corredores y actualizar `corredores.verificado`. Cuando el INE publique 2026, la tasa de accidentes incluirá Adamuz y la tarjeta lo explica.
- **Accidente de Urda (nota de Moncloa del 3-11-2026):** Madrid–Andalucía vuelve a estar cortada. Los datos de Cabina llegan a 2026-09, así que todavía no se ve. Cuando el INE y la CNMC publiquen octubre-noviembre (4T 2026 en `ds_24408`), añadir el evento en `build-cabina-mercado.mjs` (`viajeros.choque_av.evento` admite uno; habría que convertirlo en lista) con su fuente oficial. Validación: la nota por corredor cita los dos eventos y `build-cabina --check` pasa.
- **Exportador del manual: hecho (23-11-2026), pendiente de commit en el manual.** El portfolio iba por delante en nueve archivos, no solo en dos: `index.html` (enlace a Cabina), `atlas.js`, `atlas.css`, `oferta.js`, `perfil.js`, `ruta.js`, `panel.js`, `line-identity.js` y `styles/provenance.json`. El manual no tenía nada que faltara en el portfolio (salvo las libreas de `capas-config.js`, que el exportador ya quita).
  - Llevar esos archivos al manual no bastaba: piden `capas/estaciones-oferta.json` y `capas/lineas-adif.json`, que solo genera la tarea semanal del portfolio. Así que `exportar_visor_web.py` tiene ahora `PROPIOS_DEL_PORTFOLIO` y no los exporta (tampoco `index.html`); al terminar, lista los omitidos. **Esos archivos se editan directamente en el portfolio.**
  - Comprobado: exportar a una carpeta nueva y copiarla encima de `main` deja `git diff` vacío (17 archivos con CRLF, que Git normaliza a LF por `.gitattributes`).
  - El cambio está en la copia de trabajo de `manual-ferrocarriles` sin commit: esa copia está en la rama `t9-economia-reestructuracion` con otros cambios sin confirmar (visor 3D), y no se ha mezclado con ellos.
- **Repo (opcional):** `main` no exige checks obligatorios, así que `gh pr merge --auto` fusiona sin esperar a la CI. Marcar «Comprobaciones» como obligatoria en la protección de `main` si se quiere que espere.

**Riesgo:** `tools/build-cabina.mjs` tarda unos 60 s por el cálculo de km (Dijkstra por pareja). Si crece, conviene guardar en caché los grafos por variante.

## Análisis de la oferta (22-11-2026; rehecho sobre `main` el 6-12-2026, sustituye a la PR #166)

Página `cabina-analisis.html`, enlazada desde Cabina y desde la tabla de rutas. **Rehecha el 25-12-2026** con once lecturas; se quitaron fin de semana, electrificación, espera en Cercanías y «Método y límites» (las fuentes están en el pie):

1. **Capitales** (`#capitales`): trenes al día con Madrid y velocidad en línea recta → cuatro grupos en una tabla.
2. **Velocidad** (`#velocidad`): un tren a velocidad constante, con o sin las paradas del de hoy, contra el real. Mapa gris (OpenFreeMap con sombreado del relieve) o foto aérea, bocadillo en cada parada y perfil de altitud del terreno.
3. **Rodeos** (`#rodeo`): km de más frente a la línea recta, en mapa gris, y el mismo viaje en avión, coche, autobús, tren, andando y bicicleta (OSRM); tabla con filtros que se ordena por columnas.
4. **Paradas** (`#paradas`): minutos por parada y servicio, y simulador para poner y quitar paradas a un tren real. El coste de parar = andén + frenar y arrancar, medido en trenes de la misma clase que hacen el mismo tramo parando y sin parar; sin comparación, la mediana (se marca con ≈). «Qué es real y qué es estimado» separa lo publicado, lo calculado, lo estimado y los supuestos propios.
5. **Hora punta** (`#punta`): larga y media distancia. Punta ≥ 1,25 veces la media por hora; valle ≤ 0,75. El segundo bloque cruza las plazas con una demanda **supuesta**.
6. **Ida y vuelta en el día** (`#horas`): horas útiles en cada capital, saliendo entre las 5 y las 20.
7. **Trenes por tramo** (`#mapa`): mapa SVG propio con filtros por tipo de tren y franja horaria; nombres según el zoom.
8. **Densidad** (`#densidad`): m/km² y km por 100.000 habitantes, con filtros de superficie y población y la línea de la media.
9. **Precio, tiempo y frecuencia** (`#demanda`), 10. **Meses punta** (`#meses`) y 11. **Tren o coche** (`#coche`): simuladores con el modelo de coste generalizado de la CNMC ([INF/DTSP/269/25](https://www.cnmc.es/expedientes/infdtsp26925)), viajeros y precios de la CNMC y viajeros mensuales del INE. Las cuotas son teóricas, del modelo de la CNMC; ellas y los costes del coche se leyeron en los gráficos del informe (±0,5 puntos y ±1 €).

**Archivos:** `cabina-analisis-modelo.js` (cálculos sin DOM), `cabina-analisis.js` (ayudas, secciones 1 y 8, y arranque), `-geo.js` (mapa gris, trazados y altitudes), `-carrera.js` (2), `-rutas.js` (3), `-trenes.js` (4 a 6), `-mapa.js` (7) y `-demanda.js` (9 a 11). Pruebas: `node --test tools/analisis/test-modelo.mjs`.

**Datos por tren:** `tools/analisis/trenes.mjs` → `capas/analisis-trenes.json`. Renfe publica muchos trenes en varios viajes con el mismo número: copias enteras (Madrid–Badajoz) o trozos del recorrido (00622 Barcelona–Vigo, también como Barcelona–León). `tools/rutas/trenes-unicos.mjs` los une en Rutas, Cabina, Análisis y retrasos: cuenta el viaje más largo, con las paradas que solo hagan los otros. Siguen aparte las ramas (Lorca–València y Cartagena–València) y los viajes con el mismo número a horas incompatibles. En `rutas.json` · `fuentes.renfe`: `unidos` (viajes unidos el día de referencia) y `solo_tramo` (relaciones que solo existen como trozo; `check-taxonomia` las usa para conciliar con el mapa). El visor (`servicios.json`, `horarios.json`) sigue enseñando cada viaje tal como lo publica Renfe. Los Regionales que Renfe publica con Cercanías (R11, R13, R15 y R16) no están en los simuladores por tren.

`analisis.json` conserva `electrificacion`, `finde`, `horas`, `espera` y `nucleos` porque los usa la Cabina.

**Cómo se genera:** `node tools/build-cabina-analisis.mjs` (sin red) → `capas/analisis.json`, `capas/analisis-mapa.json` (≈ 1,2 MB) y `capas/analisis-trenes.json` (≈ 220 KB). `--check` en la CI y en la tarea semanal, que lo regenera después de `build-cabina`.

**Correcciones de datos hechas para esta página:**
- `build-rutas`: en Cercanías, `dur`/`durMin`/`par` solo con los trenes de extremo a extremo (la C5 salía con 3 min de tren más rápido; ahora 59). Nuevos datos aditivos: `oferta.capitales_trenes` y, en `rutas-actividad.json`, `tiempos`, `esperas` y `traces.carga`.
- `demografia.json`: 13 territorios con anillos mal anidados; en Cataluña, 195 estaciones y unos 2.150 km de vía caían fuera de la comunidad (recalculado el 6-12-2026 sobre el `demografia.json` de `main`). Reparado con `tools/repair-demografia.mjs` (`--check` en la CI).
- Cada relación cuenta una vez (no por sentido); el rodeo negativo (≤ −2 %, imprecisión) cuenta como 0; en el mapa, Cercanías suma ida y vuelta.

**Comprobado (6-12-2026):** las mismas pruebas que la CI de la PR y `build-inicio-resumen --check`, `build-cabina-analisis --check`, `repair-demografia --check`, `build-cabina --check`, `check-links`, `version-assets --check`, `build-mapa --check`, `build-en --check`, `test-heatmap`, `check-heatmap`, `check-incidencias` y `check-a11y` (cabina, cabina-rutas y cabina-analisis) sin infracciones; escritorio y móvil sin scroll horizontal.

**Límites:** sin viajeros por ruta ni estación; en estaciones y túneles paralelos (Chamartín – Nuevos Ministerios) un eje puede recoger todas las líneas que entran; las filas sin trazado no se dibujan (semana del 7-12-2026: 8 filas, 87 trenes del miércoles; `analisis.json` · `mapa`); las caídas de fin de semana de Cercanías se leen por núcleo porque algunas líneas cambian de nombre el fin de semana.

## Auditoría de Cabina (22-11-2026), integrada sobre la ola 3 (25-11-2026)

La auditoría se hizo sobre la Cabina anterior a la ola 3 (#165). Al fusionar `main`, la base es la Cabina de la ola 3 y solo se conserva lo que esta no cubre:

- **Calidad en el capítulo 2** (`cabina.js` · `renderCalidad`, lee `capas/analisis.json`): espera en hora punta por núcleo de Cercanías y horas al día con trenes por servicio, con enlaces a cada lectura de `cabina-analisis.html`. Sin ese archivo, las dos tarjetas se ocultan.
- **Titular de Red** calculado en la página con `analisis.json` · `electrificacion.total` (semana del 7-12-2026: 34 % de la red sin catenaria → 8,1 % de los trenes·km de media y larga distancia); el de `build-cabina` queda como respaldo.
- **Precio (CNMC ds_24410):** se quita «sin IVA, media de todas las tarifas vendidas»: la ficha del catálogo (consultada el 22-11-2026) no lo dice y la nota metodológica no está publicada en el catálogo. Pendiente de confirmar con la CNMC.
- **Incidencias:** titular con conclusión, avisos activos por tipo y por núcleo, y el histórico mensual y el listado plegados. Detalle en `INCIDENCIAS.md`.
- **Enlaces al análisis** en las migas y en el índice de Cabina y en la Tabla de rutas.

Se descarta porque la ola 3 ya lo resuelve de otra forma: la tabla de calor de cobertura (curva interactiva con umbrales elegibles), el ranking de velocidad desde Madrid (selector origen–destino con ranking), los KPIs de calidad (KPIs rediseñados) y el rótulo de mercancías (capítulo de uso rehecho).

**Rehecho sobre `main` (6-12-2026):** la PR #166 se quedó 75 commits atrás; se portó su código y se regeneraron todos los datos con los generadores y la instantánea de GTFS del 6-12-2026 (semana del 7-12), incluido `servicios.json` (paso Python de `rutas-semanal.yml`), porque `test-cabina` exige la misma huella en servicios, rutas, oferta y Cabina. Adaptaciones a `main`: `build-cabina-analisis` casa la velocidad de `cabina.json` por identificador de capital (ahora hay una fila por sentido y la distancia es estimada sobre la red; la columna se rotula «por la red, estimada»); notas del método calculadas con los datos (sin cifras fijas de la semana antigua); cabecera y colores de `cabina-analisis` con el sistema de diseño y el tema oscuro de `main`. `oferta.capitales` conserva su forma; `capitales_trenes` es un campo nuevo.

## Lo esencial: resumen ejecutivo (09-12-2026)

Bloque `#esencial` justo después de los KPIs (`cabina.js` · `renderHallazgos`): cinco hallazgos, cada uno con la conclusión y su cifra, qué implica y el enlace al gráfico que lo respalda (Cabina o Análisis). Ninguna cifra está escrita a mano: salen de `cabina.json` y `analisis.json` cada semana.

1. Cobertura: población con estación de ≥ 10 trenes a ≤ 5 km y municipios grandes sin ella a 10 km → `#c-huecos`.
2. Concentración: peso de Cercanías en los trenes y % de estaciones con la mitad de las paradas → `#c-pareto`.
3. Velocidad por tipo de vía: medianas de alta velocidad y convencional, con p90 y p10 para mostrar que apenas se cruzan → `cabina-analisis.html#velocidad`.
4. Espera en punta: mediana de las líneas y extremos entre núcleos con tres líneas o más (con menos, la cifra es la de una sola línea) → `#c-q-espera`.
5. Electrificación: % de la red sin catenaria frente a % de los trenes·km de media y larga distancia sin ella, y el de los regionales → `#c-electrica`.

Las implicaciones son descriptivas (oferta programada); donde dependen de un dato (rangos de velocidad que no se cruzan, alta velocidad y Avant sin diésel), se comprueban en el código y, si dejan de cumplirse, el texto cambia. Sin `analisis.json` se muestran solo los hallazgos 1 y 2.
