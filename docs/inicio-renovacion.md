# Inicio del Manual de ferrocarriles · diciembre de 2026

## Resultado y dirección

Se ha implementado **Atlas ejecutivo** en los dos motores. El grabado original ocupa la mitad visual de una cabecera compacta, sin texto superpuesto. Las cinco magnitudes aparecen a continuación y el visor ferroviario existente continúa la lectura sobre el territorio. Capítulos, Indicadores, Glosario, búsqueda y herramientas de lectura siguen en la navegación del manual.

La portada ferroviaria elimina «Ruta de lectura» y «Para estudiar». La navegación utiliza el mismo motor y conserva sus rutas. «Explorar el visor» desplaza y enfoca su título sin modificar el hash de la aplicación. La apertura a pantalla completa usa una página nueva; la portada contiene una sola instancia del visor.

La [comparación de tres conceptos y sus referencias primarias](inicio-direccion-visual.md) recoge los criterios de composición, tipografía, rendimiento y contraste. Las [tres alternativas de cabecera y la elección editorial](inicio-copy-revision.md) documentan la narrativa común.

## Cinco magnitudes

| Magnitud | Valor y periodo | Qué permite comprender |
| --- | --- | --- |
| Conexiones directas | **51.639 pares** · 2/12/2026 | Destinos alcanzables en un solo tren entre estaciones españolas de Renfe, OUIGO e iryo. Cada sentido se cuenta por separado; se exigen los permisos de subida y bajada del mismo tren. |
| Red cartografiada | **19.690 km** · IGN descargado el 13/11/2026 | Escala de los ejes IGN con atributos, deduplicados por identificador. Incluye islas y redes urbanas presentes. No mide longitud oficial de líneas ni kilómetros de vías físicas. |
| Estaciones con servicio | **1.440** · 2/12/2026 | Paradas comerciales programadas en el mismo universo de horarios y con la misma conciliación de códigos que las conexiones. |
| Viajeros en ferrocarril | **661,6 millones de viajes** · octubre de 2025–septiembre de 2026 | Uso sectorial interurbano durante doce meses completos del INE. Cuenta desplazamientos, incluidas las repeticiones de una persona. |
| Cuota de Renfe en AV | **62,3 % de viajeros** · 2T 2026 | Peso de Renfe en los cinco corredores de larga distancia AV desglosados por la CNMC. Se agregan viajeros antes de dividir entre el total de operadores. |

La [auditoría de datos](inicio-auditoria-datos.md) contiene la matriz de fuentes, cálculos, granos, ámbitos, fechas, límites y candidatos secundarios o descartados. Detalla la conciliación de Puertollano entre Renfe e iryo y la comprobación independiente de la cuota CNMC.

**Trenes programados se descarta como cifra principal:** los 5.931 registros activos de Cabina incluyen duplicados y el derivado publicado no conserva la identidad completa de todas las circulaciones de Cercanías. Tampoco se utiliza como longitud de red la suma de 20.461 km que añade geometrías de Hermes potencialmente solapadas a la base IGN.

## Edición real y trabajo conservado

El checkout web utilizado es el candidato indicado por el usuario, en `claude/visor-v3-cierre`, con HEAD inicial `52c1834`. Estaba limpio. El 3/12/2026 se compararon los siguientes recursos públicos con producción, normalizando únicamente los finales de línea. Los cuatro devolvieron HTTP 200 y el mismo SHA-256:

| Recurso | Inicio de SHA-256 |
| --- | --- |
| `area-privada-estudio.js` | `7df3d7ac04` |
| `css/manual-estudio.css` | `13d1282321` |
| `visor-ferroviario/capas/cabina.json` | `cc32d2229e` |
| `visor-ferroviario/capas/rutas.json` | `5eb965c24c` |

Se inspeccionó además el inicio publicado al 100 % de zoom antes de editar. La comprobación de cálculo procede de los archivos y las reglas del pipeline.

El manual local utiliza la rama `t9-economia-reestructuracion` y contenía trabajo previo en el tema 11, el motor, los simuladores y el HTML. Se conserva, incluida la condición `t.guide === 0` del lector. Durante el encargo aparecieron cambios adicionales en archivos de contenido y documentación; esos archivos quedan fuera de esta renovación.

El WebP original y su copia publicada son idénticos: SHA-256 `3e430ff0fe1a30c19a2739af4e9a5bcc508d5601f7abf53077c7e676dda1ac7a`. Se modifica su encuadre mediante CSS.

## Base común y actualización

`tools/build-inicio-resumen.mjs` utiliza los derivados vigentes de oferta, actividad, rutas, Cabina, mercado y CNMC. Precalcula las conexiones a partir de las máscaras de actividad y los pares comerciales del pipeline. No descarga fuentes ni reconstruye los datos de horarios al abrir la portada.

El JSON y su cargador JS pesan alrededor de 5,4 kB cada uno. Transportan valor, unidad, definición, universo, referencia, actualización de la fuente, cobertura, fuentes originales y destino de profundización. `generatedAt` fecha la edición del archivo; permanece estable cuando no cambia su contenido. Se distingue de las fechas estadísticas y de la fecha del diseño.

El motor y el CSS del componente son idénticos en ambos entornos. El manual local carga el resumen como JS para funcionar también desde `file://`. El motor privado lee el JSON sin esperar al mapa. Los adaptadores resuelven imagen y visor locales y, en el manual local, Cabina y Rutas en su destino publicado porque esas páginas no existen en su copia del atlas.

El flujo semanal web regenera el resumen después de Cabina y CI comprueba su coherencia. Para actualizar la copia local desde el checkout web:

