# Cruzar datos

En Demografía → **Cruzar datos del INE y oferta ferroviaria**. Un indicador del INE
y una métrica ferroviaria comparten municipio, color y selección entre mapa,
dispersión, tabla, enlace guardado y CSV. No se añaden dependencias de navegador.

## Datos y fechas

Corte del INE: **1 de diciembre de 2026**. Unión por código municipal INE de cinco
caracteres; no por coincidencia de nombres.

| Indicador | Fuente | Periodos | Tratamiento |
|---|---|---|---|
| Población | INE, Censo anual, operación 463, [tabla 68535](https://www.ine.es/jaxiT3/Tabla.htm?t=68535) | 2021–2026 | Ambos sexos, nacionalidad total, todas las edades. 8.132 municipios y 49.618.622 habitantes en 2026. |
| Porcentaje de 65 o más años | Misma tabla | 2021–2026 | Suma de 65–69, 70–74, 75–79, 80–84, 85–89, 90–94, 95–99 y 100 o más; dividida por la población del mismo municipio y año. |
| Renta neta media por persona | INE, ADRH, operación 353, [tabla municipal 30824](https://www.ine.es/jaxiT3/Tabla.htm?t=30824) y tablas territoriales equivalentes | 2021–2024 | Euros nominales por persona y año. 8.052 municipios con valor publicado en 2024. Las coincidencias entre tablas se contrastan; una discrepancia detiene el generador. |
| Densidad | Elaboración propia | 2021–2026 | Población del año elegido / superficie conservada de la cartografía INE 2025, anterior a generalizar. |
| Variación anual de población | Elaboración propia sobre el Censo | 2022–2026 | `(población año / población año anterior − 1) × 100`. Sin dato si falta un año o el denominador es cero. |

Los datos históricos pueden no estar disponibles para un municipio creado después
del comienzo de la serie. Se conservan como nulos. No se trasladan los datos de
renta de 2024 a 2025 o 2026 ni se interpretan los faltantes como ceros.

La geometría municipal es la edición INE 2025 ya utilizada en el visor. Se
contrasta la coincidencia de los 8.132 códigos con el Censo 2026. La población y
densidad de las capas municipales generales también se actualizan a 2026;
provincias/comunidades conservan su ECP de octubre de 2026 y sus fechas propias.

## Oferta ferroviaria

`capas/estaciones-oferta.json` es la misma instantánea semanal que usan las
fichas de estación y Cabina. `capas/oferta.json` identifica las estaciones fuera
de España; no se asignan al municipio español más próximo. Los puntos se cruzan
espacialmente con los términos municipales, respetando los huecos de los
polígonos. La corrección oficial de Bordils-Juià a Juià se conserva y se valida
contra sus coordenadas.

- **Paradas programadas:** suma de las llamadas en las estaciones del municipio.
  Un tren que para en varias estaciones del mismo término cuenta en cada una;
  no se presenta esa suma como trenes únicos. Pasar por el municipio sin parar
  no genera servicio.
- **Paradas por 10.000 habitantes:** paradas de la semana publicada / población
  del año del INE seleccionado × 10.000.
- **Estaciones con servicio:** estaciones con alguna parada el día elegido.
- **Distancia:** kilómetros en línea recta desde el centroide del polígono mayor
  a la estación de la muestra más cercana con servicio. No es acceso por
  carretera ni distancia por residente.

El ámbito es la muestra peninsular de horarios integrados de Renfe, OUIGO e iryo.
Los operadores autonómicos, metros y tranvías quedan fuera, aunque aparezcan en
el mapa. Cero significa cero paradas registradas en esta muestra. Islas, Ceuta y
Melilla se conservan sin dato ferroviario. Los filtros de Vías y Tren no cambian
esta muestra. La fecha laboral, sábado o domingo se muestra junto al año del INE.

**Cambiar el año del INE mantiene la oferta de la semana publicada.** No se
dispone de una serie histórica ferroviaria para atribuir esos horarios a 2021,
2022, etc.

## Color, selección y exportación

Cortes nacionales de los municipios con ambos valores disponibles. Mayores de 65
años usa cortes fijos (20 y 30 %) y la distancia, 2 y 10 km; el resto de
indicadores, terciles de municipios. Cuando hay muchos municipios con cero paradas,
la oferta distingue cero y dos grupos positivos separados por su mediana. Un filtro
provincial o de búsqueda no recalcula los cortes.

El color más intenso de la matriz marca siempre la situación más desfavorable sin
tren: en renta y variación de población es el valor bajo; en el resto, el alto. La
paleta evita el azul y el naranja de las vías.

El titular y las barras ponderan por habitantes del año elegido: porcentaje de
población en municipios sin paradas de Renfe, OUIGO ni iryo (o a más de 10 km de
una estación, si el eje vertical es la distancia). La lista muestra los municipios
más poblados de la casilla desfavorable. No se presenta correlación: sin ponderar
era casi nula y dependía sobre todo del tamaño del municipio. Son coincidencias
territoriales, no causas, y quedan fuera FGC, Euskotren, FGV, metros y tranvías.

La dispersión representa un municipio por punto; los municipios sin oferta tienen
una franja propia. La escala logarítmica transforma solo la presentación del eje de
oferta; los valores exportados son los originales.

Se puede seleccionar pulsando el mapa o gráfico, dibujando un rectángulo en el
gráfico o usando los controles de la tabla. Mayús permite combinar selecciones.
Durante el modo de cruces, pulsar el mapa selecciona el municipio; al desactivar
el modo se recuperan las fichas ferroviarias habituales.

El CSV incluye selección o, sin selección, todos los municipios filtrados, con
valores originales, unidades, año INE, fecha de oferta, fuente y nota de método.
Codificación UTF-8 con BOM, separador `;`, nulos vacíos y protección de textos
que comiencen con caracteres de fórmula. El enlace/consulta guardada conserva
indicadores, año, día de oferta, provincia, búsqueda, escala y selección.
La leyenda del cruce y sus periodos se incluyen en las exportaciones del mapa.

## Regeneración y comprobaciones

```bash
python -X utf8 tools/visor/preparar-cruces.py
node tools/visor/build-cruces.mjs
node tools/build-cabina.mjs
node tools/visor/versionar.mjs
node tools/version-assets.mjs
node --test tools/visor/test-cruces.mjs tools/rutas/test-cabina.mjs tools/visor/test-estado.mjs
node tools/visor/build-cruces.mjs --check
node tools/visor/check-cruces.mjs
```

`preparar-cruces.py` utiliza la API JSON oficial, con tablas identificadas en la
revisión del MCP. Descubre variables y valores antes de formar `tv`, consulta en
lotes de 100 municipios para respetar el límite de volumen y conserva descargas
en `.cache/analisis-ine/`. `--refresh` vuelve a consultar la API. El corte y los
rangos se mantienen deliberadamente fijos; para otra edición deben actualizarse
los años y sus controles juntos. No sustituye las capas publicables hasta haber
validado todas las fuentes, códigos, totales y cobertura de cada año.

`build-cruces.mjs` solo necesita los archivos locales. El workflow semanal de
rutas lo ejecuta tras renovar los horarios y publica `cruces-oferta.json` junto
a ellos. Su modo `--check` contrasta también las huellas de los archivos fuente,
normalizadas a LF. Las pruebas de navegador cubren selección, rectángulos,
restauración por URL, datos ausentes, CSV real, CSP y accesibilidad; se pueden
ejecutar con `--channel msedge` en Windows.
