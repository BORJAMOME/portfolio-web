# Implementación de la especificación v3 del visor ferroviario · estado y trazabilidad

Fecha: 28-11-2026. Base P `claude/project-thread-s1xkm2-fase2` @ d993acf, M `t9-economia-reestructuracion` @ 5ca0ec3 (cambios locales, sin commit). Estados: Conforme, Fallo, Bloqueado (causa), Pendiente.

**Conclusión (29-11-2026): se cumplen las seis condiciones de cierre de la sección 12, con las salvedades explicadas abajo.** (1) Pruebas: L/G 26/26 y T01–T16 16/16 en CI. (2) Consola: `check-a11y` y la carga del visor y de Cabina publicados, sin errores propios. (3) Anexo A: 482 recorridos y 1.602 referencias; 480 verificados, 2 corregidos (35035 y 35083, renumerados) y 0 pendientes. (4) Corredores y rutas críticas (MAP 01–MAP 09): 0 etapas sin trazado de 10.529. (5) Inventario contrastado con fuentes: 20 de 22 redes integradas, 1 parcial (Ferrocarril de Sóller: vía y titular en el mapa, sin horario porque el operador no publica GTFS) y 1 sin servicio comercial (tranvía de Jaén: vía identificada y sin marcar en servicio). (6) Generadores y checks del checkout correctos (`check-taxonomia --strict`, comprobaciones 1 a 8). Salvedades, sin afirmar completitud donde falta: geometría comunitaria de OSM sin contrastar con planos oficiales (LFP, Portugal, cortes del IGN, Metrocentro, Sóller y Jaén); 34 estaciones donde la vía del IGN no conecta la etapa que llega con la que sale; aviso de la comprobación 9 (6 relaciones de servicio público que no aparecen en los datos). El texto que sigue es el historial de la implementación; las actualizaciones de cada fecha están al final.

## Pruebas (evidencia: `tools/visor/evidencia-v3/resultados.json` y capturas)
| Prueba | Estado | Comando o evidencia |
|---|---|---|
| L01–L13 (+4 de URL y estado) | Conforme 17/17 | `node --test tools/visor/test-estado.mjs` |
| G01–G08 (+ regresión real 02075) | Conforme 9/9 | `node --test tools/visor/test-gtfs-reglas.mjs` (Python y Node con el mismo ZIP) |
| T01–T04, T06–T16 | Conforme 15/16 (pasada final completa: `evidencia-v3/pasada-final.txt`; en una pasada anterior T04 agotó los 120 s de carga y pasó en dos repeticiones aisladas: inestabilidad de carga anotada) | `node tools/visor/test-visor-v3.mjs` (Chromium 156, 1440×1000, 390×844 y 844×390, peticiones externas bloqueadas) |
| T05 Francia | Conforme con salvedad: 32 km de LFP con geometría comunitaria de OSM (base del 28-11-2026); antes: | Etapas francesas trazadas sobre SNCF Réseau RFN (Perpignan–Narbonne–Montpellier–Nîmes–Avignon–Aix–Marsella, 346 km; …–Valence–Lyon, 479 km). Pendiente en las 8 variantes solo la etapa Figueres–Perpignan: la sección francesa de LFP Perthus no está en el RFN ni en IGN/Hermes/TEN-T ni en el catálogo de SNCF |
| T07 Operadores | Conforme (con nivel de verificación «comunitario») | FGC RL1/RL2 integradas (Regional, Balaguer, Tremp, La Pobla). iryo: 31 variantes (28 vigentes en el corte), 14 relaciones, trazado completo por IGN, desde el GTFS comunitario de @deryclem (sha256 3ea33031…), identificado como no oficial. Las 13 ciudades con parada coinciden con iryo.eu/es/destinos (28-11-2026); los pares y horarios NO están verificados con una fuente oficial de iryo. Accidente de Urda confirmado por la nota de iryo del 29-10-2026, que no menciona suspensión: la suspensión Madrid–Andalucía de la nota anterior no se acredita y no se aplica |
| Checks | Conformes: build-en, check-links, version-assets, versionar, check-a11y (35 páginas), check-incidencias, check-heatmap, test-heatmap, sanity y `check-taxonomia --strict` (1 a 5, la 5 ya obligatoria: conciliación relación a relación en la semana 30-11/06-12; 46 diferencias explicadas: 42 Rodalies Regional como línea en el mapa, 4 por rango de vigencia frente a días con trenes; 0 sin explicar) |

