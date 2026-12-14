# Tarjetas de análisis en el inicio

El componente común `ferro-analysis.js` monta 14 tarjetas debajo del catálogo de
estaciones. La edición de datos se publica en `inicio-analisis/datos.json` y en un
cargador equivalente `datos.js` para abrir el manual desde disco. Ambos motores
usan el mismo código y los mismos datos, sincronizados por `tools/sync-inicio.mjs`.
El módulo se procesa al acercarse a la sección. Los gráficos son SVG, con teclado,
lectura por periodo, tabla alternativa y CSV; no hay una biblioteca externa de
gráficos ni consultas estadísticas en el navegador.

## Fuentes, unidades y fechas

| Tarjeta | Fuente y cálculo | Interpretación |
|---|---|---|
| Viajes por habitante | Eurostat `rail_pa_total`, `THS_PAS` × 1.000 / `demo_pjan`, población total a 1 de enero del mismo año | Viajes, no personas distintas. Comparación de países para un mismo año. Se omiten ausencias, no se sustituyen por cero. España permanece visible aunque quede fuera de los diez primeros. |
| Kilómetros de alta velocidad | Eurostat `rail_if_line_sp`, `RL_DHSPD` + `RL_UHSPD`, `KM` | Líneas dedicadas y adaptadas. No son kilómetros de vías físicas. Solo se suma cuando las dos categorías tienen dato; en la edición inicial la serie conjunta disponible comienza en 2008 y termina en 2024. |
| Viajeros en España | Eurostat `rail_pa_total`, `THS_PAS` / 1.000 | Millones de viajes anuales. La edición inicial llega a 2025. No se concatena esta serie con la del INE: sus coberturas pueden diferir. |
| Alta velocidad · España frente a la UE | Eurostat `rail_if_line_sp`, solo `RL_DHSPD`, `KM` (`europe.highspeedDedicated`) | Media simple de los Estados UE-27 con más de 0 km y dato ese año; `n` cambia (Alemania no publica desde 2022). Las líneas adaptadas no se comparan: cada país las define distinto (Francia declara 12.600 km). |
| Cuota modal del tren · España frente a la UE | Eurostat `tran_hv_psmod`, `TRN`, `PC` (`europe.modalShare`) | % de los pasajeros-km terrestres (coche, autobús y tren). Normaliza el tamaño de los países; el agregado UE de viajeros absolutos no tiene valores. |
| AV, larga y media distancia | INE 20239: TV1316, TV1311 y TV1100 | Millones de viajes mensuales. AV y resto de LD son categorías disjuntas; TV1099 ya incluye AV. Se contrasta la suma. |
| AV frente al avión | INE TV1316 frente a TV1324 o TV1098 | Selector entre aviación peninsular e interior total, incluidos enlaces insulares. Volumen, no cuota modal de un corredor. |
| Estaciones, conexiones y Madrid | GTFS de Renfe AV/LD/MD y regionales de Catalunya del feed de Cercanías; PDF oficial de OUIGO; compilación GTFS de iryo de Clément Desouche | Oferta programada sin Cercanías. Calendarios y excepciones se aplican por día de servicio. No confirma la circulación efectiva. |
| Puntualidad mensual | Informes públicos de Renfe de AV/LD, Avant, Regional y Cercanías | Datos oficiales de llegada a destino final. AVE y LD se publican juntos. Se conserva el total de Cercanías separado de sus trece núcleos. |
| Retrasos actuales | `teleindicador?delays=1`, con la sesión del área privada | AV/LD/MD: último retraso comunicado en viajes fechados hoy. Cercanías: trenes con posición reciente. Las coberturas son distintas y se explican en la tarjeta. No son llegadas verificadas ni un histórico. |
| Cuatro rankings municipales | ECEPOV 2021, tablas 55377, 55378 y 55379 | 151 municipios de la publicación de 2021. Público y andando sobre su total de medio principal; coche sobre el total de tipo de vehículo; ≥60 min/día sobre el total de tiempo diario. Sexo y edad seleccionables. Son estimaciones, no tamaños muestrales ni movilidad de 2026. |

La conversión anual del INE exige doce meses distintos con dato. El último año
parcial no se dibuja como un total anual. Los huecos en una serie permanecen como
huecos en el trazado. El último periodo se lee de las observaciones, no del reloj.
Los datos originales se guardan en `.cache/inicio-analisis/`, fuera de Git;
`sources.json` conserva URLs, huellas SHA-256, fechas y versiones de los informes.

La primera edición se preparó el 5/12/2026: viajeros mensuales del INE hasta
septiembre de 2026; informe Renfe hasta octubre de 2026; oferta del 7 al 13 de
diciembre, con el miércoles 9 seleccionado inicialmente. Los festivos se
respetan según cada calendario; no se llama «laborable» a todos los días de lunes
a viernes. La encuesta municipal mantiene su referencia de 2021.

## Conciliación de circulaciones

Los GTFS nacional y de Cercanías pueden publicar el mismo regional. Antes de
contar se eliminan registros idénticos y se agrupan los que comparten operador y
número y coinciden en al menos dos paradas, horas y orden. Compartir un número o
una sola estación no basta. Las paradas se cuentan una vez por grupo; los pares
directos se unen dentro de sus registros originales, sin inventar destinos al
combinar permisos de dos registros. Esto evita inflar los rankings y conserva
las restricciones de subida y bajada.

