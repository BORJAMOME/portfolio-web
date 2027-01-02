/* Configuración central de temas y capas del atlas: nombres, colores, estados y fuentes.
   Los renderizadores 2D y 3D usan el mismo estilo MapLibre, así que todo sale de aquí. */
(function(root){
  'use strict';
  // Ámbito: toda España (península, Baleares, Canarias, Ceuta y Melilla) y las rutas internacionales.
  // peninsular() solo sirve para rótulos y encuadres; ningún dato ferroviario se filtra con él (v3, MAP 09).
  function peninsular(point){
    const [lon,lat]=point;
    return lat>=35.98 && !(lon>1.0 && lat<40.2) && lon>-9.6 && lon<3.4 && lat<43.9;
  }
  const bounds=[[-9.4,35.9],[4.4,43.85]];
  // Límites de cámara: Canarias (El Hierro, -18,2°) y Francia hasta Lyon y Marsella.
  const maxBounds=[[-19.5,26.5],[10.5,49.5]];
  const views={
    peninsula:{name:'Península y Baleares',bounds:[[-9.4,35.9],[4.4,43.85]]},
    baleares:{name:'Illes Balears',bounds:[[1.1,38.6],[4.4,40.15]]},
    canarias:{name:'Canarias',bounds:[[-18.3,27.6],[-13.3,29.5]]},
    francia:{name:'Rutas a Francia',bounds:[[-4,40],[5.6,46]]}
  };

  const themes={
    servicios:{name:'Servicios',hint:'Operador, familia y marca, régimen, eje y Cercanías de todos los núcleos'},
    infra:{name:'Infraestructura (todos los filtros)',hint:'Eje, línea, prestaciones, titularidad, ancho, electrificación y vías, con corredores AV y TEN-T encima'},
    corridors:{name:'Corredores de alta velocidad',hint:'Por dónde va la red de alta velocidad'},
    tourism:{name:'Trenes turísticos',hint:'Viajes de varios días y excursiones'},
    all:{name:'Todas las vías',hint:'Toda la red IGN por tipo de infraestructura'},
    gauge:{name:'Ancho de vía',hint:'IGN y Adif: filtra por ancho, electrificación y vías'},
    tent:{name:'Corredores TEN-T',hint:'Red transeuropea (Hermes 2024)'},
    transit:{name:'Redes urbanas',hint:'Metro y Metro Ligero de Madrid (CRTM)'}
  };
  // «Cercanías y redes urbanas» pasa a «Redes urbanas»: las Cercanías de Renfe están en «Servicios» (cercanias.json).
  // «Marcas y operadores» y «Servicios» (antiguos) ya no son temas: sus enlaces se traducen a «Servicios» (capas.js, translateLegacy).
  // Grupos del selector (FILTROS_ARQUITECTURA.md, sección 5): las cuatro vistas de infraestructura van juntas bajo
  // «Infraestructura», cada una con sus filtros. `themeOrder` sale de aquí.
  const themeGroups=[
    {ids:['servicios','tourism']},
    {name:'Infraestructura',ids:['infra','corridors','all','gauge','tent']},
    {ids:['transit']}
  ];
  const themeOrder=themeGroups.flatMap(g=>g.ids);

  const corridors=[
    {id:'sur',name:'Sur',color:'#8A5A00'},
    {id:'noreste',name:'Noreste',color:'#A3155C'},
    {id:'norte',name:'Norte',color:'#0072B2'},
    {id:'levante',name:'Eje Madrid–Levante',group:'Levante y litoral mediterráneo',color:'#4B1F6F'},
    {id:'litoral',name:'Corredor litoral mediterráneo',group:'Levante y litoral mediterráneo',color:'#4B1F6F',double:true}
  ];
  const status={
    service:{name:'En servicio',dash:null},
    construction:{name:'En construcción',dash:[4,2]},
    project:{name:'En proyecto',dash:[0.6,2.2]}
  };
  // Marcas, operadores y servicios: diccionario único en taxonomia.js (fase 6: aquí ya no hay listas propias).
  // «Todas las vías»: tres clasificaciones independientes de la red (prestaciones, titularidad y gestión,
  // ancho de vía). La propiedad de cada tramo sale de preparar_clasificacion_red.py (net, perf) o del IGN (ancho).
  const classifications={
    perf:{name:'Tipo de línea',prop:'perf',items:[
      {id:'hs',name:'Alta velocidad',color:'#C45C00'},
      {id:'conv',name:'Convencional',color:'#0072B2'},
      {id:'none',name:'Sin dato',color:'#A0A7B2'}]},
    net:{name:'Titularidad y gestión',prop:'net',items:[
      {id:'adif',name:'Adif',group:'Estatal',color:'#0072B2'},
      {id:'adifav',name:'Adif AV',group:'Estatal',color:'#C45C00'},
      {id:'port',name:'Autoridades portuarias',group:'Estatal',color:'#0B4F6C'},
      {id:'lfp',name:'LFP Perthus (concesión)',group:'Estatal',color:'#D55E00'},
      {id:'other',name:'Otros titulares',group:'Estatal',color:'#56B4E9'},
      {id:'fgc',name:'FGC · Cataluña',group:'Autonómica',color:'#00856A'},
      {id:'fgv',name:'FGV · Comunitat Valenciana',group:'Autonómica',color:'#4E9A06'},
      {id:'ets',name:'ETS · Euskadi',group:'Autonómica',color:'#1B6B3A'},
      {id:'urban',name:'Metros y metros ligeros',group:'Municipal o metropolitana',color:'#7A2E86'},
      {id:'part',name:'Derivaciones particulares',group:'Privada',color:'#8A5A00'},
      {id:'none',name:'Sin dato',group:'',color:'#A0A7B2'}]},
    gauge:{name:'Ancho de vía',prop:'filter_gauge',items:[
      {id:'1668',name:'Ibérico · 1.668 mm',color:'#0072B2'},
      {id:'1435',name:'Estándar · 1.435 mm',color:'#C45C00'},
      {id:'1000',name:'Métrico · 1.000 mm',color:'#00856A'},
      {id:'mixed',name:'Mixto (dos anchos)',color:'#AA4499'},
      {id:'unknown',name:'Sin dato',color:'#A0A7B2',values:['unknown','narrow','notApplicable','pending','other']}]}
  };
  const transport={
    ports:{name:'Puertos de interés general',color:'#0B4F6C'},
    airports:{name:'Aeropuertos de interés general',color:'#3D3A8C'}
  };
  // Libreas de la nueva imagen de Renfe (recreación generada con IA por Renfe; © Renfe). Uso personal del manual.
  const families={};  // versión pública: sin libreas © Renfe
  const tourism=[
    {id:'multi',name:'Viajes de varios días',color:'#8B2E5A',marker:'square'},
    {id:'day',name:'Excursiones temáticas',color:'#9A6414',marker:'circle'}
  ];
  const population={
    views:[{id:'area',name:'Grandes áreas urbanas',unit:'Gran área urbana'},{id:'capital',name:'Capitales de provincia',unit:'Capital de provincia'}],
    color:'#4a2c17',fill:'rgba(74,44,23,.16)',stroke:'rgba(74,44,23,.55)',selected:'#4a2c17',
    // r = k·√habitantes. Un mismo k para las dos vistas; crece con el zoom.
    k:0.0125, minRadius:2.5,
    zoomFactor:[[5,1],[7,1.7],[9,2.6],[12,3.6]],
    samples:[5000000,1000000,100000]
  };
  function zoomFactor(zoom){
    const z=population.zoomFactor;
    if(zoom<=z[0][0])return z[0][1];
    for(let i=1;i<z.length;i++)if(zoom<=z[i][0]){const [z0,f0]=z[i-1],[z1,f1]=z[i];return f0+(f1-f0)*(zoom-z0)/(z1-z0);}
    return z.at(-1)[1];
  }
  function radius(pop,zoom){return Math.max(population.minRadius,population.k*Math.sqrt(pop)*zoomFactor(zoom));}
  // Móvil: vertical (ancho ≤ 760) u horizontal (alto ≤ 520).
  const compact=()=>root.matchMedia?.('(max-width: 760px), (max-height: 520px)').matches;
  const phoneLandscape=()=>root.matchMedia?.('(max-height: 520px) and (orientation: landscape)').matches;
  const reducedMotion=()=>root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // Estilos de Tren por familia (las marcas de Alta velocidad usan brands).
  const trenStyles={
    avant:{name:'Avant',get color(){return root.AtlasTaxonomia?.marca.find(m=>m.id==='avant')?.color||'#536071';},width:3},
    regional:{name:'Regional',get color(){return root.AtlasTaxonomia?.marca.find(m=>m.id==='regional')?.color||'#536071';},width:2.2},
    intercity:{name:'Intercity',get color(){return root.AtlasTaxonomia?.marca.find(m=>m.id==='intercity')?.color||'#536071';},width:2.4},
    cercanias:{name:'Cercanías',get color(){return root.AtlasTaxonomia?.marca.find(m=>m.id==='cercanias')?.color||'#536071';},width:2.2},
    urbano:{name:'Metros y tranvías',color:'#7A2E86',width:2},
    'tur-multi':{name:'Turístico · varios días',color:'#8B2E5A',width:3},
    'tur-day':{name:'Turístico · excursión',color:'#9A6414',width:3},
    unknown:{name:'Sin familia documentada',color:'#536071',width:2}
  };
  // «Colorear por» de Vías: cada paleta nombra el atributo que codifica (prop = faceta canónica del tramo).
  const viasColor={
    prestaciones:{name:'Tipo de línea',prop:'f_p',items:[
      {id:'hs',name:'Alta velocidad',color:'#C45C00'},{id:'conv',name:'Convencional',color:'#0072B2'},{id:'unknown',name:'Sin dato',color:'#A0A7B2'}]},
    // Escala ordenada (de ámbar claro a violeta oscuro): la luminosidad baja al subir la velocidad, también sin distinguir tonos.
    velocidad:{name:'Velocidad máxima',prop:'f_vm',items:[
      {id:'v80',name:'Hasta 80 km/h',color:'#D99A1C'},{id:'v120',name:'De 81 a 120 km/h',color:'#E0702A'},{id:'v160',name:'De 121 a 160 km/h',color:'#CC4060'},
      {id:'v200',name:'De 161 a 200 km/h',color:'#9C2C8C'},{id:'v250',name:'De 201 a 250 km/h',color:'#5F2596'},{id:'v300',name:'Más de 250 km/h',color:'#21106B'},
      {id:'unknown',name:'Sin dato',color:'#A0A7B2'}]},
    entidad:{name:'Titularidad y gestión',prop:'f_e',items:[
      {id:'adif',name:'Adif',color:'#0072B2'},{id:'adifav',name:'Adif AV',color:'#C45C00'},{id:'port',name:'Autoridades portuarias',color:'#0B4F6C'},
      {id:'lfp',name:'LFP Perthus',color:'#D55E00'},{id:'other',name:'Otros titulares',color:'#56B4E9'},{id:'fgc',name:'FGC',color:'#00856A'},
      {id:'fgv',name:'FGV',color:'#4E9A06'},{id:'ets',name:'ETS',color:'#1B6B3A'},{id:'sfm',name:'SFM',color:'#2F6F8F'},
      {id:'crtm',name:'Metro de Madrid y metros ligeros',color:'#7A2E86'},{id:'metro-bilbao',name:'Metro Bilbao',color:'#B5179E'},
      {id:'tenerife',name:'Metropolitano de Tenerife',color:'#5B8C2A'},{id:'aopja',name:'Metros de Andalucía (Junta)',color:'#B8860B'},{id:'urban',name:'Otras redes metropolitanas',color:'#9B59B6'},
      {id:'part',name:'Derivaciones particulares (privada)',color:'#8A5A00'},{id:'soller',name:'Ferrocarril de Sóller (privado; identificado con OSM)',color:'#9C2F2F'},{id:'none',name:'Sin dato',color:'#A0A7B2'}]},
    ancho:{name:'Ancho de vía',prop:'f_g',items:[
      {id:'1668',name:'Ibérico · 1.668 mm',color:'#0072B2'},{id:'1435',name:'Estándar · 1.435 mm',color:'#C45C00'},{id:'1000',name:'Métrico · 1.000 mm',color:'#00856A'},
      {id:'mixed',name:'Mixto',color:'#AA4499'},{id:'narrow',name:'Estrecho sin medida confirmada',color:'#6B8E23'},{id:'other',name:'Otros anchos documentados',color:'#76542C'},
      {id:'unknown',name:'Sin dato',color:'#A0A7B2'}]},
    tipo:{name:'Tipo de red',prop:'f_t',items:[
      {id:'rail',name:'Ferrocarril',color:'#1D2638'},{id:'metro',name:'Metro',color:'#7A2E86'},{id:'lightrail',name:'Metro ligero',color:'#AA4499'},
      {id:'tram',name:'Tranvía',color:'#00856A'},{id:'unknown',name:'Sin dato',color:'#A0A7B2'}]},
    estado:{name:'Estado de la vía',prop:'f_s',items:[
      {id:'service',name:'Vía existente',color:'#1D2638'},{id:'construction',name:'En construcción',color:'#C45C00'},{id:'project',name:'En proyecto',color:'#AA4499'},
      {id:'unknown',name:'Sin dato',color:'#A0A7B2'}]}
  };
  /* Muestra de color (leyenda, paneles, fichas). El color es el del mapa y no cambia con el tema; si no llega a 3:1 con el
     fondo de uno de los dos temas, en ese tema lleva contorno (css/railway-design.css). Ningún color falla en los dos. */
  const luz=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((t,v,i)=>t+v*[.2126,.7152,.0722][i],0);
  const contraste=(a,b)=>{const x=luz(a),y=luz(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
  function contorno(color){return !/^#[\da-f]{6}$/i.test(color)?'':contraste(color,'#24231f')<3?'oscuro':contraste(color,'#f2f1ed')<3?'claro':'';}
  // Texto sobre un color: el claro o el oscuro, el que más contraste dé.
  const sobre=color=>contraste(color,'#ffffff')>=contraste(color,'#1d2638')?'#ffffff':'#1d2638';
  function muestra(node,color){
    node.style.setProperty('--c',color);const tema=contorno(color);
    if(tema)node.dataset.contorno=tema;else delete node.dataset.contorno;
    return node;
  }
  root.AtlasConfig={muestra,contorno,sobre,peninsular,bounds,maxBounds,views,trenStyles,viasColor,themes,themeGroups,themeOrder,corridors,status,classifications,transport,families,tourism,population,zoomFactor,radius,reducedMotion,compact,phoneLandscape};
})(window);
