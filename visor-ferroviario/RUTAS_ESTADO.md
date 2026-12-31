# Cabina · Rutas: estado del proyecto

Tabla de todas las rutas ferroviarias de viajeros de España, en una página propia (`cabina-rutas.html`) enlazada desde Cabina y desde el visor.
Última actualización: 21-11-2026 (rediseño de la tabla y fase 7: actualización semanal automática).

## Rediseño de la página (21-12-2026): manda sobre lo que se describe más abajo

- **Filtros** a todo el ancho de página, en dos filas y fijos arriba al bajar (`--bar-h` lleva su altura; de ella dependen la cabecera de la tabla y el alto del mapa). Por debajo de 1100 px queda la búsqueda y un botón «Filtros».
- **KPI** en una fila, los generales y los del mapa.
- **Análisis territorial** con MapLibre local (`vendor/`), sin teselas externas, más ancho que la página (hasta 1880 px), con zoom, pantalla completa y tema oscuro. Se carga solo al acercarse. Cinco lecturas: Cobertura (la inicial), Frecuencia, Conexiones, Trenes por tramo y Oferta por habitante. Se quitó «Puntualidad», que estaba vacía.
  Una sola gama de color por cantidad; categorías solo en Cobertura. Círculos con área proporcional. El titular y los KPI se recalculan con los filtros.
- **Trenes por tramo** (sustituye a «Rutas por tramo», 21-12-2026): contar rutas no medía la carga (Zaragoza salía por delante de Cercanías Madrid). Ahora el grosor crece con los trenes al día y el color va de arena a ciruela (de marrón a crema en oscuro), con cifras sobre el tramo más cargado de cada zona.
  Datos: `capas/rutas-tramos.json` (lo escribe `tools/build-cabina-analisis.mjs`; se descarga al abrir la lectura) trae por dónde pasa cada línea y sus trenes en cada intervalo y día; la página los suma con los filtros y el día.
  Media y larga distancia: el tren hace la ruta completa (el máximo coincide con el de la Cabina). Cercanías: trenes que recorren el intervalo, paren o no en sus estaciones. `build-rutas` guarda en `pasos` los trenes entre cada parada y la siguiente de cada tren, y el generador reparte cada paso por los intervalos que atraviesa. (La primera versión usaba el mínimo de paradas de las dos estaciones y perdía los semidirectos: −41 % en la C6 de Asturias.)
  No se usa `traces.carga` porque la mayoría de los trenes de la R2 no traen dibujo en el GTFS (39 de 265). El mapa de la Cabina usa los mismos `pasos`, así que las dos páginas dan la misma cifra (lo comprueba `check-heatmap`). `carga` queda solo como contraste.
- **Zonas:** casillas de provincias, municipios y nombres de estación; buscador «Ir a…»; ficha con provincia, comunidad, habitantes, densidad, estaciones y rutas (cada ruta salta a la tabla con `RutasTabla.show`).
- **Tabla de rutas** con tres lecturas (Oferta y horarios, Viaje y vía, Fiabilidad y precio; `t` en el hash), sin desplazamiento horizontal. Salidas del día en una franja que empieza a las 4:00: un tren de las 0:10 es el último, no el primero.
- **«Método y fuentes» se retiró** a petición de Borja; la atribución que exigen las licencias CC BY está en el pie.

## Mapas de calor (21-11-2026)

Panel integrado antes de la tabla, comparte sus filtros y carga los datos solo al pulsar «Cargar mapa de calor». SVG local con zoom, arrastre de ratón, desplazamiento con flechas y listado accesible. Sin nuevas dependencias.

- Concentración: rutas distintas por tramo IGN del recorrido inferido completo. Cercanías usa segmentos idénticos de los dibujos GTFS, en ambos sentidos; no se fusionan con IGN por proximidad. Los dibujos de línea pueden exceder el recorrido de un tren parcial. Se informa de rutas sin trazado.
- Frecuencia: trenes con parada por estación y día, contando una vez cada tren en cada estación.
- Conectividad: destinos directos distintos, dirigidos, presentes en un mismo tren ese día. Sin transbordos ni conexiones inventadas entre ramales.
- Cobertura: distancia geodésica desde el centro de la caja del polígono principal del municipio hasta una estación con servicio. Umbral 5/10/20/30 km; la población de los municipios cercanos no equivale a población con acceso real.
- Oferta por habitante: paradas programadas por provincia / población × 10.000. No estima demanda; conserva fecha y provisionalidad de la población. Asignación de estaciones por punto dentro del polígono provincial.
- Puntualidad: estado pendiente, sin valores simulados. Falta histórico de operación.

`tools/rutas/heatmap.mjs` genera patrones por ruta: contadores diarios de paradas y pares dirigidos origen-destino con máscara semanal. `tools/build-rutas.mjs` escribe `capas/rutas-actividad.json` junto con rutas y oferta; el workflow semanal publica los tres de forma conjunta. El navegador comprueba la misma semana de referencia y ofrece reintento si falla la carga.

Pruebas: `node tools/rutas/test-heatmap.mjs` y `node tools/rutas/check-heatmap.mjs` (Playwright y axe existentes). CI incluye ambas; la tarea semanal valida los agregados antes de publicar. `version-assets.mjs` incluye ahora la página de rutas.

## Decisiones de Borja (21-11-2026), a mantener

- **Alcance:** todo lo del visor + Cercanías de Renfe de todos los núcleos + OUIGO + iryo (GTFS comunitario, marcado «no oficial») + autonómicos (FGC, Euskotren, FGV).
- **OUIGO desde el PDF oficial, no desde su GTFS** (cambio aprobado el 21-11-2026): el GTFS del NAP es el plan de julio (36 trenes cada miércoles, sin la suspensión Madrid–Andalucía ni la programación de diciembre); el PDF «Horarios OUIGO 2026-2027» da 29 → 39 y llega a junio de 2027. Se usa el que ya integra el visor (`capas/horarios.json`).
- **Fila = relación por marca:** origen → destino por marca (Madrid → Barcelona AVE). En Cercanías, una fila por línea (C1, R2…).
- **Mes y año = estimación con semana tipo:** trenes de una semana real × 4,35 y × 52, siempre etiquetado «estimación». No recoge festivos ni cambios de horario.
- **Semana de referencia (24-12-2026):** la primera semana completa, desde la de hoy, que cubren todas las fuentes y no tiene festivos nacionales. Si no hay ninguna, la primera cubierta: `referencia.festivos` los lista, la página lo avisa y no se estima mes ni año.
- **Columnas extra:** vía e infraestructura (km, % AV, % electrificado, ancho), viajeros/plazas/precio (CNMC, por corredor), puntualidad y cancelaciones, velocidad y duración, y lo que se considere importante.
- **Filtros:** operador y tipo de empresa; servicio y marca; estación y territorio (origen, destino, intermedia, comunidad, provincia, núcleo); vía y corredor.
- **Por fila:** ver en el visor, desplegar horarios del día, exportar CSV (tabla filtrada), ordenar por columna y comparar 2-3 rutas.
- **Actualización:** automática semanal con una GitHub Action.
- **Sin imágenes de Renfe** (decisión de Cabina, 20-11-2026), salvo los **logos de operador en la tabla de rutas**, en gris (pedidos por Borja el 21-11-2026).

## Fuentes (comprobadas el 20-11-2026)