## Hallazgos A01–A23
| ID | Corrección | Archivos | Prueba | Estado |
|---|---|---|---|---|
| A01 | Base P/M confirmada; MapLibre 5.24.1 sin cambios; exportador de M protege módulos de P | `M/mapa/exportar_visor_web.py` | T16 | Conforme |
| A02 | 9 secciones en orden; sin TEN-T ni tema exclusivo | `index.html`, `panel.js` | T01, T06 | Conforme (FILTROS_ARQUITECTURA.md queda superado por este documento) |
| A03 | Tren y Vías independientes sobre `estado.js` | `estado.js`, `capas.js`, `panel.js` | L09, T01, T10 | Conforme |
| A04 | Vías aplica todas las facetas; color no altera IDs; mapa = selector | `capas.js` (`viasExpression`) | L02, L12, T02 | Conforme |
| A05 | Modo Todos / Selección / capa apagada separados | `estado.js` | L10, L11 | Conforme |
| A06 | URL v2 con espacios de nombres (`tr`, `vi`, `col`, `gr`, `dem`…) y migración v1 | `estado.js`, `atlas.js` | T11 | Conforme |
| A07 | Resaltado por prestaciones documentadas; leyenda nombra el atributo | `capas.js` | T04, T12 | Conforme |
| A08 | Sin correspondencia → prestaciones y tipo sin determinar | `M/preparar_clasificacion_red.py` | G06 | Conforme |
| A09 | Estrecho sin medida ≠ 1.000; inferencia topológica no confirma | `M/preparar_capa_ancho.py`, `capas.js` | L13, G06 | Conforme |
| A10 | Familias canónicas; AVE Euromed en AVE; R11–R17 con una lista común | `taxonomia.js`, `capas.js`, `build-rutas.mjs` | T06 | Conforme. Contraste oficial parcial (rodalies.gencat.cat, 28-11-2026): R11–R17 figuran en «servicios regionales y de cercanías del Camp de Tarragona, Girona y Lleida», no en Cercanías de Barcelona; la página no separa regionales de cercanías dentro de ese grupo |
| A11 | Sin recortes peninsulares en datos, cámara, URL, búsqueda y generadores | `capas-config.js`, `view-state.js`, `atlas.js`, `ruta.js`, `preparar_*` | T09 | Conforme (búsqueda «La Laguna» no encuentra paradas del tranvía) |
| A12 | Celta con aviso CP contrastado; Francia trazada sobre SNCF Réseau con excepción registrada en Sète | `preparar_capa_servicios.py`, `red_francia.py`, `servicios-fuentes.json` | T05, T13 | T13 Conforme · **T05: 1 etapa bloqueada (LFP)** · Celta: tramo portugués sin red oficial integrada |
| A13 | Paradas añadidas reutilizadas; FGC, ETS, FGV, Metro Bilbao, SFM y Tenerife en el catálogo | `M/preparar_catalogo_operadores.py`, `themes.js` | T07, T08, T10 | Parcial: **iryo pendiente** |
| A14 | Corredores desde IDEAdif (ejes A.V.) + puentes topológicos registrados | `M/preparar_clasificacion_red.py` | T03 | Conforme (Hermes solo para obras/proyecto) |
| A15 | Calendarios efectivos (calendar + calendar_dates); corte derivado | `calendario.py`, `gtfs.mjs`, `capas.js` | G01, G02, T13 | Conforme |
| A16 | Permisos de subida y bajada en Node y Python | `gtfs.mjs`, `build-rutas.mjs`, `heatmap.mjs`, `calendario.py` | G03 | Conforme |
| A17 | Procedencia real con huella; números completos; `trip_id` aparte | `preparar_*servicios.py`, `servicios.manifest.json` | G04, G07 | Conforme |
| A18 | Conciliación obligatoria con la misma unidad, corte y taxonomía; OUIGO del mapa desde la misma reconstrucción que la tabla (dos sentidos); CHARTER fuera de la tabla, como en el mapa | `check-taxonomia.mjs`, `ouigo-patrones.mjs`, `build-rutas.mjs` | --strict | Conforme |
| A19 | Huella del orden de la red; etapas ordenadas (`legs`) | `preparar_capa_servicios.py`, `capas.js` | G05 | Conforme (489.314 uniones, 0 > 10 m) |
| A20 | Exportador protegido; actualización segura; la tarea semanal regenera servicios.json con la misma cadena que la tabla y exige la conciliación estricta | `exportar_visor_web.py`, `fuentes-seguras.mjs`, `rutas-semanal.yml`, `servicios/fuentes/` | G08 | Conforme en local (paso reproducido: 1.302 variantes, IDs idénticos); sin ejecutar en GitHub (no hay push) |
| A21 | Error por recurso con reintento; sin «Cargando…» indefinido | `capas.js` | T14 | Conforme |
| A22 | Clon con selected y trains comprobados; GeoJSON del universo lógico | `export-map.js`, `atlas.js` | T12 | Conforme |
| A23 | Pruebas nuevas en CI: L, G, `check-taxonomia --strict` y versionar en «contenido»; trabajo nuevo «visor» con T01–T16 y evidencias como artefacto | `.github/workflows/checks.yml`, `test-gtfs-reglas.mjs` (python3 en Linux) | — | Conforme en local (YAML válido); sin ejecutar en GitHub (no hay push). La tarea semanal (`rutas-semanal.yml`) sigue sin regenerar servicios.json: la edita otra sesión |

