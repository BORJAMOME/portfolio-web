# Inventario nacional de redes ferroviarias del visor

Generado por `node tools/visor/inventario.mjs`. **Cobertura de la lista de control: 20 de 22 redes integradas y 1 parcial. La cobertura nacional NO está reconciliada**: las redes pendientes o parciales no tienen todavía todas sus líneas, paradas o trazados en el visor.

## Lista de control (sección 8 de la especificación y redes documentadas)

| Red | Territorio | Operador | Estado | Fuente |
|---|---|---|---|---|
| Renfe · AV, LD y MD | Estatal | Renfe Viajeros | Integrada | GTFS Renfe AV/LD/MD |
| Renfe · Cercanías (núcleos) | Estatal | Renfe Viajeros | Integrada | GTFS Renfe Cercanías |
| FGC | Cataluña | FGC | Integrada | GTFS FGC |
| FGV · Metrovalencia | C. Valenciana | FGV | Integrada | GTFS Metrovalencia |
| FGV · TRAM d'Alacant | C. Valenciana | FGV | Integrada | GTFS TRAM d'Alacant |
| ETS / Euskotren | Euskadi | Euskotren | Integrada | GTFS Euskotren (Open Data Euskadi, 18-11-2026; la ficha NAP pide inicio de sesión) |
| Metro Bilbao | Euskadi | Metro Bilbao | Integrada | GTFS Metro Bilbao |
| Metro de Madrid y metros ligeros | Madrid | CRTM | Integrada | CRTM |
| SFM · Mallorca (M1, T1–T3) | Illes Balears | SFM | Integrada | GTFS CTM Mallorca |
| Tranvía de Tenerife (L1, L2) | Canarias | Metropolitano de Tenerife | Integrada | GTFS Cabildo (calendario caducado) |
| Metro de Barcelona (TMB) | Cataluña | TMB | Integrada | TMB · réplica pública MobilityData mdb-2359 (la descarga directa de TMB pide clave) |
| TRAM de Barcelona (Trambaix, Trambesòs) | Cataluña | TRAM | Integrada | opendata.tram.cat (TBX, TBS) |
| Metro de Sevilla | Andalucía | Metro de Sevilla | Integrada | NAP (réplica MobilityData mdb-2781) |
| Metro de Málaga | Andalucía | Metro de Málaga | Integrada | metromalaga.es (réplica mdb-1017; calendario caducado el 07-07-2026) |
| Metro de Granada | Andalucía | Metro de Granada | Integrada | NAP (réplica mdb-2784) |
| Tranvía de Jaén | Andalucía | Junta de Andalucía | **Pendiente** | Sin servicio comercial acreditado: pruebas en blanco desde el 30-11-2026 y entrada en servicio anunciada para Navidad, sin fecha oficial ni horario (consulta 29-11-2026); sin GTFS. La vía sí está en el mapa: titular Junta de Andalucía (identificada con OpenStreetMap), sin marcar en servicio |
| Tren-tranvía de la Bahía de Cádiz (Trambahía) | Andalucía | Renfe (Cercanías Cádiz) · Junta de Andalucía | Integrada | GTFS Renfe Cercanías, núcleo 31, línea T1 |
| Metrocentro Sevilla | Andalucía | Tussam | Integrada | NAP vía MobilityData mdb-2770 (Tussam): paradas y horario; sin shapes ni vía en el IGN → trazado inferido sobre OpenStreetMap (comunitario, base del 29-11-2026) |
| Tranvía de Zaragoza | Aragón | Tranvía de Zaragoza | Integrada | NAP (réplica mdb-2801) |
| Tranvía de Murcia | Murcia | Tranvía de Murcia | Integrada | NAP (réplica mdb-2729) |
| Tranvía de Parla | Madrid | CRTM | Integrada | CRTM · Metro Ligero (ML4) |
| Ferrocarril de Sóller | Illes Balears | Ferrocarril de Sóller (privado) | **Parcial** | Vía y titular en el mapa (tren Palma–Sóller y tranvía al Port, identificados con OpenStreetMap, base del 29-11-2026); sin horario: el operador no publica GTFS ni está en el GTFS del TIB (consulta 29-11-2026) |

## Vías por entidad (tramos IGN con atributos; un tramo puede ser de cualquier tipo de red)