```sh
node tools/build-inicio-resumen.mjs --manual=<carpeta-del-manual>
node tools/sync-inicio.mjs --manual=<carpeta-del-manual>
node tools/build-inicio-resumen.mjs --check --manual=<carpeta-del-manual>
node tools/sync-inicio.mjs --check --manual=<carpeta-del-manual>
```

La sincronización actualiza también las versiones de caché de los tres recursos nuevos del HTML local. `node tools/version-assets.mjs` mantiene las versiones del área privada.

## Archivos de esta implementación

| Superficie | Archivos |
| --- | --- |
| Manual local | `app.js`, `index.html`, `ferro-home.js`, `ferro-home.css`, `mapa/capas/inicio-resumen.json`, `mapa/capas/inicio-resumen.js` |
| Motor privado | `area-privada-estudio.js`, `area-privada.html`, `css/area-privada.css` |
| Componente web común | `ferro-home.js`, `css/ferro-home.css`, `visor-ferroviario/capas/inicio-resumen.json`, `visor-ferroviario/capas/inicio-resumen.js` |
| Generación y pruebas | `tools/build-inicio-resumen.mjs`, `tools/sync-inicio.mjs`, `tools/rutas/test-inicio-resumen.mjs`, `tools/inicio/` |
| Integración continua | `.github/workflows/checks.yml`, `.github/workflows/rutas-semanal.yml` |
| Investigación y entrega | Los cuatro informes `docs/inicio-*.md` |

El motor privado reconoce el manual ferroviario por `slug` cuando existe y por su título completo normalizado en las publicaciones anteriores. La carga de `me_docs`, el saneado y el acceso privado siguen en su flujo existente. Un caso de prueba verifica que otro manual conserva su portada genérica.

## Validación de datos

- 12 pruebas de conectividad, permisos comerciales, sentidos, fechas, alias, viajeros, cargador local y conciliación con Cabina, incluyendo las pruebas existentes de heatmap y Cabina.
- 4 pruebas del componente: formato de cero y ausentes, escape del contenido, destinos y anclas reales, identidad de la imagen.
- JSON, cargador JS y componentes cotejados entre ambos árboles. Comprobaciones de generación y sincronización sin cambios pendientes.
- Comprobaciones existentes de traducciones, enlaces, recursos, anclas y versiones de caché correctas.

## Validación visual e interacción

Se usaron los dos motores reales y el contenido local en un banco privado de pruebas. Las respuestas de autenticación y `me_docs` se simularon en memoria bajo la CSP real; no se escribió contenido del libro en el repositorio web ni se accedió a Supabase para modificarlo.

- 20 combinaciones: 1440, 1280, 768, 390 y 320 píxeles, en claro y oscuro, en ambas superficies. Sin desbordamiento horizontal ni infracciones A/AA detectadas por axe en el componente modificado.
- Navegación a capítulos, lectura, búsqueda, indicadores y glosario; foco del título del mapa libre de la barra de navegación; apertura completa y hash conservado.
- Ampliación CSS al 200 %, teclado y movimiento reducido. La ilustración lleva el texto en un plano separado; el informe visual documenta los contrastes calculados.
- Cero real, cifra larga, dato ausente, resumen vacío, fallo de carga con reintento y visor sin señal de WebGL preparado. La recuperación tardía conserva una sola instancia.
- Apertura local desde `file://` sin solicitar el JSON. La portada no solicita geometrías, GTFS, actividad ni Cabina completos; los dos visores reales alcanzaron su señal de preparación.
- Inspección visual de ambos resultados en navegador y capturas reales en la carpeta local `validacion/inicio/`. Las seis comprobaciones finales de foco, aislamiento y visor pasaron tras las correcciones.

El registro consolidado `validacion/inicio/resultados-finales.json`, en el manual local, reúne **31 comprobaciones de interfaz correctas** y los hashes finales de los componentes. Verifica además que el texto de `app.js` fuera de `renderHome` coincide con la copia inicial, normalizando los finales de línea. Las capturas de composición usan un documento ligero de mapa para aislar la portada; las capturas `*-visor-real*` y la inspección interactiva utilizan el atlas completo.

Los primeros recorridos del banco detectaron aserciones que esperaban demasiado pronto el cambio de ruta y confundían los eventos CSP generados por axe con los de la aplicación. Se corrigieron y se repitieron los casos afectados. La prueba genérica comprueba el montaje y la aplicación de estilos; los recursos pequeños declarados como `prefetch` siguen el mecanismo del área privada.

## Estado y límites de entrega

La entrega comprende los dos checkouts y el inicio privado de borjamora.es. El inicio privado renovado se ha comprobado en el banco local del motor contrastado con producción. La renovación no necesita publicar de nuevo el contenido privado. La evidencia de publicación se registra en la validación local del manual.

Computer Use detuvo la comprobación adicional del **zoom nativo de Chrome** al no poder verificar con confianza su URL en Windows. No se completó esa comprobación; la ampliación CSS al 200 % y el reflujo a 320 píxeles sí se verificaron. Axe y los recorridos de teclado aportan evidencia sobre los componentes modificados, junto a la inspección visual; no equivalen a una certificación exhaustiva de WCAG del atlas preexistente.

## Fase 2 · mejoras analíticas y visuales (10/12/2026)

Esta fase sustituye lo anterior donde no coincida. En concreto: la portada ya no incrusta el visor ni tiene el botón «Explorar el visor» (se quitaron el 9/12), y las cifras de la tabla de arriba son las del 2/12. El resumen se regenera cada semana. La edición del 10/12 da 51.409 pares y 1.441 estaciones, y mantiene 19.690 km, 661,6 M de viajes y 62,3 % de cuota.

