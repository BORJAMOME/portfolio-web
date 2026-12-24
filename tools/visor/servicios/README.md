# Generador de `servicios.json`

Genera `visor-ferroviario/capas/servicios.json`, es decir, las variantes comerciales, las paradas y el trazado inferido sobre la red IGN, a partir de los GTFS oficiales de Renfe y del horario oficial de OUIGO. Solo usa la librería estándar de Python (3.12 o posterior).

## Cadena de ejecución

Desde esta carpeta:

```bash
# 1. GTFS de Renfe -> catálogo intermedio (variantes, paradas, calendarios)
python preparar_servicios.py --national <google_transit.zip> --commuter <gtfs_renfe_cercanias.zip> \
  --out <tmp>/services-catalog.json --cutoff AAAA-MM-DD

# 2. Solo si cambia fuentes/ouigo-horario-2026-2027.json: reescribe el bloque «ouigo» de fuentes/servicios-fuentes.json
python preparar_fuentes_ouigo.py fuentes

# 3. Catálogo + fuentes curadas + red IGN -> capa del visor
python preparar_capa_servicios.py --catalog <tmp>/services-catalog.json --cutoff AAAA-MM-DD \
  [--out ../../../visor-ferroviario/capas/servicios.json]

# 4. Mismos GTFS + catálogo + servicios.json -> horas de paso del buscador de rutas
python preparar_horarios.py --national <google_transit.zip> --commuter <gtfs_renfe_cercanias.zip> \
  --catalog <tmp>/services-catalog.json [--out ../../../visor-ferroviario/capas/horarios.json]
```

La tarea semanal (`.github/workflows/rutas-semanal.yml`) ejecuta los pasos 1, 3 y 4 cada lunes con la fecha del día como corte, antes de `tools/build-rutas.mjs`. Así el mapa (servicios.json), el buscador (horarios.json) y la tabla (rutas.json) usan los mismos horarios.

- `--cutoff` vale `2026-11-16` por defecto, que es el corte de la capa publicada. Use la misma fecha en los pasos 1 y 3.
- `--out` del paso 3 escribe por defecto en `visor-ferroviario/capas/servicios.json`. Para probar, apúntelo a una carpeta temporal.
- En Windows, ejecute con `python -X utf8`. Sin esa opción, `preparar_fuentes_ouigo.py` falla al imprimir «→» en la consola.

Fuentes de los GTFS (URL en `SOURCES`, dentro de `preparar_servicios.py`):

- Renfe AV/LD: `https://ssl.renfe.com/gtransit/Fichero_AV_LD/google_transit.zip`
- Renfe Cercanías: `https://opendata.euskadi.eus/transport/moveuskadi/renfe_cercanias/gtfs_renfe_cercanias.zip`

## Entradas

| Archivo | Qué es | ¿Se versiona? |
|---|---|---|
| `fuentes/servicios-fuentes.json` | Fuentes citadas, relaciones OUIGO, iryo, Alvia, nocturnos y renombres (curado) | Sí |
| `fuentes/ouigo-horario-2026-2027.json` | Trenes leídos del PDF oficial «Horarios OUIGO 2026-2027» | Sí |
| `fuentes/espana.json` | Contorno de España, para marcar las estaciones dentro o fuera | Sí |
| `fuentes/red-ign.geojson` | Red IGN (RailwayLink) con 7 decimales; solo `id`, `length_m` y `nominalgauge` | Sí (24 MB) |
| Zips GTFS de Renfe | Se descargan en cada ejecución | No |
| `services-catalog.json` | Intermedio del paso 1 (unos 25 MB) | No |

`fuentes/red-ign.geojson` es JSON compacto, con solo las claves que lee `red_grafo.py` (no lleva los `type` de GeoJSON). Hay que conservar el orden de los tramos, porque el índice de cada tramo es el número que guarda `edges` en `servicios.json`. No sirve `visor-ferroviario/datos.json` en su lugar: redondea las coordenadas a 5 decimales, lo que une nodos cercanos y cambia el trazado de 136 variantes.

## Procedencia

Copiado de `manual-ferrocarriles/mapa/` (commit `5ca0ec3`, 25-11-2026; `preparar_horarios.py`, 27-11-2026). Solo se han cambiado las rutas, los argumentos `--out`, `--catalog` y `--cutoff`, y la red, que ahora es la versión reducida de `fuentes/`. Con `renfe-avld-2026-11-16.zip` y `renfe-cercanias-2026-11-17.zip`, la cadena reproduce byte a byte el `servicios.json` publicado.


## Etapas fuera de España (especificación v3, MAP 04)
`preparar_capa_servicios.py --rfn <formes-des-lignes-du-rfn.geojson>` traza las etapas francesas sobre la red de SNCF Réseau
(`red_francia.py`: solo líneas «Exploitée», empalmes ≤ 50 m, desvío ≤ 1,6 veces la recta). Excepción registrada: empalme de Sète
(líneas 810000 y 640000, 382 m entre extremos). La sección de la concesión LFP Perthus (frontera–Perpignan) no está en el RFN ni
en ninguna otra fuente oficial abierta localizada: esa etapa queda pendiente y no se dibuja. Portugal (Celta): sin red oficial integrada.
Fuente: https://ressources.data.sncf.com/explore/dataset/formes-des-lignes-du-rfn/ (ODbL, modificado el 24-03-2022, descargado el 28-11-2026).

## OUIGO e iryo (especificación v3, A18 y MAP 08)
- OUIGO: `node tools/visor/servicios/ouigo-patrones.mjs` escribe `fuentes/ouigo-patrones.json` con la misma reconstrucción que la tabla
  Rutas (`build-rutas.mjs · ouigoFromAtlas`, horario oficial OUIGO 2026-2027) y `preparar_capa_servicios.py` genera con él las variantes
  del mapa en los dos sentidos. Ejecútelo antes de regenerar `servicios.json`.
