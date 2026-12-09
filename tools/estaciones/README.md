# Catálogo de estaciones del inicio

El componente común `ferro-stations.js` se monta debajo de las seis fichas Renfe.
`estaciones/catalogo.js` permite usarlo tanto por HTTP como desde `file://` sin
consultas en vivo a Wikipedia ni a APIs de horarios. Solo se carga al acercarse a
la sección. El JSON contiene la misma edición y facilita comprobar sus datos.

## Alcance y recuento

Estaciones con servicio comercial de viajeros de las redes estatales y
autonómicas, incluidas las líneas públicas de cremallera y el ferrocarril regular
de Sóller. Se excluyen metro, tranvía, funiculares, puntos extranjeros y
instalaciones históricas que no tengan transporte regular. Los recintos con
códigos comerciales distintos permanecen separados. Las plataformas y accesos
GTFS se agrupan por su estación padre. Un UIC compartido y verificado, o una
equivalencia explícita revisada, permite conciliar operadores.

El resultado es un **catálogo de servicio fechado**, no una cifra oficial de todas
las infraestructuras ferroviarias de España. No debe confundirse con las 1.440
paradas estatales activas en el día laborable de los indicadores del inicio.
El inventario de Adif (1.445) y el de Adif AV (46) a 1/1/2026 tienen otro ámbito,
fecha y criterio; sumarlos no produce el total nacional solicitado.

La edición actual cruza la semana estatal 7/12–13/12/2026 (GTFS del 6/12) con los
calendarios autonómicos 5–19/12/2026. Las líneas sin GTFS se incorporan a partir de sus
paradas públicas y horarios comerciales; no se inventan frecuencias. Los horarios
estacionales y las incidencias deben comprobarse antes de viajar.

FGV L9 Benidorm–Dénia se incorpora como ferrocarril regional: el GTFS la codifica
como tranvía junto a las otras líneas de TRAM. La clasificación de Cercanías de
la Generalitat justifica la excepción. Euskotren L3 y las líneas exclusivamente
metropolitanas de FGC se excluyen del catálogo y solo se usan para enlaces.

## Relaciones y datos técnicos

Cada destino representa una estación española distinta alcanzable en un mismo
tren, con permisos de subida en origen y bajada en destino. Se conserva el
sentido. No se calcula cierre transitivo ni se mezclan trenes para inventar viajes
directos. Se conservan todos los destinos del conjunto de horarios, sin recortarlos
a los ocho más frecuentes. Los destinos fuera de España no forman parte de esta
edición del catálogo. La lista se puede buscar y cada destino abre su ficha.

Las paradas programadas son una observación fechada, no viajeros ni frecuencias
de todos los días. Los datos técnicos ausentes se omiten. `P1103` de Wikidata es
**vías con andén**, no número de andenes; `P1619` se muestra solo como año para no
inventar la precisión del día. Una fecha puede referirse al edificio actual.

Los enlaces locales se identifican en horarios GTFS, la capa urbana oficial del
atlas y datos geográficos de Wikidata. Solo aparecen puntos situados a un máximo
de 600 m en línea recta (450 m para otra estación ferroviaria). No constituyen una
lista exhaustiva de líneas de autobús ni garantizan un recorrido peatonal accesible.
La ficha y su pie explican estas limitaciones.

## Imágenes y licencias

La identidad se concilia mediante UIC y proximidad, o nombre compatible a menos
de 350 m. Las fotografías proceden del `P18` de la estación identificada. Commons
aporta URL, autor, página del archivo y licencia: solo se aceptan CC BY, CC BY-SA,
CC0 y dominio público. El crédito acompaña siempre a la foto. No se descargan ni
se publican fotos sin licencia identificada. Cuando no hay foto válida o falla
su carga, se muestra un SVG de ubicación, elaborado con el límite de España del
atlas. Nunca se muestra una imagen de otra estación como sustituta.

La CSP permite imágenes únicamente desde los dominios de Wikimedia además de
los ya existentes. Los datos se escapan al renderizar; los enlaces de fotos y
licencias tienen una lista de dominios permitidos. Las atribuciones de los datos,
incluida la de CTM bajo CC BY 4.0, se conservan en un pie desplegable común.

## Fuentes y reproducción

`sources.json` registra URLs, referencias, tamaños y SHA-256 de los archivos de
esta edición. Las descargas originales están en `.cache/estaciones/` (fuera de
Git). Los horarios estatales proceden de `visor-ferroviario/capas/rutas.json`,
`rutas-actividad.json` y `oferta.json`, cuyo proceso de generación se mantiene en
`tools/build-rutas.mjs`. No hay contenido ni credenciales del libro privado aquí.

```sh
python tools/estaciones/download.py
# Primera preparación: crear commons.json con {} en .cache/estaciones/.
python tools/estaciones/build.py
python tools/estaciones/commons.py
python tools/estaciones/build.py --write
python tools/estaciones/test_catalogue.py
node tools/sync-inicio.mjs --manual=../manual-ferrocarriles
node tools/version-assets.mjs
node tools/estaciones/stations.ui.mjs --manual=../manual-ferrocarriles
```

Para actualizar, revisar primero `TODAY`, la semana estatal y la vigencia de cada
feed. No mezclar ediciones automáticamente. `download.py --only=fgc` permite una
descarga concreta; `commons.py --retry-missing` reintenta fotos antes ausentes.
Las consultas SPARQL quedan guardadas, así como las líneas incorporadas a mano y
la equivalencia de Lleida-Pirineus compartida con FGC.

Referencias primarias complementarias:

- [FGC Lleida-Pirineus](https://www.fgc.cat/xarxa-fgc/lleida/lleida-pirineus/).
- [FGC Núria: las cuatro paradas públicas](https://turistren.cat/es/trenes/cremallera-de-nuria/historia-del-tren-linea-de-nuria/).
- [Sóller: paradas comerciales y horarios](https://trendesoller.com/horarios).
- [Generalitat Valenciana, clasificación L9, capítulo 6](https://www.ces.gva.es/sites/default/files/2020-07/6%20TRANSPORTE%20E%20INFRAESTRUCTURAS%20DE%20TRANSPORTE%202019.pdf).
- [CTM, datos abiertos y licencia](https://www.tib.org/es/sobre-ctm/portal-de-transparencia/datos-abiertos).

La suite de interfaz usa ambos motores reales, cuatro anchuras, dos temas,
teclado, filtros combinados, todas las relaciones, mapas, reintento de descarga,
fallo de fotografía, etiquetas hostiles, `file://`, CSP y axe WCAG 2.2 AA. Las
fotos externas se simulan durante las pruebas repetibles; las evidencias visuales
usan el mapa para no presentar esa simulación como fotografía real.