### Terminado y cómo se comprobó

| PR | Merge | Contenido |
| --- | --- | --- |
| #225 | `44ddca1` | Análisis del Inicio rehecho (`ferro-analysis.js`, 19 tarjetas): comparación con la UE (Eurostat `rail_if_line_sp` y `tran_hv_psmod`), oferta, puntualidad con mapa de calor por día, histórico de retrasos y grandes ciudades. Tooltips con comparación, cajas de datos/CSV y gráfico de alta velocidad con bandas y etiquetas finales. Tablas del splash y flota en `ferro-home.js`. Enlace al visor y diagrama de ruta en Estaciones (`ferro-stations.js`, `restoreStation` en `visor-ferroviario/ruta.js`). Se quitó «Mirada de analista» en Estaciones. |
| #226 | `df22ecf` | `tools/estaciones/stations.ui.mjs` valida aparte el enlace interno al visor (mismo origen, hash `r` con `e:`). |
| #227 | `39cb0b0` | La cuota se sitúa en contexto con la tabla «El tren en España» (INE): la AV es el 6,1 % de los viajes en tren y el 83 % de la larga distancia. Las fichas Renfe siguen la reorganización oficial (AVE, Avlo, Avant, Intercity, Regional y Cercanías; billetes con los nombres nuevos para viajar desde el 25/1/2027; fuente trenes.renfe.com, consultada el 10/12/2026). Estaciones queda compacta: de 2.098 a 1.715 px en escritorio y de 3.598 a 3.257 px en móvil. |

Comprobado:
- Pruebas: `stations.ui` 10/10, `trenes.ui` 9/9, `analysis.ui` 11/11; `inicio.test` y `test-inicio-resumen` en verde; `version-assets --check`, `check-links` (36 páginas), `mapa --check` y `build-en --check` correctos.
- CI: los cuatro trabajos de #227 en verde.
- Despliegue: Pages compiló `39cb0b0` y la web sirve `ferro-home.js?v=dc700df4e9` y `ferro-stations.js?v=688a2b915a`, con el contenido nuevo.
- Interfaz: se revisó con Playwright la lista de cambios pedida punto por punto. Se comprobaron la tipografía (títulos 22 px/600, fuentes en cursiva de 12 px), la paleta de barras, la media UE, los filtros situados entre el KPI y el gráfico, la matriz de 225 celdas, las tablas de puntualidad y ciudades, y que no hubiera errores JS.

### Decisiones que hay que mantener

- La cuota de Renfe se mide solo sobre alta velocidad, porque es donde compiten iryo y OUIGO, y siempre va acompañada de su peso en el total de viajes.
- Las categorías de flota del INE no se emparejan con los productos comerciales de Renfe. La nota de la flota lo dice expresamente.
- «Con demora» es una cifra derivada y se presenta así. Ninguna estimación se muestra como dato real.
- El visor del sitio se versiona con `node tools/visor/versionar.mjs`, aparte de `version-assets`.
- «Mirada de analista» ya no está en ninguna parte del Inicio: se quitó en Estaciones (PR 225) y en las fichas Renfe (10/12/2026).

### Limitaciones y bloqueos (dependen de las fuentes)

- El INE no publica viajeros semanales ni diarios.
- Los retrasos no se guardan por hora.
- El histórico de retrasos aún no tiene días cerrados. El gráfico se llenará solo a medida que se acumulen capturas.
- No se auditaron una a una todas las cifras del análisis.

### Siguiente tarea

Hecho el 10/12/2026: `tools/inicio/ui.mjs` ya está adaptado a la portada sin visor incrustado y pasa 15/15. Ahora comprueba:
- que no hay iframe;
- que los tres enlaces de la cabecera (visor, Cabina y Rutas) abren en otra pestaña con `noopener`;
- que abrir el visor no cambia la ruta del manual;
- que cada cifra explica en su botón «i» qué mide;
- que la portada no carga el visor ni archivos pesados.

Se quitó la prueba del reintento del visor sin WebGL, porque ese visor ya no está en la portada. También se corrigió `preview.mjs`: cambiar el título de una instancia modificaba los datos de ejemplo compartidos y rompía la prueba siguiente.

Desde el 10/12/2026 la prueba se ejecuta en la CI, en el trabajo «Accesibilidad (WCAG 2.2 AA) y errores JS».

Pendiente: cuando el histórico de retrasos tenga al menos 7 días cerrados, revisar que la tarjeta de evolución los pinte y que su texto no prometa más de lo que hay.

## Fase 3 · ciudades y conectividad (11/12/2026, PR 234)

Revisión del encargo original punto por punto contra `main`. Se completa lo que los datos permiten:

- **Ferrocarril en las grandes ciudades** (tarjeta nueva en «En las grandes ciudades»). Cubre los 151 municipios de la ECEPOV.
  - Muestra estaciones con servicio, paradas en un laborable, paradas por 10.000 habitantes, destinos directos y redes.
  - Una dispersión cruza paradas por habitante con el uso del transporte público (Spearman 0,44; asociación, no causa).
  - Fuente: `tools/inicio-analisis/ciudades_tren.py`, que también llama `build.py` (clave `citiesRail` de `datos.json`).
  - Cada estación del catálogo se asigna al municipio del INE cuyo polígono la contiene. La población es del INE a 1/1/2026.
  - Comprobado: en los 122 municipios atendidos solo por Renfe, OUIGO o iryo, estaciones y paradas coinciden exactamente con `cruces-oferta.json`, que es una fuente independiente.