- iryo: `--iryo .cache/rutas/iryo.zip` (GTFS comunitario de @deryclem, no oficial). Paradas asociadas a la estación de Renfe a ≤ 600 m
  con más palabras en común; nivel de verificación «comunitario»; ciudades contrastadas con iryo.eu/es/destinos (28-11-2026).
- Comando completo: `python -X utf8 preparar_capa_servicios.py --catalog <catálogo> --rfn <formes-des-lignes-du-rfn.geojson> --iryo ../../../.cache/rutas/iryo.zip`
- Conciliación obligatoria con la tabla: `node tools/check-taxonomia.mjs --strict` (comprobación 5, relación a relación).

## Geometría comunitaria de OpenStreetMap (decisión del usuario, 28-11-2026)
Solo para etapas sin geometría oficial abierta: la sección francesa de LFP Perthus (frontera–Perpignan) y la línea del Minho
(Valença–Porto, Celta). `--osm <osm-lfp.json> <osm-minho.json>` (Overpass, `way[railway=rail]` sin vías de servicio; ODbL, base OSM del
28-11-2026). La etapa que cruza la frontera usa el IGN hasta el último nodo español y OSM desde ahí; las etapas íntegramente portuguesas
van por OSM con desvío ≤ 1,6 veces la recta. Cada etapa lleva `src: "osm"` y `comunitario: true`; la ficha lo advierte. No acredita
titularidad, ancho ni prestaciones. Entre el nodo IGN y el vértice OSM puede quedar un hueco ≤ 300 m que no se rellena.
Consultas: `M/mapa/gtfs/2026-11-28/osm/q-lfp.txt` y `q-minho.txt` (servidores Overpass: overpass-api.de y maps.mail.ru).

### Cortes de la red IGN dentro de España (decisión del usuario, 29-11-2026: «quiero ver las rutas completas»)
La red IGN (RailwayLink) tiene la vía cortada en algunos tramos con servicio comercial; la descarga completa del IGN tiene los
mismos 60.018 tramos, así que no es un filtro nuestro, y el WFS de IDEAdif rechaza las descargas automáticas (403). Por eso:
1. **IGN sinuoso** (`winding()`): si el camino IGN supera 2,2 veces la recta pero no 4 y el exceso es ≤ 10 km, se acepta. Cubre
   la rampa de Pajares (Puente de los Fierros–Linares-Congostinas) y la salida de Alicante (Terminal–Sant Gabriel, 5,0 km en
   el IGN frente a 5,4 en OSM).
2. **OSM dentro de España**: si no hay camino IGN, vías de `fuentes/osm-espana-huecos.json` (`q-espana-huecos.txt`, `rail` y
   `narrow_gauge`, base OSM del 29-11-2026) con desvío ≤ 1,6 veces la recta: Sarria–Monforte (35,1 km), Valls–Roda de Mar–Salomó,
   Herrera de Pisuerga–Espinosa de Villagonzalo–Osorno y Novellana–Valdredo–Soto de Luiña. Etapas `src: "osm"`, `comunitario: true`.
Resultado (corte 28-11-2026): 0 etapas sin trazado de 10.529 (antes 46 en 42 variantes). Un tramo en obras no se quita: si el
horario tiene trenes, la etapa se dibuja.
Excepción (24-12-2026): las líneas nuevas en obras de `tools/visor/obras.json`, que el IGN dibuja como vía y no se han abierto
nunca. `red_grafo.py` las salta (índices en `capas/en-obras.json`); al abrirse una, se quita de `obras.json`.
Las paradas de los GTFS con coordenadas erróneas se corrigen con `capas/correcciones-estaciones.json` antes de trazar;
`node tools/visor/comprobar-estaciones-ign.mjs` repite el contraste con el IGN (necesita red).

## Cadena reproducible y tarea semanal (A20)
Entradas fijas versionadas en `fuentes/`: `sncf-rfn-lineas.geojson` (SNCF Réseau, ODbL, 2022), `osm-lfp.json`, `osm-minho.json` y `osm-espana-huecos.json`
(OpenStreetMap, ODbL, con sus consultas `q-*.txt`), `ouigo-patrones.json` y `red-ign.geojson`. La tarea semanal
(`.github/workflows/rutas-semanal.yml`) descarga y valida una sola vez con `build-rutas.mjs --download-only`, regenera
`servicios.json` y `horarios.json` y después Rutas, siempre con los mismos GTFS de `.cache/rutas` (incluido iryo).
`check-taxonomia --strict` concilia las relaciones y compara las huellas SHA-256 de las fuentes antes de publicar.
Una descarga fallida conserva la copia anterior solo si sigue siendo válida; sin copia válida se detiene la tarea.
Comando local equivalente (desde esta carpeta, tras descargar las fuentes):

    node ouigo-patrones.mjs
    python -X utf8 preparar_servicios.py --national ../../../.cache/rutas/renfe.zip --commuter ../../../.cache/rutas/cercanias.zip --out <tmp>/services-catalog.json --cutoff AAAA-MM-DD
    python -X utf8 preparar_capa_servicios.py --catalog <tmp>/services-catalog.json --out <tmp>/servicios.json --rfn fuentes/sncf-rfn-lineas.geojson --iryo ../../../.cache/rutas/iryo.zip --osm fuentes/osm-lfp.json fuentes/osm-minho.json fuentes/osm-espana-huecos.json

Comprobado el 28-11-2026: reproduce las mismas 1.302 variantes (IDs idénticos) que la capa instalada.