| Fuente | URL | Licencia | Notas |
|---|---|---|---|
| GTFS Renfe AV/LD/MD | `https://ssl.renfe.com/gtransit/Fichero_AV_LD/google_transit.zip` | CC BY 4.0 (data.renfe.com/legal) | Ya integrado. La mayoría de variantes, vigentes solo hasta el 24-01-2027. |
| GTFS Renfe Cercanías (todos los núcleos) | `https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip` | CC BY 4.0 | 277 rutas, 130.297 viajes, 1.167 paradas, con shapes. Vigencia de unos 30 días (20-11 a 19-12-2026). Prefijo de route_id = núcleo (10 Madrid y 51 Rodalies, comprobados; el resto, inferido). |
| GTFS-RT Renfe (LD y Cercanías) | `https://gtfsrt.renfe.com/trip_updates_LD.json` y siguientes | CC BY 4.0 | `tripId` casa con el GTFS estático. Para puntualidad hay que archivarlo. |
| Estaciones Renfe | `https://ssl.renfe.com/ftransit/Fichero_estaciones/estaciones.csv` | CC BY 4.0 | Actualizado el 20-11-2026. |
| OUIGO GTFS oficial | NAP 1515 (requiere login); espejo sin login en Mobility Database mdb-2785 | Licencia de datos abiertos del MITRAMS | **Descartado**: es el plan de julio de 2026 y no está al día (ver Decisiones). Se usa el PDF oficial. |
| iryo GTFS comunitario | `deryclem.github.io/iryo-gtfs/gtfs-iryo.zip` (mdb-3645) | CC BY 4.0 de la compilación (su `LICENSE.txt`): crédito a Clément Desouche (@deryclem) | No es oficial: sale de la web pública de iryo y no tiene relación con iryo. Servicio del 05-11-2026 al 11-12-2027. |
| Autonómicos (NAP) | FGC 1373, Euskotren 1062, FGV 967 y 966 | Licencia MITRAMS | La descarga exige cuenta y `ApiKey` del NAP. |
| CNMC: indicadores de viajeros | `https://catalogodatos.cnmc.es/datastore/dump/dd263746-a263-4aaa-8df3-4e31384168e1` (ds_24519_1; antes ds_24406_1) | **CC BY-SA 4.0** | Trimestral, desde 2016T1: viajeros, plazas, ingresos y tren-km por corredor, producto y operador (con iryo y OUIGO). |
| CNMC: cuotas LD AV y precio | ds_24521_1 (cuotas; antes ds_24408_1), ds_24523_1 (precio mensual; antes ds_24410_1), ds_24522_1 (precio trimestral) | CC BY-SA 4.0 | Precio solo en 5 trayectos Madrid–X. La CNMC renumeró sus conjuntos el 21-12-2026 al publicar el 3T 2026: los identificadores antiguos dan 404, con las mismas columnas y unidades (comprobado: 2T 2026, 8,69 millones de viajeros y 62,3 % de Renfe, igual que antes). |
| Puntualidad LD (comunitaria) | GitHub `josernalist/renfe-gtfsrt` | Repositorio **sin LICENSE**; los datos son de Renfe (CC BY) | Capturas cada 5 min desde el 23-03-2026. Antes de publicar un porcentaje, medir qué parte de los trenes cubre. |
| Histórico de GTFS | GitHub `elguardagujas/renfe-gtfs-archive` | Repositorio sin LICENSE; datos de Renfe (CC BY) | Volcado diario desde el 15-03-2026. |
| Estaciones por UIC | GitHub `trainline-eu/stations` | ODbL | Para unir operadores por código UIC. |

**Sin fuente pública:** puntualidad oficial descargable (Renfe la publica solo en Power BI), viajeros u ocupación por tren o relación, plazas por tren, flota por serie y datos reutilizables de Adif (solo PDF; el WFS bloquea el acceso).

## Plan por fases (cada una con su criterio de validación)

1. **Datos base** · `tools/build-rutas.mjs` → `capas/rutas.json`: Renfe AV/LD/MD, Cercanías (todos), OUIGO e iryo.
   - **Validación:** los trenes de Renfe y OUIGO del día de referencia cuadran con Cabina y el visor (2.223 + unos 29 el miércoles 18-11-2026); 3 líneas de Cercanías contrastadas a mano con el GTFS.
2. **Página** `cabina-rutas.html`: filtros, orden, buscador, horarios desplegables, CSV, comparar, enlace al visor.
   - **Validación:** axe sin infracciones, sin scroll horizontal a 375 px y carga en menos de 2 s.
3. **Vía, velocidad y duración** a partir de las aristas IGN (1.090 de 1.226 variantes las tienen).
   - **Validación:** las rutas sin trazado salen como «sin dato», no como 0.
   - **Pendiente de decidir:** cómo dar estos datos a las Cercanías de ancho ibérico, que no tienen trazado IGN.
4. **CNMC por corredor:** viajeros, plazas, ingresos y precio.
   - Atribución CC BY-SA visible en la página.
5. **Puntualidad y cancelaciones:** decidir entre el archivo comunitario (sin LICENSE) y un archivo propio del GTFS-RT oficial.
6. **Autonómicos (NAP).** Bloqueado hasta tener la cuenta y la ApiKey.
7. **GitHub Action semanal:** descarga, regenera y confirma; `--check` en la CI.

## Bloqueos y riesgos

- **Cuenta del NAP:** la tiene que crear Borja; la ApiKey irá como secreto del repositorio. Bloquea los autonómicos y la descarga oficial de OUIGO desde el NAP.
- **Licencias:** iryo CC BY 4.0 (compilación no oficial); CNMC CC BY-SA (los derivados se publican con la misma licencia); archivos de GitHub sin LICENSE.
- **Vigencia corta:** Cercanías unos 30 días, OUIGO GTFS hasta el 12-12-2026. Sin la Action semanal, la tabla se vacía.
- **Peso:** Cercanías son 130.297 viajes. Hay que agregarlos en el script, no en el navegador.
- **Otra sesión edita `cabina.*` y el visor:** la tabla va en archivos nuevos (`cabina-rutas.*`) para no pisar ese trabajo.

## Revisión de Cabina (21-11-2026): pendiente de corregir

- La tarjeta «Rutas del catálogo» cuenta 1.226 **variantes**; las relaciones reales son 735 (por marca). Hay que renombrar o recalcular.
- El enlace de estación centra el mapa pero no abre la ficha.
- Conviven dos catálogos de estaciones (1.020 de Renfe y 1.129 de los horarios).
- Cabina no tiene filtros, orden ni exportación: lo resuelve la tabla de rutas.

## Fase 1 terminada (21-11-2026): cómo se comprobó

`node --max-old-space-size=8192 tools/build-rutas.mjs --download` → `capas/rutas.json` (unos 520 KB): 744 filas, 1.482 estaciones; semana de referencia 23–29-11-2026 (miércoles 25-11).
Con `--hoy=2026-11-21` es reproducible. El lector de GTFS (`tools/rutas/gtfs.mjs`) no tiene dependencias; el de Cercanías necesita unos 4 GB de memoria.