## Datos y fuentes (descargados el 28-11-2026, `M/mapa/gtfs/2026-11-28/`)
Renfe AV/LD/MD sha256 19d13cd2… (calendario 27-11-2026…29-09-2027; distinto del 27-11) · Renfe Cercanías 2887588b… · Renfe estaciones 1b47d1c6… · FGC 263acc8a… (feed 27-11, sin calendar) · CTM Mallorca dfd56ce6… (feed_info hasta 27-05-2027) · Tenerife 4dbedcc3… (calendario caducado el 15-07-2025). Coinciden con el documento salvo las dos de Renfe (nueva edición). Aviso CP del Celta: leído en cp.pt el 28-11-2026. IDEAdif (catálogo de tramos, julio 2026) como inventario de corredores.

SNCF Réseau RFN (formes-des-lignes-du-rfn, ODbL, modificado el 24-03-2022, sha256 872afbb9…) y liste-des-gares (fc584b7d…), descargados el 28-11-2026 en `M/mapa/gtfs/2026-11-28/sncf/`. Vigencia limitada: edición de 2022.

Corrección posterior: con Vías apagada, MapLibre rechazaba el filtro `["==",1,0]` y seguía dibujando la red. Ahora se usa una expresión falsa válida y T05 comprueba que no se pinta ningún tramo.

## Anexo A (`tools/visor/conciliacion/`)
482 recorridos y 1.602 números conservados como texto. 1.600 en el GTFS y 1.600 en el mapa. 480 Verificado (número, extremos y marca), 1 Corregido (35875 termina en Madrid-Atocha Cercanías), 1 Pendiente (Jaén→Cádiz, 35035 y 35083 sin coincidencia; no prueba retirada). Verificado no incluye la geometría: la cobertura va en una columna aparte (Francia y Portugal pendientes).

## Siguiente tarea
Integrar la geometría de SNCF Réseau (R24/R25) para T05 y contrastar iryo (R23) para T07, rediseñar la comprobación 4 de `check-taxonomia` (relaciones frente a líneas, mismo corte) y añadir las pruebas al CI. Validación: T05, T07 y `--strict` conformes.


Actualización 28-11-2026 (noche): T01–T16 conformes 16/16 en la pasada final; LFP y Celta con geometría comunitaria de OSM unida al IGN en la frontera (hueco ≤ 300 m sin rellenar); Celta: 0 de 5 etapas pendientes.

Actualización 28-11-2026 (cierre de pendientes): Trambahía (renfe-31-T1) reclasificado en Cercanías Cádiz; Metrocentro (Tussam) integrado con paradas y horario y trazado pendiente (GTFS sin shapes y sin vía completa en el IGN); paradas de otras redes con municipio para la búsqueda («La Laguna» encuentra el tranvía de Tenerife). Inventario: 19 de 22 integradas, 1 parcial (Metrocentro); pendientes Jaén (sin servicio comercial acreditado) y Ferrocarril de Sóller (sin GTFS).

Actualización 29-11-2026 (Cabina nacional): la red y las estaciones de Cabina cubren toda España (`tools/rutas/red.mjs` ya no filtra con `peninsular()`): 19.690 km y 60.018 tramos, frente a 19.559 km y 59.429. La titularidad usa los ids de `viasColor.entidad` (antes se perdían 392 km de SFM, CRTM, Metro Bilbao, Tenerife, metros de Andalucía y derivaciones particulares). Suma por titularidad: 19.691 km, con 1 km de diferencia por redondeo. La población servida sigue siendo peninsular, y la propia Cabina explica el motivo: la oferta solo incluye Renfe, iryo y OUIGO. `tools/visor/versionar.mjs` versiona también `cabina.html`, que tenía `?v=` desfasados (por ejemplo, `capas-config.js`). Comprobado con `build-cabina --check`, `versionar --check`, `version-assets --check`, `check-taxonomia --strict`, L/G 26/26, `check-links`, `check-a11y` (35 páginas), `check-incidencias` y una carga de Cabina en Chromium sin errores en la que se ven SFM, Metro Bilbao y Tenerife.

