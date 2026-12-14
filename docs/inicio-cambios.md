# Registro de cambios del Inicio del Manual de ferrocarriles

Periodo: 3 al 11 de diciembre de 2026. Fuente: historial de git (clon superficial; los cambios anteriores al 3/12 no constan). Incluye los commits que tocan `ferro-home.js`, `ferro-analysis.js`, `ferro-stations.js` o `inicio-analisis/`, o que llevan «Inicio» en el mensaje. No se han ejecutado pruebas para elaborarlo.

## Resumen

- 23 commits no-merge entre el 3 y el 11/12 que tocan `ferro-home.js`, `ferro-analysis.js`, `ferro-stations.js` o `inicio-analisis/` (`git log --no-merges --since=2026-12-03 -- <esas rutas> | wc -l`). Criterio: sin fusiones y acotado por ruta; el commit `5f97cb9` cuenta como uno. No se ha contado el número de PR.
- La portada pasa de una cabecera editorial con visor incrustado a una portada analítica: cuatro bloques con pregunta y conclusión calculada, tarjetas con tipo de dato, periodo y límites visibles, y tarjetas plegadas con datos.

## Por fecha

### 3 dic
- PR #205 (fusión 5f97cb9): base de la portada (223 líneas añadidas en `ferro-home.js`).

### 4 dic
- `e98ede8`: rediseño editorial y herramientas coherentes (se retiran 140 líneas).

### 5 dic
- `80a61d2` (#212): teleindicador de Renfe en directo en el hook.
- `1e197bf`: fichas técnicas de Renfe en el inicio.
- `bda7ee6`: logotipos oficiales junto al título de las fichas.
- `ae44d38`: el inicio se pinta sin esperar al manual completo.
- `e8cf820`: catálogo de estaciones de viajeros con fichas y conexiones.
- `70cd91e`: series ferroviarias, movilidad urbana y puntualidad mensual y actual.

### 6 dic
- `311e476` (#215): jerarquía, explorador de estaciones a todo el ancho y gráficos legibles.

### 9 dic
- `e9b6426`: indicadores en una fila con ficha de información y sin textos sobrantes.

### 10 dic
- `9a3b9d6`: mejora analítica, visual y funcional del manual.
- `e420a81`: contexto de la cuota, categorías Renfe contrastadas y estaciones compactas.
- `151d22f` (#232): indicadores, estaciones, avión por corredor, oferta con medias y puntualidad.
- `c0e0a92`: se quita «Mirada de analista» de las fichas Renfe.
- `4c90a36`: ferrocarril en las grandes ciudades, mapa de conectividad entre capitales y criterio de líneas.
- Soporte: estado del Inicio (#228), pruebas adaptadas a la portada sin visor incrustado (#229), CI ejecuta las pruebas de Inicio (#230).

### 11 dic (fases 1 a 9)
- `a899e9b` (fase 1, #235): resumen con cuatro cifras, tipo de dato y periodo en cada tarjeta, límites visibles.
- `1861628` (fase 5, #236): cuatro bloques con pregunta, conclusión calculada y tarjeta principal; el resto plegado.
- `bd1efaa` (fase 6, #237): reparto mensual AV/avión peninsular y operadores por estación, con su límite escrito.
- `98b1813` (fase 7, #238): título-mensaje calculado en las cuatro tarjetas principales.
- `6c101e3` (fase 8, #239): tabla de datos del mapa de conectividad y títulos-mensaje en las tarjetas plegadas.
- `d3724b7` (fase 9, #241): descomposición del cambio de retraso entre meses en Puntualidad mensual.
- `090fcdf` (#244): operadores por capital, con la capital de cada estación exportada por el generador.
- `d30317c` (#247): pruebas axe con los bloques plegados, en cuatro anchos y dos temas.
- `bbc5da1` (#250): ventanas de 12 meses solo con meses completos y aviso de huecos en la descomposición.
- `3fd4a79` (#252): estado al cierre y siguiente tarea.

## Cambios relacionados que alimentan sus datos

- Estaciones: columnas «Comunidad autónoma», «Calidad» y «Avisos», y cruce con el catálogo del manual (#243, #245, #248).
- Avisos de Renfe: registro histórico cada 5 minutos; tipo, causa y territorio de cada aviso (#246, #249).
- Retraso: captura cada 5 minutos en Supabase con pg_cron.
- Oferta: semana de referencia solo con días cubiertos por todos los GTFS (#233).

## Pendiente de revisar

- `docs/inicio-renovacion.md` describe el estado del 3/12 (cinco magnitudes) y puede estar desfasado respecto a las fases del 11/12.
- Los mensajes `9a3b9d6` («feat:» con varios cambios) y `e59bc8f` (habla de fichas pero toca `ferro-home.js`) no siguen la convención «Inicio: …».