- **Mapa de conectividad entre capitales** (en «Oferta y conectividad»). Usa las mismas relaciones y el mismo periodo que la matriz origen–destino. La posición de cada capital es su estación con más trenes sin Cercanías.
- **Líneas en las fichas Renfe.** Solo se cuentan en Cercanías, la única categoría que Renfe numera en toda España. La ficha lo explica, en lugar de dar una cifra inventada.
- **Viajeros.** No se crea una página aparte: la tarjeta «Análisis de viajeros» ya cubre máximos y mínimos, estacionalidad, interanual y reparto por servicio.

Comprobaciones superadas:
- `analysis.ui` 11/11, `inicio/ui` 15/15, `stations.ui` 10/10 y `trenes.ui` 9/9.
- `test_statistics.py` (incluye un test de `citiesRail`) y `ciudades_tren.py --check`, que se ha añadido a la CI.
- `version-assets`, `check-links`, `build-en` y `mapa`.
- Capturas en escritorio y móvil.

Decisiones que hay que mantener: si se regenera `estaciones/catalogo.json`, hay que ejecutar `python tools/inicio-analisis/ciudades_tren.py`, o la CI falla.

Sigue sin poder hacerse con los datos actuales:
- viajeros semanales o diarios (el INE solo publica datos mensuales);
- retrasos por hora (el histórico guarda el último retraso de cada tren y día);
- viajeros de tren por ciudad.

Siguiente tarea: cuando el histórico de retrasos tenga 7 días cerrados, revisar que la tarjeta de evolución los pinte.


## Fase 4 · resumen y procedencia visibles (11/12/2026)

Origen: comparativa de tres propuestas (análisis, relato/UX, negocio ferroviario) con tres jueces independientes; ganó «Inicio en cuatro preguntas». Esta fase es su primer paso (etiquetas + resumen).

Terminado y cómo se comprobó:
- Cada una de las 21 tarjetas lleva tipo de dato (Anual, Mensual, Horario programado, Histórico propio, En directo, Encuesta, Cruce de fuentes) y periodo con fuente. Se calculan de `datos.json` en `cardMeta()` (último mes del INE, meses del informe de Renfe, semana GTFS…), no se escriben a mano.
- Resumen arriba con cuatro cifras: viajes por habitante (Eurostat), viajes interurbanos del último mes y variación interanual (INE), capitales con tren directo desde Madrid (GTFS) y % de AVE y LD con menos de 5 min (Renfe). Usan las mismas funciones que su tarjeta (`countryStats`, `offerPeriod`, filas de `monthly`). «Ver la tarjeta» desplaza y pasa el foco a la tarjeta (sin tocar el hash de la ruta).
- «Qué no dicen estos datos»: siete límites visibles en un `<details>`.
- Prueba nueva en `analysis.ui`: 21 etiquetas, cada cifra del resumen aparece en su tarjeta, la puntualidad se recalcula desde `datos.json` en la prueba y el foco llega a la tarjeta. `analysis.ui` 12/12, `inicio/ui` 15/15, versiones, enlaces, build-en y mapa al día.

Decisiones que hay que mantener:
- Ninguna cifra del resumen tiene cálculo propio: si cambia la tarjeta, cambia el resumen.
- El color de la etiqueta es secundario; el texto dice el tipo de dato.

Siguiente (fase 5): reordenar en cuatro actos con pregunta y conclusión calculada, y una tarjeta principal abierta por acto. Validación: pruebas de conteo adaptadas, axe sin errores, conclusiones recalculadas desde `datos.json`. Después, la cuota mensual AV ÷ (AV + avión peninsular) dentro de «AV frente al avión» («reparto entre los dos modos») y los operadores presentes en las estaciones de cada capital (por estación, no por tren).

## Fase 5 · cuatro bloques con pregunta y conclusión (11/12/2026)

Terminado y cómo se comprobó:
- Los cuatro grupos son ahora preguntas: ¿Cuánto se viaja en tren? · ¿Qué oferta hay y dónde se concentra? · ¿Llegan los trenes a su hora? · ¿Cómo se mueve la gente en las grandes ciudades? El tema queda como antetítulo.
- Cada bloque abre con una conclusión calculada en `renderConclusions()` desde `datos.json` (12 meses del INE frente a los 12 anteriores y peso del AV en la larga distancia; trenes al día, estación y conexión con más trenes; puntualidad del último mes frente al anterior y Cercanías; mediana de coche y transporte público y municipios donde el público supera al coche). Ningún texto con cifras está escrito a mano.
- Tarjeta principal a la vista (Análisis de viajeros, Mapa de conectividad, Puntualidad mensual, Ferrocarril en las grandes ciudades); el resto, plegado tras «Ver las N tarjetas restantes del bloque» (`aria-expanded`, `aria-controls`). Al abrir se redibuja todo (`redrawAll`, el mismo que el redimensionado). «Ver la tarjeta» del resumen abre el bloque si su tarjeta está plegada. Los saltos de las fichas (`#fa-oferta`, `#fa-title-viajeros`) siguen apuntando a elementos visibles.
- Pruebas: `analysis.ui` 13/13 (abre los cuatro bloques antes de las revisiones de siempre; prueba nueva con 4 tarjetas visibles al cargar, conclusiones no vacías, puntualidad recalculada desde `datos.json`, redibujado al abrir y apertura desde el resumen), `inicio/ui` 15/15, versiones, enlaces, build-en y mapa.