| Fuente | Filas | Trenes el 25-11 | Comprobación |
|---|---|---|---|
| Renfe AV/LD/MD | 627 | 1.611 | Conteo independiente (calendar leído a mano): 1.611. El visor da 1.596 porque usa el GTFS del 16-11 y la tabla el del 21-11. |
| Cercanías (todos) | 70 | 4.209 | Conteo independiente: 4.228 = 4.209 + 19 viajes sin paradas u horas, que se excluyen y se anotan. Líneas comprobadas en laborable, sábado y domingo: C5 Madrid 253/210/209, R2S 143/136/136, C4 Asturias 69/65/65, C1 València 79/39/39, C1 Cantabria 44/25/17. |
| OUIGO (PDF) | 33 | 28 | Igual que el motor de Cabina tras corregirlo (unía los trayectos solo por la salida y contaba dos veces un Madrid–València; ahora une también por la llegada, como `stationDay`). |
| iryo | 14 | 60 | Sin otra fuente con la que contrastar (la CNMC solo da agregados trimestrales). |

**Hallazgos que hay que mantener:**
- El GTFS de Cercanías incluye las líneas de ancho métrico (Asturias C4–C8, Bilbao C4–C5, Cantabria C2–C3): ya no se usa el de FEVE por separado, para no contarlas dos veces.
- Se excluyen los autobuses de sustitución (`route_type 3`: 632 viajes el día de referencia).
- Mismo código de estación (5 cifras) en Renfe, Cercanías e iryo; la tabla une los operadores por ese código.
- En Cercanías, los extremos de cada fila son el recorrido más frecuente del día, no el nombre oficial. La C1 de Madrid se llama «Príncipe Pío – Aeropuerto-T4», pero hoy circula Chamartín ↔ Aeropuerto T4 (142 de 144 trenes). El nombre oficial va en `linea`.
- Comunidad por coordenadas (NUTS 2 de GISCO). Las estaciones de costa que quedan fuera del polígono generalizado se asignan a la región más cercana (≤ 3 km). Las terminales de frontera (La Tor de Querol, Cerbère, Valença) van marcadas a mano como «Fuera de España».
- Provincia del catálogo de Renfe; 461 estaciones que no están en él la toman de la estación más cercana del catálogo (≤ 40 km, misma comunidad). 12 se quedan sin provincia (la R3 del Ripollès).
- La iryo y la Renfe de la tabla siguen programando Madrid–Andalucía, aunque `servicios.meta` lo da por suspendido tras Urda: hay que anotarlo en la página.

**Formato de `capas/rutas.json`:** `referencia`, `fuentes` (vigencia, licencia, excluidos), `totales`, `notas`, `estaciones` (`k` código, `n` nombre, `c` coordenadas, `ca` comunidad, `pr` provincia) y `rutas`. Campos de cada ruta:
- identidad: `id`, `src`, `op`, `emp`, `fam`, `marca`, `nuc`, `color`, `o`/`d` (índices de estación) y `linea`;
- trenes: `lab`, `sab`, `dom`, `sem`, `mes`, `anio` y `dias` (lunes a domingo);
- horario: `pri`/`ult` (minutos), `dur`/`durMin`, `par` y `sal` ([minuto, estación de origen] del miércoles);
- estaciones y números de tren: `est` (todas las estaciones) y `num`;
- vigencia: `desde`/`hasta`.

## Fase 2 terminada (21-11-2026): la página

`cabina-rutas.html` + `cabina-rutas.css` (sobre `cabina.css`) + `cabina-rutas.js`. Lee `capas/rutas.json`; no calcula horarios en el navegador.
- **Filtros:** búsqueda por palabras (estación, ruta, línea o número de tren; cada palabra por separado), operador, tipo de empresa, servicio, marca o línea (según el servicio), núcleo, comunidad, provincia (según la comunidad), mínimo de trenes al día y «solo con trenes la semana de referencia». Comunidad y provincia filtran por cualquier parada de la ruta.
- **Tabla:** las columnas se ordenan (`aria-sort`), se muestran 50 filas más cada vez, barra de datos en «Semana». En pantallas estrechas se ocultan columnas (en móvil quedan Ruta, Laborable y Semana; el servicio va bajo el nombre).
- **Detalle desplegable:** salidas del miércoles agrupadas por estación de origen, trenes de lunes a domingo, servicio, operador, nombre oficial de la línea, duración, paradas, vigencia, números de tren, estaciones, fuente y enlace al visor.
- **Visor:** rutas con `{t:'services', r:'c:<origen>>c:<destino>'}` y líneas de Cercanías con `{t:'transit', ls:['renfe-<núcleo>-<línea>']}`.
- **Comparar:** hasta 3 rutas en una barra fija abajo. **CSV:** la selección filtrada, UTF-8 con BOM y `;` (Excel en español), con la nota de la semana de referencia.
- **Estado en el hash:** `#q=…&op=…&s=sem-` para compartir la vista.
- **Enlaces de entrada:** botón «Rutas» en la cabecera del visor y «Tabla de rutas» en el índice de Cabina. La tarjeta de Cabina «Rutas del catálogo» pasa a «Recorridos del catálogo», porque contaba variantes de paradas, no rutas, y enlaza a la tabla.

**Comprobado:**
- **Cifras:** 744 rutas. El total del laborable de la página (5.908) es la suma exacta de las cuatro fuentes (1.611 + 4.209 + 28 + 60).
- **Filtros, orden, búsqueda, despliegue y paginación:** probados en Chromium. La búsqueda queda en la URL.
- **Enlace al visor:** la ruta Barcelona-Sants → Madrid-Puerta de Atocha rellena origen y destino, sin errores de JavaScript.
- **CSV:** 700 líneas con BOM.
- **Carga:** de 0,4 a 0,6 s.
- **Pantalla:** sin scroll horizontal a 375 px, y a 1.280 px la tabla cabe sin scroll interno. La cabecera del visor mide lo mismo con el botón nuevo (148 px en móvil y 76 en escritorio).
- **Comprobaciones:** `check-a11y` sin infracciones en `cabina-rutas.html`, `cabina.html` e `index.html`; `check-links`, `version-assets --check`, `build-mapa --check` y `build-en --check`, sin incidencias.

**No comprobado:** el aspecto con el panel del navegador visible (las pruebas se hicieron en Chromium sin ventana).

## Fase 3 terminada (21-11-2026): vía, velocidad y duración

`tools/build-rutas.mjs` (función `viaPorRuta`) añade a cada ruta `via` = {km, av, el, elSin, ancho, anchos, tipo, vel, velMax, fuente, variante | incompleto}.

**Cómo se calcula:**
- **Renfe AV/LD/MD, OUIGO e iryo:** recorrido IGN inferido de la variante de `servicios.json` con los mismos extremos. Se prefiere la de la misma marca; si no la hay, cualquiera, porque OUIGO e iryo usan las mismas vías. La red sale de `tools/rutas/red.mjs`, módulo común con Cabina que aplica las mismas correcciones que el visor (`ancho.json` y el relleno de Adif).
  - Tipo de vía: alta velocidad si al menos el 80 % de los km lo es; mixta, entre el 20 y el 80 %; convencional, por debajo.
  - Electrificación: electrificada desde el 95 %; sin electrificar hasta el 5 %; sin dato si al menos la mitad de los km no lo tiene.
