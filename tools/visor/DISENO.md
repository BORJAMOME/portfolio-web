# Diseño cartográfico del visor

Implementación del acuerdo del 29 de noviembre de 2026. Referencia:
[Decisiones aprobadas](https://chatgpt.com/space/page_9e2583ddce7c81918ddee55e279b36df).

## Territorio y vistas

Plano y 3D comparten las mismas fuentes, capas, colores y filtros. El modo 3D
activa el terreno y recupera la última inclinación. La escala vertical inicial es
1×. El explorador detallado de paisajes sigue siendo una herramienta secundaria,
con sus propios controles, accesible desde los ajustes de relieve.

`territory-design.js` define Terracota, Arena, Azul tinta, Editorial, Verde y
Relieve claro. `basemap.js` reutiliza las geometrías del estilo Positron adaptado
localmente y aplica sus recetas. Se conservan las atribuciones de OpenFreeMap,
OpenMapTiles y OpenStreetMap y las condiciones registradas en
`visor-ferroviario/styles/provenance.json`. Las miniaturas SVG son propias y
orientativas; no incorporan imágenes de autores de referencia.

Territorio reúne Estilo, Relieve y Contexto. El acceso lateral Relieve abre el
bloque correspondiente. El contexto puede ocultar nombres, carreteras, agua,
vegetación y límites, sin tocar Tren, Vías y Estaciones. Los mapas ráster de IGN
y PNOA conservan su información integrada; esos controles no se ofrecen como si
permitieran editar elementos de una imagen. Topografía IGN es un mapa de
referencia, con cobertura de petición que incluye Canarias. Se retira la máscara
que ocultaba el contexto de Francia.

Se recuerda un perfil de sombreado, intensidad, iluminación y color por altitud
para cada diseño o referencia. PNOA comienza sin sombreado adicional. Restablecer
cámara conserva el estilo; Restablecer estilo recupera su receta; Restablecer
territorio borra los perfiles y recupera Terracota, el contexto y la cámara por
defecto. Ninguna de estas acciones borra filtros ferroviarios.

En móvil vertical, Territorio ocupa como máximo el 47 % de la altura y puede
ampliarse. En horizontal se presenta como panel lateral estrecho. La leyenda de
altitud pertenece a la opción avanzada hipsométrica; no representa vegetación.
El relieve existente conserva su cobertura y detalle reales: no se han añadido
teselas ni se atribuye precisión nueva al MDT.

## Estaciones

`station-labels.js` compone cartelas unidas sobre el lienzo del mapa, con punto,
conector y fondo opaco. Los puntos siguen en sus coordenadas originales. Los
candidatos proceden de las capas visibles; se eliminan duplicados y se prueban
posiciones sin solapamiento. Se limita la densidad, no la longitud del nombre.
La estación seleccionada tiene prioridad y admite varias líneas.

Se consideran las áreas ocupadas por controles y fichas, el teclado, la vista 3D
y los cambios de tamaño. La exportación captura la disposición junto a la cámara
y dibuja las cartelas también en PNG, JPG y PDF.

## Bandas y colores

`service-bands.js` construye geometrías de representación. Unifica segmentos
coincidentes, elimina duplicaciones de una familia, coordina los sentidos de
digitalización y conecta extremos y bifurcaciones. Las bandas se separan con un
intervalo claro y se compensa el acortamiento visual por inclinación y giro. Se
recalculan al cambiar filtros o cámara. Durante un cambio de escala se espera a
que la geometría actualizada esté cargada antes de dibujarla y exportarla. No modifica los datos
ferroviarios originales, sus distancias, sus métricas ni las exportaciones GeoJSON.

Para GTFS se unen los segmentos con extremos coincidentes mediante un redondeo
de representación de aproximadamente un metro. La proximidad por sí sola no se
interpreta como evidencia de que dos trazados distintos utilizan la misma vía.
Las formas que no coinciden conservan su trazado: una conciliación adicional de
esas geometrías requeriría un trabajo de datos separado.

La paleta común reside en `taxonomia.js`; los estilos de familias consultan ese
diccionario. Se mantiene en filtros, mapa, leyenda y fichas al cambiar de fondo.

| Marca o familia | Color cartográfico |
| --- | --- |
| AVE y AVE Euromed | `#001228` |
| Avlo | `#008A91` |
| OUIGO | `#0096CA` |
| iryo | `#E20613` |
| Intercity | `#5B064B` |
| Avant | `#507FB5` |
| Regional | `#A45287` |
| Cercanías | `#F4323F` |

Avlo, Avant y Regional incluyen las adaptaciones cartográficas aprobadas; la
tabla no declara que todos estos valores sean manuales de identidad oficiales.
Metros y tranvías conservan los colores y códigos originales del catálogo. Los
colores muy claros reciben un contorno contrastado, también en las leyendas. Se
mantiene el tratamiento vigente de los turísticos. El patrón urbano definitivo,
el diseño turístico especial y las reconstrucciones BIM siguen pendientes de
definición, como en el acuerdo.

## Atlas municipal

La densidad municipal usa la presentación aprobada «Atlas municipal», con
límites discretos y clases fijas: < 10, 10–< 100, 100–< 500, 500–< 2.000,
2.000–< 10.000 y ≥ 10.000 habitantes/km². Cero es un valor válido; los datos
ausentes, no numéricos o negativos reciben el color «Sin dato».

«Tinta de población» ofrece Atlas multicolor (arena → naranja → ciruela),
YlGnBu, YlOrRd, BuPu y seis gamas monocromáticas. Las tres gamas de ColorBrewer
proceden de Cynthia Brewer y se documentan en
https://d3js.org/d3-scale-chromatic/sequential. No se incorpora ninguna biblioteca.
La tinta y la intensidad se conservan en consultas y enlaces, y se reproducen
en las leyendas y exportaciones. Los enlaces anteriores sin tinta usan Atlas.

Los rellenos y los contornos demográficos se insertan por debajo de todos los
componentes ferroviarios, incluido su contorno. El panel contiene su propia
escala para poder consultarla mientras se ajusta el mapa en móvil. El territorio
seleccionado recibe un contorno; las vías y estaciones conservan la prioridad
de pulsación. No se modifica la población urbana ni sus círculos: su alternativa
no forma parte de la selección aprobada. Los valores demográficos originales
y sus fechas se conservan.

## Comprobaciones

- `node --test tools/visor/test-diseno.mjs`: geometría, topología, perfiles,
  validación del estado y paleta.
- `node tools/visor/test-diseno-ui.mjs [URL]`: prueba del visor en Chromium
  contra un servidor local, incluidos seis estilos, Plano/3D, PNOA, cámara,
  bandas, cartelas, enlaces y móvil. Necesita Playwright y su navegador local. En Windows se puede usar el Chrome
  instalado añadiendo `--channel chrome`.
- Regresiones existentes de estado, rutas, GTFS y horarios; diccionario estricto.
- Después de editar JS o CSS: `node tools/visor/versionar.mjs` y
  `node tools/version-assets.mjs`.