Decisiones que hay que mantener:
- Las conclusiones describen, no explican causas (p. ej. la caída de viajes no se atribuye a nada).
- Plegar no quita tarjetas: las 21 siguen en el DOM y en las pruebas.

Siguiente (fase 6): cuota mensual AV ÷ (AV + avión peninsular) en «AV frente al avión», con el nombre «reparto entre los dos modos», y operadores presentes en las estaciones de cada capital (por estación, no por tren). Validación: cifras recalculadas desde `datos.json` en la prueba y nota del límite en cada tarjeta.

## Fase 6 · reparto AV/avión y operadores por estación (11/12/2026)

Terminado y cómo se comprobó:
- «AV frente al avión», vista nacional: bloque «Reparto entre los dos modos» (`renderAirShare`), AV ÷ (AV + avión peninsular) del INE en los 117 meses comunes (2017-01 a 2026-09). Frase con el último mes frente al mismo mes del año anterior, los últimos 12 meses y 2019; tabla por año con reparto, variación en puntos, AV y avión. El año incompleto se compara con los mismos meses del anterior. CSV `air-share` mensual. La vista por corredor sigue igual. Hoy: 71,5 % en septiembre de 2026 (−0,8 p. p.), 69,6 % en 12 meses, 56,7 % en 2019.
- «Estaciones con más trenes»: bloque «Operadores por estación» (`renderOperators`): 18 de 988 estaciones con trenes de más de un operador (12 con los tres, 6 con dos); en el resto solo Renfe. Tabla con operadores y trenes al día, y CSV `operadores`.
- Cada bloque lleva su límite escrito: el reparto no es una cuota de mercado; la presencia de un operador no dice cuántos de los trenes son suyos.
- Pruebas: `analysis.ui` 14/14 (prueba nueva: recalcula desde `datos.json` el reparto del último mes, de 12 meses y de 2019, el conteo de estaciones con varios operadores y con los tres, comprueba los dos límites y el cambio de vista nacional ↔ corredor). También pasan `inicio/ui` 15/15, versiones, enlaces, build-en y mapa. Capturas revisadas a 1280 y 390 px.

Decisiones que hay que mantener:
- El reparto usa siempre el avión peninsular, aunque el selector del gráfico muestre el tráfico interior total, porque ese total incluye las islas, donde no hay alternativa en tren.
- Operadores **por estación, no por capital**: `datos.json` no trae la relación estación → capital (la agrupación a 12 km se hace en el generador) ni trenes por operador. Para una matriz capital × operador habría que exportar esa relación desde el generador.
- En la tabla de reparto, el reparto va en la segunda columna para que se vea en móvil sin desplazar.

Siguiente (fase 7, propuesta): títulos-mensaje IBCS (B5) en las tarjetas principales, con la unidad, la fuente y la fecha a la vista, sin cambiar los datos. Validación: título calculado desde `datos.json` en la prueba y axe sin errores. Otra opción con datos ya disponibles: descomponer el cambio de puntualidad entre meses (A4).

## Fase 7 · títulos-mensaje en las tarjetas principales (11/12/2026)

Terminado y cómo se comprobó:
- Las cuatro tarjetas que se ven al cargar llevan bajo el título y la etiqueta de periodo un título-mensaje (`.fa-message`, `cardMessages()` / `renderMessages()`), calculado desde `datos.json`:
  - Análisis de viajeros: máximo de la serie del INE y último mes frente al mismo mes de 2019 (hoy: octubre de 2025, 65,88 M; septiembre de 2026, +12,8 %).
  - Mapa de conectividad: capital con más capitales enlazadas sin transbordo y la siguiente (hoy: Madrid, 45 de 46; Zaragoza, 26).
  - Puntualidad mensual: peor y mejor mes de AVE y Larga Distancia a 5 min y el último (hoy: 34,9 % en febrero, 66,7 % en agosto, 59,0 % en octubre).
  - Ferrocarril en las grandes ciudades: sentido e intensidad de la asociación de Spearman entre paradas por habitante y uso del transporte público (hoy: 0,44, moderada, 151 municipios), con «asociación, no causa».
- Unidad en el propio mensaje; fuente y fecha, en la etiqueta de la fase 4.
- Pruebas: `analysis.ui` 15/15. La prueba nueva comprueba que hay 4 mensajes visibles al cargar, recalcula el máximo y los extremos de puntualidad desde `datos.json`, exige que el alcance de Madrid coincida con el del resumen y que el Spearman coincida con el indicador de la tarjeta. Las revisiones de axe en cuatro anchos y dos temas siguen sin errores. También pasan `inicio/ui` 15/15, versiones, enlaces, build-en y mapa.

Decisiones que hay que mantener:
- El `h4` sigue siendo el nombre de la tarjeta (lo usan `aria-labelledby`, los CSV y las pruebas); el mensaje va en un párrafo aparte.
- El mensaje se calcula una vez con la vista por defecto y no cambia con los controles. El periodo de la oferta es la media diaria de la última semana archivada, el mismo que el resumen.
- Umbrales de Spearman para el texto: < 0,1 apenas, < 0,3 débil, < 0,5 moderada, el resto fuerte.

Siguiente (opcional): descomponer el cambio de puntualidad entre dos meses (A4) o llevar los títulos-mensaje a las tarjetas plegadas. Ninguna está pedida.

## Fase 8 · tabla alternativa en todos los gráficos y títulos-mensaje en las tarjetas plegadas (11/12/2026)