- **Trazado incompleto (68 rutas, p. ej. Medina–Valladolid u Oviedo–Llanes):** si la variante tiene tramos pendientes, o si el trazado mide menos que la línea recta entre los extremos, la ruta queda sin km ni velocidad. Es mejor eso que una cifra falsa: Oviedo–Llanes salía con 54 km y en línea recta son 88.
- **Cercanías:** el GTFS da un único dibujo por línea (`shapes.txt`), no por tren. Los km de cada tren son la distancia a lo largo de ese dibujo entre su primera y su última parada, y se usa la mediana de los trenes que van de extremo a extremo. Con la longitud del dibujo entero salía la R13 a 516 km/h.
  - Ancho métrico si al menos el 80 % de las estaciones son de las Cercanías métricas del visor; el catálogo de Renfe no las marca todas.
  - Tipo de vía y electrificación: sin dato.
- **Velocidad:** km ÷ duración mediana del día, más la del tren más rápido.

**En la página:**
- columnas «Km» y «Km/h», que se ocultan en pantallas estrechas;
- filtros de tipo de vía, ancho y electrificación;
- línea «Vía» y «Velocidad media» en el detalle;
- las mismas columnas en el CSV y en la comparación.
- «Paradas» y «Mes*» se ocultan por debajo de 1.500 px (siguen en el detalle y en el CSV) para que la tabla quepa sin scroll interno.

**Comprobado:**
- **Distancias** (con las oficiales entre paréntesis): Madrid–Barcelona AVE 624 km (621), Madrid–Sevilla 469 (471), Madrid–València 396 (391), Madrid–Málaga 511 (513). iryo y OUIGO Madrid–Barcelona: 624 y 620 km.
- **Cobertura:** 655 rutas con km, 68 con trazado incompleto y 22 sin dato.
- **Ancho métrico** en las líneas de la fase 1, más Cartagena, Ferrol y León.
- **Página:** sin errores en Chromium a 1.440, 1.280 y 375 px, y sin scroll interno de la tabla.
- **Comprobaciones:** `check-a11y` sin infracciones en `cabina-rutas.html` y `cabina.html`; `check-links`, `version-assets`, `build-mapa`, `build-en` y `build-cabina --check`.

**Pendiente:** el filtro por corredor (Hermes o TEN-T) no está hecho. Habría que cruzar el recorrido de cada variante con `corredores.geojson` (tramos Hermes) o con `tramos-ten-t.geojson`.

## Fase 4 terminada en la tabla (21-11-2026): CNMC por corredor

`tools/build-cnmc.mjs --download` → `capas/cnmc.json` (7,5 KB). Se publica con la licencia CC BY-SA 4.0 de la CNMC.
- **Fuente:** datastore de catalogodatos.cnmc.es (UTF-8, punto decimal), conjuntos ds_24521 (viajeros y plazas por corredor y operador), ds_24519 (viajeros-km y plazas-km) y ds_24523 (precio mensual); hasta el 21-12-2026 eran ds_24408, ds_24406 y ds_24410.
- **Por corredor y operador, para 2025 y los últimos 4 trimestres:** viajeros, plazas, cuota y ocupación (viajeros-km ÷ plazas-km).
- **Ocupación de los 5 corredores juntos**, serie trimestral de la cuota de Renfe, viajeros por año y precio medio de 2025 por trayecto y producto. Para el precio solo vale 2025 completo: la CNMC cambió el método en el 1T 2026.
- **El formato de `cnmc.json` está pactado con la sesión de la ola 2 de Cabina**, que lo lee desde `build-cabina`: no cambiar claves sin avisar.

**En la tabla:**
- Cada ruta de alta velocidad comercial (AVE, AVE Euromed, Avlo, iryo, OUIGO) con Madrid en un extremo se asigna al corredor de la ciudad del otro extremo. Solo cuentan las ciudades de la propia línea hasta la cabecera (`corredor_regex`), y Córdoba va al corredor del destino final.
- Columna «Ocup. %» (se oculta por debajo de 1.200 px), filtro «Corredor de la CNMC», bloque «Corredor según la CNMC» en el detalle, y las mismas cifras en la comparación y en el CSV, con la nota de licencia.
- Rutas asignadas: Alicante 8, Barcelona 10, Málaga/Granada 8, Sevilla 6, València 14.
- Las columnas «Paradas», «Mes*», «Operador» y «Primero – último» ya no salen nunca en la tabla, porque el contenedor no pasa de 1.150 px. Siguen en el detalle, en la comparación y en el CSV.

**Comprobado:**
- Contraste con `manual-ferrocarriles/mapa/investigacion-cabina/ola2/resultados.json`, que salía de las copias en cp1252 y se validó contra la nota de prensa de la CNMC del 17-07-2026. Cuadran todos: viajeros 2025 por corredor, cuota y ocupación por corredor y operador, ocupación de los 5 corredores y viajeros anuales.
- Tabla sin scroll interno de 1.920 a 375 px.
- `check-a11y`, `check-links`, `version-assets`, `build-mapa`, `build-en` y `build-cabina --check`, sin incidencias.

**Reparto con la otra sesión (21-11-2026):** esta sesión lleva `cnmc.json` y la tabla de rutas. La sesión «Diseño responsive y mejoras de contenido» lleva la ola 2 de Cabina (`cabina.*`, `build-cabina.mjs` y su propio `tools/build-cabina-mercado.mjs` para INE, mercancías y Eurostat), y lee la CNMC de `cnmc.json`.

## Rediseño de la tabla (21-11-2026)

- **Operador con logo en gris** (`img/operadores/*.svg`, trazados de Wikimedia Commons, dominio público, con un solo color `#6b7486`): Renfe, Avlo, iryo y OUIGO. Avlo es marca de Renfe pero lleva su logo. Se comprobó que la geometría coincide número a número con los SVG originales.
- **Color de fila por operador** (tinte del 4 % y filete a la izquierda): Renfe `#5b064b`, Avlo `#bc8fb3`, iryo `#ce0511`, OUIGO `#e50a70`. El color nunca va solo: el logo con su `alt` dice lo mismo.
- **Provincias**: el CSV de estaciones de Renfe viene en Latin-1 y se leía como UTF-8 («A Coru�a»). `build-rutas` lo detecta; las bilingües, en castellano (Alicante, Castellón, Valencia, Álava) y «Desconocido» pasa a sin dato. Las de nombre oficial único se dejan así (A Coruña, Bizkaia, Gipuzkoa, Girona, Lleida, Ourense). Al regenerar solo cambiaron las provincias (362 estaciones) y la fecha; `oferta.json` cambia por lo mismo.
- **KPIs**: «Rutas» con barra del % del total; «Trenes en un día laborable» y «Trenes en una semana» explican que son sumas de las rutas filtradas y qué días cubren.
- **Tabla**: página a 1.820 px como máximo, ruta en una línea (en Cercanías la línea y el núcleo van en Servicio), divisorias en el bloque de tiempo (| laborable sábado domingo | semana mes año |) y cortes de columnas calculados con la anchura real (ruta de hasta ~520 px). Sin desbordamiento de 1.920 a 375 px; solo las 3 rutas más largas (Bilbao/Santiago ↔ Chamartín) piden desplazamiento entre 641 y 975 px.

## Fase 7 (21-11-2026): actualización semanal automática