| Entidad | Tramos | km de ejes | Tipos |
|---|---:|---:|---|
| adif | 34.228 | 11.842 | rail |
| adifav | 8475 | 4198 | rail |
| none | 11.201 | 2206 | unknown |
| crtm | 684 | 320 | metro, lightrail |
| fgc | 978 | 245 | unknown, rail, metro |
| fgv | 1146 | 219 | tram, metro |
| ets | 1287 | 206 | tram, rail, unknown |
| urban | 839 | 205 | tram, metro, unknown |
| sfm | 187 | 84 | rail, metro |
| metro-bilbao | 178 | 45 | metro |
| aopja | 176 | 32 | tram, metro |
| soller | 198 | 28 | rail, tram |
| lfp | 60 | 19 | rail |
| tenerife | 135 | 16 | tram |
| part | 139 | 15 | rail |
| port | 39 | 9 | rail |
| other | 68 | 2 | rail |

## Tren: líneas por red (catálogo de líneas)

| Red | Operador | Modos | Líneas | Calendario caducado | Paradas |
|---|---|---|---:|---:|---:|
| Euskotren · Euskadi | Euskotren | tram, cercanias | 12 | 0 | 129 |
| FGC · Catalunya | FGC | metro, cercanias, regional | 18 | 0 | 96 |
| TRAM d'Alacant · FGV | FGV | tram, metro | 6 | 0 | 70 |
| Metrovalencia · FGV | FGV | metro, tram | 10 | 0 | 144 |
| Metropolitano de Granada | Metro de Granada (AOPJA) | tram | 1 | 0 | 26 |
| Madrid | Metros Ligeros de Madrid | metro-ligero | 4 | 0 | 56 |
| Metro de Málaga | Metro de Málaga | metro | 2 | 2 | 19 |
| Madrid | Metro de Madrid | metro | 13 | 0 | 242 |
| Metro Bilbao | Metro Bilbao | metro | 1 | 0 | 42 |
| Tranvía de Murcia | Tranvía de Murcia | tram | 2 | 0 | 28 |
| Tranvía de Parla | CRTM | tram | 1 | 0 | 19 |
| Madrid | Renfe | cercanias | 12 | 0 | — |
| Asturias | Renfe | cercanias | 9 | 0 | — |
| Sevilla | Renfe | cercanias | 5 | 0 | — |
| Cádiz | Renfe | cercanias, tram-train | 3 | 0 | — |
| Málaga | Renfe | cercanias | 2 | 0 | — |
| València | Renfe | cercanias | 5 | 0 | — |
| Murcia–Alicante | Renfe | cercanias | 2 | 0 | — |
| Cartagena | Renfe | cercanias | 1 | 0 | — |
| Ferrol | Renfe | cercanias | 1 | 0 | — |
| León | Renfe | cercanias | 1 | 0 | — |
| Rodalies de Catalunya | Renfe | cercanias | 19 | 0 | — |
| Bilbao | Renfe | cercanias | 5 | 0 | — |
| San Sebastián | Renfe | cercanias | 1 | 0 | — |
| Cantabria | Renfe | cercanias | 3 | 0 | — |
| Zaragoza | Renfe | cercanias | 1 | 0 | — |
| Metro de Sevilla | Metro de Sevilla | metro | 1 | 0 | 21 |
| SFM · Mallorca | SFM | metro, cercanias | 4 | 0 | 31 |
| Metropolitano de Tenerife | Metropolitano de Tenerife | tram | 2 | 2 | 25 |
| Metro de Barcelona · TMB | TMB | metro | 10 | 0 | 138 |
| TRAM Barcelona · Trambesòs | TRAM | tram | 3 | 0 | 29 |
| TRAM Barcelona · Trambaix | TRAM | tram | 3 | 0 | 29 |
| Metrocentro · Sevilla | Tussam | tram | 1 | 0 | 12 |
| Tranvía de Zaragoza | Avanza Zaragoza | tram | 1 | 0 | 50 |

## Tren: variantes por marca (servicios.json)

Regional 668 · AVE 177 · Intercity 162 · OUIGO 43 · AVANT 42 · C4 31 · iryo 31 · AVLO 29 · C6 28 · C1 19 · C3 14 · C8 13 · C2 13 · C5 10 · C7 10 · AVE Euromed 8 · AVANT EXP 2 · C5a 2