Terminado y cómo se comprobó:
- Revisión de las 21 tarjetas (Playwright, con los cuatro bloques abiertos): todos los gráficos tenían tabla de datos y CSV salvo el **Mapa de conectividad**. Ahora lleva «Ver tabla de datos» con una fila por capital (trenes, capitales conectadas sin transbordo y estación de referencia) y el CSV `connmap`. Su `aria-label` remite a esa tabla y no a la matriz, que está en otra tarjeta.
- Títulos-mensaje en 15 tarjetas plegadas más (19 de 21), calculados en `cardMessages()`. Por ejemplo:
  - Viajes por habitante: España, 14,2 en 2025, puesto 16 de 29, por debajo de la media UE-27.
  - Alta velocidad: 3.192 km dedicados en 2024, 2,6 veces la media de los 6 países de la UE-27 con líneas dedicadas.
  - Matriz: 301 de 1.081 pares conectados.
  - Desde Madrid: a 15 capitales en menos de 2 h.
  - Ciudades: municipio que encabeza la lista frente al mediano.
- «Circulaciones por hora» carga sus datos aparte: su mensaje lo pone `renderHours` con `setMessage()` cuando llegan, y solo en la vista de todos los servicios.
- Pruebas: `analysis.ui` 15/15. La prueba de títulos-mensaje se ha ampliado: comprueba que al cargar solo se ven los 4 de las tarjetas principales, que hay mensaje en todas salvo el tiempo real, y recalcula desde `datos.json` los pares conectados, los viajeros de Eurostat y el municipio con más transporte público; también comprueba la tabla y el CSV del mapa. Axe sin errores en cuatro anchos y dos temas. También pasan `inicio/ui` 15/15, versiones, enlaces, build-en y mapa.

Decisiones que hay que mantener:
- **Sin mensaje en «Histórico de retrasos» ni en «Retrasos estimados ahora»**: sus datos cambian con cada captura o consulta, y un mensaje fijo podría contradecir lo que enseña la tarjeta.
- Los mensajes de ciudades usan el total (ambos sexos, 16 años o más) y lo dicen («Total, ambos sexos»): los filtros de sexo y edad no los cambian.

Siguiente: no queda nada pendiente de la propuesta B. Fuera de ella siguen siendo opcionales la descomposición de la puntualidad (A4) y la matriz capital × operador (requiere exportar estación → capital desde el generador).

## Fase 9 · descomposición del cambio de retraso entre meses (11/12/2026)

Terminado y cómo se comprobó:
- «Puntualidad mensual», nuevo apartado «Por qué cambian los minutos de retraso» (`decompose()`, `renderDecomp()`), entre la tabla del informe y la evolución. Usa el mes elegido en la tarjeta frente al anterior y tiene un selector de servicio (AVE y LD por defecto, Avant, Media Distancia y Cercanías).
- Método: retraso acumulado = circulaciones × retraso medio de todas (en horas) = N × p × m, con p = parte de trenes con demora (derivada: media de todas ÷ media de las demoradas) y m = retraso medio de los demorados. Reparto aditivo LMDI-I en tres efectos (trenes que circulan, trenes con demora y duración de la demora) que suman exactamente la variación, sin residuo.
- Hoy, de septiembre a octubre de 2026, AVE y LD: de 1.100 h a 1.478 h (+378 h, +34,4 %). Demoras más largas +243 h (de 15,9 a 19,2 min de media), más trenes con demora +171 h (del 46,2 % al 52,9 %, derivado) y menos trenes −36 h (de 8.981 a 8.730).
- Cascada en filas HTML (legible en móvil, sin texto dentro de un SVG), tabla con los cuatro servicios, nota de límites y CSV `puntualidad-cascada`. En la cascada y en la tabla, rojo = más retraso y verde = menos, al revés que el signo habitual.
- Pruebas: `analysis.ui` 16/16. La prueba nueva recalcula la cascada desde `datos.json` para AVE y LD y para Cercanías, comprueba que los efectos suman la variación, la tabla, la nota, el CSV y el aviso del primer mes. Axe sin errores. También pasan `inicio/ui` 15/15, versiones, enlaces, build-en y mapa.

Decisiones que hay que mantener:
- La métrica descompuesta es el retraso acumulado, no el % de llegadas a menos de 5 min: ese porcentaje no se puede dividir en factores multiplicativos.
- El efecto «trenes con demora» (y por tanto el de duración) depende del recuento derivado, que Renfe no publica; el de volumen sale solo de datos publicados. La nota lo dice.
- Describe por dónde va el cambio, no sus causas.

Siguiente: nada pendiente de las propuestas. Queda opcional la matriz capital × operador, que requiere exportar la relación estación → capital desde el generador.

## Fase 10 · operadores por capital (11/12/2026)

Terminado y cómo se comprobó:
- Generador (`tools/inicio-analisis/scheduled.py`): cada estación del horario lleva ahora `capital`. Es la capital más próxima a 12 km o menos, con el mismo `capital_of` que ya agrupaba las conexiones, o `null` si no hay ninguna. El flujo semanal `rutas-semanal.yml` lo generará solo.
- Datos publicados: el campo se ha añadido a la edición actual con esa misma función de asignación, sobre las coordenadas de los GTFS en caché, sin volver a contar nada. Las 988 estaciones tienen coordenadas, 180 caen en una capital y las 47 capitales con estación son exactamente las 47 de las conexiones. Quitando el campo, el JSON es idéntico al publicado.
- «Estaciones con más trenes»: el bloque pasa a «Operadores por capital». Una tabla capital × operador indica en cuántas estaciones de cada capital para cada operador. Hoy, de 47 capitales con tren, 11 tienen los tres operadores, 4 dos (Valladolid, Murcia, Segovia y Ciudad Real) y 32 solo Renfe; otras 3 no tienen estación con tren a 12 km o menos. La lista por estación de la fase 6 sigue en un desplegable. Cada parte tiene su CSV: `operadores` (por capital) y `operadores-estaciones`.
- Pruebas: `data.test.mjs` 8/8 (todas las estaciones traen `capital`, nula o con formato de capital). `analysis.ui` 16/16: la prueba de la fase 6 recalcula desde `datos.json` las filas de la tabla por capital, las capitales con los tres operadores y las que no tienen estación. También pasan `inicio/ui` 15/15, versiones, enlaces, build-en y mapa.