`.github/workflows/rutas-semanal.yml`, los lunes a las 04:23 UTC y a mano con «Run workflow».
- **Pasos:** `build-rutas --download` → `build-cnmc --download` → `build-cabina` → `tools/rutas/sanity.mjs` → `build-cabina --check`, `check-links` y `version-assets --check` → commit en `main` como github-actions[bot], solo si cambian `rutas.json`, `oferta.json`, `cnmc.json`, `cabina.json` o `cabina.html`.
- **Control de cordura** (`tools/rutas/sanity.mjs`, frente a `HEAD`): no publica si una fuente pierde más del 40 % de los trenes de un laborable o más del 30 % de las rutas, si Cabina pierde más del 40 % de los trenes, si la CNMC no trae 5 corredores o si su último trimestre retrocede.
  - **Por núcleo de Cercanías** (09-12-2026): no publica si un núcleo con al menos 50 trenes a la semana pierde más del 40 % de ellos, o si se queda sin ningún tren un día que antes tenía al menos 20.
  - **Por qué:** el GTFS del 25-11 no traía trenes de Rodalies de lunes a viernes del 30-11 al 04-12, y el control por fuente no lo frenaba (Cercanías solo bajaba un 18 %).
  - **Festivos:** no se compara cada día con el mismo día anterior, así que un festivo entre semana no lo hace saltar.
  - **Comprobado** con los datos actuales (pasa), con esa caída de Rodalies simulada (falla) y con un festivo en martes simulado (pasa). El resumen (tabla por fuente con «horarios hasta») sale en la página de la ejecución.
- **Si falla algo,** el job queda en rojo, no se sube nada y GitHub avisa por correo. Los datos publicados siguen siendo los de la semana anterior.
- **Reactivación:** el último paso reactiva el propio workflow, como `supabase-keepalive.yml`, para que GitHub no lo apague tras 60 días sin actividad.
- **Memoria:** 6 GB para Node (en local, build-rutas y build-cabina pasan con 3 GB).
- `main` no tiene protección de rama, así que el bot puede subir directamente.

**Comprobado en local:** el control pasa con los datos actuales y falla (código 1) si se simula la caída de Cercanías a 100 trenes. Mapa del repositorio regenerado, `check-links` y `version-assets --check` sin incidencias.
**Comprobado en GitHub (21-11-2026, ejecución 44907670673):** todos los pasos en verde; las descargas desde el runner funcionan y el control de cordura pasa (mismos trenes y rutas por fuente). El bot confirmó un commit, pero solo por la fecha de descarga (`downloaded`) en `fuentes`: se ha quitado de `build-rutas`. La segunda ejecución volvió a confirmar porque Renfe da un `Last-Modified` distinto en cada servidor (segundos de diferencia) y republica a diario: tampoco va ya a `rutas.json`. Las dos fechas quedan solo en `.cache/rutas/meta.json`; la vigencia de cada fuente sigue en `from`/`to`.

**Coordinación:** cuando se fusione la ola 2 de Cabina, el workflow tendrá que ejecutar también `tools/build-cabina-mercado.mjs` si sus datos deben refrescarse (lo decide esa sesión).

## Siguiente tarea

- **Fase 6: operadores autonómicos (FGC, Euskotren, FGV).** Bloqueada hasta que Borja cree la cuenta del NAP y su ApiKey.
- **Pendiente de la fase 3:** el filtro por corredor Hermes o TEN-T.


## Corrección del análisis territorial y tablas (21-11-2026)

- Cada modo dispone de tabla específica con ordenación, búsqueda, selección, paginación y CSV. La selección de tabla centra el mapa; la del mapa detalla la entidad y sus rutas. La concentración resuelve el segmento concreto en el clic, con operadores y longitud en metros.
- Frecuencia y conectividad combinan halos de intensidad y puntos consultables; las leyendas tienen umbrales fijos entre filtros y días.
- Cobertura solo peninsular. Canarias, Ceuta y Melilla no entran en distancias ni indicadores. Baleares queda explícitamente fuera del catálogo, sin afirmar que no tenga trenes.
- Asignación de estaciones a municipios por punto dentro del polígono (preselección por caja). Un municipio con estación y servicio se identifica como tal, con distancia municipal convencional 0. Se distinguen estaciones sin servicio seleccionado, proximidad al umbral y falta de estación próxima. Las estaciones se superponen al mapa municipal.
- El punto representativo para distancia usa el centroide del polígono principal si cae dentro; en otro caso, un punto de su contorno. No es ubicación de población ni acceso viario. Los habitantes de municipios no se equiparan a población cubierta.
- Pruebas de regresión: municipios gallegos con estación reconocidos (72 con este catálogo), Canarias fuera del cálculo, clic de tramo, rutas asociadas, tabla, CSV, conectividad con valores reales, vacío, filtros y accesibilidad.

## Buscador y actualización de horarios (28-11-2026)

- La primera opción se marca como «Recomendada». La búsqueda conserva alternativas por llegada, salida y número de trenes. Ordena por llegada desde la hora solicitada más 15 minutos de penalización por cambio; esa penalización no altera las horas ni la duración mostradas. Un ahorro pequeño no fuerza varios transbordos.
- `transfers.txt` aporta mínimos, conexiones coordinadas y prohibiciones, incluidas reglas por tren, ruta y estación principal. Sin un tiempo publicado se usa un margen estimado de 10 minutos, ampliado cuando hay un desplazamiento entre estaciones. La ficha distingue mínimo publicado y estimado. Se conservan los permisos de subida/bajada y las conexiones que cruzan medianoche.
- `tools/rutas/fuentes.mjs` valida las fuentes, conserva ETag y SHA256 y reutiliza los originales y su procesado cuando no cambian. La caché procesada se invalida si cambia el ZIP o el lector. HTTP fallido, HTML, ZIP truncado y tablas incompletas conservan la copia válida anterior; si no existe, el proceso falla expresamente.
- `tools/rutas/horarios.mjs` empareja cada horario con la secuencia exacta de paradas y permisos de una variante del atlas. Registra recorridos sin correspondencia o ambiguos, en vez de inventar trazados. Conserva los calendarios y la edición del PDF de OUIGO. Los operadores y recorridos que aún carecen de trazado siguen pendientes de su integración cartográfica.
- `tools/build-rutas.mjs --download` actualiza también `horarios.json` y `actualizacion-horarios.json`. Los derivados se validan antes de sustituir el lote; un error de escritura revierte los archivos anteriores. La tarea semanal conserva `.cache/rutas` entre ejecuciones. La fecha de comprobación no sustituye a la fecha de descarga de la última edición válida; el buscador muestra un aviso fechado cuando se usa esa copia por fallo de actualización.
- Actualización independiente del buscador: `node --max-old-space-size=6144 tools/visor/actualizar-horarios.mjs --download`. Sin `--download` utiliza los originales validados de `.cache/rutas`. Con entradas idénticas reutiliza el horario generado.
- Comprobaciones: `node --test tools/visor/test-ruta.mjs tools/rutas/test-fuentes.mjs tools/rutas/test-horarios.mjs`; `node tools/visor/check-ruta.mjs` (Playwright, mismo entorno que el resto de pruebas de interfaz). Incluyen una comparación con enumeración independiente de redes pequeñas y los estados de recomendación, transbordo, copia anterior, error, teclado y móvil.

## Trenes contados una sola vez y una cifra por tramo (06-12-2026)

