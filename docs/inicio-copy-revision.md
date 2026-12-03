# Portada del Manual de ferrocarriles

## Decisión editorial

Elegimos **A**. El titular sitúa al lector ante un manual de análisis. La descripción anticipa cuatro preguntas de trabajo y cada acción conserva el nombre que el lector encontrará en su destino. El visor sirve para localizar líneas, conexiones y estaciones. Cabina aporta las series, las comparaciones y el método.

| Elemento | A · Visión general | B · Red y mercado | C · Claves de análisis |
| --- | --- | --- | --- |
| Identidad | Manual de ferrocarriles · Visión general | Manual de ferrocarriles · Red y mercado | Manual de ferrocarriles · Claves de análisis |
| Titular | El ferrocarril, visto desde los datos. | Dónde hay tren y cómo se utiliza. | De la red al viajero. |
| Descripción | Infraestructura, conexiones, oferta y demanda para situar cada análisis en su contexto. | Localiza la infraestructura en el mapa y consulta en Cabina la oferta programada y la evolución de los viajeros. | ¿Qué infraestructura hay, qué trenes se programan y cuántos viajeros registra la estadística? El mapa y Cabina responden a preguntas distintas. |
| Acción principal | Explorar el visor | Localizar la red | Ver la red en el mapa |
| Acción secundaria | Abrir Cabina | Abrir Cabina | Consultar Cabina |
| Sección del visor | De la cifra al territorio | Dónde está la red | La red sobre el mapa |
| Sección de fuentes | Qué mide cada cifra | Fuentes, fechas y cobertura | Cómo se calcula cada indicador |

## Qué lee el analista junto a cada cifra

El valor lleva su unidad, ámbito y periodo a la vista. Una fecha de generación identifica la versión del resumen. Cada indicador conserva la fecha de su propia fuente. El siguiente vocabulario sirve para las magnitudes que valide la auditoría de datos.

| Familia | Etiqueta posible | Contexto que resuelve la interpretación |
| --- | --- | --- |
| Inventario | Longitud de los ejes ferroviarios inventariados | km de ejes con atributos del IGN, España incluidas las islas, corte del inventario y estados incluidos. |
| Inventario | Estaciones del catálogo | Identificar el catálogo y su corte. Un punto catalogado puede carecer de tren programado ese día. |
| Conexiones | Estación con tren más cercana | Distancia, umbral y ámbito de puertos o aeropuertos analizados. La proximidad por sí sola no acredita un transbordo. |
| Oferta | Trenes programados | Trenes por día, operadores incluidos y fecha del laborable de referencia. Los horarios describen la oferta prevista. |
| Oferta | Estaciones con tren programado | Estaciones con al menos un tren según los horarios incluidos, ámbito y fecha. |
| Demanda | Viajeros en tren, 12 meses | Unidad y escala, total nacional del INE y mes final de la ventana móvil. Las cifras de viajeros, ingresos y cuota requieren su propia fuente de negocio. |

## Destinos y navegación

| Acción o dato | Destino comprobado en el repositorio | Qué encontrará el lector |
| --- | --- | --- |
| Explorar el visor | Visor incrustado de la portada | La acción desplaza el foco al mapa conservando la ruta del manual. |
| Abrir el visor en otra pestaña | Manual local `mapa/index.html` · área privada `visor-ferroviario/index.html` | Página completa del atlas. Si abre la vista inicial, la etiqueta debe describir esa vista. |
| Abrir Cabina | Manual local [Cabina publicada](https://borjamora.es/visor-ferroviario/cabina.html) · área privada `visor-ferroviario/cabina.html` | Cuadro de mando. La carpeta local del atlas carece de una copia de Cabina. |
| Infraestructura | `cabina.html#red` | Longitudes, anchos y electrificación. |
| Conexiones | `cabina.html#a-intermodal` | Inventario de puertos y aeropuertos y su estación con tren más cercana, en un desplegable. |
| Oferta | `cabina.html#servicio` o `cabina.html#c-familia` | Sección de oferta o gráfico de trenes por servicio. |
| Demanda | `cabina.html#uso` o `cabina.html#c-demanda` | Sección de demanda o gráfico de viajeros por tipo de servicio. Cabina oculta la sección si falta el bloque de mercado. |
| Fuentes | `cabina.html#metodo` | Método y límites con acceso al desplegable de fuentes y vigencia. |

Los fragmentos anteriores corresponden a identificadores de [Cabina](../visor-ferroviario/cabina.html). Abren la sección asociada. Las rutas y selecciones geográficas del visor se codifican aparte en un estado JSON. Al regresar desde Cabina, su enlace actual copia el fragmento al visor. El visor interpreta como vista inicial los fragmentos de sección que no se pueden leer como JSON. [Navegación de Cabina](../visor-ferroviario/cabina.js) · [Lectura de la vista del atlas](../visor-ferroviario/atlas.js)

## Mensajes de estado

| Situación | Texto propuesto | Acción disponible |
| --- | --- | --- |
| Petición del resumen en curso | Cargando indicadores… | Mantener disponibles el visor y Cabina. |
| Fuente sin valor | Sin dato para este periodo | Mantener la unidad y el periodo conocidos. Mostrar 0 cuando la fuente registra cero. |
| Petición fallida | No se han podido cargar los indicadores. | Reintentar. |
| Visor en carga | Cargando el mapa… | Abrir el visor en otra pestaña. |
| Vista previa ausente | Vista previa no disponible. | Abrir el visor en otra pestaña. |
| Error del visor | No se ha podido abrir el mapa aquí. | Reintentar o abrir el visor en otra pestaña. |

El evento de carga del iframe acredita que el navegador recibió un documento. La inicialización de la cartografía y los fallos de WebGL tienen sus propios estados dentro del atlas. Un mensaje permanente junto al enlace («También puedes abrir el visor en otra pestaña») sigue siendo válido si la carga tarda o falla.

## Compatibilidad del motor privado

El manual local declara `MANUAL.slug` con valor `ferro`. El publicador privado escribe una única fila `meta:manual` con `title`, `edition`, `heroTitle`, `lead` y `sources`. El motor lee esa fila en `D.M`. La ruta `#/estudio` identifica el módulo genérico y puede alojar otros manuales. [Publicación del contenido](../tools/manual-estudio/publish.mjs) · [Carga del manual privado](../area-privada-estudio.js)

La selección recomendada comprueba el identificador `ferro` si hay un identificador explícito. Para publicaciones anteriores que carecen de él, compara el título normalizado completo con «Manual de ferrocarriles». Un título vacío, un título parecido o un identificador explícito de otro manual conservan la portada genérica. Se puede verificar esta compatibilidad con los metadatos existentes, sin volver a publicar los capítulos.