Decisiones que hay que mantener:
- Sigue siendo **presencia, no trenes por operador**: el agregado por estación no separa los trenes por operador. Las estaciones de Cercanías cuentan como estaciones de la capital (por eso Madrid tiene 17 con Renfe).
- El campo se escribió a mano en la edición actual con la misma función de asignación que el generador. Desde la próxima ejecución semanal lo escribe el generador (en otro orden de claves, sin efecto).

Siguiente: no queda nada pendiente de las propuestas.

## Axe con los bloques plegados (11/12/2026)

- `analysis.ui` revisa también la página tal como carga (cuatro tarjetas principales, el resto plegado): ocho casos nuevos, «Plegado · axe al cargar», en 1440, 768, 390 y 320 px, tema claro y oscuro. Cada uno comprueba que solo se ven 4 tarjetas, que los 4 bloques están plegados y ocultos, que no hay desbordamiento horizontal ni errores de JS, y pasa axe (WCAG 2.0/2.1/2.2 A y AA). Resultado: 8/8 sin violaciones.

## Huecos en los datos (mes sin dato)

Prueba: «Huecos en los datos…» en `tools/inicio-analisis/analysis.ui.mjs`. Sirve una copia de los datos modificada en memoria (la edición real no se toca) con tres huecos:
- un mes vacío dentro de los últimos 12 del INE (total, AV, LD, resto LD, MD);
- el último mes del avión sin dato;
- el último mes de AVE/LD de Renfe sin medias de retraso.

Qué fallaba antes:
- Las ventanas de «12 meses» se sacaban de los últimos 12 puntos con dato. Con un mes vacío, la ventana cubría 13 meses de calendario y la variación salía falseada. Afectaba a la conclusión 1, los mensajes de servicios y del avión y el reparto de 12 meses.
- La descomposición cambiaba en silencio a otro servicio si faltaba el elegido.

Corrección:
- `calWindow`, `shiftMonth` y `lastMonths` exigen meses de calendario consecutivos y completos. Si falta uno, la frase no se publica, y los servicios se alinean al mismo mes final.
- La descomposición avisa «Faltan datos de <servicio>…», sin cascada, y deja la tabla con los demás servicios.

Lo que no depende del hueco se mantiene (mensaje de viajeros, resumen).

Comprobado:
- analysis.ui 25/25, inicio/ui 15/15, data.test 8/8;
- version-assets --check, check-links, build-en --check y mapa --check.

## Estado al cierre (11/12/2026)

**Terminado y publicado.** Todas las fases del plan del Inicio están en `main` y desplegadas en borjamora.es:
- Fases 2 a 10.
- Axe con los bloques plegados.
- Huecos en los datos.

PR fusionadas en esta tanda: 237, 238, 239, 241, 244, 247 y 250. No quedan PR abiertas.

**Cómo se comprobó.** Antes de la PR 250, en local:
- `analysis.ui` 25/25, `inicio/ui` 15/15, `data.test` 8/8;
- `version-assets --check`, `check-links`, `build-en --check` y `mapa --check`.

Después, CI verde en la PR. El JS publicado (`ferro-analysis.js?v=79ff4d2314`) contiene `calWindow`.

**Decisiones que hay que mantener.**
- **Cifras.** Ningún texto con cifras se escribe a mano: conclusiones, títulos-mensaje y frases se calculan desde `datos.json`.
- **Huecos.** Si falta un dato, la frase no se publica; nunca se rellena ni se acepta una ventana incompleta. Las ventanas de N meses usan meses de calendario completos (`calWindow`, `lastMonths`).
- **Accesibilidad.** Todo gráfico lleva tabla alternativa («Ver tabla de datos») y CSV. axe se pasa con los bloques abiertos y plegados.
- **Límites a la vista.** Cada tarjeta escribe su límite:
  - el reparto AV/avión no es cuota de mercado;
  - la presencia de un operador no dice cuántos trenes son suyos;
  - la descomposición LMDI describe vías, no causas;
  - «trenes con demora» es un recuento derivado.
- **Colores.** En la descomposición, «+» es más retraso: rojo. Es al revés que `signClass`.

**Siguiente tarea.** Revisar la tarjeta de evolución del histórico propio del tiempo real cuando tenga **7 días válidos**.

Criterio de validación:
1. La tarjeta y el mapa de calor diario pintan los 7 días.
2. Los textos ya no muestran el estado «sin días cerrados» y no prometen tendencias con menos días de los que hay.
3. Una prueba en `analysis.ui` recalcula una cifra desde `visor-ferroviario/capas/retrasos/<mes>.json`.
4. axe pasa sin errores.

**Bloqueo.** Depende del tiempo. Los días tienen que ser **válidos**, no solo cerrados (ver `visor-ferroviario/RUTAS_ESTADO.md`, 14-12-2026). Cerrados: 10, 12 y 13/12; el 11 se perdió en el cambio de captura. Válidos a 14/12: Cercanías 2 (12 y 13) y AV/LD/MD 1 (12). Cercanías llegaría a 7 con los días 14 a 18, hacia el 19/12; AV/LD/MD, no antes.