- **Doble conteo corregido.** Los regionales y media distancia que circulan dentro de un núcleo (Zaragoza C1, Rodalies R11-R17, RT2, R2N, RL3, RL4, Valencia C2 y C6, Madrid C8a…) vienen en el GTFS nacional y en el de Cercanías, y `build-rutas.mjs` los sumaba dos veces. `withoutDuplicates` los une: mismo número (el de Cercanías va en el `trip_id`, «5142X34562R11») y al menos una parada a la misma hora, o con otro número, al menos 3 paradas a la misma hora que sean la mitad del recorrido más corto. Se conserva la copia nacional y se quitan solo los días que coinciden. Cifras del laborable 09-12-2026: 316 trenes de Cercanías eran duplicados (Cabina pasa de 5.931 el 02-12 a 5.746; el resto de la diferencia es el cambio de semana y de edición). Validación: de los 159 pares con número distinto, 143 coinciden en todas las paradas comunes con ≤ 2 min y 16 en todas menos una. Pruebas: `tools/rutas/test-duplicados.mjs`. Quedan 6 casos de Sevilla C3 de 3 paradas que comparten 2 con un regional; no se unen.
- **Pendiente, no es un error de cruce:** dentro del propio GTFS nacional hay 158 pares de trenes con números distintos que comparten paradas y horas (p. ej. 00190 y 37090): parecen trenes acoplados o que cambian de producto. Contar trenes o servicios comerciales es una decisión de definición; hoy se cuentan como servicios.
- **Una sola cifra de trenes por tramo.** Las fichas de tramo y de corredor TEN-T usaban `forEdge` (sin OUIGO, iryo ni Cercanías de ancho ibérico) y el grosor del mapa usaba `trafico-tramos.json`: dos cifras distintas en el mismo punto. Ahora las fichas usan `AtlasCapas.trafficFor`, la cifra del grosor, con su alcance escrito (estimación por recorrido representativo). Con los mismos trenes, el recorrido representativo difiere del de cada variante en el 20 % de los km (mediana de la diferencia, 11 %): por eso se etiqueta como estimación.
- **Horas imposibles en la fuente.** El GTFS nacional del 06-12-2026 trae el 15045 (enero de 2027) saliendo de 73100 a las 19:59 tras llegar a las 18:57. `horarios.mjs` abortaba toda la actualización; ahora descarta ese viaje y lo cuenta en `coverage.<fuente>.incoherent`.

## Correcciones de la auditoría: km, provincias y OUIGO (09-12-2026)