El tiempo usa salida de origen y llegada de destino. Cada sentido tiene su
propio mínimo. El ranking de conexiones suma los dos sentidos; Madrid muestra el
mínimo de Madrid → destino y conserva por separado ida y vuelta. Las 50 capitales
incluyen las tres insulares sin tren directo desde Madrid. Sus terminales se
asignan a la capital más próxima a un máximo de 12 km, como en el visor. No es una
asignación por término municipal y se explica en la interfaz. Los conteos utilizan
el día de servicio del horario: un viaje nocturno puede terminar al día siguiente.

Las estaciones del ranking se restringen a los códigos españoles conciliados del
atlas. Las terminales fronterizas extranjeras no entran. El desglose AV + Avant
usa el producto publicado, no una inferencia de la vía por la que circula.

## Informe mensual y consulta actual

`renfe_monthly.py` consulta las mismas medidas y filtros de los cuatro informes
Power BI que Renfe publica mediante iframes anónimos. No usa una cuenta ni una
clave privada de Power BI: el identificador de publicación es público en el iframe.
`renfe-queries.json` conserva las consultas y referencias para reproducirlas.
`--refresh-templates` lee modelo, refresco y límite de fecha de la publicación; si
cambia su estructura inesperadamente, falla para revisión. La caché incluye la
fecha de refresco del modelo, para no ocultar revisiones de un mes ya publicado.

Se aplican tanto el filtro de mes de calendario como el de `DimMes`. Sin este
último, la medida gráfica de media de todos los trenes devolvería una media de
varios meses. La primera edición se contrastó con la visualización oficial:
octubre 2026, AV/LD, 8.730 circulaciones, 5.155 con menos de cinco minutos,
19,2 minutos de media entre los que tuvieron demora y 10,2 entre todas las
circulaciones. Los totales de los trece núcleos coinciden con el total de Cercanías
en circulaciones y en cada umbral; el total no se añade de nuevo a sus partes.

Los umbrales oficiales publicados son estrictos (`<5`, `<15`, `<30`, `<60`). El
contador de retrasos es `total − bajo el umbral`, por tanto `≥` el umbral. La media
de todos los trenes y la media de los que tuvieron demora son medidas distintas.
No se promedian porcentajes entre redes ni se deducen cantidades de trenes a
partir de medias redondeadas.

La consulta actual reutiliza la Edge Function autenticada del teleindicador, en
una rama que no accede a las tablas de horarios ni escribe en la base. Su caché es
de 30 segundos por instancia; la vista consulta cada minuto mientras está visible
y se detiene al ocultarse o destruirse. El feed de posiciones de LD mostró una
hora de desfase en la comprobación, por lo que se usa el feed fresco de retrasos
de viajes fechados hoy, explicando que pueden haber finalizado. Cercanías exige
además una posición de los últimos diez minutos. Un fallo de fuente queda
`unavailable`; un retraso ausente queda `null`, no cero. El cero explícito sí se
conserva. Los adelantos no se convierten en demora negativa al presentar medias.

El cliente concilia fecha exacta antes que prefijos; un prefijo ambiguo no se
asigna a una relación por conjetura. Los autobuses se excluyen y los registros sin
conciliar aparecen en la cobertura. Dos feeds solo se concilian en una circulación
cuando coinciden número publicado, parada y referencia temporal. Las consultas
no se acumulan para inventar un histórico. El archivo local permite usar todas las
estadísticas sin conexión; para la consulta actual enlaza al manual en línea,
que aporta la sesión necesaria.

## Certificado intermedio de www.ine.es

Los CSV `ece-*` se descargan de `www.ine.es`, cuyo servidor envía solo su certificado y no el intermedio de la FNMT («AC Componentes
Informáticos»). Los navegadores y Windows lo descargan por su cuenta; Python en Linux, como el runner de GitHub, no, y fallaba con
`CERTIFICATE_VERIFY_FAILED: unable to get local issuer certificate`, lo que impedía publicar los datos semanales. `download.py`
añade ese intermedio solo para ese host (`certs/fnmt-ac-componentes-informaticos.pem`; origen, huella SHA-256 y caducidad, el
24-06-2028, en el comentario de `download.py`). Si el servidor pasa a otro intermedio, la descarga falla con un mensaje que lo
indica: hay que actualizar ese archivo. `test_ssl.py` lo comprueba sin red, con un servidor local que envía solo la hoja.

## Actualización y comprobación

```sh
python tools/inicio-analisis/download.py
node tools/inicio-analisis/prepare-ouigo.mjs
python tools/inicio-analisis/renfe_monthly.py --refresh-templates
python tools/inicio-analisis/build.py --date=2026-12-05
python tools/inicio-analisis/test_statistics.py
python tools/inicio-analisis/test_ssl.py
node --test tools/inicio-analisis/data.test.mjs
deno test --allow-read supabase/functions/teleindicador/
node tools/sync-inicio.mjs --manual=../manual-ferrocarriles
node tools/version-assets.mjs
node tools/inicio-analisis/analysis.ui.mjs --manual=../manual-ferrocarriles
```

La tarea semanal existente `rutas-semanal.yml` actualiza también estas tarjetas y
el índice del tiempo real. Usa la misma instantánea GTFS que Rutas y reconstruye
los trenes de OUIGO desde el PDF ya conciliado. Si el informe mensual no responde,
conserva su edición anterior con su fecha original; las demás fuentes se validan
antes de publicar. No se ha añadido otra tarea programada ni un registro de
seguimiento del usuario. La tarea de CI comprueba datos, teclado, cuatro anchuras,
dos temas, CSP, WCAG 2.2 AA, filtros, CSV, ausencia de información, fallo parcial,
reintento, redimensionado y apertura `file://`. Las pruebas de interfaz simulan
únicamente autenticación y tiempo real; los datos históricos y de oferta son los
de la edición publicable. Las capturas se guardan fuera del repositorio público.
