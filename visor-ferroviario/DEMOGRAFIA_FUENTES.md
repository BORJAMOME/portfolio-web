# Demografía e infraestructuras

Municipios actualizados el **1 de diciembre de 2026** en `visor-ferroviario/`.
Provincias, comunidades e infraestructuras conservan su corte del 20 de noviembre
de 2026. El modo de análisis se documenta en [CRUCES_FUENTES.md](CRUCES_FUENTES.md).

## Población

| Capa | Referencia | Fuente oficial | Tratamiento |
|---|---|---|---|
| Municipios | 1 enero 2026, definitivo | [INE, Censo anual, tabla 68535](https://www.ine.es/jaxiT3/Tabla.htm?t=68535) | 8.132 municipios; ambos sexos, nacionalidad total y todas las edades; códigos INE |
| Densidad municipal | Población de 1 enero 2026; superficie de 2025 | [INE, cartografía municipal del Censo 2025](https://www.ine.es/servergis/rest/services/Hosted/Censo_2025___N%C3%BAmero_de_personas/FeatureServer/1) y Censo 2026 | Elaboración propia: habitantes / superficie conservada antes de generalizar, en km². Coinciden los 8.132 códigos municipales. |
| Población provincial | 1 octubre 2026, provisional | [INE, ECP, tabla 59589](https://www.ine.es/jaxiT3/Tabla.htm?t=59589) | Sexo total, todas las edades, 52 provincias/ciudades autónomas |
| Población autonómica | 1 octubre 2026, provisional | Misma tabla ECP del INE | Suma de provincias por código autonómico INE; 19 comunidades/ciudades autónomas |
| Límites provinciales y autonómicos | Servicio consultado el 20 noviembre 2026 | [IGN, SignA, unidades administrativas](https://certiserviciosgis.ign.es/servicios/rest/services/signa/01_unidades_administrativas/MapServer) | Se excluyen territorios no adscritos sin población estadística |

El Censo 2026 fue publicado el [24 de noviembre de 2026](https://www.ine.es/dyngs/Prensa/es/Censo22026.htm).
La ECP de octubre de 2026 fue publicada el [12 de noviembre de 2026](https://www.ine.es/dyngs/Prensa/ECP3T26.htm).
Cada capa conserva su fecha: la población municipal procede del Censo, no de
repartir totales provinciales de la ECP.

Controles nacionales del generador: **49.618.622** habitantes del Censo 2026;
**49.935.642** en la ECP de octubre de 2026, tanto por provincias como por comunidades.
Las geometrías se generalizan en el servidor a 0,001 grados para el visor; la
superficie usada para la densidad es la anterior a esa generalización. Densidad
planimétrica de elaboración propia, no una cifra de densidad publicada por el INE.
La cartografía orienta la lectura territorial; no se usa para mediciones catastrales.

El archivo local incluye España completa. El visor mantiene su encuadre peninsular;
los totales de las comunidades son sus totales administrativos completos.

## Infraestructuras

- **Carreteras**: [IGN, SignA, redes de transporte](https://certiserviciosgis.ign.es/servicios/rest/services/signa/02_redes_transporte/MapServer), capas 20 (autovías), 21 (autopistas), 22 (convencionales). Teselas en directo mediante `export`, con renderer ocre propio. Se puede elegir toda la red o solo autopistas/autovías. La fecha de consulta no equivale a la antigüedad de cada tramo. Se verificó una respuesta real PNG del servicio con el renderer solicitado. Requiere red; los errores de carga se comunican en el estado del mapa.
- **Mercancías**: [IGN, IGR-RT, nodos de estación ferroviaria](https://api-features.idee.es/collections/railwaystationnode). Copia local de **713 instalaciones peninsulares**, 260 de uso `cargo` y 453 `mixed`. Se conserva el código de estación y la clasificación original. No se deduce el uso a partir del nombre.

El inventario de mercancías incluye terminales, estaciones y apartaderos. **No es
un censo exclusivo de terminales Adif operativas**. Se explicita en el control, las
fuentes y cada ficha. La consulta automatizada de [PISERVI de Adif](https://piservi.adif.es/piservi/portal)
devolvió HTTP 403; no se atribuyeron estados operativos ni capacidades no contrastadas.

## Diseño, estado y actualización

Relleno secuencial de seis clases bajo las vías; por defecto, la gama Bosque (arena a verde oscuro). Umbrales fijos de
densidad: 10, 50, 100, 500 y 1.000 hab./km². Opacidad regulable de 15 a 85 %.
Los límites municipales se combinan con cualquiera de los tres rellenos; se elige
un único relleno a la vez para evitar que se oculten entre sí. Carreteras ocre y
mercancías ciruela. La leyenda y las exportaciones incluyen las capas activas.

El enlace y las consultas guardadas conservan `d` (demografía) e `ix`
(infraestructuras). Los enlaces antiguos siguen siendo válidos.

Población municipal, envejecimiento y renta: `python -X utf8 tools/visor/preparar-cruces.py`;
oferta para el cruce: `node tools/visor/build-cruces.mjs`. Los generadores fijan las
ediciones y validan recuentos, códigos, cobertura y totales antes de sustituir los
datos. Para otra edición deben actualizarse fechas, fuentes y controles juntos.
No requieren paquetes nuevos. Los agregados y las infraestructuras conservan
los datos y las fuentes de su corte anterior.

Verificación: `node --test tools/visor/test-cruces.mjs`,
`node tools/visor/check-cruces.mjs` (navegador con WebGL), además de las
comprobaciones existentes de Cabina, estado, vista y exportación.