Opcional, no pedido: ninguna mejora más de las propuestas A/B queda abierta.

## Movilidad: lectura, filtros y conectividad (20-12-2026)

**Hecho**
- Fuera «Qué no dicen estos datos» y la nota de fuente de Estacionalidad. El índice estacional va en % sobre la media (verde por encima, rojo por debajo).
- Trimestral y anual en estilo IBCS: año anterior en gris y actual en negro, con la variación en verde o rojo.
- Alta velocidad: el tooltip no sale de la tarjeta y el relleno y la rejilla son más claros.
- Avión por tipo de tráfico (`airtypes`): peninsular, insular y nacional del INE (tabla 20239); internacional calculado con Aena (`aena.py`, `aena-pasajeros.json`): pasajeros de aeropuertos menos dos veces el tráfico interior. Frente a Eurostat: +0,3–0,4 % desde 2022 y hasta un 3 % antes.
- Mapa: arcos por tipo de servicio, etiquetas sin solape, panel lateral y clic en una capital para fijarla como origen.
- Matriz: SVG propio por zonas, cortes fijos, destinos por capital, cruceta, teclado y pantalla completa.
- Barra de filtros fija (`.fa-filterbar`, dentro de `.fa-zone`): acompaña al bloque 2 y se va con él. Cambiar el origen no mueve la tarjeta que se lee.
- Circulaciones por hora: rejilla a todo el ancho con perfil del laborable medio y total del día.

**Decisiones que hay que mantener**
- `:host([data-ferro-home])` usa `overflow-x: clip`: con `hidden` ningún `sticky` funciona. La cabecera del manual sigue sin fijarse, como antes.
- En móvil la fila de búsqueda queda fuera al fijarse la barra; solo acompañan origen, periodo y «quitar».
- «Circulaciones por hora» mezcla dos bases y lo rotula: la rejilla no lleva Cercanías; el total semanal y la tabla, sí.

**Comprobado**
- Conectividad recalculada desde el GTFS con la regla del generador: 448 de 448 pares con un extremo solo de Renfe coinciden el lunes 14-12. El resto de días solo difiere Barcelona–Girona (1–3 trenes más en lo publicado, causa sin aclarar). OUIGO e iryo no entraron en el recálculo.
- `analysis.ui` 26/26.

**Siguiente tarea.** Cargar noviembre cuando el INE lo publique (a 20-12-2026 su último mes es octubre; Aena ya tiene noviembre). Validación: `data.test.mjs` en verde y último periodo «noviembre de 2026».

## Gráficos de puntualidad y ciudades, y logotipos de redes (21-12-2026)

- «Puntualidad mensual por servicio»: barras por tramos disjuntos (5–15, 15–30, 30–60, ≥ 60 min; resta de los umbrales acumulativos de Renfe) con marca del mes anterior. La tabla del informe, plegada.
- «Por qué cambian los minutos de retraso»: cascada con hilos entre pasos y los cuatro servicios a la misma escala en horas; cada fila es un botón que cambia la cascada (`data-fa-decomp-pick`).
- «¿Más trenes por habitante…?»: seis columnas por nivel de oferta con cortes fijos (sin estación, < 5, 5–10, 10–20, 20–40, ≥ 40) y mediana. Sustituye al eje logarítmico, que amontonaba los puntos a la izquierda. El corte de 20 del texto se eligió al ver los datos: es descriptivo.
- «Conexiones y otros transportes cercanos»: logotipos de Wikimedia Commons en `estaciones/redes/` (origen y licencias en su `LEEME.md`). `networkOf()` deduce la red y corrige el modo. TIB, Metrocentro (Tussam) y Sóller usan el logotipo de la web del operador (PNG, sin licencia abierta).
- Comprobado con `analysis.ui.mjs` (test nuevo «Puntualidad por tramos y ciudades por grupos»), `stations.ui.mjs`, `inicio/ui.mjs` y `data.test.mjs`.
- Generador del catálogo ejecutado completo el 22-12-2026 con la consulta nueva a Wikidata: 0 códigos sin nombre y ninguna parada propuesta. No se ha publicado ese borrador: con las rutas de la semana del 28-12 salen 9 estaciones (8 de Teruel–Sagunto y Universidad de Cádiz) y entran 4 (R3), y habría que revisarlo aparte.
- Catálogo del 22-12-2026: entran Figaró, La Garriga (R3), La Llagosta y Montcada i Reixac (R2) con `tools/estaciones/add.py`; las 34 estaciones de Zaragoza-Teruel-Sagunto (códigos 67xxx) llevan el aviso «Servicio en autobús» (`NOTICES` en `build.py`), y La Garriga y Figaró, «Hacia Barcelona, en autobús». Desde el 23-12-2026 también avisan las 32 de Yunquera de Henares a Grisén (`JALON`), sin trenes desde el 1-4-2025; el GTFS deja de traerlas el 6-1-2027, así que `KEEP` las conserva. El mismo aviso llevan Soria, Quintana Redonda, Tardelcuende y Almazán-Villa (`SORIA`), con el corte y la fecha de esa línea: fuente, el plan alternativo Soria-Madrid de Renfe; prensa local del 24-11-2026, seguía en autobús. Reapertura prevista para principios de 2027, sin fecha. Quitarlo cuando Renfe retire su aviso, no cuando el GTFS anuncie trenes. `KEEP` conserva la C5 y Universidad de Cádiz en semanas sin trenes.
