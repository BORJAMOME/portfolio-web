/* Generado por tools/mapa/build-mapa.mjs: no se edita a mano. */
export default {
 "huella": "9453178",
 "recuento": {
  "paginas": 20,
  "proyectos": 40,
  "recursos": 52,
  "perfil": 9,
  "capitulos": 10,
  "plataformas": 11,
  "pestanas": 10,
  "tablas": 54,
  "funciones": 8,
  "herramientas": 65,
  "relaciones": 250,
  "sinExplicar": 0
 },
 "columnas": [
  {
   "id": "col:web",
   "tipo": "columna",
   "etiqueta": "Portfolio web",
   "nota": "páginas y proyectos que enseñan",
   "hijos": [
    {
     "id": "p:index",
     "tipo": "pagina",
     "etiqueta": "Inicio",
     "nota": "Borja Mora, Data Analyst Junior en Madrid especializado en Power BI (PL-300). Dashboards que se entienden y se usan para decidir. SQL, Python y DAX.",
     "href": "./index.html",
     "archivo": "index.html",
     "hijos": [
      {
       "id": "g:index.html:dashboards",
       "tipo": "grupo",
       "etiqueta": "dashboards/",
       "hijos": [
        {
         "id": "p:casa-origen",
         "tipo": "caso",
         "etiqueta": "Casa Origen",
         "nota": "Sistema de Business Intelligence completo para una cafetería de especialidad en Madrid: Power BI, DAX, SQL Server, Python y Machine Learning.",
         "href": "./casa-origen.html",
         "archivo": "casa-origen.html",
         "tec": [
          "Business Intelligence",
          "Power BI",
          "SQL Server",
          "DAX",
          "Data Storytelling",
          "Retail",
          "Python"
         ],
         "hijos": [
          {
           "id": "g:casa-origen.html:apps",
           "tipo": "grupo",
           "etiqueta": "apps/",
           "hijos": [
            {
             "id": "p:dashboard/casa-origen",
             "tipo": "app",
             "etiqueta": "Dashboard Casa Origen",
             "nota": "Dashboard interactivo de Casa Origen: ventas, carta, horarios, clientes y un simulador de decisiones con datos de dos cafeterías de Madrid. En español e inglés.",
             "href": "./dashboard/casa-origen/",
             "archivo": "dashboard/casa-origen/",
             "familia": "app"
            }
           ]
          }
         ],
         "familia": "caso"
        }
       ]
      },
      {
       "id": "g:index.html:proyectos-que-muestra",
       "tipo": "grupo",
       "etiqueta": "proyectos que muestra/",
       "hijos": [
        {
         "id": "r:index.html:p:ibcs-ventas",
         "tipo": "caso",
         "etiqueta": "Informe de ventas con enfoque IBCS",
         "href": "./ibcs-ventas.html",
         "archivo": "ibcs-ventas.html",
         "tec": [
          "Power BI",
          "IBCS",
          "DAX",
          "Visual calculations",
          "Sales reporting"
         ],
         "ref": "p:ibcs-ventas",
         "familia": "caso"
        },
        {
         "id": "r:index.html:p:kosta-calida",
         "tipo": "caso",
         "etiqueta": "Kosta Cálida",
         "href": "./kosta-calida.html",
         "archivo": "kosta-calida.html",
         "tec": [
          "Power BI",
          "DAX",
          "Retail",
          "Store reporting",
          "Margin analysis",
          "Power Query"
         ],
         "ref": "p:kosta-calida",
         "familia": "caso"
        },
        {
         "id": "r:index.html:p:informe-financiero",
         "tipo": "caso",
         "etiqueta": "Informe Financiero Completo",
         "href": "./informe-financiero.html",
         "archivo": "informe-financiero.html",
         "tec": [
          "Power BI",
          "Financial reporting",
          "Cash flow",
          "DAX",
          "Finanzas"
         ],
         "ref": "p:informe-financiero",
         "familia": "caso"
        },
        {
         "id": "r:index.html:p:rfm-hosteleria",
         "tipo": "caso",
         "etiqueta": "Análisis RFM",
         "href": "./rfm-hosteleria.html",
         "archivo": "rfm-hosteleria.html",
         "tec": [
          "Power BI",
          "RFM",
          "Customer analytics",
          "B2B",
          "DAX"
         ],
         "ref": "p:rfm-hosteleria",
         "familia": "caso"
        },
        {
         "id": "r:index.html:e:app-pbi-mockup-creator",
         "tipo": "app",
         "etiqueta": "PBI Mockup Creator",
         "href": "https://borjamome.github.io/powerbi-mockup/",
         "externo": true,
         "ref": "e:app-pbi-mockup-creator",
         "familia": "app"
        },
        {
         "id": "r:index.html:e:app-k-means-t-sne-retail",
         "tipo": "app",
         "etiqueta": "K-Means + t-SNE Retail",
         "href": "https://segmentacion-retail.streamlit.app",
         "externo": true,
         "tec": [
          "K-Means",
          "t-SNE"
         ],
         "ref": "e:app-k-means-t-sne-retail",
         "familia": "app"
        },
        {
         "id": "r:index.html:e:app-sarima-vs-sarimax-retail",
         "tipo": "app",
         "etiqueta": "SARIMA vs SARIMAX Retail",
         "href": "https://forecast-ventas-retail-app-w5msdvcsbuxas94qjcdore.streamlit.app",
         "externo": true,
         "tec": [
          "SARIMAX",
          "statsmodels"
         ],
         "ref": "e:app-sarima-vs-sarimax-retail",
         "familia": "app"
        },
        {
         "id": "r:index.html:e:app-segmentacion-aerolinea",
         "tipo": "app",
         "etiqueta": "Segmentación Aerolínea",
         "href": "https://comparativa-modelos-aerolinea.streamlit.app",
         "externo": true,
         "tec": [
          "Gradient Boosting",
          "scikit-learn"
         ],
         "ref": "e:app-segmentacion-aerolinea",
         "familia": "app"
        }
       ]
      }
     ],
     "familia": "pagina"
    },
    {
     "id": "p:sobre-mi",
     "tipo": "pagina",
     "etiqueta": "Sobre mí",
     "nota": "Power BI · DAX · Python · SQL · UX/UI · Data Storytelling. Madrid o remoto.",
     "href": "./sobre-mi.html",
     "archivo": "sobre-mi.html",
     "hijos": [
      {
       "id": "g:sobre-mi.html:roles-y-formacion-relacionados-con-datos",
       "tipo": "grupo",
       "etiqueta": "roles y formación relacionados con datos/",
       "hijos": [
        {
         "id": "e:perfil-data-analyst-especializacion-y-proyectos",
         "tipo": "perfil",
         "etiqueta": "Data Analyst · Especialización y proyectos",
         "nota": "2024–presente",
         "familia": "perfil"
        },
        {
         "id": "e:perfil-operations-executive-negronis-uk",
         "tipo": "perfil",
         "etiqueta": "Operations Executive · Negronis (UK)",
         "nota": "2022–2023",
         "familia": "perfil"
        },
        {
         "id": "e:perfil-junior-data-analyst-ntt-data-uk",
         "tipo": "perfil",
         "etiqueta": "Junior Data Analyst · NTT DATA (UK)",
         "nota": "2021–2022",
         "familia": "perfil"
        }
       ]
      },
      {
       "id": "g:sobre-mi.html:formacion",
       "tipo": "grupo",
       "etiqueta": "formación/",
       "hijos": [
        {
         "id": "e:perfil-master-en-ux-ui-neoland-en-curso",
         "tipo": "perfil",
         "etiqueta": "Máster en UX/UI · Neoland · En curso",
         "nota": "2026",
         "familia": "perfil"
        },
        {
         "id": "e:perfil-bootcamp-data-analytics-360-horas-neoland",
         "tipo": "perfil",
         "etiqueta": "Bootcamp Data Analytics (360 horas) · Neoland",
         "nota": "2026",
         "familia": "perfil"
        },
        {
         "id": "e:perfil-especializacion-power-bi-namasdata",
         "tipo": "perfil",
         "etiqueta": "Especialización Power BI · Namasdata",
         "nota": "2024",
         "familia": "perfil"
        },
        {
         "id": "e:perfil-master-en-business-intelligence-big-data-msmk",
         "tipo": "perfil",
         "etiqueta": "Máster en Business Intelligence & Big Data · MSMK",
         "nota": "2015–2016",
         "familia": "perfil"
        },
        {
         "id": "e:perfil-licenciatura-en-publicidad-y-rrpp-ucm",
         "tipo": "perfil",
         "etiqueta": "Licenciatura en Publicidad y RRPP · UCM",
         "nota": "2009–2014",
         "familia": "perfil"
        }
       ]
      },
      {
       "id": "g:sobre-mi.html:certificaciones",
       "tipo": "grupo",
       "etiqueta": "certificaciones/",
       "hijos": [
        {
         "id": "e:perfil-microsoft-certified-power-bi-data-analyst-associate-pl-300",
         "tipo": "perfil",
         "etiqueta": "Microsoft Certified: Power BI Data Analyst Associate · PL-300",
         "nota": "2025",
         "familia": "perfil"
        }
       ]
      }
     ],
     "familia": "pagina"
    },
    {
     "id": "p:power-bi",
     "tipo": "pagina",
     "etiqueta": "Power BI",
     "nota": "Dashboards en Power BI construidos desde preguntas reales de negocio: modelado en estrella, DAX avanzado, IBCS, finanzas, ventas y marketing analytics.",
     "href": "./power-bi.html",
     "archivo": "power-bi.html",
     "hijos": [
      {
       "id": "g:power-bi.html:dashboards",
       "tipo": "grupo",
       "etiqueta": "dashboards/",
       "hijos": [
        {
         "id": "p:ibcs-ventas",
         "tipo": "caso",
         "etiqueta": "Informe de ventas con enfoque IBCS",
         "nota": "Dashboard de ventas en Power BI con estándar IBCS: volumen, variación absoluta y porcentual en un visual. Modelo en estrella, DAX y cálculos visuales.",
         "href": "./ibcs-ventas.html",
         "archivo": "ibcs-ventas.html",
         "tec": [
          "Power BI",
          "IBCS",
          "DAX",
          "Visual calculations",
          "Sales reporting"
         ],
         "familia": "caso"
        },
        {
         "id": "p:kosta-calida",
         "tipo": "caso",
         "etiqueta": "Kosta Cálida",
         "nota": "Reporting integral en Power BI para una cadena de tiendas: modelo en estrella, Power Query, DAX, tablas desconectadas y drill-down hasta el ticket.",
         "href": "./kosta-calida.html",
         "archivo": "kosta-calida.html",
         "tec": [
          "Power BI",
          "DAX",
          "Retail",
          "Store reporting",
          "Margin analysis",
          "Power Query"
         ],
         "familia": "caso"
        },
        {
         "id": "p:social-media",
         "tipo": "caso",
         "etiqueta": "Social Media Performance 2025 vs 2024",
         "nota": "Redes sociales, 2025 vs 2024, en Power BI: las impresiones caen un 12,8 % y el gasto un 26,3 %. La eficiencia mejora aunque baje el volumen.",
         "href": "./social-media.html",
         "archivo": "social-media.html",
         "tec": [
          "Power BI",
          "Marketing Analytics",
          "Social media",
          "DAX",
          "Marketing"
         ],
         "familia": "caso"
        },
        {
         "id": "p:informe-financiero",
         "tipo": "caso",
         "etiqueta": "Informe Financiero Completo",
         "nota": "216.858 apuntes contables de tres empresas en un modelo Power BI que une Balance, PyG y Cash Flow, con drill-through hasta el asiento de origen.",
         "href": "./informe-financiero.html",
         "archivo": "informe-financiero.html",
         "tec": [
          "Power BI",
          "Financial reporting",
          "Cash flow",
          "DAX",
          "Finanzas"
         ],
         "familia": "caso"
        },
        {
         "id": "p:perdidas-ganancias",
         "tipo": "caso",
         "etiqueta": "Cuenta de Pérdidas y Ganancias",
         "nota": "P&L en Power BI que cuadra con cualquier filtro: subtotales contables, control de signos y Real vs Presupuesto. Beneficio neto 2021: 6,78 M€, +92,1 %.",
         "href": "./perdidas-ganancias.html",
         "archivo": "perdidas-ganancias.html",
         "tec": [
          "Power BI",
          "Profit and loss",
          "Financial analysis",
          "DAX",
          "Finanzas"
         ],
         "familia": "caso"
        },
        {
         "id": "p:airbnb-pais-vasco",
         "tipo": "caso",
         "etiqueta": "Análisis del Mercado de Airbnb",
         "nota": "Mercado de Airbnb en el País Vasco en Power BI: 6.030 anuncios y 213 localizaciones. Esquema en estrella, mapas y DAX con líneas de referencia dinámicas.",
         "href": "./airbnb-pais-vasco.html",
         "archivo": "airbnb-pais-vasco.html",
         "tec": [
          "Power BI",
          "Airbnb",
          "Tourism",
          "Market analysis",
          "DAX",
          "Mapas"
         ],
         "familia": "caso"
        },
        {
         "id": "p:rfm-hosteleria",
         "tipo": "caso",
         "etiqueta": "Análisis RFM",
         "nota": "Segmentación RFM en Power BI para una distribuidora B2B de bebidas: esquema en estrella, DAX avanzado y más de 198.000 € de revenue en riesgo detectados.",
         "href": "./rfm-hosteleria.html",
         "archivo": "rfm-hosteleria.html",
         "tec": [
          "Power BI",
          "RFM",
          "Customer analytics",
          "B2B",
          "DAX"
         ],
         "familia": "caso"
        }
       ]
      },
      {
       "id": "g:power-bi.html:dax-lab",
       "tipo": "grupo",
       "etiqueta": "DAX LAB/",
       "hijos": [
        {
         "id": "e:carpeta-medidas-time-intelligence",
         "tipo": "proyecto",
         "etiqueta": "Medidas TIME INTELLIGENCE",
         "href": "https://github.com/BORJAMOME/DAX-LAB/tree/main/Patrones/Medidas%20TIME%20INTELLIGENCE",
         "externo": true,
         "tec": [
          "Patrones"
         ],
         "archivo": "Patrones/Medidas TIME INTELLIGENCE",
         "familia": "proyecto"
        },
        {
         "id": "e:carpeta-rank",
         "tipo": "proyecto",
         "etiqueta": "RANK",
         "href": "https://github.com/BORJAMOME/DAX-LAB/tree/main/B%C3%A1sico/RANK",
         "externo": true,
         "tec": [
          "Básico"
         ],
         "archivo": "Básico/RANK",
         "familia": "proyecto"
        },
        {
         "id": "e:carpeta-control-de-acceso-a-paginas",
         "tipo": "proyecto",
         "etiqueta": "Control de acceso a páginas",
         "href": "https://github.com/BORJAMOME/DAX-LAB/tree/main/Avanzado/Control%20de%20acceso%20a%20p%C3%A1ginas",
         "externo": true,
         "tec": [
          "Avanzado"
         ],
         "archivo": "Avanzado/Control de acceso a páginas",
         "familia": "proyecto"
        }
       ]
      },
      {
       "id": "g:power-bi.html:comunidad-linkedin",
       "tipo": "grupo",
       "etiqueta": "comunidad (LinkedIn)/",
       "hijos": [
        {
         "id": "e:post-no-estas-filtrando-datos-estas-eligiendo-que-historia-quieres-ver",
         "tipo": "post",
         "etiqueta": "No estás filtrando datos. Estás eligiendo qué historia quieres ver.",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7440740082766086144-4VZm",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-el-futuro-de-los-dashboards-no-son-mas-graficos-son-mejores-interacc",
         "tipo": "post",
         "etiqueta": "El futuro de los dashboards no son más gráficos, son mejores interacc…",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7442540385882554368-y4go",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-producto-a-producto-como-los-datos-cuentan-historias",
         "tipo": "post",
         "etiqueta": "Producto a producto: cómo los datos cuentan historias.",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7404201819641597954-wwos",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-si-tienes-que-reconstruir-la-historia-en-tu-cabeza-el-dashboard-fall",
         "tipo": "post",
         "etiqueta": "Si tienes que reconstruir la historia en tu cabeza, el dashboard fall…",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7439647400132116480-1PFW",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-un-grafico-puede-ser-correcto-y-aun-asi-enganar",
         "tipo": "post",
         "etiqueta": "Un gráfico puede ser correcto y aun así engañar.",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7437118505080020992-m7Em",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-variaciones-entre-columnas-al-alcance-de-un-vistazo",
         "tipo": "post",
         "etiqueta": "Variaciones entre columnas al alcance de un vistazo.",
         "href": "https://www.linkedin.com/feed/update/urn:li:activity:7376214576889098240/",
         "externo": true,
         "familia": "post"
        }
       ]
      },
      {
       "id": "g:power-bi.html:graficos-nativos",
       "tipo": "grupo",
       "etiqueta": "gráficos nativos/",
       "hijos": [
        {
         "id": "e:grafico-grafico-de-pareto",
         "tipo": "grafico",
         "etiqueta": "Gráfico de Pareto",
         "href": "https://app.powerbi.com/view?r=eyJrIjoiYWY3ZjRlNzItNzZlNC00ZjgwLWFjYTItMGM2NjhlYzQ3MjdjIiwidCI6ImI4YWYyODcwLTJkNTAtNDZiYS1hYjc1LWM3OGZhNDczNmZiNyJ9",
         "externo": true,
         "familia": "grafico"
        },
        {
         "id": "e:grafico-seleccion-de-periodos-dinamico",
         "tipo": "grafico",
         "etiqueta": "Selección de periodos dinámico",
         "href": "https://app.powerbi.com/view?r=eyJrIjoiNjRlYTQzNWEtNzliNS00M2QxLWE1MWQtNGJiNjc0MmQ3Zjg2IiwidCI6ImI4YWYyODcwLTJkNTAtNDZiYS1hYjc1LWM3OGZhNDczNmZiNyJ9",
         "externo": true,
         "familia": "grafico"
        },
        {
         "id": "e:grafico-small-multiples-bar-charts",
         "tipo": "grafico",
         "etiqueta": "Small Multiples bar charts",
         "href": "https://app.powerbi.com/view?r=eyJrIjoiOGJjY2VjOGQtNWRkZi00N2VjLWIwNTktZDY3NjI2OTFjYWY0IiwidCI6ImI4YWYyODcwLTJkNTAtNDZiYS1hYjc1LWM3OGZhNDczNmZiNyJ9&pageName=ab8db569d0c613296a15",
         "externo": true,
         "familia": "grafico"
        },
        {
         "id": "e:grafico-perimetros-temporales-dinamicos",
         "tipo": "grafico",
         "etiqueta": "Perímetros temporales dinámicos",
         "href": "https://app.powerbi.com/view?r=eyJrIjoiYWJmYzZkZTktOTYzNS00NDFkLWJiYWMtY2ZlNzM2NmEzNjBkIiwidCI6ImI4YWYyODcwLTJkNTAtNDZiYS1hYjc1LWM3OGZhNDczNmZiNyJ9&pageName=808c33f3347a1aeb147d",
         "externo": true,
         "familia": "grafico"
        },
        {
         "id": "e:grafico-analisis-visual-de-delta",
         "tipo": "grafico",
         "etiqueta": "Análisis visual de Delta",
         "href": "https://app.powerbi.com/view?r=eyJrIjoiMDQ1ZGQxM2UtMTk2Ni00NTBlLWJkMzItOGYyN2U4YjFhYTNmIiwidCI6ImI4YWYyODcwLTJkNTAtNDZiYS1hYjc1LWM3OGZhNDczNmZiNyJ9&pageName=19113f5bd05395d09644",
         "externo": true,
         "familia": "grafico"
        },
        {
         "id": "e:grafico-grafico-de-columnas-agrupadas",
         "tipo": "grafico",
         "etiqueta": "Gráfico de columnas agrupadas",
         "href": "https://app.powerbi.com/view?r=eyJrIjoiODI3YmJiMWYtNWQyYy00NzIyLWFhZTUtNjQwNWY0Mzc0YmI5IiwidCI6ImI4YWYyODcwLTJkNTAtNDZiYS1hYjc1LWM3OGZhNDczNmZiNyJ9&pageName=6ec6a3ff0e01c9a1a92f",
         "externo": true,
         "familia": "grafico"
        }
       ]
      }
     ],
     "familia": "pagina"
    },
    {
     "id": "p:analisis-datos",
     "tipo": "pagina",
     "etiqueta": "Análisis de datos",
     "nota": "Proyectos de Machine Learning, análisis exploratorio y consultas avanzadas con Python y SQL. Modelos SARIMA, K-Means, XGBoost y análisis de datos reales.",
     "href": "./analisis-datos.html",
     "archivo": "analisis-datos.html",
     "hijos": [
      {
       "id": "g:analisis-datos.html:machine-learning",
       "tipo": "grupo",
       "etiqueta": "Machine Learning/",
       "hijos": [
        {
         "id": "e:app-k-means-t-sne-retail",
         "tipo": "app",
         "etiqueta": "K-Means + t-SNE Retail",
         "href": "https://segmentacion-retail.streamlit.app",
         "externo": true,
         "tec": [
          "K-Means",
          "t-SNE"
         ],
         "familia": "app"
        },
        {
         "id": "e:app-sarima-vs-sarimax-retail",
         "tipo": "app",
         "etiqueta": "SARIMA vs SARIMAX Retail",
         "href": "https://forecast-ventas-retail-app-w5msdvcsbuxas94qjcdore.streamlit.app",
         "externo": true,
         "tec": [
          "SARIMAX",
          "statsmodels"
         ],
         "familia": "app"
        },
        {
         "id": "e:app-segmentacion-aerolinea",
         "tipo": "app",
         "etiqueta": "Segmentación Aerolínea",
         "href": "https://comparativa-modelos-aerolinea.streamlit.app",
         "externo": true,
         "tec": [
          "Gradient Boosting",
          "scikit-learn"
         ],
         "familia": "app"
        },
        {
         "id": "e:app-sarima-retail-sin-variables-externas",
         "tipo": "app",
         "etiqueta": "SARIMA Retail (sin variables externas)",
         "href": "https://sarima-ventas-retail.streamlit.app/",
         "externo": true,
         "tec": [
          "SARIMA",
          "statsmodels"
         ],
         "familia": "app"
        },
        {
         "id": "e:app-conjoint-vuelos",
         "tipo": "app",
         "etiqueta": "Conjoint Vuelos",
         "href": "https://preferencias-vuelos.streamlit.app/",
         "externo": true,
         "tec": [
          "Conjoint",
          "statsmodels"
         ],
         "familia": "app"
        }
       ]
      },
      {
       "id": "g:analisis-datos.html:python",
       "tipo": "grupo",
       "etiqueta": "Python/",
       "hijos": [
        {
         "id": "e:rendimiento-comercial-por-departamento",
         "tipo": "proyecto",
         "etiqueta": "Rendimiento comercial por departamento",
         "href": "https://github.com/BORJAMOME/Data-Analytics-Portfolio/tree/main/02-Python/01-analisis-exploratorio/01-analisis-ventas-empleados",
         "externo": true,
         "tec": [
          "Python",
          "Pandas",
          "NumPy",
          "Seaborn",
          "análisis exploratorio",
          "ventas"
         ],
         "archivo": "02-Python/01-analisis-exploratorio/01-analisis-ventas-empleados",
         "familia": "proyecto"
        },
        {
         "id": "e:habitos-de-vida-y-rendimiento-academico",
         "tipo": "proyecto",
         "etiqueta": "Hábitos de vida y rendimiento académico",
         "href": "https://github.com/BORJAMOME/Data-Analytics-Portfolio/tree/main/02-Python/01-analisis-exploratorio/02-habitos-rendimiento-estudiantes",
         "externo": true,
         "tec": [
          "Python",
          "Pandas",
          "Matplotlib",
          "Seaborn",
          "educación",
          "análisis exploratorio"
         ],
         "archivo": "02-Python/01-analisis-exploratorio/02-habitos-rendimiento-estudiantes",
         "familia": "proyecto"
        },
        {
         "id": "e:salud-preventiva-en-una-aseguradora",
         "tipo": "proyecto",
         "etiqueta": "Salud preventiva en una aseguradora",
         "href": "https://github.com/BORJAMOME/Data-Analytics-Portfolio/tree/main/02-Python/01-analisis-exploratorio/03-riesgo-salud-pacientes",
         "externo": true,
         "tec": [
          "Python",
          "Pandas",
          "NumPy",
          "Matplotlib",
          "salud",
          "riesgo cardiovascular"
         ],
         "archivo": "02-Python/01-analisis-exploratorio/03-riesgo-salud-pacientes",
         "familia": "proyecto"
        }
       ]
      },
      {
       "id": "g:analisis-datos.html:sql",
       "tipo": "grupo",
       "etiqueta": "SQL/",
       "hijos": [
        {
         "id": "e:analisis-de-ventas-red-de-concesionarios",
         "tipo": "proyecto",
         "etiqueta": "Análisis de ventas: Red de concesionarios",
         "href": "https://github.com/BORJAMOME/Data-Analytics-Portfolio/tree/main/01-SQL/01-analisis-ventas-concesionarios",
         "externo": true,
         "tec": [
          "T-SQL",
          "CTEs",
          "Subqueries",
          "LAG",
          "PERCENTILE_CONT",
          "ventas"
         ],
         "archivo": "01-SQL/01-analisis-ventas-concesionarios",
         "familia": "proyecto"
        },
        {
         "id": "e:adventureworks-avanzado-window-functions",
         "tipo": "proyecto",
         "etiqueta": "AdventureWorks Avanzado: Window Functions",
         "href": "https://github.com/BORJAMOME/Data-Analytics-Portfolio/tree/main/01-SQL/02-adventureworks-avanzado",
         "externo": true,
         "tec": [
          "T-SQL",
          "Window Functions",
          "ROW_NUMBER",
          "RANK",
          "LAG",
          "LEAD",
          "LAG/LEAD"
         ],
         "archivo": "01-SQL/02-adventureworks-avanzado",
         "familia": "proyecto"
        },
        {
         "id": "e:analisis-de-clientes-tienda-de-alimentacion",
         "tipo": "proyecto",
         "etiqueta": "Análisis de clientes: Tienda de alimentación",
         "href": "https://github.com/BORJAMOME/Data-Analytics-Portfolio/tree/main/01-SQL/03-analisis-clientes-tienda",
         "externo": true,
         "tec": [
          "T-SQL",
          "CASE",
          "RANK",
          "CTEs",
          "Window Functions",
          "análisis de clientes"
         ],
         "archivo": "01-SQL/03-analisis-clientes-tienda",
         "familia": "proyecto"
        }
       ]
      }
     ],
     "familia": "pagina"
    },
    {
     "id": "p:visualizacion-datos",
     "tipo": "pagina",
     "etiqueta": "Visualización de datos",
     "nota": "Infografías editoriales, cartografía 3D y diseño de la información. Proyectos de visualización de datos donde el diseño es la herramienta analítica.",
     "href": "./visualizacion-datos.html",
     "archivo": "visualizacion-datos.html",
     "hijos": [
      {
       "id": "g:visualizacion-datos.html:visualizaciones-behance",
       "tipo": "grupo",
       "etiqueta": "visualizaciones (Behance)/",
       "hijos": [
        {
         "id": "e:el-skyline-oculto-de-madrid",
         "tipo": "visual",
         "etiqueta": "El skyline oculto de Madrid",
         "href": "https://www.behance.net/gallery/213119763/URBAN-ELEVATION-MAP",
         "externo": true,
         "tec": [
          "3D",
          "Data Viz",
          "Madrid",
          "edificios",
          "urbanismo"
         ],
         "familia": "visual"
        },
        {
         "id": "e:dana-en-valencia",
         "tipo": "visual",
         "etiqueta": "DANA en Valencia",
         "href": "https://www.behance.net/gallery/212501517/DANA-in-Valencia-3D-Map",
         "externo": true,
         "tec": [
          "Mapa 3D",
          "GIS",
          "DANA",
          "Valencia"
         ],
         "familia": "visual"
        },
        {
         "id": "e:geologia-en-tres-dimensiones",
         "tipo": "visual",
         "etiqueta": "Geología en tres dimensiones",
         "href": "https://www.behance.net/gallery/212640571/Geological-Map-of-Spain-and-Portugal-3D",
         "externo": true,
         "tec": [
          "Geología",
          "3D",
          "mapa geológico",
          "España",
          "Portugal"
         ],
         "familia": "visual"
        },
        {
         "id": "e:100-municipios-un-indice-y-una-pregunta-incomoda",
         "tipo": "visual",
         "etiqueta": "100 municipios, un índice y una pregunta incómoda",
         "href": "https://www.behance.net/gallery/211492633/Where-does-happiness-reside",
         "externo": true,
         "tec": [
          "Infografía",
          "datos",
          "felicidad",
          "municipios",
          "España"
         ],
         "familia": "visual"
        },
        {
         "id": "e:redibujando-el-metro-desde-el-peaton",
         "tipo": "visual",
         "etiqueta": "Redibujando el Metro desde el peatón",
         "href": "https://www.behance.net/gallery/209226133/Metro-Walking-Map",
         "externo": true,
         "tec": [
          "Cartografía",
          "metro",
          "Madrid",
          "distancias a pie"
         ],
         "familia": "visual"
        },
        {
         "id": "e:comunidades-autonomas-en-tres-dimensiones",
         "tipo": "visual",
         "etiqueta": "Comunidades Autónomas en tres dimensiones",
         "href": "https://www.behance.net/gallery/213663039/Cartography-of-the-Spanish-Regions-3D",
         "externo": true,
         "tec": [
          "Cartografía 3D",
          "QGIS",
          "Blender",
          "comunidades autónomas"
         ],
         "familia": "visual"
        }
       ]
      }
     ],
     "familia": "pagina"
    },
    {
     "id": "p:descargas",
     "tipo": "pagina",
     "etiqueta": "Laboratorio",
     "nota": "Descarga gratis archivos .pbix de Power BI: Gantt nativo, widgets, Input Slicer, Slope charts, Small Multiples y técnicas avanzadas de DAX y Data Storytelling.",
     "href": "./descargas.html",
     "archivo": "descargas.html",
     "hijos": [
      {
       "id": "g:descargas.html:manuales",
       "tipo": "grupo",
       "etiqueta": "manuales/",
       "hijos": [
        {
         "id": "p:data-storytelling",
         "tipo": "manual",
         "etiqueta": "Data Storytelling",
         "nota": "Manual interactivo de Data Storytelling y diseño de dashboards: percepción, ruido, atención, visuales, composición y narrativa, sobre un dashboard vivo.",
         "href": "./data-storytelling.html",
         "archivo": "data-storytelling.html",
         "hijos": [
          {
           "id": "g:data-storytelling.html:capitulos-del-manual",
           "tipo": "grupo",
           "etiqueta": "capítulos del manual/",
           "hijos": [
            {
             "id": "e:cap-01-fundamentos",
             "tipo": "capitulo",
             "etiqueta": "01 · Fundamentos",
             "href": "./data-storytelling.html#c01",
             "familia": "manual"
            },
            {
             "id": "e:cap-02-contexto",
             "tipo": "capitulo",
             "etiqueta": "02 · Contexto",
             "href": "./data-storytelling.html#c02",
             "familia": "manual"
            },
            {
             "id": "e:cap-03-percepcion",
             "tipo": "capitulo",
             "etiqueta": "03 · Percepción",
             "href": "./data-storytelling.html#c03",
             "familia": "manual"
            },
            {
             "id": "e:cap-04-reducir-el-ruido",
             "tipo": "capitulo",
             "etiqueta": "04 · Reducir el ruido",
             "href": "./data-storytelling.html#c04",
             "familia": "manual"
            },
            {
             "id": "e:cap-05-dirigir-la-atencion",
             "tipo": "capitulo",
             "etiqueta": "05 · Dirigir la atención",
             "href": "./data-storytelling.html#c05",
             "familia": "manual"
            },
            {
             "id": "e:cap-06-elegir-el-visual",
             "tipo": "capitulo",
             "etiqueta": "06 · Elegir el visual",
             "href": "./data-storytelling.html#c06",
             "familia": "manual"
            },
            {
             "id": "e:cap-07-componer-como-disenador",
             "tipo": "capitulo",
             "etiqueta": "07 · Componer como diseñador",
             "href": "./data-storytelling.html#c07",
             "familia": "manual"
            },
            {
             "id": "e:cap-08-el-texto",
             "tipo": "capitulo",
             "etiqueta": "08 · El texto",
             "href": "./data-storytelling.html#c08",
             "familia": "manual"
            },
            {
             "id": "e:cap-09-construir-la-historia",
             "tipo": "capitulo",
             "etiqueta": "09 · Construir la historia",
             "href": "./data-storytelling.html#c09",
             "familia": "manual"
            },
            {
             "id": "e:cap-10-juntar-las-piezas",
             "tipo": "capitulo",
             "etiqueta": "10 · Juntar las piezas",
             "href": "./data-storytelling.html#c10",
             "familia": "manual"
            }
           ]
          },
          {
           "id": "g:data-storytelling.html:proyectos-que-muestra",
           "tipo": "grupo",
           "etiqueta": "proyectos que muestra/",
           "hijos": [
            {
             "id": "r:data-storytelling.html:e:app-pbi-mockup-creator",
             "tipo": "app",
             "etiqueta": "PBI Mockup Creator",
             "href": "https://borjamome.github.io/powerbi-mockup/",
             "externo": true,
             "ref": "e:app-pbi-mockup-creator",
             "familia": "app"
            },
            {
             "id": "r:data-storytelling.html:e:post-no-estas-filtrando-datos-estas-eligiendo-que-historia-quieres-ver",
             "tipo": "post",
             "etiqueta": "No estás filtrando datos. Estás eligiendo qué historia quieres ver.",
             "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7440740082766086144-4VZm",
             "externo": true,
             "ref": "e:post-no-estas-filtrando-datos-estas-eligiendo-que-historia-quieres-ver",
             "familia": "post"
            },
            {
             "id": "r:data-storytelling.html:e:post-el-futuro-de-los-dashboards-no-son-mas-graficos-son-mejores-interacc",
             "tipo": "post",
             "etiqueta": "El futuro de los dashboards no son más gráficos, son mejores interacc…",
             "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7442540385882554368-y4go",
             "externo": true,
             "ref": "e:post-el-futuro-de-los-dashboards-no-son-mas-graficos-son-mejores-interacc",
             "familia": "post"
            },
            {
             "id": "r:data-storytelling.html:e:post-producto-a-producto-como-los-datos-cuentan-historias",
             "tipo": "post",
             "etiqueta": "Producto a producto: cómo los datos cuentan historias.",
             "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7404201819641597954-wwos",
             "externo": true,
             "ref": "e:post-producto-a-producto-como-los-datos-cuentan-historias",
             "familia": "post"
            },
            {
             "id": "r:data-storytelling.html:e:post-si-tienes-que-reconstruir-la-historia-en-tu-cabeza-el-dashboard-fall",
             "tipo": "post",
             "etiqueta": "Si tienes que reconstruir la historia en tu cabeza, el dashboard fall…",
             "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7439647400132116480-1PFW",
             "externo": true,
             "ref": "e:post-si-tienes-que-reconstruir-la-historia-en-tu-cabeza-el-dashboard-fall",
             "familia": "post"
            },
            {
             "id": "r:data-storytelling.html:e:post-un-grafico-puede-ser-correcto-y-aun-asi-enganar",
             "tipo": "post",
             "etiqueta": "Un gráfico puede ser correcto y aun así engañar.",
             "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7437118505080020992-m7Em",
             "externo": true,
             "ref": "e:post-un-grafico-puede-ser-correcto-y-aun-asi-enganar",
             "familia": "post"
            },
            {
             "id": "r:data-storytelling.html:e:post-variaciones-entre-columnas-al-alcance-de-un-vistazo",
             "tipo": "post",
             "etiqueta": "Variaciones entre columnas al alcance de un vistazo.",
             "href": "https://www.linkedin.com/feed/update/urn:li:activity:7376214576889098240/",
             "externo": true,
             "ref": "e:post-variaciones-entre-columnas-al-alcance-de-un-vistazo",
             "familia": "post"
            }
           ]
          }
         ],
         "familia": "manual"
        }
       ]
      },
      {
       "id": "g:descargas.html:herramientas-externas",
       "tipo": "grupo",
       "etiqueta": "herramientas externas/",
       "hijos": [
        {
         "id": "e:app-pbi-mockup-creator",
         "tipo": "app",
         "etiqueta": "PBI Mockup Creator",
         "href": "https://borjamome.github.io/powerbi-mockup/",
         "externo": true,
         "familia": "app"
        }
       ]
      },
      {
       "id": "g:descargas.html:archivos-pbix",
       "tipo": "grupo",
       "etiqueta": "archivos .pbix/",
       "hijos": [
        {
         "id": "e:lab-gantt-nativo-de-power-bi",
         "tipo": "lab",
         "etiqueta": "Gantt nativo de Power BI",
         "href": "https://drive.google.com/drive/folders/1D46f-JXAMrCYbSXHzCutN5nv7hSgEoYG?usp=drive_link",
         "externo": true,
         "tec": [
          "Gantt",
          "DAX",
          "Tooltips HTML",
          "gestión"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-control-de-presupuestos",
         "tipo": "lab",
         "etiqueta": "Control de presupuestos",
         "href": "https://drive.google.com/drive/folders/10WcoChMOO1KDmNm0a2adNixgIDEyRLBg?usp=drive_link",
         "externo": true,
         "tec": [
          "Top N dinámico",
          "Budget",
          "DAX narrativo",
          "gestión"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-reparto-del-presupuesto",
         "tipo": "lab",
         "etiqueta": "Reparto del presupuesto",
         "href": "https://drive.google.com/drive/folders/1qOBguC9N5qNSkoPBoLHJnOlaXqyPWgTy?usp=drive_link",
         "externo": true,
         "tec": [
          "Top N dinámico",
          "Budget",
          "DAX narrativo",
          "gestión"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-comparador-de-periodos",
         "tipo": "lab",
         "etiqueta": "Comparador de períodos",
         "href": "https://drive.google.com/drive/folders/1bev8QdZ-oc38V70oOrk4uaZU5DNbd5dk?usp=drive_link",
         "externo": true,
         "tec": [
          "Variación %",
          "Comparación temporal",
          "DAX",
          "ventas"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-dashboard-financiero-adaptativo",
         "tipo": "lab",
         "etiqueta": "Dashboard financiero adaptativo",
         "href": "https://drive.google.com/drive/folders/1cBwC5p3a60n_xWjv5Vb0RzCfGdT6LChk?usp=drive_link",
         "externo": true,
         "tec": [
          "Financiero",
          "Segmentador",
          "Calendario",
          "ventas"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-resaltar-sin-filtrar",
         "tipo": "lab",
         "etiqueta": "Resaltar sin filtrar",
         "href": "https://drive.google.com/drive/folders/15OMJxVmbvQuYkhMLEmd4QKVU7QTVY675?usp=drive_link",
         "externo": true,
         "tec": [
          "Resaltado",
          "Contexto",
          "TopN",
          "ventas"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-variacion-sobre-barras",
         "tipo": "lab",
         "etiqueta": "Variación sobre barras",
         "href": "https://drive.google.com/drive/folders/1CA-Q8laMoZiiB5OaNzTY3NHlZ8qJZV2e?usp=drive_link",
         "externo": true,
         "tec": [
          "Variación %",
          "Ventas",
          "Anomalías",
          "ventas"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-beneficio-vs-objetivo",
         "tipo": "lab",
         "etiqueta": "Beneficio vs. Objetivo",
         "href": "https://drive.google.com/drive/folders/18uECm3MAfE4Vh75ThBU6tHD84SRzb00Q?usp=drive_link",
         "externo": true,
         "tec": [
          "Objetivo dinámico",
          "Cumplimiento",
          "KPI financiero",
          "ventas"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-small-multiples-por-producto",
         "tipo": "lab",
         "etiqueta": "Small multiples por producto",
         "href": "https://drive.google.com/drive/folders/1N1-Va0cOTAwu4jaAHjcvfedo7dfSqNK1?usp=drive_link",
         "externo": true,
         "tec": [
          "Small multiples",
          "Promedio dinámico",
          "Productos",
          "ventas"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-comparativa-entre-productos",
         "tipo": "lab",
         "etiqueta": "Comparativa entre productos",
         "href": "https://drive.google.com/drive/folders/1Pwr_1y33M3iihwwj6kgq1atKhtBkvnMT?usp=drive_link",
         "externo": true,
         "tec": [
          "Comparativa",
          "Zoom trimestral",
          "Narrativa",
          "storytelling"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-evolucion-con-narrativa",
         "tipo": "lab",
         "etiqueta": "Evolución con narrativa",
         "href": "https://drive.google.com/drive/folders/1retbVvPTUQHYaqZQQT0Ci9cTT3cW56iY?usp=drive_link",
         "externo": true,
         "tec": [
          "Tooltips dinámicos",
          "Parámetros",
          "Narrativa",
          "storytelling"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-dashboard-de-alertas-comerciales",
         "tipo": "lab",
         "etiqueta": "Dashboard de alertas comerciales",
         "href": "https://drive.google.com/drive/folders/1P-LXTowY4CFvLdhBCAut2Qgxsuw-bE6D?usp=drive_link",
         "externo": true,
         "tec": [
          "Alertas",
          "Cumplimiento",
          "Comercial",
          "ventas"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-comparador-de-periodos-flexible",
         "tipo": "lab",
         "etiqueta": "Comparador de periodos flexible",
         "href": "https://drive.google.com/drive/folders/1GSQm1ZrgiwG_nFgdOocOp1eUf_3FgVR-?usp=drive_link",
         "externo": true,
         "tec": [
          "Periodos dinámicos",
          "Variación",
          "Contexto",
          "storytelling"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-top-n-para-priorizar",
         "tipo": "lab",
         "etiqueta": "Top N para priorizar",
         "href": "https://drive.google.com/drive/folders/1mZj6EO8sKoNVlDjmYZtnXSVqbUDtb9jH?usp=drive_link",
         "externo": true,
         "tec": [
          "TopN",
          "RANKX",
          "Reducción de ruido",
          "storytelling"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-zoom-visual-sobre-outliers",
         "tipo": "lab",
         "etiqueta": "Zoom visual sobre outliers",
         "href": "https://drive.google.com/drive/folders/1CVcug_-gF6urL1bz9dorhZIpV0t17bm-?usp=drive_link",
         "externo": true,
         "tec": [
          "Outliers",
          "Doble escala",
          "DAX",
          "storytelling"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-slope-chart-con-small-multiples",
         "tipo": "lab",
         "etiqueta": "Slope Chart con small multiples",
         "href": "https://drive.google.com/drive/folders/1jUdeMz4ziWdyBJiKA48-JYqUdO_JqZp4?usp=drive_link",
         "externo": true,
         "tec": [
          "Slope chart",
          "Small multiples",
          "DAX",
          "slicers"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-explorador-de-ventas-por-cliente",
         "tipo": "lab",
         "etiqueta": "Explorador de ventas por cliente",
         "href": "https://drive.google.com/drive/folders/1l5ewaopHRJJlwrhoGSZamUSy_TiMGhH-?usp=drive_link",
         "externo": true,
         "tec": [
          "Top N dinámico",
          "Títulos dinámicos",
          "Input Slicer",
          "slicers"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-kpi-card-adaptativo",
         "tipo": "lab",
         "etiqueta": "KPI Card adaptativo",
         "href": "https://drive.google.com/drive/folders/1OlNUFuw8OL0m9zDgYWBeUMXJFsN_FwlN?usp=drive_link",
         "externo": true,
         "tec": [
          "Input Slicer",
          "KPI dinámico",
          "DAX",
          "slicers"
         ],
         "familia": "lab"
        },
        {
         "id": "e:lab-resaltar-sin-ocultar",
         "tipo": "lab",
         "etiqueta": "Resaltar sin ocultar",
         "href": "https://drive.google.com/drive/folders/1_uE5tEbIOsRybNqSrlTwXy4Zr31jvyH3?usp=drive_link",
         "externo": true,
         "tec": [
          "Input Slicer",
          "Formato condicional",
          "Contexto",
          "slicers"
         ],
         "familia": "lab"
        },
        {
         "id": "e:post-gantt-nativo-de-power-bi-post",
         "tipo": "post",
         "etiqueta": "Gantt nativo de Power BI (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-datavisualization-activity-7360648315782283264-NQ4T",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-control-de-presupuestos-post",
         "tipo": "post",
         "etiqueta": "Control de presupuestos (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-salesanalytics-activity-7418539287245639680-0Ynp",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-reparto-del-presupuesto-post",
         "tipo": "post",
         "etiqueta": "Reparto del presupuesto (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dashboarddesign-dataviz-activity-7374137020979339264-7kBX",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-comparador-de-periodos-post",
         "tipo": "post",
         "etiqueta": "Comparador de períodos (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7376214576889098240-JzRp",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-dashboard-financiero-adaptativo-post",
         "tipo": "post",
         "etiqueta": "Dashboard financiero adaptativo (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7379158005759508480-DD9P",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-resaltar-sin-filtrar-post",
         "tipo": "post",
         "etiqueta": "Resaltar sin filtrar (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7381750867634487296-8LRO",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-variacion-sobre-barras-post",
         "tipo": "post",
         "etiqueta": "Variación sobre barras (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7391493455455264769-Q8Ya",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-beneficio-vs-objetivo-post",
         "tipo": "post",
         "etiqueta": "Beneficio vs. Objetivo (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7394778746525913088-iwtA",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-small-multiples-por-producto-post",
         "tipo": "post",
         "etiqueta": "Small multiples por producto (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7399477094331858945-K9HS",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-evolucion-con-narrativa-post",
         "tipo": "post",
         "etiqueta": "Evolución con narrativa (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7421562966178889729-5y8L",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-dashboard-de-alertas-comerciales-post",
         "tipo": "post",
         "etiqueta": "Dashboard de alertas comerciales (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7427045290324570112-v3s2",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-comparador-de-periodos-flexible-post",
         "tipo": "post",
         "etiqueta": "Comparador de periodos flexible (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-businessitelligence-activity-7430635213443035137-TJbj",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-top-n-para-priorizar-post",
         "tipo": "post",
         "etiqueta": "Top N para priorizar (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7432461459080765440-Y9EH",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-kpi-card-adaptativo-post",
         "tipo": "post",
         "etiqueta": "KPI Card adaptativo (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-businessintelligence-activity-7452022964017008640-Z-VH",
         "externo": true,
         "familia": "post"
        },
        {
         "id": "e:post-resaltar-sin-ocultar-post",
         "tipo": "post",
         "etiqueta": "Resaltar sin ocultar (post)",
         "href": "https://www.linkedin.com/posts/borjamoramendez_powerbi-dax-dataviz-activity-7458166054264111104-Hov2",
         "externo": true,
         "familia": "post"
        }
       ]
      }
     ],
     "familia": "pagina"
    },
    {
     "id": "p:privacidad",
     "tipo": "pagina",
     "etiqueta": "Privacidad y cookies",
     "nota": "Qué datos trata borjamora.es, qué cookies usa (solo Google Analytics, y solo si aceptas) y cómo cambiar tu decisión o ejercer tus derechos.",
     "href": "./privacidad.html",
     "archivo": "privacidad.html",
     "familia": "pagina"
    },
    {
     "id": "g:web:huerfanas",
     "tipo": "grupo",
     "etiqueta": "sin enlaces desde el sitio/",
     "nota": "ninguna página pública las enlaza",
     "hijos": [
      {
       "id": "p:pbi",
       "tipo": "manual",
       "etiqueta": "Manual de Power BI",
       "nota": "Manual visual e interactivo de Power BI: del método BI7 y el modelo en estrella a Power Query, DAX, visualización, storytelling, Power BI Service y la certificación PL-300. · 33 archivos de apuntes",
       "href": "./pbi/",
       "archivo": "pbi/",
       "familia": "manual"
      },
      {
       "id": "p:roma-aeterna",
       "tipo": "app",
       "etiqueta": "Roma Aeterna (Caesar III)",
       "nota": "Caesar III en tu iPhone, con el motor libre Augustus y tus propios archivos del juego.",
       "href": "./roma-aeterna/",
       "archivo": "roma-aeterna/",
       "familia": "app"
      },
      {
       "id": "p:visor-ferroviario",
       "tipo": "pagina",
       "etiqueta": "Atlas ferroviario de España",
       "href": "./visor-ferroviario/",
       "archivo": "visor-ferroviario/",
       "familia": "pagina"
      }
     ]
    },
    {
     "id": "g:web:ingles",
     "tipo": "grupo",
     "etiqueta": "en/",
     "nota": "versión inglesa generada, no se edita",
     "hijos": [
      {
       "id": "x:en",
       "tipo": "carpeta",
       "etiqueta": "16 páginas en inglés",
       "archivo": "en/",
       "href": "./en/",
       "familia": "pagina"
      }
     ]
    }
   ]
  },
  {
   "id": "col:vive",
   "tipo": "columna",
   "etiqueta": "Dónde vive",
   "nota": "plataformas y repositorios",
   "hijos": [
    {
     "id": "z:github",
     "tipo": "plataforma",
     "etiqueta": "GitHub",
     "hijos": [
      {
       "id": "z:gh:dax-lab",
       "tipo": "repo",
       "etiqueta": "DAX-LAB",
       "href": "https://github.com/BORJAMOME/DAX-LAB",
       "externo": true
      },
      {
       "id": "z:gh:data-analytics-portfolio",
       "tipo": "repo",
       "etiqueta": "Data-Analytics-Portfolio",
       "href": "https://github.com/BORJAMOME/Data-Analytics-Portfolio",
       "externo": true
      },
      {
       "id": "z:gh:keriew-augustus",
       "tipo": "repo",
       "etiqueta": "Keriew/augustus",
       "href": "https://github.com/Keriew/augustus",
       "externo": true
      },
      {
       "id": "z:gh:casa-origen-analytics",
       "tipo": "repo",
       "etiqueta": "casa-origen-analytics",
       "href": "https://github.com/BORJAMOME/casa-origen-analytics",
       "externo": true
      }
     ],
     "familia": "plataforma"
    },
    {
     "id": "z:streamlit",
     "tipo": "plataforma",
     "etiqueta": "Streamlit Cloud",
     "nota": "5 elementos",
     "familia": "plataforma"
    },
    {
     "id": "z:powerbi",
     "tipo": "plataforma",
     "etiqueta": "Power BI Service",
     "nota": "14 elementos",
     "familia": "plataforma"
    },
    {
     "id": "z:behance",
     "tipo": "plataforma",
     "etiqueta": "Behance",
     "nota": "6 elementos",
     "familia": "plataforma"
    },
    {
     "id": "z:linkedin",
     "tipo": "plataforma",
     "etiqueta": "LinkedIn",
     "nota": "21 elementos",
     "familia": "plataforma"
    },
    {
     "id": "z:drive",
     "tipo": "plataforma",
     "etiqueta": "Google Drive",
     "nota": "19 elementos",
     "familia": "plataforma"
    },
    {
     "id": "z:ghpages",
     "tipo": "plataforma",
     "etiqueta": "GitHub Pages",
     "nota": "1 elemento",
     "familia": "plataforma"
    }
   ]
  },
  {
   "id": "col:privada",
   "tipo": "columna",
   "etiqueta": "Área privada",
   "nota": "con contraseña real (Supabase Auth)",
   "hijos": [
    {
     "id": "t:hoy",
     "tipo": "pestana",
     "etiqueta": "Hoy",
     "nota": "agenda y seguimiento",
     "href": "#/",
     "archivo": "area-privada-hoy.js",
     "hijos": [
      {
       "id": "m:kanban",
       "tipo": "modulo",
       "etiqueta": "Centro de trabajo",
       "nota": "tablero y capturas",
       "archivo": "area-privada-kanban.js",
       "familia": "privada"
      }
     ],
     "familia": "privada"
    },
    {
     "id": "t:apps",
     "tipo": "pestana",
     "etiqueta": "Apps",
     "nota": "catálogo de aplicaciones",
     "href": "#/apps",
     "archivo": "area-privada-apps.js",
     "hijos": [
      {
       "id": "m:ahorro",
       "tipo": "modulo",
       "etiqueta": "Ahorro con perspectiva",
       "archivo": "area-privada-ahorro.js",
       "familia": "privada"
      },
      {
       "id": "m:color",
       "tipo": "modulo",
       "etiqueta": "Color Studio",
       "nota": "outfits y paletas (modo app)",
       "archivo": "area-privada-color.js",
       "familia": "privada"
      }
     ],
     "familia": "privada"
    },
    {
     "id": "t:calendario",
     "tipo": "pestana",
     "etiqueta": "Calendario",
     "nota": "Google en solo lectura + agenda propia",
     "href": "#/calendario",
     "archivo": "area-privada-calendario.js",
     "familia": "privada"
    },
    {
     "id": "t:entrevistas",
     "tipo": "pestana",
     "etiqueta": "Entrevistas",
     "nota": "procesos y análisis",
     "href": "#/entrevistas",
     "archivo": "area-privada-entrevistas.js",
     "hijos": [
      {
       "id": "m:preparacion",
       "tipo": "modulo",
       "etiqueta": "Preparación",
       "nota": "briefings automáticos",
       "archivo": "area-privada-preparacion.js",
       "familia": "privada"
      }
     ],
     "familia": "privada"
    },
    {
     "id": "t:portfolio",
     "tipo": "pestana",
     "etiqueta": "Portfolio",
     "nota": "inventario de lo publicado",
     "href": "#/portfolio",
     "archivo": "area-privada-portfolio.js",
     "hijos": [
      {
       "id": "m:claude",
       "tipo": "modulo",
       "etiqueta": "Manual de Claude",
       "archivo": "area-privada-claude.js",
       "familia": "privada"
      },
      {
       "id": "m:estudio",
       "tipo": "modulo",
       "etiqueta": "Manual de estudio",
       "archivo": "area-privada-estudio.js",
       "familia": "privada"
      }
     ],
     "familia": "privada"
    },
    {
     "id": "t:second-brain",
     "tipo": "pestana",
     "etiqueta": "Second Brain",
     "nota": "grafo 3D del conocimiento",
     "href": "#/second-brain",
     "archivo": "area-privada-second-brain.js",
     "hijos": [
      {
       "id": "m:visor",
       "tipo": "carpeta",
       "etiqueta": "Visor 3D",
       "archivo": "second-brain/",
       "familia": "pagina"
      }
     ],
     "familia": "privada"
    },
    {
     "id": "t:mapa",
     "tipo": "pestana",
     "etiqueta": "Mapa",
     "nota": "esta misma pantalla",
     "href": "#/mapa",
     "archivo": "area-privada-mapa.js",
     "familia": "privada"
    },
    {
     "id": "t:archivos",
     "tipo": "pestana",
     "etiqueta": "Archivos y notas",
     "nota": "drive de carpetas y notas",
     "href": "#/archivos",
     "archivo": "area-privada.js",
     "familia": "privada"
    },
    {
     "id": "t:fichero",
     "tipo": "pestana",
     "etiqueta": "Fichero",
     "nota": "enlaces guardados",
     "href": "#/fichero",
     "archivo": "area-privada-fichero.js",
     "familia": "privada"
    },
    {
     "id": "t:configuracion",
     "tipo": "pestana",
     "etiqueta": "Configuración",
     "nota": "listas de opciones",
     "href": "#/configuracion",
     "archivo": "area-privada-configuracion.js",
     "familia": "privada"
    }
   ]
  },
  {
   "id": "col:datos",
   "tipo": "columna",
   "etiqueta": "Datos y servicios",
   "nota": "tablas y funciones",
   "hijos": [
    {
     "id": "d:agenda",
     "tipo": "esquema",
     "etiqueta": "agenda.sql",
     "archivo": "supabase/agenda.sql",
     "hijos": [
      {
       "id": "q:agenda",
       "tipo": "tabla",
       "etiqueta": "agenda",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:ahorro",
     "tipo": "esquema",
     "etiqueta": "ahorro.sql",
     "archivo": "supabase/ahorro.sql",
     "hijos": [
      {
       "id": "q:ahorro_preferences",
       "tipo": "tabla",
       "etiqueta": "ahorro_preferences",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:area-privada",
     "tipo": "esquema",
     "etiqueta": "area-privada.sql",
     "archivo": "supabase/area-privada.sql",
     "hijos": [
      {
       "id": "q:members",
       "tipo": "tabla",
       "etiqueta": "members",
       "familia": "dato"
      },
      {
       "id": "q:items",
       "tipo": "tabla",
       "etiqueta": "items",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:avisos",
     "tipo": "esquema",
     "etiqueta": "avisos.sql",
     "archivo": "supabase/avisos.sql",
     "hijos": [
      {
       "id": "q:rt_av_cuerpos",
       "tipo": "tabla",
       "etiqueta": "rt_av_cuerpos",
       "familia": "dato"
      },
      {
       "id": "q:rt_av_capturas",
       "tipo": "tabla",
       "etiqueta": "rt_av_capturas",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:calendario",
     "tipo": "esquema",
     "etiqueta": "calendario.sql",
     "archivo": "supabase/calendario.sql",
     "hijos": [
      {
       "id": "q:calendar_events",
       "tipo": "tabla",
       "etiqueta": "calendar_events",
       "familia": "dato"
      },
      {
       "id": "q:calendar_sync",
       "tipo": "tabla",
       "etiqueta": "calendar_sync",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:claude-manual",
     "tipo": "esquema",
     "etiqueta": "claude-manual.sql",
     "archivo": "supabase/claude-manual.sql",
     "hijos": [
      {
       "id": "q:cm_docs",
       "tipo": "tabla",
       "etiqueta": "cm_docs",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:color-studio-contexto",
     "tipo": "esquema",
     "etiqueta": "color-studio-contexto.sql",
     "archivo": "supabase/color-studio-contexto.sql",
     "hijos": [
      {
       "id": "q:cs_wear",
       "tipo": "tabla",
       "etiqueta": "cs_wear",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:color-studio-inspiracion",
     "tipo": "esquema",
     "etiqueta": "color-studio-inspiracion.sql",
     "archivo": "supabase/color-studio-inspiracion.sql",
     "hijos": [
      {
       "id": "q:cs_inspirations",
       "tipo": "tabla",
       "etiqueta": "cs_inspirations",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:color-studio",
     "tipo": "esquema",
     "etiqueta": "color-studio.sql",
     "archivo": "supabase/color-studio.sql",
     "hijos": [
      {
       "id": "q:cs_garments",
       "tipo": "tabla",
       "etiqueta": "cs_garments",
       "familia": "dato"
      },
      {
       "id": "q:cs_palettes",
       "tipo": "tabla",
       "etiqueta": "cs_palettes",
       "familia": "dato"
      },
      {
       "id": "q:cs_outfits",
       "tipo": "tabla",
       "etiqueta": "cs_outfits",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:entrevistas",
     "tipo": "esquema",
     "etiqueta": "entrevistas.sql",
     "archivo": "supabase/entrevistas.sql",
     "hijos": [
      {
       "id": "q:procesos",
       "tipo": "tabla",
       "etiqueta": "procesos",
       "familia": "dato"
      },
      {
       "id": "q:entrevistas",
       "tipo": "tabla",
       "etiqueta": "entrevistas",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:fichero",
     "tipo": "esquema",
     "etiqueta": "fichero.sql",
     "archivo": "supabase/fichero.sql",
     "hijos": [
      {
       "id": "q:links",
       "tipo": "tabla",
       "etiqueta": "links",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:gastos",
     "tipo": "esquema",
     "etiqueta": "gastos.sql",
     "archivo": "supabase/gastos.sql",
     "hijos": [
      {
       "id": "q:gastos",
       "tipo": "tabla",
       "etiqueta": "gastos",
       "familia": "dato"
      },
      {
       "id": "q:gasto_lineas",
       "tipo": "tabla",
       "etiqueta": "gasto_lineas",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:interview-intel",
     "tipo": "esquema",
     "etiqueta": "interview-intel.sql",
     "archivo": "supabase/interview-intel.sql",
     "hijos": [
      {
       "id": "q:ii_interviews",
       "tipo": "tabla",
       "etiqueta": "ii_interviews",
       "familia": "dato"
      },
      {
       "id": "q:ii_runs",
       "tipo": "tabla",
       "etiqueta": "ii_runs",
       "familia": "dato"
      },
      {
       "id": "q:ii_reports",
       "tipo": "tabla",
       "etiqueta": "ii_reports",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:kanban-dependencias",
     "tipo": "esquema",
     "etiqueta": "kanban-dependencias.sql",
     "archivo": "supabase/kanban-dependencias.sql",
     "hijos": [
      {
       "id": "q:kb_dependencias",
       "tipo": "tabla",
       "etiqueta": "kb_dependencias",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:kanban",
     "tipo": "esquema",
     "etiqueta": "kanban.sql",
     "archivo": "supabase/kanban.sql",
     "hijos": [
      {
       "id": "q:kb_proyectos",
       "tipo": "tabla",
       "etiqueta": "kb_proyectos",
       "familia": "dato"
      },
      {
       "id": "q:kb_tarjetas",
       "tipo": "tabla",
       "etiqueta": "kb_tarjetas",
       "familia": "dato"
      },
      {
       "id": "q:kb_subtareas",
       "tipo": "tabla",
       "etiqueta": "kb_subtareas",
       "familia": "dato"
      },
      {
       "id": "q:kb_historial",
       "tipo": "tabla",
       "etiqueta": "kb_historial",
       "familia": "dato"
      },
      {
       "id": "q:kb_ajustes",
       "tipo": "tabla",
       "etiqueta": "kb_ajustes",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:manual-estudio-examenes",
     "tipo": "esquema",
     "etiqueta": "manual-estudio-examenes.sql",
     "archivo": "supabase/manual-estudio-examenes.sql",
     "hijos": [
      {
       "id": "q:fc_examenes",
       "tipo": "tabla",
       "etiqueta": "fc_examenes",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:manual-estudio-notas",
     "tipo": "esquema",
     "etiqueta": "manual-estudio-notas.sql",
     "archivo": "supabase/manual-estudio-notas.sql",
     "hijos": [
      {
       "id": "q:me_notas",
       "tipo": "tabla",
       "etiqueta": "me_notas",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:manual-estudio-repaso",
     "tipo": "esquema",
     "etiqueta": "manual-estudio-repaso.sql",
     "archivo": "supabase/manual-estudio-repaso.sql",
     "hijos": [
      {
       "id": "q:fc_tarjetas",
       "tipo": "tabla",
       "etiqueta": "fc_tarjetas",
       "familia": "dato"
      },
      {
       "id": "q:fc_intentos",
       "tipo": "tabla",
       "etiqueta": "fc_intentos",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:manual-estudio",
     "tipo": "esquema",
     "etiqueta": "manual-estudio.sql",
     "archivo": "supabase/manual-estudio.sql",
     "hijos": [
      {
       "id": "q:me_docs",
       "tipo": "tabla",
       "etiqueta": "me_docs",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:opciones",
     "tipo": "esquema",
     "etiqueta": "opciones.sql",
     "archivo": "supabase/opciones.sql",
     "hijos": [
      {
       "id": "q:ap_opciones",
       "tipo": "tabla",
       "etiqueta": "ap_opciones",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:portfolio",
     "tipo": "esquema",
     "etiqueta": "portfolio.sql",
     "archivo": "supabase/portfolio.sql",
     "hijos": [
      {
       "id": "q:portfolio",
       "tipo": "tabla",
       "etiqueta": "portfolio",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:procesos-correo",
     "tipo": "esquema",
     "etiqueta": "procesos-correo.sql",
     "archivo": "supabase/procesos-correo.sql",
     "hijos": [
      {
       "id": "q:procesos_correo",
       "tipo": "tabla",
       "etiqueta": "procesos_correo",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:retrasos",
     "tipo": "esquema",
     "etiqueta": "retrasos.sql",
     "archivo": "supabase/retrasos.sql",
     "hijos": [
      {
       "id": "q:rt_obs",
       "tipo": "tabla",
       "etiqueta": "rt_obs",
       "familia": "dato"
      },
      {
       "id": "q:rt_capturas",
       "tipo": "tabla",
       "etiqueta": "rt_capturas",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:sancho-acceso",
     "tipo": "esquema",
     "etiqueta": "sancho-acceso.sql",
     "archivo": "supabase/sancho-acceso.sql",
     "hijos": [
      {
       "id": "q:agents",
       "tipo": "tabla",
       "etiqueta": "agents",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:sancho-latido",
     "tipo": "esquema",
     "etiqueta": "sancho-latido.sql",
     "archivo": "supabase/sancho-latido.sql",
     "hijos": [
      {
       "id": "q:sancho_latido",
       "tipo": "tabla",
       "etiqueta": "sancho_latido",
       "familia": "dato"
      },
      {
       "id": "q:sancho_vigilancia",
       "tipo": "tabla",
       "etiqueta": "sancho_vigilancia",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:second-brain-notas",
     "tipo": "esquema",
     "etiqueta": "second-brain-notas.sql",
     "archivo": "supabase/second-brain-notas.sql",
     "hijos": [
      {
       "id": "q:sb_notas",
       "tipo": "tabla",
       "etiqueta": "sb_notas",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:second-brain",
     "tipo": "esquema",
     "etiqueta": "second-brain.sql",
     "archivo": "supabase/second-brain.sql",
     "hijos": [
      {
       "id": "q:sb_snapshots",
       "tipo": "tabla",
       "etiqueta": "sb_snapshots",
       "familia": "dato"
      },
      {
       "id": "q:sb_runs",
       "tipo": "tabla",
       "etiqueta": "sb_runs",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:studio-ideas",
     "tipo": "esquema",
     "etiqueta": "studio-ideas.sql",
     "archivo": "supabase/studio-ideas.sql",
     "hijos": [
      {
       "id": "q:ps_ideas",
       "tipo": "tabla",
       "etiqueta": "ps_ideas",
       "familia": "dato"
      },
      {
       "id": "q:ps_notes",
       "tipo": "tabla",
       "etiqueta": "ps_notes",
       "familia": "dato"
      },
      {
       "id": "q:ps_deliverables",
       "tipo": "tabla",
       "etiqueta": "ps_deliverables",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:studio",
     "tipo": "esquema",
     "etiqueta": "studio.sql",
     "archivo": "supabase/studio.sql",
     "hijos": [
      {
       "id": "q:ps_projects",
       "tipo": "tabla",
       "etiqueta": "ps_projects",
       "familia": "dato"
      },
      {
       "id": "q:ps_tasks",
       "tipo": "tabla",
       "etiqueta": "ps_tasks",
       "familia": "dato"
      },
      {
       "id": "q:ps_settings",
       "tipo": "tabla",
       "etiqueta": "ps_settings",
       "familia": "dato"
      },
      {
       "id": "q:ps_activity",
       "tipo": "tabla",
       "etiqueta": "ps_activity",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "d:teleindicador",
     "tipo": "esquema",
     "etiqueta": "teleindicador.sql",
     "archivo": "supabase/teleindicador.sql",
     "hijos": [
      {
       "id": "q:tl_dias",
       "tipo": "tabla",
       "etiqueta": "tl_dias",
       "familia": "dato"
      },
      {
       "id": "q:tl_paradas",
       "tipo": "tabla",
       "etiqueta": "tl_paradas",
       "familia": "dato"
      },
      {
       "id": "q:tl_eventos",
       "tipo": "tabla",
       "etiqueta": "tl_eventos",
       "familia": "dato"
      }
     ],
     "familia": "dato"
    },
    {
     "id": "g:datos:functions",
     "tipo": "grupo",
     "etiqueta": "functions/",
     "nota": "se ejecutan en Supabase, no en el navegador",
     "hijos": [
      {
       "id": "f:avisos-captura",
       "tipo": "funcion",
       "etiqueta": "avisos-captura",
       "archivo": "supabase/functions/avisos-captura/",
       "familia": "dato"
      },
      {
       "id": "f:calendario-sync",
       "tipo": "funcion",
       "etiqueta": "calendario-sync",
       "archivo": "supabase/functions/calendario-sync/",
       "familia": "dato"
      },
      {
       "id": "f:inspiracion-meta",
       "tipo": "funcion",
       "etiqueta": "inspiracion-meta",
       "archivo": "supabase/functions/inspiracion-meta/",
       "familia": "dato"
      },
      {
       "id": "f:interview-intel",
       "tipo": "funcion",
       "etiqueta": "interview-intel",
       "archivo": "supabase/functions/interview-intel/",
       "familia": "dato"
      },
      {
       "id": "f:kanban-ia",
       "tipo": "funcion",
       "etiqueta": "kanban-ia",
       "archivo": "supabase/functions/kanban-ia/",
       "familia": "dato"
      },
      {
       "id": "f:procesos-sync",
       "tipo": "funcion",
       "etiqueta": "procesos-sync",
       "archivo": "supabase/functions/procesos-sync/",
       "familia": "dato"
      },
      {
       "id": "f:retrasos-captura",
       "tipo": "funcion",
       "etiqueta": "retrasos-captura",
       "archivo": "supabase/functions/retrasos-captura/",
       "familia": "dato"
      },
      {
       "id": "f:teleindicador",
       "tipo": "funcion",
       "etiqueta": "teleindicador",
       "archivo": "supabase/functions/teleindicador/",
       "familia": "dato"
      }
     ]
    }
   ]
  },
  {
   "id": "col:herramientas",
   "tipo": "columna",
   "etiqueta": "Herramientas",
   "nota": "generan y comprueban",
   "hijos": [
    {
     "id": "g:tools:generadores",
     "tipo": "grupo",
     "etiqueta": "generadores/",
     "nota": "producen archivos del sitio",
     "hijos": [
      {
       "id": "h:build-cabina-analisis",
       "tipo": "herramienta",
       "etiqueta": "build-cabina-analisis.mjs",
       "archivo": "tools/build-cabina-analisis.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:build-cabina-mercado",
       "tipo": "herramienta",
       "etiqueta": "build-cabina-mercado.mjs",
       "archivo": "tools/build-cabina-mercado.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:build-cabina",
       "tipo": "herramienta",
       "etiqueta": "build-cabina.mjs",
       "archivo": "tools/build-cabina.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:build-cnmc",
       "tipo": "herramienta",
       "etiqueta": "build-cnmc.mjs",
       "archivo": "tools/build-cnmc.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:build-en",
       "tipo": "herramienta",
       "etiqueta": "build-en.mjs",
       "archivo": "tools/build-en.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:build-inicio-resumen",
       "tipo": "herramienta",
       "etiqueta": "build-inicio-resumen.mjs",
       "archivo": "tools/build-inicio-resumen.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:build-rutas",
       "tipo": "herramienta",
       "etiqueta": "build-rutas.mjs",
       "archivo": "tools/build-rutas.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:estaciones-renfe",
       "tipo": "herramienta",
       "etiqueta": "estaciones-renfe/",
       "archivo": "tools/estaciones-renfe/",
       "familia": "herramienta"
      },
      {
       "id": "h:mapa",
       "tipo": "herramienta",
       "etiqueta": "mapa/",
       "archivo": "tools/mapa/",
       "familia": "herramienta"
      },
      {
       "id": "h:version-assets",
       "tipo": "herramienta",
       "etiqueta": "version-assets.mjs",
       "archivo": "tools/version-assets.mjs",
       "familia": "herramienta"
      }
     ]
    },
    {
     "id": "g:tools:comprobaciones",
     "tipo": "grupo",
     "etiqueta": "comprobaciones/",
     "nota": "fallan si algo se rompe",
     "hijos": [
      {
       "id": "h:check-a11y",
       "tipo": "herramienta",
       "etiqueta": "check-a11y.mjs",
       "archivo": "tools/check-a11y.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:check-boveda",
       "tipo": "herramienta",
       "etiqueta": "check-boveda.mjs",
       "archivo": "tools/check-boveda.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:check-briefing",
       "tipo": "herramienta",
       "etiqueta": "check-briefing.mjs",
       "archivo": "tools/check-briefing.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:check-claude-academy",
       "tipo": "herramienta",
       "etiqueta": "check-claude-academy.mjs",
       "archivo": "tools/check-claude-academy.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:check-claude-manual",
       "tipo": "herramienta",
       "etiqueta": "check-claude-manual.mjs",
       "archivo": "tools/check-claude-manual.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:check-color",
       "tipo": "herramienta",
       "etiqueta": "check-color.mjs",
       "archivo": "tools/check-color.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:check-estaciones",
       "tipo": "herramienta",
       "etiqueta": "check-estaciones.mjs",
       "archivo": "tools/check-estaciones.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:check-incidencias",
       "tipo": "herramienta",
       "etiqueta": "check-incidencias.mjs",
       "archivo": "tools/check-incidencias.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:check-kanban",
       "tipo": "herramienta",
       "etiqueta": "check-kanban.mjs",
       "archivo": "tools/check-kanban.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:check-links",
       "tipo": "herramienta",
       "etiqueta": "check-links.mjs",
       "archivo": "tools/check-links.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:check-manual-incidencias",
       "tipo": "herramienta",
       "etiqueta": "check-manual-incidencias.mjs",
       "archivo": "tools/check-manual-incidencias.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:check-segundo-factor",
       "tipo": "herramienta",
       "etiqueta": "check-segundo-factor.mjs",
       "archivo": "tools/check-segundo-factor.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:check-taxonomia",
       "tipo": "herramienta",
       "etiqueta": "check-taxonomia.mjs",
       "archivo": "tools/check-taxonomia.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:test-boveda",
       "tipo": "herramienta",
       "etiqueta": "test-boveda.cjs",
       "archivo": "tools/test-boveda.cjs",
       "familia": "herramienta"
      },
      {
       "id": "h:test-color",
       "tipo": "herramienta",
       "etiqueta": "test-color.mjs",
       "archivo": "tools/test-color.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:test-kanban",
       "tipo": "herramienta",
       "etiqueta": "test-kanban.mjs",
       "archivo": "tools/test-kanban.mjs",
       "familia": "herramienta"
      }
     ]
    },
    {
     "id": "g:tools:motores",
     "tipo": "grupo",
     "etiqueta": "motores locales/",
     "nota": "corren en tu equipo, no en la web",
     "hijos": [
      {
       "id": "h:gmail-procesos",
       "tipo": "herramienta",
       "etiqueta": "gmail-procesos/",
       "archivo": "tools/gmail-procesos/",
       "familia": "herramienta"
      },
      {
       "id": "h:second-brain",
       "tipo": "herramienta",
       "etiqueta": "second-brain/",
       "archivo": "tools/second-brain/",
       "familia": "herramienta"
      }
     ]
    },
    {
     "id": "g:tools:otras",
     "tipo": "grupo",
     "etiqueta": "sin clasificar/",
     "nota": "añádela a un grupo en mapa.config.json",
     "hijos": [
      {
       "id": "h:analisis",
       "tipo": "herramienta",
       "etiqueta": "analisis/",
       "archivo": "tools/analisis/",
       "familia": "herramienta"
      },
      {
       "id": "h:avisos",
       "tipo": "herramienta",
       "etiqueta": "avisos/",
       "archivo": "tools/avisos/",
       "familia": "herramienta"
      },
      {
       "id": "h:claude-academy",
       "tipo": "herramienta",
       "etiqueta": "claude-academy/",
       "archivo": "tools/claude-academy/",
       "familia": "herramienta"
      },
      {
       "id": "h:cnmc-catalogo",
       "tipo": "herramienta",
       "etiqueta": "cnmc-catalogo.mjs",
       "archivo": "tools/cnmc-catalogo.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:cnmc-catalogo.test",
       "tipo": "herramienta",
       "etiqueta": "cnmc-catalogo.test.mjs",
       "archivo": "tools/cnmc-catalogo.test.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:color-studio",
       "tipo": "herramienta",
       "etiqueta": "color-studio/",
       "archivo": "tools/color-studio/",
       "familia": "herramienta"
      },
      {
       "id": "h:estaciones",
       "tipo": "herramienta",
       "etiqueta": "estaciones/",
       "archivo": "tools/estaciones/",
       "familia": "herramienta"
      },
      {
       "id": "h:incidencias-ledger",
       "tipo": "herramienta",
       "etiqueta": "incidencias-ledger.mjs",
       "archivo": "tools/incidencias-ledger.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:incidencias-metro",
       "tipo": "herramienta",
       "etiqueta": "incidencias-metro.mjs",
       "archivo": "tools/incidencias-metro.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:incidencias-metro.test",
       "tipo": "herramienta",
       "etiqueta": "incidencias-metro.test.mjs",
       "archivo": "tools/incidencias-metro.test.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:incidencias-multifuente",
       "tipo": "herramienta",
       "etiqueta": "incidencias-multifuente.mjs",
       "archivo": "tools/incidencias-multifuente.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:incidencias-multifuente.test",
       "tipo": "herramienta",
       "etiqueta": "incidencias-multifuente.test.mjs",
       "archivo": "tools/incidencias-multifuente.test.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:incidencias-rail",
       "tipo": "herramienta",
       "etiqueta": "incidencias-rail.mjs",
       "archivo": "tools/incidencias-rail.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:incidencias-rail.test",
       "tipo": "herramienta",
       "etiqueta": "incidencias-rail.test.mjs",
       "archivo": "tools/incidencias-rail.test.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:incidencias-territorio",
       "tipo": "herramienta",
       "etiqueta": "incidencias-territorio.mjs",
       "archivo": "tools/incidencias-territorio.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:incidencias-territorio.test",
       "tipo": "herramienta",
       "etiqueta": "incidencias-territorio.test.mjs",
       "archivo": "tools/incidencias-territorio.test.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:incidencias.test",
       "tipo": "herramienta",
       "etiqueta": "incidencias.test.mjs",
       "archivo": "tools/incidencias.test.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:inicio",
       "tipo": "herramienta",
       "etiqueta": "inicio/",
       "archivo": "tools/inicio/",
       "familia": "herramienta"
      },
      {
       "id": "h:inicio-analisis",
       "tipo": "herramienta",
       "etiqueta": "inicio-analisis/",
       "archivo": "tools/inicio-analisis/",
       "familia": "herramienta"
      },
      {
       "id": "h:manual-estudio",
       "tipo": "herramienta",
       "etiqueta": "manual-estudio/",
       "archivo": "tools/manual-estudio/",
       "familia": "herramienta"
      },
      {
       "id": "h:repair-demografia",
       "tipo": "herramienta",
       "etiqueta": "repair-demografia.mjs",
       "archivo": "tools/repair-demografia.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:rutas",
       "tipo": "herramienta",
       "etiqueta": "rutas/",
       "archivo": "tools/rutas/",
       "familia": "herramienta"
      },
      {
       "id": "h:segundo-factor",
       "tipo": "herramienta",
       "etiqueta": "segundo-factor.mjs",
       "archivo": "tools/segundo-factor.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:sync-inicio",
       "tipo": "herramienta",
       "etiqueta": "sync-inicio.mjs",
       "archivo": "tools/sync-inicio.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:terreno",
       "tipo": "herramienta",
       "etiqueta": "terreno/",
       "archivo": "tools/terreno/",
       "familia": "herramienta"
      },
      {
       "id": "h:update-incidencias",
       "tipo": "herramienta",
       "etiqueta": "update-incidencias.mjs",
       "archivo": "tools/update-incidencias.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:validar-datos",
       "tipo": "herramienta",
       "etiqueta": "validar-datos.mjs",
       "archivo": "tools/validar-datos.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:validar-datos.test",
       "tipo": "herramienta",
       "etiqueta": "validar-datos.test.mjs",
       "archivo": "tools/validar-datos.test.mjs",
       "familia": "herramienta"
      },
      {
       "id": "h:visor",
       "tipo": "herramienta",
       "etiqueta": "visor/",
       "archivo": "tools/visor/",
       "familia": "herramienta"
      },
      {
       "id": "h:visor-atlas-adif",
       "tipo": "herramienta",
       "etiqueta": "visor-atlas-adif.mjs",
       "archivo": "tools/visor-atlas-adif.mjs",
       "familia": "herramienta"
      }
     ]
    },
    {
     "id": "g:tools:ci",
     "tipo": "grupo",
     "etiqueta": "CI/",
     "nota": "GitHub Actions en cada PR",
     "hijos": [
      {
       "id": "w:checks",
       "tipo": "workflow",
       "etiqueta": "checks.yml",
       "archivo": ".github/workflows/checks.yml",
       "familia": "herramienta"
      },
      {
       "id": "w:incidencias-semanales",
       "tipo": "workflow",
       "etiqueta": "incidencias-semanales.yml",
       "archivo": ".github/workflows/incidencias-semanales.yml",
       "familia": "herramienta"
      },
      {
       "id": "w:retrasos-diario",
       "tipo": "workflow",
       "etiqueta": "retrasos-diario.yml",
       "archivo": ".github/workflows/retrasos-diario.yml",
       "familia": "herramienta"
      },
      {
       "id": "w:retrasos-rt",
       "tipo": "workflow",
       "etiqueta": "retrasos-rt.yml",
       "archivo": ".github/workflows/retrasos-rt.yml",
       "familia": "herramienta"
      },
      {
       "id": "w:rutas-semanal",
       "tipo": "workflow",
       "etiqueta": "rutas-semanal.yml",
       "archivo": ".github/workflows/rutas-semanal.yml",
       "familia": "herramienta"
      },
      {
       "id": "w:series-rutas",
       "tipo": "workflow",
       "etiqueta": "series-rutas.yml",
       "archivo": ".github/workflows/series-rutas.yml",
       "familia": "herramienta"
      },
      {
       "id": "w:supabase-keepalive",
       "tipo": "workflow",
       "etiqueta": "supabase-keepalive.yml",
       "archivo": ".github/workflows/supabase-keepalive.yml",
       "familia": "herramienta"
      }
     ]
    }
   ]
  }
 ],
 "relaciones": [
  {
   "de": "col:privada",
   "a": "p:descargas",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "col:privada",
   "a": "p:privacidad",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "col:privada",
   "a": "p:roma-aeterna",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "e:100-municipios-un-indice-y-una-pregunta-incomoda",
   "a": "z:behance",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:adventureworks-avanzado-window-functions",
   "a": "z:gh:data-analytics-portfolio",
   "tipo": "aloja",
   "detalle": [
    "01-SQL/02-adventureworks-avanzado"
   ]
  },
  {
   "de": "e:analisis-de-clientes-tienda-de-alimentacion",
   "a": "z:gh:data-analytics-portfolio",
   "tipo": "aloja",
   "detalle": [
    "01-SQL/03-analisis-clientes-tienda"
   ]
  },
  {
   "de": "e:analisis-de-ventas-red-de-concesionarios",
   "a": "z:gh:data-analytics-portfolio",
   "tipo": "aloja",
   "detalle": [
    "01-SQL/01-analisis-ventas-concesionarios"
   ]
  },
  {
   "de": "e:app-conjoint-vuelos",
   "a": "z:streamlit",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:app-k-means-t-sne-retail",
   "a": "z:streamlit",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:app-pbi-mockup-creator",
   "a": "z:ghpages",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:app-sarima-retail-sin-variables-externas",
   "a": "z:streamlit",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:app-sarima-vs-sarimax-retail",
   "a": "z:streamlit",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:app-segmentacion-aerolinea",
   "a": "z:streamlit",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:carpeta-control-de-acceso-a-paginas",
   "a": "z:gh:dax-lab",
   "tipo": "aloja",
   "detalle": [
    "Avanzado/Control de acceso a páginas"
   ]
  },
  {
   "de": "e:carpeta-medidas-time-intelligence",
   "a": "z:gh:dax-lab",
   "tipo": "aloja",
   "detalle": [
    "Patrones/Medidas TIME INTELLIGENCE"
   ]
  },
  {
   "de": "e:carpeta-rank",
   "a": "z:gh:dax-lab",
   "tipo": "aloja",
   "detalle": [
    "Básico/RANK"
   ]
  },
  {
   "de": "e:comunidades-autonomas-en-tres-dimensiones",
   "a": "z:behance",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:dana-en-valencia",
   "a": "z:behance",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:el-skyline-oculto-de-madrid",
   "a": "z:behance",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:geologia-en-tres-dimensiones",
   "a": "z:behance",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:grafico-analisis-visual-de-delta",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:grafico-grafico-de-columnas-agrupadas",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:grafico-grafico-de-pareto",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:grafico-perimetros-temporales-dinamicos",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:grafico-seleccion-de-periodos-dinamico",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:grafico-small-multiples-bar-charts",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:habitos-de-vida-y-rendimiento-academico",
   "a": "z:gh:data-analytics-portfolio",
   "tipo": "aloja",
   "detalle": [
    "02-Python/01-analisis-exploratorio/02-habitos-rendimiento-estudiantes"
   ]
  },
  {
   "de": "e:lab-beneficio-vs-objetivo",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-comparador-de-periodos-flexible",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-comparador-de-periodos",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-comparativa-entre-productos",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-control-de-presupuestos",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-dashboard-de-alertas-comerciales",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-dashboard-financiero-adaptativo",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-evolucion-con-narrativa",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-explorador-de-ventas-por-cliente",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-gantt-nativo-de-power-bi",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-kpi-card-adaptativo",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-reparto-del-presupuesto",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-resaltar-sin-filtrar",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-resaltar-sin-ocultar",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-slope-chart-con-small-multiples",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-small-multiples-por-producto",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-top-n-para-priorizar",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-variacion-sobre-barras",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:lab-zoom-visual-sobre-outliers",
   "a": "z:drive",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-beneficio-vs-objetivo-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-comparador-de-periodos-flexible-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-comparador-de-periodos-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-control-de-presupuestos-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-dashboard-de-alertas-comerciales-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-dashboard-financiero-adaptativo-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-el-futuro-de-los-dashboards-no-son-mas-graficos-son-mejores-interacc",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-evolucion-con-narrativa-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-gantt-nativo-de-power-bi-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-kpi-card-adaptativo-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-no-estas-filtrando-datos-estas-eligiendo-que-historia-quieres-ver",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-producto-a-producto-como-los-datos-cuentan-historias",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-reparto-del-presupuesto-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-resaltar-sin-filtrar-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-resaltar-sin-ocultar-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-si-tienes-que-reconstruir-la-historia-en-tu-cabeza-el-dashboard-fall",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-small-multiples-por-producto-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-top-n-para-priorizar-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-un-grafico-puede-ser-correcto-y-aun-asi-enganar",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-variacion-sobre-barras-post",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:post-variaciones-entre-columnas-al-alcance-de-un-vistazo",
   "a": "z:linkedin",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:redibujando-el-metro-desde-el-peaton",
   "a": "z:behance",
   "tipo": "aloja",
   "detalle": []
  },
  {
   "de": "e:rendimiento-comercial-por-departamento",
   "a": "z:gh:data-analytics-portfolio",
   "tipo": "aloja",
   "detalle": [
    "02-Python/01-analisis-exploratorio/01-analisis-ventas-empleados"
   ]
  },
  {
   "de": "e:salud-preventiva-en-una-aseguradora",
   "a": "z:gh:data-analytics-portfolio",
   "tipo": "aloja",
   "detalle": [
    "02-Python/01-analisis-exploratorio/03-riesgo-salud-pacientes"
   ]
  },
  {
   "de": "f:avisos-captura",
   "a": "d:avisos",
   "tipo": "usa",
   "detalle": [
    "rt_av_anotar()"
   ]
  },
  {
   "de": "f:calendario-sync",
   "a": "d:area-privada",
   "tipo": "usa",
   "detalle": [
    "is_member()"
   ]
  },
  {
   "de": "f:calendario-sync",
   "a": "d:calendario",
   "tipo": "usa",
   "detalle": [
    "calendar_replace()",
    "calendar_sync"
   ]
  },
  {
   "de": "f:inspiracion-meta",
   "a": "d:area-privada",
   "tipo": "usa",
   "detalle": [
    "is_member()"
   ]
  },
  {
   "de": "f:interview-intel",
   "a": "d:area-privada",
   "tipo": "usa",
   "detalle": [
    "is_member()",
    "items"
   ]
  },
  {
   "de": "f:interview-intel",
   "a": "d:calendario",
   "tipo": "usa",
   "detalle": [
    "calendar_events",
    "calendar_sync"
   ]
  },
  {
   "de": "f:interview-intel",
   "a": "d:entrevistas",
   "tipo": "usa",
   "detalle": [
    "entrevistas"
   ]
  },
  {
   "de": "f:interview-intel",
   "a": "d:interview-intel",
   "tipo": "usa",
   "detalle": [
    "ii_claim()",
    "ii_interviews",
    "ii_reports",
    "ii_runs"
   ]
  },
  {
   "de": "f:kanban-ia",
   "a": "d:area-privada",
   "tipo": "usa",
   "detalle": [
    "is_member()"
   ]
  },
  {
   "de": "f:kanban-ia",
   "a": "d:kanban",
   "tipo": "usa",
   "detalle": [
    "kb_ajustes"
   ]
  },
  {
   "de": "f:procesos-sync",
   "a": "d:procesos-correo",
   "tipo": "usa",
   "detalle": [
    "pc_aplicar()",
    "procesos_correo"
   ]
  },
  {
   "de": "f:retrasos-captura",
   "a": "d:retrasos",
   "tipo": "usa",
   "detalle": [
    "rt_anotar()"
   ]
  },
  {
   "de": "f:teleindicador",
   "a": "d:area-privada",
   "tipo": "usa",
   "detalle": [
    "is_member()"
   ]
  },
  {
   "de": "h:build-en",
   "a": "x:en",
   "tipo": "genera",
   "detalle": []
  },
  {
   "de": "h:check-briefing",
   "a": "m:preparacion",
   "tipo": "verifica",
   "detalle": []
  },
  {
   "de": "h:check-claude-academy",
   "a": "m:claude",
   "tipo": "verifica",
   "detalle": []
  },
  {
   "de": "h:check-claude-academy",
   "a": "t:portfolio",
   "tipo": "verifica",
   "detalle": []
  },
  {
   "de": "h:check-color",
   "a": "m:color",
   "tipo": "verifica",
   "detalle": []
  },
  {
   "de": "h:check-kanban",
   "a": "m:kanban",
   "tipo": "verifica",
   "detalle": []
  },
  {
   "de": "h:claude-academy",
   "a": "d:claude-manual",
   "tipo": "usa",
   "detalle": [
    "cm_docs"
   ]
  },
  {
   "de": "h:estaciones",
   "a": "p:index",
   "tipo": "lee",
   "detalle": []
  },
  {
   "de": "h:inicio-analisis",
   "a": "p:index",
   "tipo": "lee",
   "detalle": []
  },
  {
   "de": "h:inicio",
   "a": "d:manual-estudio-notas",
   "tipo": "usa",
   "detalle": [
    "me_notas"
   ]
  },
  {
   "de": "h:inicio",
   "a": "d:manual-estudio",
   "tipo": "usa",
   "detalle": [
    "me_docs"
   ]
  },
  {
   "de": "h:inicio",
   "a": "p:index",
   "tipo": "lee",
   "detalle": []
  },
  {
   "de": "h:manual-estudio",
   "a": "d:manual-estudio-repaso",
   "tipo": "usa",
   "detalle": [
    "fc_tarjetas"
   ]
  },
  {
   "de": "h:manual-estudio",
   "a": "d:manual-estudio",
   "tipo": "usa",
   "detalle": [
    "me_docs"
   ]
  },
  {
   "de": "h:mapa",
   "a": "t:mapa",
   "tipo": "alimenta",
   "detalle": []
  },
  {
   "de": "h:second-brain",
   "a": "d:second-brain",
   "tipo": "usa",
   "detalle": [
    "sb_runs",
    "sb_snapshots"
   ]
  },
  {
   "de": "h:second-brain",
   "a": "p:descargas",
   "tipo": "lee",
   "detalle": []
  },
  {
   "de": "h:second-brain",
   "a": "t:second-brain",
   "tipo": "alimenta",
   "detalle": []
  },
  {
   "de": "h:test-color",
   "a": "m:color",
   "tipo": "verifica",
   "detalle": []
  },
  {
   "de": "h:test-kanban",
   "a": "m:kanban",
   "tipo": "verifica",
   "detalle": []
  },
  {
   "de": "h:visor",
   "a": "p:index",
   "tipo": "lee",
   "detalle": []
  },
  {
   "de": "m:ahorro",
   "a": "d:ahorro",
   "tipo": "usa",
   "detalle": [
    "ahorro_preferences"
   ]
  },
  {
   "de": "m:ahorro",
   "a": "d:area-privada",
   "tipo": "usa",
   "detalle": [
    "members"
   ]
  },
  {
   "de": "m:claude",
   "a": "d:claude-manual",
   "tipo": "usa",
   "detalle": [
    "cm_docs"
   ]
  },
  {
   "de": "m:color",
   "a": "d:color-studio-contexto",
   "tipo": "usa",
   "detalle": [
    "cs_wear"
   ]
  },
  {
   "de": "m:color",
   "a": "d:color-studio-inspiracion",
   "tipo": "usa",
   "detalle": [
    "cs_inspirations"
   ]
  },
  {
   "de": "m:color",
   "a": "d:color-studio",
   "tipo": "usa",
   "detalle": [
    "cs_garments",
    "cs_outfits",
    "cs_palettes"
   ]
  },
  {
   "de": "m:color",
   "a": "d:opciones",
   "tipo": "usa",
   "detalle": [
    "ap_opciones"
   ]
  },
  {
   "de": "m:estudio",
   "a": "d:manual-estudio",
   "tipo": "usa",
   "detalle": [
    "me_docs"
   ]
  },
  {
   "de": "m:kanban",
   "a": "d:kanban-dependencias",
   "tipo": "usa",
   "detalle": [
    "kb_dependencias"
   ]
  },
  {
   "de": "m:kanban",
   "a": "d:kanban",
   "tipo": "usa",
   "detalle": [
    "kb_ajustes",
    "kb_historial",
    "kb_proyectos",
    "kb_subtareas",
    "kb_tarjetas"
   ]
  },
  {
   "de": "m:preparacion",
   "a": "d:entrevistas",
   "tipo": "usa",
   "detalle": [
    "entrevistas"
   ]
  },
  {
   "de": "m:preparacion",
   "a": "d:interview-intel",
   "tipo": "usa",
   "detalle": [
    "ii_action()",
    "ii_interviews",
    "ii_reports",
    "ii_runs"
   ]
  },
  {
   "de": "p:airbnb-pais-vasco",
   "a": "p:rfm-hosteleria",
   "tipo": "siguiente",
   "detalle": []
  },
  {
   "de": "p:airbnb-pais-vasco",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": [
    "informe publicado"
   ]
  },
  {
   "de": "p:analisis-datos",
   "a": "z:gh:data-analytics-portfolio",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:casa-origen",
   "a": "p:ibcs-ventas",
   "tipo": "siguiente",
   "detalle": []
  },
  {
   "de": "p:casa-origen",
   "a": "z:gh:casa-origen-analytics",
   "tipo": "aloja",
   "detalle": [
    "código y modelo"
   ]
  },
  {
   "de": "p:casa-origen",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": [
    "informe publicado"
   ]
  },
  {
   "de": "p:data-storytelling",
   "a": "p:power-bi",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:descargas",
   "a": "col:privada",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:ibcs-ventas",
   "a": "p:kosta-calida",
   "tipo": "siguiente",
   "detalle": []
  },
  {
   "de": "p:ibcs-ventas",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": [
    "informe publicado"
   ]
  },
  {
   "de": "p:index",
   "a": "p:analisis-datos",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:index",
   "a": "p:data-storytelling",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:index",
   "a": "p:ibcs-ventas",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:index",
   "a": "p:informe-financiero",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:index",
   "a": "p:power-bi",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:index",
   "a": "p:rfm-hosteleria",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:index",
   "a": "p:sobre-mi",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:informe-financiero",
   "a": "p:perdidas-ganancias",
   "tipo": "siguiente",
   "detalle": []
  },
  {
   "de": "p:informe-financiero",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": [
    "informe publicado"
   ]
  },
  {
   "de": "p:kosta-calida",
   "a": "p:social-media",
   "tipo": "siguiente",
   "detalle": []
  },
  {
   "de": "p:kosta-calida",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": [
    "informe publicado"
   ]
  },
  {
   "de": "p:perdidas-ganancias",
   "a": "p:airbnb-pais-vasco",
   "tipo": "siguiente",
   "detalle": []
  },
  {
   "de": "p:perdidas-ganancias",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": [
    "informe publicado"
   ]
  },
  {
   "de": "p:power-bi",
   "a": "z:gh:dax-lab",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:rfm-hosteleria",
   "a": "p:casa-origen",
   "tipo": "siguiente",
   "detalle": []
  },
  {
   "de": "p:rfm-hosteleria",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": [
    "informe publicado"
   ]
  },
  {
   "de": "p:roma-aeterna",
   "a": "col:privada",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:roma-aeterna",
   "a": "z:gh:keriew-augustus",
   "tipo": "enlaza",
   "detalle": []
  },
  {
   "de": "p:social-media",
   "a": "p:informe-financiero",
   "tipo": "siguiente",
   "detalle": []
  },
  {
   "de": "p:social-media",
   "a": "z:powerbi",
   "tipo": "aloja",
   "detalle": [
    "informe publicado"
   ]
  },
  {
   "de": "r:data-storytelling.html:e:app-pbi-mockup-creator",
   "a": "e:app-pbi-mockup-creator",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:data-storytelling.html:e:post-el-futuro-de-los-dashboards-no-son-mas-graficos-son-mejores-interacc",
   "a": "e:post-el-futuro-de-los-dashboards-no-son-mas-graficos-son-mejores-interacc",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:data-storytelling.html:e:post-no-estas-filtrando-datos-estas-eligiendo-que-historia-quieres-ver",
   "a": "e:post-no-estas-filtrando-datos-estas-eligiendo-que-historia-quieres-ver",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:data-storytelling.html:e:post-producto-a-producto-como-los-datos-cuentan-historias",
   "a": "e:post-producto-a-producto-como-los-datos-cuentan-historias",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:data-storytelling.html:e:post-si-tienes-que-reconstruir-la-historia-en-tu-cabeza-el-dashboard-fall",
   "a": "e:post-si-tienes-que-reconstruir-la-historia-en-tu-cabeza-el-dashboard-fall",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:data-storytelling.html:e:post-un-grafico-puede-ser-correcto-y-aun-asi-enganar",
   "a": "e:post-un-grafico-puede-ser-correcto-y-aun-asi-enganar",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:data-storytelling.html:e:post-variaciones-entre-columnas-al-alcance-de-un-vistazo",
   "a": "e:post-variaciones-entre-columnas-al-alcance-de-un-vistazo",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:index.html:e:app-k-means-t-sne-retail",
   "a": "e:app-k-means-t-sne-retail",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:index.html:e:app-pbi-mockup-creator",
   "a": "e:app-pbi-mockup-creator",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:index.html:e:app-sarima-vs-sarimax-retail",
   "a": "e:app-sarima-vs-sarimax-retail",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:index.html:e:app-segmentacion-aerolinea",
   "a": "e:app-segmentacion-aerolinea",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:index.html:p:ibcs-ventas",
   "a": "p:ibcs-ventas",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:index.html:p:informe-financiero",
   "a": "p:informe-financiero",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:index.html:p:kosta-calida",
   "a": "p:kosta-calida",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "r:index.html:p:rfm-hosteleria",
   "a": "p:rfm-hosteleria",
   "tipo": "igual",
   "detalle": []
  },
  {
   "de": "t:archivos",
   "a": "d:area-privada",
   "tipo": "usa",
   "detalle": [
    "item_ancestors()",
    "item_subtree_files()",
    "items"
   ]
  },
  {
   "de": "t:calendario",
   "a": "d:agenda",
   "tipo": "usa",
   "detalle": [
    "agenda"
   ]
  },
  {
   "de": "t:calendario",
   "a": "d:calendario",
   "tipo": "usa",
   "detalle": [
    "calendar_events",
    "calendar_sync"
   ]
  },
  {
   "de": "t:calendario",
   "a": "d:entrevistas",
   "tipo": "usa",
   "detalle": [
    "entrevistas"
   ]
  },
  {
   "de": "t:calendario",
   "a": "d:interview-intel",
   "tipo": "usa",
   "detalle": [
    "ii_interviews"
   ]
  },
  {
   "de": "t:calendario",
   "a": "d:opciones",
   "tipo": "usa",
   "detalle": [
    "ap_opciones"
   ]
  },
  {
   "de": "t:configuracion",
   "a": "d:agenda",
   "tipo": "usa",
   "detalle": [
    "agenda"
   ]
  },
  {
   "de": "t:configuracion",
   "a": "d:color-studio-inspiracion",
   "tipo": "usa",
   "detalle": [
    "cs_inspirations"
   ]
  },
  {
   "de": "t:configuracion",
   "a": "d:fichero",
   "tipo": "usa",
   "detalle": [
    "links"
   ]
  },
  {
   "de": "t:configuracion",
   "a": "d:opciones",
   "tipo": "usa",
   "detalle": [
    "ap_opcion_eliminar()",
    "ap_opcion_renombrar()",
    "ap_opciones"
   ]
  },
  {
   "de": "t:configuracion",
   "a": "d:portfolio",
   "tipo": "usa",
   "detalle": [
    "portfolio"
   ]
  },
  {
   "de": "t:entrevistas",
   "a": "d:calendario",
   "tipo": "usa",
   "detalle": [
    "calendar_events"
   ]
  },
  {
   "de": "t:entrevistas",
   "a": "d:entrevistas",
   "tipo": "usa",
   "detalle": [
    "entrevistas",
    "procesos"
   ]
  },
  {
   "de": "t:entrevistas",
   "a": "d:procesos-correo",
   "tipo": "usa",
   "detalle": [
    "pc_aplicar()",
    "pc_descartar()",
    "procesos_correo"
   ]
  },
  {
   "de": "t:fichero",
   "a": "d:fichero",
   "tipo": "usa",
   "detalle": [
    "links"
   ]
  },
  {
   "de": "t:fichero",
   "a": "d:opciones",
   "tipo": "usa",
   "detalle": [
    "ap_opciones"
   ]
  },
  {
   "de": "t:hoy",
   "a": "d:agenda",
   "tipo": "usa",
   "detalle": [
    "agenda"
   ]
  },
  {
   "de": "t:hoy",
   "a": "d:calendario",
   "tipo": "usa",
   "detalle": [
    "calendar_events"
   ]
  },
  {
   "de": "t:hoy",
   "a": "d:entrevistas",
   "tipo": "usa",
   "detalle": [
    "entrevistas",
    "procesos"
   ]
  },
  {
   "de": "t:hoy",
   "a": "m:kanban",
   "tipo": "compone",
   "detalle": []
  },
  {
   "de": "t:portfolio",
   "a": "d:opciones",
   "tipo": "usa",
   "detalle": [
    "ap_opciones"
   ]
  },
  {
   "de": "t:portfolio",
   "a": "d:portfolio",
   "tipo": "usa",
   "detalle": [
    "portfolio"
   ]
  },
  {
   "de": "t:second-brain",
   "a": "d:second-brain-notas",
   "tipo": "usa",
   "detalle": [
    "sb_notas"
   ]
  },
  {
   "de": "t:second-brain",
   "a": "d:second-brain",
   "tipo": "usa",
   "detalle": [
    "sb_runs",
    "sb_snapshots"
   ]
  },
  {
   "de": "w:checks",
   "a": "h:analisis",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:avisos",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:build-cabina-analisis",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:build-en",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:build-inicio-resumen",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-a11y",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-boveda",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-briefing",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-claude-academy",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-claude-manual",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-color",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-estaciones",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-incidencias",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-kanban",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-links",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-manual-incidencias",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-segundo-factor",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:check-taxonomia",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:cnmc-catalogo.test",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:estaciones-renfe",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:estaciones",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:incidencias.test",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:inicio-analisis",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:inicio",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:manual-estudio",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:mapa",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:repair-demografia",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:rutas",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:second-brain",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:test-boveda",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:test-color",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:test-kanban",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:validar-datos.test",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:version-assets",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:checks",
   "a": "h:visor",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:incidencias-semanales",
   "a": "h:incidencias.test",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:incidencias-semanales",
   "a": "h:update-incidencias",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:incidencias-semanales",
   "a": "h:validar-datos",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:incidencias-semanales",
   "a": "h:visor",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:retrasos-diario",
   "a": "h:analisis",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:retrasos-diario",
   "a": "h:build-rutas",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:retrasos-diario",
   "a": "h:rutas",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:retrasos-diario",
   "a": "h:validar-datos",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:retrasos-diario",
   "a": "h:visor",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:retrasos-rt",
   "a": "h:avisos",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:retrasos-rt",
   "a": "h:validar-datos",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:avisos",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:build-cabina-analisis",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:build-cabina-mercado",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:build-cabina",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:build-cnmc",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:build-inicio-resumen",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:build-rutas",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:check-links",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:check-taxonomia",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:cnmc-catalogo",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:estaciones-renfe",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:estaciones",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:inicio-analisis",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:rutas",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:version-assets",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:rutas-semanal",
   "a": "h:visor",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:series-rutas",
   "a": "h:inicio",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:series-rutas",
   "a": "h:validar-datos",
   "tipo": "ejecuta",
   "detalle": []
  },
  {
   "de": "w:series-rutas",
   "a": "h:version-assets",
   "tipo": "ejecuta",
   "detalle": []
  }
 ],
 "sinExplicar": [],
 "ignorados": [
  {
   "dominio": "behance.net",
   "n": 1
  },
  {
   "dominio": "calendly.com",
   "n": 1
  },
  {
   "dominio": "constexpr.org",
   "n": 1
  },
  {
   "dominio": "gog.com",
   "n": 1
  },
  {
   "dominio": "msmk.university",
   "n": 1
  },
  {
   "dominio": "namasdata.com",
   "n": 1
  },
  {
   "dominio": "neoland.es",
   "n": 2
  },
  {
   "dominio": "store.steampowered.com",
   "n": 1
  },
  {
   "dominio": "tally.so",
   "n": 2
  }
 ],
 "tipos": {
  "pagina": "Página",
  "caso": "Dashboard",
  "manual": "Manual",
  "app": "App interactiva",
  "proyecto": "Proyecto de código",
  "visual": "Visualización",
  "lab": "Archivo .pbix",
  "grafico": "Gráfico nativo",
  "post": "Post de LinkedIn",
  "plataforma": "Plataforma",
  "repo": "Repositorio",
  "carpeta": "Carpeta",
  "pestana": "Pestaña",
  "modulo": "Módulo",
  "tabla": "Tabla",
  "esquema": "Esquema SQL",
  "funcion": "Edge Function",
  "herramienta": "Herramienta",
  "workflow": "Workflow",
  "grupo": "Grupo",
  "columna": "Bloque",
  "perfil": "Perfil profesional",
  "capitulo": "Capítulo del manual"
 },
 "verbos": {
  "enlaza": {
   "verbo": "enlaza a",
   "debil": false
  },
  "muestra": {
   "verbo": "enseña",
   "debil": false
  },
  "compone": {
   "verbo": "monta",
   "debil": false
  },
  "genera": {
   "verbo": "genera",
   "debil": false
  },
  "alimenta": {
   "verbo": "alimenta a",
   "debil": false
  },
  "lee": {
   "verbo": "lee",
   "debil": false
  },
  "siguiente": {
   "verbo": "sigue con",
   "debil": true
  },
  "aloja": {
   "verbo": "vive en",
   "debil": true
  },
  "deriva": {
   "verbo": "sale del caso",
   "debil": true
  },
  "usa": {
   "verbo": "usa",
   "debil": false
  },
  "verifica": {
   "verbo": "comprueba",
   "debil": true
  },
  "ejecuta": {
   "verbo": "ejecuta",
   "debil": true
  },
  "igual": {
   "verbo": "es el mismo que",
   "debil": false
  }
 },
 "familias": {
  "pagina": {
   "nombre": "Página del sitio",
   "color": "#44546F",
   "forma": "cuadrado"
  },
  "caso": {
   "nombre": "Dashboard",
   "color": "#1D6FD8",
   "forma": "circulo"
  },
  "manual": {
   "nombre": "Manual",
   "color": "#0F8B6D",
   "forma": "rombo"
  },
  "app": {
   "nombre": "App interactiva",
   "color": "#E8590C",
   "forma": "triangulo"
  },
  "proyecto": {
   "nombre": "Proyecto de código",
   "color": "#7048E8",
   "forma": "hexagono"
  },
  "visual": {
   "nombre": "Visualización",
   "color": "#D6336C",
   "forma": "circulo"
  },
  "lab": {
   "nombre": "Archivo .pbix",
   "color": "#A06A00",
   "forma": "cuadrado"
  },
  "grafico": {
   "nombre": "Gráfico nativo",
   "color": "#0B7285",
   "forma": "triangulo"
  },
  "post": {
   "nombre": "Post de LinkedIn",
   "color": "#66801A",
   "forma": "rombo"
  },
  "plataforma": {
   "nombre": "Plataforma / repositorio",
   "color": "#343A40",
   "forma": "hexagono"
  },
  "privada": {
   "nombre": "Área privada",
   "color": "#3F51B5",
   "forma": "circulo"
  },
  "dato": {
   "nombre": "Datos y funciones",
   "color": "#2B8A3E",
   "forma": "cuadrado"
  },
  "herramienta": {
   "nombre": "Herramienta y CI",
   "color": "#6B7280",
   "forma": "rombo"
  },
  "perfil": {
   "nombre": "Perfil profesional",
   "color": "#8B5A2B",
   "forma": "circulo"
  }
 }
};