Vienen de la auditoría del 21-11 (PR #163, cerrada). No incluyen cortes ni incidencias, que `main` resuelve con `capas/cortes.json` y `capas/incidencias.json`. Solo cambia `tools/build-rutas.mjs`; los datos los regenera la tarea semanal. Para comprobarlo, las dos versiones del script se ejecutaron sobre la misma descarga del 09-12, con `--hoy=2026-11-30`, es decir, la semana del 14-12.

- **OUIGO.**
  - `OUIGO_ERRATAS` corrige las erratas del PDF y de su lectura en `horarios.json`. El script falla si una errata no encuentra su registro. (Desde el 31-12-2026 esas correcciones están en `tools/visor/servicios/preparar_horarios.py`, y las usan Rutas y el buscador.)
  - Se unen los trenes que el PDF parte en dos, por ejemplo Madrid 19:05 → Córdoba + Córdoba 20:53 → Málaga.
  - Frente a una reconstrucción independiente del PDF, la semana del 14-12 pasa de 24 de 34 filas y 270 de 282 trenes-día a 30 de 30 y 282 de 282.
- **Km.**
  - `bridge` une por la red IGN los trozos de la variante. `main` ya había cerrado la mayor parte de los huecos en `servicios.json`, así que ahora solo suma de 1 a 3 km en 56 rutas.
  - Hay controles nuevos, con el motivo en `via.motivo`: km por debajo de 1,02 × la recta, ida y vuelta que comparten al menos el 90 % de la vía y difieren más de un 5 %, velocidad imposible y trazado a más de 2 km de un extremo.
  - Con esos controles, 22 rutas pasan a «sin km», en vez de dar una cifra imposible. Ejemplos:
    - Lugo–Ourense: 80 km con 79 en línea recta, cuando el tren va por Monforte.
    - Córdoba–Villarrubia: 12 km, igual que la recta.
    - Lleida–Barcelona França: 148 en un sentido y 161 en el otro.
- **Provincias.** Las estaciones que no están en el catálogo de Renfe toman la provincia del municipio del INE (`demografia.json`), y la comunidad sale de la provincia.
  - Cambian 18 estaciones: Orduña y otras cinco de Álava a Bizkaia; el Maresme y Osona de Girona a Barcelona; Cunit, a Tarragona; Vegadeo, de Galicia a Asturias.
  - Torelló deja de estar sin provincia.

## Cancelaciones y retrasos en tiempo real (09-12-2026)

Rehecho sobre `main` a partir de la PR #163, que se cerró: usa `capas/cortes.json` y no duplica nada. No confundir con `capas/incidencias.json`, que guarda los avisos de Cercanías de Cabina (`INCIDENCIAS.md`).

- **Archivo propio:** `.github/workflows/retrasos-rt.yml` ejecuta `tools/rutas/retrasos.mjs` cada 5 minutos.
  - Captura `trip_updates` de AV/LD/MD y de Cercanías.
  - Una vez al día, a partir de las 03:30, crea el programa del día con el GTFS de ESE día.
  - El estado vive en la caché de Actions. Los GTFS se borran al crear el programa, para no subir 130 MB a la caché cada 5 minutos.
  - Hace como mucho un commit al día: `capas/retrasos/AAAA-MM.json` (un vector por ruta y día) y `capas/retrasos.json` (agregados de 1, 7, 30 y 365 días).
  - No usa ningún modelo de IA.
- **Misma fila que la tabla:** `build-rutas` exporta `trenesRenfe` (sin CHARTER, sin autobuses de sustitución, sin las copias de Cercanías de trenes del GTFS nacional) y `claveRuta`, y la tabla las usa igual. Lo genera byte a byte igual que antes. El programa del 09-12 tiene 5.647 trenes y todos caen en una fila de `rutas.json`.
- **Cortes:** se aplican con la regla de `tools/visor/anotar-taxonomia.mjs` (`cruza`, ahora exportada) y en las fechas de cada corte.
  - Con `aplicar: true`, el tren no cuenta como programado (`sup`).
  - Con `aplicar: false`, sigue contando y se anota en `doc`. Hoy, Madrid–Andalucía: 99 trenes el 09-12.
- **Definiciones:** las de la validación del 21-11 (ver «Incidencias en tiempo real»).
  - **Visto:** al menos 2 capturas en circulación.
  - **Cancelado:** al menos 2 capturas CANCELED y ninguna en circulación después de salir.
  - **Contradictorio:** cancelado y en circulación a la vez; cuenta como visto.
  - **Retraso:** el último que informa el feed.
  - **«Sin dato»:** no es una cancelación.
  - **Día válido:** al menos el 90 % de las capturas entre las 04:00 y las 24:00, y ningún hueco de más de 30 minutos.
- **Página:** bloque «Cancelaciones y retrasos en tiempo real» en el detalle de cada ruta, en la comparación y en el CSV. No se añaden columnas a la tabla, para no cambiar su diseño. iryo y OUIGO salen como «sin tiempo real».
- **Pruebas:** `node --test tools/rutas/retrasos.test.mjs` (reglas, validez del día, agregados y cortes), incluida en `checks.yml`.
- **Pendiente:**
  - La tarea empieza al fusionar en `main`, y el primer día aparece a la mañana siguiente.
  - Los trenes de 00:00 a 03:30 no se siguen.
  - Las cifras de cancelados y retrasos no se pueden contrastar con una fuente oficial: Renfe no publica la puntualidad en datos abiertos.

## Cancelaciones y retrasos: la captura pasa a Supabase (11-12-2026)

**Problema.** Del 09-12 14:23 al 11-12, el programador de GitHub lanzó solo 3 veces la tarea de cada 5 minutos, una cada unas 15 horas. Ningún día podía llegar al mínimo de capturas, y el 10-12 se cerró con 2 y quedó como no válido, como debía. Además, el paso de publicar fallaba cuando aún no existía `capas/retrasos/`, porque `git add` de una ruta inexistente da error.

**Arreglo (decisión de Borja: Supabase con pg_cron).**
- **Captura:** la Edge Function `supabase/functions/retrasos-captura` se lanza con pg_cron cada 5 minutos, con el mismo patrón y el mismo secreto que calendario-sync e interview-intel.
  - `public.rt_anotar()` suma, por viaje y día operativo (de 04:00 a 04:00): capturas en circulación, capturas canceladas y el último retraso de la última captura en circulación.
  - Cada captura deja una fila en `rt_capturas`. No cuenta si falla, si el feed tiene más de 15 minutos, si repite cabecera (feed congelado) o si no trae ningún tren en circulación.
  - Tablas de lectura pública: son datos de Renfe con CC BY 4.0. Escribe solo la función.
  - Se borran a los 21 días: `rt_limpiar()`, los lunes.
  - SQL: `supabase/retrasos.sql`; para deshacerlo, `retrasos-rollback.sql`.
- **Programa y cierre:** `.github/workflows/retrasos-diario.yml`, cada hora.
  - `retrasos.mjs programa` crea el programa de hoy con el GTFS de hoy. Los trip_id cambian cada día, así que no se puede rehacer después.
  - `retrasos.mjs cierre` cruza los días terminados con la captura de Supabase, leída con la clave pública y paginada, y publica.
  - Basta un pase entre las 03:30 y las 24:00 para tener programa. Si no hay ninguno, ese día no se publica.
- **Definiciones con contadores por día:**
  - **Visto:** al menos 2 capturas en circulación y la última después de la hora de salida.
  - **Cancelado:** al menos 2 capturas canceladas y ninguna en circulación después de salir.
  - **Contradictorio:** cancelado y en circulación a la vez; cuenta como visto.
  - **Retraso:** el de la última captura en circulación.
  - **Día válido:** al menos el 90 % de las capturas entre las 04:00 y las 24:00, y ningún hueco de más de 30 minutos.
- **`retrasos-rt.yml`:** queda solo para los avisos de Cercanías (`tools/avisos/avisos.mjs`, otra función). **Los avisos tienen el mismo problema de frecuencia:** su diseño pide 288 capturas al día y GitHub lanza la tarea unas pocas veces. Habría que llevarlos también a pg_cron.

**Comprobado:**
- **Edge Function:** `deno test` (3/3) y `deno check`, y lectura del feed real (76 viajes en AV/LD/MD y 136 en Cercanías a las 23:28 del 11-12).
- **Reglas:** `node --test tools/rutas/retrasos.test.mjs` (7/7).
- **Punta a punta:** cierre con un Supabase simulado (programa real del 09-12 con 5.647 trenes; 3.765 viajes con dato, paginados): las cifras cuadran con las que se simularon.

**Desplegado en Supabase (11-12-2026, 22:35 UTC), proyecto area-privada:**
- **Base:** migraciones `retrasos_captura` y `retrasos_rt_dia_search_path`, con las tablas y funciones de `supabase/retrasos.sql`.
- **Función:** `retrasos-captura` desplegada sin verificación de JWT; comprueba ella misma el secreto `CRON_SECRET`.
- **Cron:** `retrasos-captura` (`*/5 * * * *`) y `retrasos-limpiar` (`41 4 * * 1`).
- **Comprobado:**
  - una llamada sin secreto da 401;
  - una captura lanzada con pg_net anota 70 viajes de AV/LD/MD y 117 de Cercanías;
  - con la clave pública se puede leer, pero ni llamar a `rt_anotar` ni insertar;
  - el análisis de seguridad de Supabase no señala nada de estas tablas tras fijar el `search_path` de `rt_dia`.

## Validez del día: la madrugada sin trenes (14-12-2026)

**Problema.** AV/LD/MD no tenía ningún día válido: una captura sin ningún tren en circulación se descartaba como fallo, y antes de las 05:00 no hay trenes. El 12-12 quedaba un hueco de 65 min y el 13-12 uno de 85.

**Cambio.** Esa captura cuenta si el programa del día no tenía ningún tren de ese feed en marcha a esa hora. Los errores de descarga y de formato siguen sin contar, y el umbral de 30 min no cambia.

**Recalculado.** Solo la validez del 12 y el 13; los vectores por ruta no cambian. El programa se rehízo con el GTFS local del 10-12, porque el de cada día ya no se conserva; la regla antigua, con esas capturas, reproduce las cifras publicadas.
- 12-12: válido (hueco de 20 min).
- 13-12: **sigue sin validez** en AV/LD/MD (hueco de 40 min). Había entre 1 y 3 trenes en marcha sin aparecer en el feed hasta las 05:25.

**Pendiente de decidir.** Tratar también como esperada la captura vacía con menos de 5 trenes en marcha (Renfe solo informa de una parte). Es un umbral elegido mirando tres días.

## Avisos de Cercanías: la captura pasa a Supabase (23-12-2026)

**Problema.** `capas/avisos/indice.json` mostraba entre 1 y 6 capturas al día de 288 esperadas, y ningún día era válido: el programador de GitHub no lanzaba la tarea de 5 minutos (el mismo fallo que ya tuvieron los retrasos, 11-12-2026).

**Diseño.** La función no interpreta nada; las reglas siguen en un solo sitio (`tools/avisos/avisos.mjs`).
- **Captura (Supabase):** Edge Function `avisos-captura` (pg_cron, cada 5 min) descarga `alerts.json`, lo reduce a los campos que lee `leerFeed` (id, un texto, líneas, estaciones y periodos) y lo guarda con su huella en `rt_av_cuerpos` (un cuerpo por huella) y la captura en `rt_av_capturas`. SQL: `supabase/avisos.sql`; revertir: `avisos-rollback.sql`. Lectura pública, escritura solo de la función. Retención de 14 días (`avisos-limpiar`, lunes).
- **Reproducción (GitHub):** `node tools/avisos/avisos.mjs reproducir` (cada hora, `retrasos-rt.yml`) lee las capturas posteriores a `estado.reproducido` y las pasa por `leerFeed` y `anotar`, igual que hacía la captura directa. Sin marca (primera vez o caché perdida) empieza el día siguiente al último archivado, para no contar dos veces un día cerrado.
- **Comprobado:** el feed reducido da exactamente lo mismo en `leerFeed` que el completo (con 12 avisos reales de Renfe, `tools/avisos/muestras/`), y reproducir equivale a anotar directamente (`node --test tools/avisos/avisos.test.mjs`, 16 pruebas). Con Supabase real: 1 captura → 67 avisos abiertos; una segunda ejecución no repite nada.

**Qué no hay.**
- Los días anteriores al 23-12 no se recuperan: los avisos no se pueden reconstruir hacia atrás.
- **Tamaño:** el cuerpo reducido pesa unos 38 KB (los textos son lo que más ocupa). Si el feed cambiara en cada captura, serían hasta 11 MB al día; con 14 días de retención, unos 150 MB. Hay que mirar cuántas huellas distintas salen en una semana (`select count(*) from rt_av_cuerpos`).
- `reducir.test.ts` (Deno) no se ha ejecutado aquí (no hay Deno); su lógica sí se ha probado desde Node con las mismas entradas.

## Tarea semanal: una fuente caída ya no la bloquea (23-12-2026)

**Qué pasó.** La ejecución programada del 21-12 falló porque la CNMC renumeró sus conjuntos (ds_24408 → ds_24521, etc.) y la URL guardada daba 404. Como un fallo en cualquier paso impide publicar, la semana del 21-12 no se publicó hasta el día 22 (la anterior, el 14-12). Una segunda ejecución manual del 22-12 falló por otra causa, una comprobación de datos de Inicio («No sumar dos veces el total de Cercanías»); esa se dejó bloqueante a propósito: un dato que no cuadra no debe publicarse.

**Qué cambia.**
- `tools/cnmc-catalogo.mjs` localiza cada conjunto de la CNMC por su título exacto (API CKAN `package_search`) y usa su volcado del datastore. Si hay 0 o más de 1 conjuntos con ese título, o la API no responde, usa el último volcado guardado y avisa. No «adivina» un conjunto parecido. Pruebas: `node --test tools/cnmc-catalogo.test.mjs`.
- `rutas-semanal.yml`: el paso de la CNMC es `continue-on-error`. `build-cnmc.mjs` no escribe `cnmc.json` hasta tenerlo todo descargado (comprobado simulando una CNMC caída: sale con error y deja el fichero intacto), así que se publica el resto con el `cnmc.json` de la semana anterior y un paso final **deja la ejecución en rojo** para que GitHub avise. Se publica lo bueno y se avisa; no se oculta.
- **Lo que no se ha hecho:** `build-cabina-mercado.mjs` (ya `continue-on-error`) sigue con el UUID de mercancías y de corredores fijos; los UUID no cambiaron con la renumeración. Tampoco se ha hecho tolerante el resto de pasos (GTFS, rutas, Cabina): sin ellos no hay datos que publicar.

## Retraso: contraste de la métrica y Cercanías sin dato (23-12-2026)

**Qué se comprobó (larga distancia, 21 y 22-12, ~1.130 trenes por día):**
- El «último retraso informado» sirve de aproximación al retraso de llegada: el 75-78 % de los trenes se ve por última vez a ±10 min de su llegada prevista más ese retraso (mediana −3 min); entre el 10 y el 13 % desaparece más de 10 min antes de llegar y otro 10-12 % se sigue viendo más de 10 min después.
- El nivel es compatible con lo que cuenta la prensa para el primer semestre de 2026 (entre el 25 y el 29 % de los trenes de alta velocidad y larga distancia con más de 15 min, según [Merca2](https://www.merca2.es/2026/09/07/renfe-retraso-alta-velocidad-2446611/) y [Moncloa](https://www.moncloa.com/2026/07/21/renfe-pierde-viajeros-media-distancia-cnmc-3403274/); estimaciones de prensa, no cifras oficiales). Aquí, entre el 24 y el 34 % por día sobre AV/LD/MD.
- **No** se puede presentar como puntualidad de Renfe: no es el retraso en destino, no cubre los trenes que el feed no informa y no hay puntualidad oficial en datos abiertos con la que compararlo.

**Fallo encontrado.** Renfe dejó de publicar `delay` en el feed de Cercanías el 18-12-2026 (el 18 solo lo traía el 37 % de los trenes; desde el 19, ninguno). `cerrarDia` lo contaba como tren sin retraso, y el detalle mostraba, por ejemplo, «0 (0 %)» para la C5 el 21-12 y diluía el porcentaje de los 7 días (11,4 % cuando, sobre los días con dato, es el 32,7 %).
- **Corrección:** nuevo campo `conret` (vistos con retraso informado), que es el denominador de ret5 y ret15 en la tabla, el detalle, la comparación y el CSV. Los cierres antiguos (8 campos) se interpretan así: Cercanías desde el 18-12, sin dato de retraso; el resto, `conret` = vistos (en larga distancia el 98-99 % tenía retraso).
- **No reconstruido:** se probó a calcular el retraso como hora prevista del feed menos hora programada de la parada. En larga distancia no reproduce el `delay` oficial (desfase de −53 a −195 min, no constante), así que `arrival.time` no es un sustituto fiable. En Cercanías sale una distribución verosímil (mediana 0, p95 13 min), pero no hay verdad con la que validarla; no se publica.
- **Sin contrastar:** en Cercanías, antes del 18-12, la mediana del último retraso informado es de 5 min y el 19-26 % de los trenes supera los 15 (14-17 de diciembre). Parece alto para Cercanías; no se ha podido comprobar con una fuente.
- **Historial del manual:** `ferro-analysis.js` dividía entre vistos e incluía Cercanías, y desde el 18-12 la tasa total caía del ~50 % al ~12 % por mezclar Cercanías sin dato como puntual. Se corrige en el PR siguiente (#295) con la misma regla (`conret`).

## Página «Incidencias» del manual: directo, mapa y tabla por ruta (23-12-2026)

**Qué cambia.** `#/estudio/incidencias` pasa a ser solo de Alta Velocidad, Larga y Media Distancia. Salen los avisos de Cercanías, los textos de entrada y «Fuentes y cómo leer las cifras»; entran seis KPI en directo, un mapa con leyenda seleccionable y una tabla con una fila por ruta.

- **Directo:** `manual-estudio/incidencias-vivo.js` cruza `rt_obs`/`rt_capturas` (Supabase, cada 5 min) con el horario por número de tren (5 primeras cifras del `trip_id`). Reglas iguales a las de `tools/rutas/retrasos.mjs`. La página consulta cada 60 s mientras está a la vista; con más de 20 min sin captura lo dice.
- **Horario y trazados:** `capas/retrasos/mapa.json`, generado con `node tools/rutas/incidencias-mapa.mjs` (28 días desde el inicio de los horarios; lo repite `rutas-semanal.yml`). Si caduca, no hay directo, pero sí histórico.
- **Definición:** «afectado» = cancelado o con 15 min o más, sobre los trenes con dato (vistos + cancelados). Un tren programado y no visto no es un cancelado.
- **Posición:** estimada con horario y retraso. Contrastada el 23-12 con los GPS de Renfe (`flotaLD.json`, 172 trenes): error mediano de 5,6 km y p90 de 26,7 km; retraso idéntico en la mediana (p90, 1 min). El GPS no permite CORS: usarlo exigiría una Edge Function.
- **Tramos en autobús:** `tools/rutas/autobus.json`, a mano, con fuente y fecha de comprobación. Hay que revisarlo cuando Adif o Renfe anuncien una reapertura.
- **Comprobado:** `node --test tools/rutas/incidencias-mapa.test.mjs` y `node tools/check-manual-incidencias.mjs`.

**Pendiente.** `capas/cortes.json` data el corte Zaragoza–Teruel–Sagunto en 2026-02-17 y Renfe en 2025-02-17: sin resolver. La captura de avisos de Cercanías sigue en marcha aunque ninguna página la use.
