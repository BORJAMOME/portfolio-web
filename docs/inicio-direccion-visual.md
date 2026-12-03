# Dirección visual del inicio del Manual de ferrocarriles

## Decisión

**Atlas ejecutivo** abre con el tren sobre el viaducto, presenta las magnitudes de la red y da paso al visor. Una persona que entra a consultar un dato puede leer su unidad, periodo y ámbito antes de abrir el mapa. Quien viene a estudiar conserva Capítulos, Indicadores, Glosario y Buscar en la navegación del manual.

La portada anterior del área privada reservaba al menos 620 píxeles de alto para la cabecera en escritorio y 720 en móvil. El grabado aparecía tras un degradado. En la edición local la ilustración aparecía en una figura aparte y en móvil se colocaba antes del título. Ambas portadas destacaban recuentos del propio manual y repetían los destinos de la navegación después del visor.

## Tres propuestas

La comparación recoge un juicio de diseño sobre esta portada. Las valoraciones de rendimiento describen los recursos necesarios para cada propuesta.

| Criterio | Atlas ejecutivo | Observatorio editorial | Mesa de análisis |
| --- | --- | --- | --- |
| Utilidad | Responde cuánto, de cuándo y dónde. Conecta la consulta con el visor. | Explica un asunto mediante una apertura narrativa. Requiere elegir y mantener un tema de edición. | Permite contrastar cortes o series cuando existen datos comparables y filtros relevantes. |
| Comprensión | Mantiene juntos indicador, cifra, unidad, periodo y territorio. | El texto interpreta una historia con matices. Localizar un valor concreto exige recorrerla. | Exige entender filtros, periodos y estados de selección antes de interpretar una cifra. |
| Identidad ferroviaria | El grabado identifica el manual. El visor continúa la lectura a escala de red. | La ilustración permite una apertura de revista. Su tamaño compite con los indicadores en la primera pantalla. | El mapa y los controles dominan la composición. Queda menos espacio para el grabado. |
| Legibilidad | Las cifras ocupan posiciones estables. Las fichas pasan a una columna en pantallas estrechas. | Una columna de texto funciona bien en móvil. Cada dato queda a una altura distinta. | Las tablas y controles simultáneos añaden recorrido a 320 píxeles y con ampliación. |
| Rendimiento | Un grabado existente, texto HTML y un visor compartido con la vista completa. | La propuesta puede ser ligera con una sola ilustración. Un relato con varias figuras necesita más recursos. | La coordinación de filtros y series demanda más código, estado y pruebas. |

El Atlas permite consultar magnitudes y explorar la red en la misma visita. Un observatorio sería apropiado para una colección de artículos con actualización editorial. Una mesa de análisis ganaría utilidad con series homogéneas y preguntas de comparación recurrentes.

## Composición y lectura

- **Cabecera.** El título y las acciones ocupan un plano de papel. El grabado original ocupa la columna contigua. El encuadre conserva la nariz del tren, el viaducto y parte de la catenaria. Al estrecharse el espacio, el título precede a una franja de paisaje y el pie permanece en su propia banda. El navegador usa el mismo WebP de 1600 × 1200.
- **Magnitudes.** Una cuadrícula de filetes comparte alineaciones y bordes entre fichas. La cifra destaca en la tipografía editorial del manual y la unidad permanece cerca de su línea de base. Fecha y ámbito se leen a 0,9 rem. Cuatro o cinco indicadores caben en una fila amplia y seis se distribuyen en dos filas de tres. El ancho disponible decide cuándo pasar a dos columnas o a una.
- **Visor.** La cabecera de la portada ofrece acceso al mapa y a la Cabina. Junto al mapa, un enlace permite abrirlo a pantalla completa con independencia de su estado de carga. La nota de cobertura se distingue de los periodos de los indicadores.
- **Fuentes.** Desde la cabecera se accede a las definiciones de cada magnitud. La sección desplegable reserva el detalle para la consulta que lo necesita.
- **Interacción.** La lectura sigue el orden del documento. Los botones admiten salto de línea y ofrecen al menos 44 píxeles CSS de altura a tamaño de texto predeterminado. El foco usa un contorno de tres píxeles. La portada carece de animaciones propias. A poca altura, la barra del manual deja espacio para el control enfocado.

## Referencias primarias

- La Office for National Statistics aconseja situar las conclusiones importantes al principio y acompañar los indicadores con contexto escrito. Aquí cada cifra lleva su propio periodo y ámbito. [ONS · Dashboards](https://service-manual.ons.gov.uk/data-visualisation/guidance/dashboards)
- La Agencia Ferroviaria de la Unión Europea presentó el 27 de julio de 2026 una actualización de sus fichas ferroviarias. Agrupa el acceso por aspectos del sector como infraestructura y transporte. Esta organización inspira las categorías visibles sobre cada magnitud. [ERA · Railway Factsheets](https://www.era.europa.eu/content/stay-date-latest-era-railway-factsheets)
- La Declaración sobre la Red de Adif Alta Velocidad reúne la información de infraestructura y enlaza un mapa interactivo que permite combinar criterios. El manual mantiene la exploración geográfica en un visor al que se llega desde la lectura de las cifras. [Adif AV · Declaración sobre la Red](https://www.adifaltavelocidad.es/sobre-adif-av/declaracion-red)
- WCAG 2.2 relaciona la legibilidad con el contraste, la ampliación y la redistribución, y la interacción con el foco visible, el foco libre de obstrucciones y el tamaño de los objetivos. Para esta portada se aplican los criterios 1.4.3, 1.4.4, 1.4.10, 2.4.7, 2.4.11 y 2.5.8. [W3C · WCAG 2.2](https://www.w3.org/TR/WCAG22/)

## Contraste de las superficies

Razones calculadas a partir de los colores de ambos manuales con la fórmula de luminancia relativa de WCAG. Son comprobaciones de color del diseño. Las comprobaciones de navegación, zoom y contenido integrado corresponden a la validación del inicio.

| Combinación | Tema claro | Tema oscuro |
| --- | ---: | ---: |
| Texto secundario sobre el papel de la cabecera | 5,37 a 1 | 5,93 a 1 |
| Texto secundario sobre la ficha | 6,12 a 1 | 6,31 a 1 |
| Texto del botón principal sobre su fondo | 11,31 a 1 | 7,60 a 1 |
| Contorno de foco sobre el papel de la cabecera | 9,93 a 1 | 6,52 a 1 |