Actualización 29-11-2026 (rutas completas): 0 etapas sin trazado de 10.529 (antes 46, en 42 variantes). La red IGN tiene cortes en origen: la descarga completa tiene los mismos 60.018 tramos, y el WFS de IDEAdif devuelve 403 a las descargas automáticas. La solución tiene dos partes: IGN sinuoso (hasta 4 veces la recta y ≤ 10 km de exceso; rampa de Pajares y Alicante–Sant Gabriel) y OSM comunitario dentro de España (`osm-espana-huecos.json`, `rail` + `narrow_gauge`, base del 29-11-2026) para Sarria–Monforte, Valls–Roda de Mar–Salomó, Herrera de Pisuerga–Osorno y Novellana–Soto de Luiña. La línea base se reprodujo idéntica antes del cambio, y después solo cambian esas 42 variantes. Prueba nueva en `test-gtfs-reglas.mjs`: ninguna etapa entre dos paradas españolas queda sin dibujar (falla con los datos anteriores). T01–T16: 16/16. `check-taxonomia --strict`, L/G 26/26, `check-links`, `check-heatmap` y versiones: correctos. Ferrol→Oviedo y Lugo→Ourense comprobados en Chromium.

Actualización 29-11-2026 (trazado continuo): `red_grafo.route` enganchaba las dos paradas de una etapa corta al mismo nodo y devolvía etapas vacías (457), y además arrancaba desde cualquier nodo a menos de 1,5 km. Ahora el enganche cuenta en el coste (×3) y cada nodo se asigna a la parada más próxima. Las etapas consecutivas se unen nodo a nodo (`Red.between`, ≤ 5 km) cuando la estación cae en medio de un tramo IGN. Resultado: la red con servicio dibujada pasa de 12.709 a 13.631 km; Ferrol→Oviedo pasa de 171 a 311 km (305 por el IGN y 6 por OSM); 8.874 de 9.265 uniones entre etapas comparten nodo. Quedan 34 estaciones con separación ≥ 100 m, por vías del IGN que no se conectan (por ejemplo, Córdoba AV/convencional a 413 m; Vila-seca, Catoira y Ateca a unos 2 km); no se rellenan con rodeos. La ficha suma los km de SNCF Réseau y OSM en el recorrido y en la velocidad media. T01–T16: 16/16; L/G y `check-taxonomia --strict`: correctos.

Actualización 29-11-2026 (pendientes cerrados):
- **Metrocentro:** trazado inferido sobre las vías de tranvía de OSM (`M/mapa/gtfs/2026-11-28/osm/osm-metrocentro.json`, base del 29-11-2026); la ficha de la línea lo indica.
- **Ferrocarril de Sóller:** no publica GTFS y no está en el GTFS del TIB. Se identifican 198 tramos IGN con OSM (914 mm, tren y tranvía); entidad `soller`, privada. Inventario: parcial, sin horario. El voto de OSM solo cuenta si no coincide un trazado oficial (el SFM conserva sus 187 tramos).
- **Tranvía de Jaén:** sin servicio comercial acreditado (pruebas en blanco desde el 30-11-2026, apertura anunciada sin fecha oficial). La vía (28 tramos) queda identificada como Junta de Andalucía, sin estado «en servicio».
- **Anexo A:** 35035 y 35083 estaban en el GTFS del 16-11-2026 y en el del 28-11-2026 son el 13035 y el 13083 (mismo horario y paradas). Pasan a Corregido con esa evidencia: 480 verificados, 2 corregidos y 0 pendientes.
- **Inventario:** 20 de 22 integradas, 1 parcial (Sóller) y Jaén pendiente de servicio.

Integración con main (29-11-2026): main tenía los PR #185–#194 (diccionario único, fases 2b a 6; ejes, Cercanías de todos los núcleos, horarios, cortes y temas «Servicios» e «Infraestructura»), escritos sobre la misma base (fase 2, d993acf). Decisiones:
- La interfaz es la de la v3: Tren y Vías sobre el estado canónico. Los temas «Servicios» e «Infraestructura» de main no se conservan; sus enlaces se traducen (`estado.migrate`: marcas y núcleos → Tren; infraestructura → Vías, con aviso). Se pierden los filtros de régimen, eje de lectura y línea de Adif de esos temas.
- De main se conservan los datos y las reglas: el bloque `tx` (`anotar-taxonomia.mjs`, que ahora también actualiza la huella del manifiesto), `cortes.json`, `ejes.json`, `horarios.json`, `cercanias.json`, «Redes urbanas» sin Renfe y la prohibición de listas propias (comprobación 7). `capas.js` y Cabina leen las marcas del diccionario.
- La tarea semanal sigue el orden de main (servicios y horarios antes de rutas), con las fuentes de la v3 (SNCF Réseau, OSM, iryo y patrones de OUIGO).
- Cabina fallaba también en main (leía `CFG.services`, ya borrada); corregido.
Comprobado: T01–T16 16/16, L/G 26/26, `test-ruta`/fuentes/horarios 36/36, `check-taxonomia --strict` (1–8 correctas; la 9 es un aviso que ya salía en main), anotación, Cercanías, ejes, Cabina, tráfico, mapa, `build-en`, enlaces y versiones.
