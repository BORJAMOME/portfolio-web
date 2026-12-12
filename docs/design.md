# Diseño del Manual de ferrocarriles

Documento de referencia del diseño de la portada («Inicio») del Manual de ferrocarriles. Resume decisiones ya documentadas en `docs/inicio-direccion-visual.md`, `docs/inicio-copy-revision.md`, `docs/inicio-auditoria-datos.md` y `tools/inicio-analisis/README.md`, más la evolución del 3 al 11 de diciembre de 2026 según el historial de git (ver `docs/inicio-cambios.md`). No describe el resto del manual (capítulos, simuladores, glosario).

## Propósito

Responder tres cosas antes de abrir el mapa: cuánto, de cuándo y dónde. Cada cifra muestra su unidad, periodo y ámbito. El detalle (fuentes, cálculo, límites) queda a un paso, plegado o enlazado.

## Principios

1. **Conclusión primero.** Cada bloque abre con una pregunta y un título-mensaje calculado a partir de los datos, no escrito a mano (fases 5, 7 y 8).
2. **Una cifra, su contexto.** Tipo de dato (observado, programado, estimado), periodo y límite visibles en la propia tarjeta (fase 1).
3. **Los límites se escriben.** Si un dato no permite una lectura (p. ej. oferta programada ≠ circulación efectiva, viajes ≠ personas), la tarjeta lo dice.
4. **Los huecos se muestran.** No se sustituyen ausencias por cero ni se dibuja un año parcial como anual. Las ventanas de 12 meses usan solo meses completos y avisan de huecos (#250).
5. **Jerarquía por pliegue.** Cuatro bloques principales con una tarjeta destacada; el resto, plegado.
6. **Sin dependencias de gráficos.** Gráficos SVG propios, con teclado, lectura por periodo, tabla alternativa y CSV.

## Estructura actual de la portada

| Zona | Contenido | Origen |
| --- | --- | --- |
| Cabecera | Titular, descripción y acciones (visor, Cabina); grabado original en la columna contigua. | `ferro-home.js`, `css/ferro-home.css` |
| Resumen | Cuatro cifras con tipo de dato, periodo y límites. | `tools/build-inicio-resumen.mjs` |
| Cuatro bloques | Pregunta, conclusión calculada y tarjeta principal por bloque. | `ferro-home.js` |
| Tarjetas plegadas | Series, comparaciones UE, reparto AV/avión, operadores por estación y por capital, puntualidad mensual con descomposición del cambio, conectividad entre capitales (con tabla de datos). | `ferro-analysis.js`, `inicio-analisis/datos.json` |
| Estaciones | Catálogo de viajeros con fichas y conexiones, explorador a todo el ancho. | `ferro-stations.js` |
| Fichas Renfe | Fichas técnicas con logotipos oficiales (sin «Mirada de analista»). | `docs/renfe-fichas-tecnicas.md` |

La portada ya no incrusta el visor (#229); enlaza a él y a Cabina.

## Evolución

| Fecha | Cambio de diseño |
| --- | --- |
| 3-4 dic | Portada «Atlas ejecutivo»: grabado + cinco magnitudes + visor. Rediseño editorial y herramientas coherentes. |
| 5-6 dic | Fichas Renfe, catálogo de estaciones, series y puntualidad; jerarquía y gráficos legibles. |
| 9 dic | Indicadores en una fila con ficha de información. |
| 10 dic | Mejora analítica: contexto de cuota, estaciones compactas, avión por corredor, grandes ciudades y conectividad. Se quita el visor incrustado. |
| 11 dic | Cuatro bloques con título-mensaje, tarjetas plegadas, tabla de datos del mapa, descomposición de puntualidad y pruebas axe con bloques plegados. |

## Sistema visual

- Tokens locales `--fh-*` en `css/ferro-home.css` que apuntan a los globales (`--ink`, `--accent`, `--text`, `--muted`, `--line-2`, `--surface-hero`, `--surface-showcase`, `--card`, `--section-gap`, `--radius-card`).
- Dos temas (claro y oscuro). Los logotipos se invierten en oscuro con `--fh-logo-filter` y `--fh-logo-raster-filter`.
- Contrastes calculados en `docs/inicio-direccion-visual.md` (p. ej. texto secundario sobre el papel de la cabecera: 5,37:1 en claro y 5,93:1 en oscuro).

## Accesibilidad

- Criterios WCAG 2.2 aplicados: 1.4.3, 1.4.4, 1.4.10, 2.4.7, 2.4.11 y 2.5.8.
- Objetivos de al menos 44 px de alto; foco con contorno de tres píxeles; sin animaciones propias.
- Pruebas axe con bloques plegados, en cuatro anchos y dos temas (#247); CI ejecuta las pruebas de la portada (#230).

## Datos y actualización

- Resumen y tarjetas se generan con herramientas (`tools/build-inicio-resumen.mjs`, `tools/inicio-analisis/`) y se sincronizan con `tools/sync-inicio.mjs`; nada se descarga ni se calcula al abrir la portada.
- Fuentes principales: INE, Eurostat, CNMC, GTFS de Renfe/OUIGO/iryo, informes de puntualidad de Renfe.

## Pendiente

- Cifras que no cuadran entre documentos: `tools/inicio-analisis/README.md` habla de 14 tarjetas y un commit del 11/12 de 21. Hay que contarlas en el código y alinear los textos.
- `docs/inicio-renovacion.md` describe el estado del 3/12 (cinco magnitudes) y está desfasado frente a las fases del 11/12.
- Siguiente tarea al cierre del 11/12: ver el commit `3fd4a79` («estado al cierre y siguiente tarea»); no la he leído en detalle.
