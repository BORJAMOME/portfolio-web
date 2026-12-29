# Fichas Renfe en el inicio

Consulta de fuentes: **5 de diciembre de 2026**. Las seis tarjetas se sitúan después de los indicadores del inicio ferroviario, tanto en el manual local como en el motor privado. No se modifica contenido de los capítulos ni se escribe en Supabase.

## Alcance

La [nueva organización oficial](https://trenes.renfe.com/) distingue seis servicios en tres familias. Un servicio comercial no identifica una única serie de material rodante. Por ello, cada tarjeta declara una configuración de referencia y no pretende inventariar todas las series, las asignaciones actuales por corredor ni el plano de una circulación concreta.

Se conservan los seis PNG oficiales originales. Las tarjetas utilizan versiones `*-transparent.png` con el fondo exterior eliminado mediante la herramienta integrada ImageGen, a petición del usuario. Los originales permanecen como referencia. Son ilustraciones de las nuevas libreas, no fotografías ni una identificación de la serie usada para las cifras. La implantación de esa imagen es progresiva. Los archivos se conservan en `img/manuales/trenes-renfe/` con nombres estables; `tools/sync-inicio.mjs` comprueba y copia tanto los originales como sus versiones transparentes a `visuales/trenes-renfe/` del manual local.

| Archivo | Origen oficial |
| --- | --- |
| ave.png | https://trenes.renfe.com/assets/landing-4/librea-ave-v2.png |
| avlo.png | https://trenes.renfe.com/assets/landing-4/librea-avlo.png |
| avant.png | https://trenes.renfe.com/assets/landing-4/librea-avant.png |
| intercity.png | https://trenes.renfe.com/assets/landing-4/librea-intercity-v2.png |
| regional.png | https://trenes.renfe.com/assets/landing-4/librea-regional.png |
| cercanias.png | https://trenes.renfe.com/assets/landing-4/librea-cercanias.png |

Las imágenes y marcas pertenecen a sus titulares. La interfaz atribuye su origen y enlaza la campaña.

Los seis logotipos oficiales se sitúan a la derecha del título, bajo la imagen del tren, con escala contenida y proporciones originales. Se cargan localmente desde `logo-ave.svg`, `logo-avlo.svg`, `logo-avant.png`, `logo-intercity.svg`, `logo-regional.svg` y `logo-cercanias.svg`. Sus fuentes son `https://trenes.renfe.com/assets/landing-4/{servicio}-color.svg`, excepto Avant, cuyo original es `avant-color.png`. Los SVG de Intercity y Regional tienen el fondo circular del símbolo en transparente para mantener el espacio negativo al adaptar el contraste; se conservan sus trazados. En oscuro se utiliza la silueta clara, manteniendo Cercanías rojo. El blanco del PNG de Avant se integra mediante mezcla CSS, sin modificar sus píxeles.

Por petición del usuario, el bloque «Fuentes de esta ficha» ya no se muestra en las tarjetas. Las referencias se conservan en los registros de datos y en este documento de mantenimiento.

La zona de imagen de la tarjeta es transparente y hereda la superficie del tema. El CSS compensa los márgenes transparentes de los archivos para conservar el encuadre lateral. Se verifica el canal alfa real de los seis recortes y se conserva la pintura blanca del Cercanías.

Modo de edición: herramienta integrada `image_gen.imagegen`, un recorte por cada original. Prompt utilizado para cada servicio, sustituyendo `{servicio}` y `{ancho}` por el nombre y tamaño del original:

> Remove ONLY the external white background and external ground shadow/line to genuine alpha transparency. Preserve the Renfe {servicio} train exactly, including its proportions, entire visible side-on silhouette, right-facing nose, crop at the left edge, wheels, windows, original livery, all text and logos. Preserve all white paint and white logos ON the train itself; especially on Cercanías, its white roof, body, doors and nose must remain opaque. Do not redesign, redraw, rearrange, add or reinterpret anything. Keep the wide panoramic train framing; ideally keep the original {ancho} x 330 canvas. If output requires a larger transparent canvas, center the unchanged train on it without stretching. Output one transparent PNG of this same train, no opaque background, no checkerboard baked in, no new objects.

## Criterios de los datos

| Servicio / referencia | Coches y plazas | Velocidad mostrada | Fuentes |
| --- | --- | --- | --- |
| AVE / S-103 | 8 coches, uno cafetería; reparto original 37 Club + 103 Preferente + 264 Turista = 404 | 350 km/h de diseño; 300 km/h comerciales de referencia en el detalle | [Renfe S-103](https://grupo.renfe.com/es/es/conoce-renfe/nuestros-trenes/s-103), [presentación de Siemens, página impresa 109 / PDF 111](https://adfersit.pt/site/revista-fer-xxi/ferxxi28.pdf#page=111), [Nertus](https://www.nertus.es/es/node/2) |
| Avlo / S-106 | 12 coches + 2 motrices; 581 plazas monoclase; sin reparto individual publicado en la ficha | 330 km/h, máxima técnica | [Renfe S-106](https://grupo.renfe.com/es/es/conoce-renfe/nuestros-trenes/s-106) |
| Avant / S-104 | 4 coches; 31 + (67 + 1 PMR) + 74 + 64 = 237 | 250 km/h comerciales máximos; 270 km/h técnicos en el detalle | [Renfe S-104, contenido en castellano bajo ruta eu](https://grupo.renfe.com/es/eu/conoce-renfe/gure-trenak/s-104), [Club Renfe 119, clase única actual](https://embed-rech-01.dialog.cm/clubrenfe/docs/club_renfe_119) |
| Intercity / S-130 | 11 coches + 2 motrices: 3 Preferente (63, incluida PMR), 1 cafetería, 7 Turista (236); total 299 | 250 km/h, máxima técnica en ancho UIC | [Renfe S-130](https://grupo.renfe.com/es/es/conoce-renfe/nuestros-trenes/s-130) |
| Regional / S-449 | 5 coches; 60 + 56 + (28 + 1 PMR) + 56 + 60 = 260 asientos + 1 PMR; excluye estrapontines | 160 km/h en ancho ibérico | [Renfe S-449, tabla por coche](https://grupo.renfe.com/es/es/conoce-renfe/nuestros-trenes/r449) |
| Cercanías / Civia S-465 | 5 coches; referencia de 277 sentadas + 720 de pie = 997 | 120 km/h, máxima | [Renfe S-465](https://www.renfe.com/es/es/cercanias/cercanias-madrid/rodajes/unidad-465), [Rodalies](https://rodalies.gencat.cat/es/sobre-rodalies/tipus_de_trens/servei_rodalia_barcelona/civia/) |

Las categorías de venta actuales Estándar y Confort se apoyan en [Renfe: tipos de asiento](https://www.renfe.com/es/es/viajar/el-viaje/a-bordo/tipos-asiento). Las clases históricas de las fichas técnicas se identifican explícitamente como tales. Se publica el reparto disponible por coche o grupo de coches; no se divide uniformemente un total para inventar capacidades individuales.

### Discrepancias y límites visibles en las tarjetas

- **S-103:** la página de Renfe cita 404 y 404/405. Se fija la configuración original de 404 documentada por Siemens, sin presentarla como plano actual. La denominación Club pertenece al reparto histórico.
- **S-104:** la página conserva clases originales; Avant se comercializa en clase única. Se diferencian los 236 asientos de la plaza PMR.
- **S-130:** el texto introductorio menciona 200 km/h en convencional y la tabla técnica 220 km/h en ibérico. Se muestra 250 en UIC y se atribuye expresamente 220 a la tabla técnica, sin afirmar una velocidad efectiva por ruta.
- **S-449:** el resumen dice 258 + 1 PMR, mientras el desglose por coche suma 260 + 1 PMR. Se elige el desglose verificable y se avisa de la discrepancia en la ficha. Los dos estrapontines no se suman.
- **S-465:** Renfe publica diferentes configuraciones. Las 997 plazas se vinculan a la referencia de 277 sentadas y 720 de pie, a 4 viajeros de pie/m². También se conserva la alternativa de 757 citada por Renfe. No se supone que esa cifra sea idéntica en todos los núcleos o unidades.

No se confunden motrices independientes con coches de viajeros, velocidad de diseño con comercial o media, plazas ofertadas con viajeros reales, ni asientos con capacidad total de Cercanías.

## Lectura analítica

Los cálculos son propios y se identifican como tales en el pie de la sección:

- S-103: 404 / 200 = **2,02 plazas/m**.
- S-106: (581 − 507) / 507 × 100 = **14,6 %** más capacidad en la configuración Avlo respecto a la AVE de la misma serie. No compara el Avlo con el S-103 de la primera tarjeta.
- S-104: 237 × 2 = **474 plazas** en doble composición; no implica una programación concreta de oferta.
- S-465: 720 / 997 × 100 = **72,2 %** de capacidad de pie en la referencia seleccionada; no mide ocupación observada.

Las lecturas de Intercity y Regional son criterios de análisis, no estadísticas observadas.

## Mantenimiento

Datos y renderizado están en `ferro-home.js`; estilos en `css/ferro-home.css`. Los adaptadores declaran `trainAssetsUrl` para resolver las imágenes sin depender de un dominio externo. Tras modificar:

```sh
node tools/sync-inicio.mjs --manual=../manual-ferrocarriles
node tools/version-assets.mjs
node tools/sync-inicio.mjs --check --manual=../manual-ferrocarriles
```

Los desplegables utilizan `details` y `summary` nativos, las tablas tienen cabecera, leyenda y encabezados de fila, y las imágenes se cargan de forma diferida.

## Validación realizada

- 18/18 comprobaciones del nuevo banco `tools/inicio/trenes.ui.mjs`: ambos motores a 1440, 768, 390 y 320 px en claro y oscuro; teclado y foco en cada desplegable; carga real de los seis PNG; tablas visibles y sin desbordamientos; axe WCAG A/AA sin incidencias y CSP sin infracciones de la aplicación.
- Las fichas y sus imágenes funcionan también al abrir el manual por `file://`, y siguen disponibles si falla la petición de indicadores.
- 4/4 pruebas existentes del componente de inicio, incluida la identidad de la portada original al indicar `INICIO_MANUAL`.
- Sincronización de JS, CSS e imágenes y versiones de caché comprobadas; sintaxis JS y `git diff --check` correctos.
- Revisión visual de capturas de escritorio y móvil en ambos temas. Las evidencias se guardan en la carpeta privada e ignorada `validacion/trenes/` del manual local.

```sh
node tools/inicio/trenes.ui.mjs --manual=../manual-ferrocarriles --out=../manual-ferrocarriles/validacion/trenes
```

El banco permite señalar instalaciones existentes con `INICIO_PLAYWRIGHT`, `INICIO_AXE` e `INICIO_BROWSER`. El banco anterior `tools/inicio/ui.mjs` incluye expectativas de la antigua portada con visor incrustado; no se ha usado para validar esta ampliación.

La integración final conserva el teleindicador de la cabecera incorporado a `main`. Las 18 comprobaciones se repitieron sobre esa versión y se añadió a CI la validación de las fichas del motor privado. También pasan las nueve pruebas de inicio y resumen, los enlaces, las traducciones, la generación del resumen y las versiones de caché.

## Series de la flota (11 de diciembre de 2026)

Cada tarjeta muestra, dentro de su desplegable, las series de su servicio con los catorce campos del conjunto abierto de Renfe [«Fichas de nuestros trenes»](https://data.renfe.com/dataset/fichas-nuestros-trenes) (recurso `4877096a-160f-4fb2-925d-d261b51a065f`, publicado en abril de 2020): `_id`, modelo, propósito, ancho, velocidad, motores, potencia, tensión, masa, longitud, plazas sentadas, señalización, constructor y unidades construidas. Bajo el modelo de referencia, una línea visible resume la flota («5 series · 1 nueva · 2 con novedades»).

- **Datos crudos.** `seriesRows` en `ferro-home.js` guarda las 38 filas tal como las devuelve la API; el formato (mm, km/h, kW, kV, t, separadores) se aplica al pintar (`seriesValue`). Se comprobó por código que coinciden campo a campo con la API (38/38, 0 diferencias) y con el CSV descargado del portal.
- **Reparto.** Cada `_id` aparece una vez (`seriesByService`): AVE 1–4, Avlo 5, Avant 9–11, Intercity 6–8 (Alvia), Regional 12–15 y 17–19, Cercanías 16 (R-592 de Cercanías), 20–28 y el ancho métrico 24 y 29–36. Trenhotel (37) y la locomotora S-253 (38) van en «Fuera de las seis categorías». La prueba `trenes.ui.mjs` exige los 38 `_id`.
- **Revisión a diciembre de 2026** (`seriesUpdates`, `seriesNew`). Cada cambio lleva etiqueta, nota y fuente; el valor de la API se conserva en la nota cuando se sustituye. «Ficha 2020» significa que no se ha localizado ninguna novedad, no que se haya verificado cada valor.

| Serie | Cambio | Fuente | Certeza |
| --- | --- | --- | --- |
| S-100 (`_id` 1) | 329 plazas (332 tras reforma) frente a 347 en la API; 22 en servicio de 24 | [Renfe S-100](https://grupo.renfe.com/es/es/conoce-renfe/nuestros-trenes/s-100) | Comprobado |
| S-112 / 112M (3, 5) | 5 unidades remodeladas para Avlo (3 en 2020); 25 en AVE | [Renfe, nuestros trenes](https://grupo.renfe.com/es/es/conoce-renfe/nuestros-trenes) | Comprobado |
| S-106 (nueva, AVE y Avlo) | 30 unidades (15 + 15), 507/581 plazas, 202 m, 325 t, 8.000/6.500/4.300 kW; acuerdo Renfe–Talgo de julio de 2026 | [Renfe S-106](https://grupo.renfe.com/es/es/conoce-renfe/nuestros-trenes/s-106), [Vía Libre](https://vialibre-ffe.com/noticias.asp?not=49146&cs=empr) | Comprobado; retirada de 6 de ancho fijo y señalización: prensa / fuente secundaria |
| S-453 Stadler (nueva, Cercanías) | 79 contratadas, 2 en servicio desde el 31/08/2026, 916 / 1.883 viajeros | [La Moncloa](https://www.lamoncloa.gob.es/serviciosdeprensa/notasprensa/transportes-movilidad-sostenible/paginas/2026/310826-transportes-trenes-cercanias-madrid.aspx) | Comprobado; número de serie según prensa especializada |
| 446 y 450 (25, 27) | En renovación en Madrid; calendario de bajas solo en un documento sindical | La Moncloa y CCOO | Señal |
| Trenhotel (37) | Sin servicio desde marzo de 2020 | Wikipedia (Trenhotel), nueva organización de Renfe | Probable |
| S-253 (38) | ERTMS Baseline 3 en 28 locomotoras (Alstom) | Eurailpress | Comprobado (fuente sectorial) |

No incluido todavía: series 412 y 413 de CAF (ancho métrico, en pruebas, servicio previsto en 2027) y la serie 452 de Alstom. Pendiente de contrastar con fuente oficial: unidades en servicio de las series de 2020 sin novedades, y el reparto real de series por corredor.

## Cambios del 19 de diciembre de 2026

- **Medida común.** `equalize()` mide las ocho tarjetas cerradas y fija el alto mayor en `--train-min`; al abrir una, solo crece esa.
- **Textos retirados a petición del usuario.** Avisos «Cifras que no cuadran en la fuente», notas de novedades, nota de los billetes de AVE y Avlo y párrafo sobre el conjunto de 2020. Las etiquetas de estado («Revisada 2026», etc.) se sustituyen por el botón «Ver el tren». Las discrepancias entre fuentes siguen en este documento y en el historial de git.
- **Rutas por serie.** `node tools/inicio/series-rutas.mjs` suma a `tools/inicio/series-rutas.json` los trenes en circulación del tiempo real de Renfe (`flotaLD.json`, campo `mat` = unidad) y reescribe el bloque de `ferro-home.js`. La tarea `.github/workflows/series-rutas.yml` captura cada hora y publica una vez al día los días terminados (ventana de 90 días; con 14 o más, solo rutas vistas al menos dos días). El manual local se actualiza al ejecutar `sync-inicio`. Es una muestra: no ver una ruta no prueba que no se haga. Cercanías no publica la unidad; ahí, y como complemento, se citan Renfe, La Moncloa o Wikipedia (fuente secundaria, sin contrastar con Renfe).

## Plazas por coche

Consulta de fuentes: **23 de diciembre de 2026**. Primera tanda, las series AVE (S-100, S-102, S-112, S-103 y S-106); el resto, más abajo. Cada tarjeta de serie lleva un plegable «Plazas por coche» con un coche por fila (`seatPlans` en `ferro-home.js`). Las cifras son **plazas físicas**: incluyen las butacas que el plano marca como no vendibles y las plazas PMR; donde la fuente lo da, se añade cuántas salen a la venta. El esquema no sitúa mesas, aseos ni puertas.

| Serie | Suma | Reparto | Fuentes | Certeza |
| --- | --- | --- | --- | --- |
| S-100 | 347 | R1 41 (33 + sala de 8) · R2 39 · R3 54 · R4 cafetería · R5–R7 56 · R8 43 + 2 PMR | [Folleto Renfe-SNCF](https://www.seat61.com/reference/trainseatplans/AVE%20S100%20international.pdf), [plano doméstico](https://www.seat61.com/reference/trainseatplans/Renfe-AVE-S100-domestic.pdf) | Verificado (dos planos) |
| S-102 | 316 | 24 · 21 · 26 · 26 · 24 · cafetería · 19 + 2 PMR · 36 × 4 · 30 | [Vía Libre, 02/2008](https://vialibre-ffe.com/pdf/11626_pdf_04.pdf) | Una fuente; numeración deducida del plano de la 112 |
| S-112 | 365 | 24 · 21 · 26 · 40 · 34 · cafetería · 22 + 2 PMR · 40 × 4 · 36 | [Vía Libre, 06/2010](https://vialibre-ffe.com/pdf/VL_542_112.pdf), [plano](https://www.seat61.com/reference/trainseatplans/Renfe-AVE-S112-seat-plan.pdf) | Verificado (dos fuentes) |
| S-103 | 404 | 37 · 50 · 53 · cafetería · 64 + 2 PMR · 70 · 72 · 56 | [Siemens](https://adfersit.pt/site/revista-fer-xxi/ferxxi28.pdf#page=111), [plano](https://www.seat61.com/reference/trainseatplans/Renfe-AVE-S103-seat-plan.pdf) | Coche 3 deducido (103 − 50) |
| S-106 (AVE) | 507 | 44 · 36 · 49 · 49 · 28 + 2 PMR · cafetería · 49 × 5 · 54 | [Renfe](https://grupo.renfe.com/es/es/conoce-renfe/nuestros-trenes/s-106), [plano](https://www.seat61.com/reference/trainseatplans/Renfe-AVE-S106-seat-plan.pdf) | Una fuente para el reparto |

Los planos de seat61 no son oficiales ni llevan fecha; se usan porque coinciden con los totales oficiales o con una segunda fuente. Discrepancias que se dicen en la ficha, sin forzarlas:

- **S-100:** Renfe publica 329 y 332; el plano suma 347 físicas (331 a la venta). No se ha encontrado el reparto de 329/332.
- **S-112:** 365 físicas frente a las 353 de Renfe; no se ha encontrado el reparto de 353.
- **S-103:** el plano actual pone el coche 3 en Estándar (70); con él saldrían 421 y no hay total publicado de esa versión. Se dibuja el reparto de origen de 404.
- **S-106:** la configuración Avlo (581) no tiene reparto por coche publicado; el plegable aparece también en la ficha de Avlo con la configuración AVE rotulada.

Club/Preferente se venden hoy como Confort y Turista como Estándar; los planos de 2008 conservan sus nombres de entonces. La prueba `tools/inicio/inicio.test.mjs` comprueba que cada plano suma su total.

### Resto de series y trenes turísticos (25 de diciembre de 2026)

La configuración por coche se quita del nivel de servicio («Cómo se configura cada coche», campo `plan`), donde repetía lo mismo que las tarjetas, y vive solo en `seatPlans`: de ahí salen el plegable de cada tarjeta y el plano del diálogo del perfil. `lv` marca la certeza cuando las plazas de cada coche no están publicadas: `ded` (deducidas de cifras publicadas) o `est` (solo está publicado el total). La tarjeta lo rotula en el título del plegable y coche a coche.

| Serie | Suma | Reparto (coches en orden) | Certeza |
| --- | --- | --- | --- |
| S-112 de Avlo | 438 | 36 · 32 · 40 · 40 · 34 · 36 · 22 + 2 PMR · 40 × 4 · 36 | Contado en un [plano numerado](https://www.guialowcost.es/avlo-viajar-experiencia/) no oficial; suma el total de Renfe |
| S-114 | 237 | 31 · 67 + 1 PMR · 74 · 64 | Renfe |
| S-121 | 281 | 76 · 48 + 1 PMR · 80 · 76 | [Vía Libre, 05/2008](https://vialibre-ffe.com/pdf/11629_pdf_01.pdf); total de Renfe; orden de los intermedios, supuesto |
| S-120 | 238 | 55 · 26 + 1 PMR y cafetería · 76 · 80 | Renfe y [Vía Libre](https://vialibre-ffe.com/noticias.asp?not=226) |
| S-130 | 299 | 14 · 22 + 1 PMR · 26 · cafetería · 36 × 6 · 20 | [Vía Libre](https://vialibre-ffe.com/pdf/Material07.pdf); total de Renfe; orden de Preferente, supuesto |
| S-730 | 265 | 22 + 1 PMR · 26 · cafetería · 36 × 6 | **Deducido**: la 130 sin sus coches extremos |
| S-448 | 237 | 78 · 80 · 78 + 1 PMR | **Estimado**: total de Renfe en partes casi iguales |
| S-470 | 220 | 60 (64 o 74 en otras versiones) · 80 · 80 | Renfe |
| S-592 | 200 | 62 · 76 · 62 (de origen, 72 · 84 · 72) | Renfe |
| S-594 | 127 | 62 + 1 PMR · 64 | **Deducido**: total de Renfe, PMR en un motor y butacas de dos en dos |
| S-598 | 189 | 62 + 1 PMR · 64 · 62 | **Estimado**: total de Renfe en partes casi iguales |
| S-599 | 185 | 68 · 52 + 1 PMR · 64 | Renfe |
| Civia 462–465 | 126 · 169 · 223 · 277 | Extremos 63 · piso bajo 43 · intermedios 54 | **Deducido**: tres tipos de coche y cuatro totales publicados |
| 446 · 447 | 204 · 234 | 66 · 72 · 66; 78 × 3 | Renfe |
| 450 · 451 | 1.008 · 498 | Motor 128 (52 + 76) · remolque 188 (92 + 96); 451: 128 · 188 · 182 | Renfe y Vía Libre; los 182, **deducidos** |
| 442 | 88 | 40 · 48 | Vía Libre |
| 2400 | 64 | 30 · 34 | **Estimado**: total de Renfe con la diferencia de 4 plazas de Feve |
| 2600 · 3600 | 99 · 99 | 48 y 48 + 3 transportines | Feve; total de Renfe |
| 2700 | 80 | 40 · 40 | **Estimado**: total de Renfe a partes iguales |
| 2900 | 34 | 33 + 1 PMR | Wikipedia |
| 3300 | 76 | 38 · 38 | **Deducido**: total de Wikipedia, dos motores iguales |
| 3500 | 120 | 38 · 44 · 38 | Feve |
| 3800 | 124 | 46 · 39 · 39 | **Estimado**: Feve da motor y un remolque; el segundo se supone igual |
| 453 (T100) | 252 | 62 + 1 PMR · 63 · 63 · 62 + 1 PMR | **Estimado**: total publicado en partes casi iguales |
| Transcantábrico | 28 | 7 coches × 2 suites × 2 | Cálculo |
| Costa Verde Express | 48 | 6 coches × 4 suites × 2 | Suites de Renfe; número de coches, de un blog |
| La Robla | 56 | 4 coches × 7 compartimentos × 2 | Cálculo con datos de Renfe |
| Al Ándalus | 64 | 2 × 12 · 5 × 8 | Renfe; reparto igual entre coches, supuesto |

Las plazas de Feve salen de «Material motor y remolcado» (Feve, 27-03-2009, [copia en Scribd](https://www.scribd.com/document/243321148/FEVE-090327-Material-motor-y-remolcado-pdf)). Las filas 2+2 de las series de ancho métrico (salvo la 442 y la 3800) y de la 453 son supuestas. Las fichas de las series 450, 592, 594, 598 y 599 están vacías en `grupo.renfe.com`; se cita la copia de la web internacional de Renfe (`renfeAlt`).

Diferencias que no se han podido reconciliar:

- **S-730:** 265 al sumar los coches de la 130 (como Wikipedia en inglés) frente a 262 de Renfe; las 3 que faltan son de Preferente.
- **Civia 463:** 169 (Vía Libre y el resto de la familia) frente a 184 en los datos abiertos de 2020.
- **S-594:** 126 + 1 PMR (Renfe), 124 + 1 (Vía Libre) y 123/105 (datos abiertos).
- **S-598:** 188 + 1, 189 + 1 y 186 en distintos textos de Renfe y Vía Libre.
- **3500:** 120 con los tres coches de Feve frente a 72 en los datos abiertos.
- **3800:** 85 con los dos coches de Feve frente a 134 en los datos abiertos.
- **2700:** 80 (datos abiertos) frente a 89 + 1 PMR (anuario de Vía Libre de 2010).

## Correcciones del 25 de diciembre de 2026

Discrepancias detectadas al dibujar los perfiles laterales y resueltas en las fichas. Las páginas de Renfe de estas series ya no se pueden consultar (devuelven una página vacía), así que se decide con las fuentes que quedan, por este orden: oficial de Renfe, cuentas que cuadran y Wikipedia.

| Serie | Antes | Ahora | Motivo |
| --- | --- | --- | --- |
| S-730 (8) | 11 coches Talgo + 2 cabezas + 2 furgones | 9 coches Talgo + 2 cabezas + 2 furgones generadores | Con 11 coches y 2 furgones el tren pasaría de 210 m; los datos abiertos de Renfe dan 186 m y Wikipedia 185,6 m, que cuadran con 9 coches (los furgones sustituyen a los extremos de la 130). |
| S-730 (8) | 262 plazas | 262 plazas (sin cambios) | Renfe (ficha y datos abiertos) da 262; Wikipedia en inglés, 265 (48 Preferente + 216 Turista + 1 PMR). Se mantiene la oficial y la nota del perfil cita las dos. |
| S-450 (27) | 884 sentadas «según la ficha» | 1.008 sentadas (128 por motor, 188 por remolque) | 1.008 en los datos abiertos de Renfe y en Wikipedia; el reparto por coche de Wikipedia, que cita la página de Cercanías de Renfe, suma exactamente 2 × 128 + 4 × 188 = 1.008. |
| S-451 (28) | ≈ 442 sentadas «según la ficha» | 498 sentadas | Datos abiertos de Renfe. Motor y remolque como en la 450 (128 + 188); los 182 del remolque con cabina son deducidos y el perfil lo dice. |
| 3300 (33) | 45,72 m y 72 plazas (conjunto de 2020) | 30,48 m y 76 sentadas | La fila de 2020 repite la de la 3500. Wikipedia: 2 coches motores, 30,48 m, 76 sentadas de 225. Revisión en `seriesUpdates`. |
| 3800 (36) | 32 m y 134 plazas (conjunto de 2020) | 48 m; 134 sentadas solo con 2 coches | La fila de 2020 es de la versión M-Rc; con el remolque intermedio son 48 m y 376 viajeros (Wikipedia), sin dato de sentadas. Revisión en `seriesUpdates`. |

Los valores revisados del conjunto de 2020 se etiquetan «(revisado)» en vez de «(2020)» en el detalle de la tarjeta.
