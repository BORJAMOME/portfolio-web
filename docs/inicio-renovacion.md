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
