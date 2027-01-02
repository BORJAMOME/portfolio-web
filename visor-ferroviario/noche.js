/* Mapa nocturno: con el tema oscuro, el fondo del mapa también se oscurece (territory-design.js · night).
   Los colores ferroviarios no cambian. Lo que no llega a 3:1 con el fondo lleva un contorno claro; lo demás, uno oscuro que lo
   separa de carreteras y relieve. Los trazos discontinuos no admiten contorno: su color se aclara lo justo.
   Los fondos de referencia (IGN, Positron, ortofoto…) son imágenes o estilos ajenos y se ven como son. */
(function(root){
  'use strict';
  const D=root.AtlasTerritoryDesign||(typeof require==='function'?require('./territory-design.js'):null);
  const INK='#e9e7de',CONTOUR='#b4bac0',TRAIN='#8b96a1',LINE='#1d2638';   // LINE: la tinta con la que se dibuja de día
  const luminance=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((t,v,i)=>t+v*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
  const nights=D.ids.map(id=>D.night(D.styles[id])),brightest=colors=>colors.reduce((a,b)=>luminance(b)>luminance(a)?b:a);
  const PAPER=nights[0].paper;
  // El suelo más claro y la carretera más clara de los seis diseños: quien llega a 3:1 con ellos llega con todos.
  const GROUND=brightest(nights.flatMap(n=>D.surfaces.map(k=>n[k]))),ROAD=brightest(nights.flatMap(n=>[n.road,n.major]));
  const fails=color=>contrast(color,GROUND)<3;
  function lift(color,over=ROAD,ratio=3){
    let out=color;
    for(let k=.04;contrast(out,over)<ratio&&k<=1;k+=.04)out='#'+[1,3,5].map(i=>{const v=parseInt(color.slice(i,i+2),16);return Math.round(v+(255-v)*k).toString(16).padStart(2,'0');}).join('');
    return out;
  }
  const each=(value,fn)=>Array.isArray(value)?value.map(v=>each(v,fn)):typeof value==='string'&&/^#[\da-f]{6}$/i.test(value)?fn(value):value;
  const readable=value=>each(value,c=>lift(c,GROUND,4.5));
  // Lo mismo que «fails», pero para un color que llega en los datos (servicios, líneas urbanas, productos de una ruta).
  const channel=i=>['^',['/',['at',i,['to-rgba',['to-color',['get','color'],LINE]]],255],2.2];
  const weak=(yes,no)=>['case',['<',['+',.05,['*',.2126,channel(0)],['*',.7152,channel(1)],['*',.0722,channel(2)]],3*(luminance(GROUND)+.05)],yes,no];
  const isInk=(yes,no)=>['case',['==',['get','color'],LINE],yes,no],selected=(yes,no)=>['case',['==',['get','sel'],1],yes,no];

  /* [capa, propiedad, valor de noche o función del valor de día]. Las capas que aparecen después se pintan al añadirse. */
  const LAYERS=[
    ['rail-state','line-color',INK],['rail-unknown','line-color',PAPER],
    ['cx-casing','line-color',weak(TRAIN,PAPER)],
    ['cx-sel-hs','line-color',INK],['cx-sel-conv','line-color',INK],['cx-sel-unknown','line-color',INK],
    ['sin-tren-base','line-color',PAPER],['sin-tren','line-color',INK],['sin-tren-label','text-color',INK],['sin-tren-label','text-halo-color',PAPER],
    ['cx-codes','text-color',INK],['cx-codes','text-halo-color',PAPER],['cx-border','text-color',INK],['cx-border','text-halo-color',PAPER],
    ['cx-stops','circle-color',PAPER],['cx-stops','circle-stroke-color',weak(INK,['get','color'])],
    ['stations','circle-color',PAPER],['stations','circle-stroke-color',INK],['station-selected','circle-stroke-color',INK],
    ['urban-stations','circle-color',PAPER],['urban-stations','circle-stroke-color',weak(INK,['get','color'])],
    ['route-veil','fill-color',PAPER],['route-casing','line-color',isInk(PAPER,weak(CONTOUR,PAPER))],['route-line','line-color',isInk(INK,['get','color'])],['route-walk','line-color',INK],
    ['route-stops','circle-color',['match',['get','role'],'dest',INK,PAPER]],['route-stops','circle-stroke-color',['match',['get','role'],'stop',weak(INK,['get','color']),'dest',PAPER,INK]],
    ['route-labels','text-color',INK],['route-labels','text-halo-color',PAPER],['profile-cursor','circle-color',INK],['profile-cursor','circle-stroke-color',PAPER],
    ['population-halo','circle-color','#c9a3bf'],['population-circles','circle-color','#c9a3bf'],['population-circles','circle-stroke-color',selected(INK,'#a98aa0')],
    ['population-labels','text-color',INK],['population-labels','text-halo-color',PAPER],
    ['transport-labels','text-color',readable],['transport-labels','text-halo-color',PAPER],['infrastructure-freight-labels','text-color',readable],['infrastructure-freight-labels','text-halo-color',PAPER],
    ...['station-labels','cx-stop-labels','urban-station-labels'].flatMap(id=>[[id,'text-color',INK],[id,'text-halo-color',PAPER]]),
    ['cross-outline','line-color',INK],...['municipalities','provinces','communities'].map(k=>['demo-selection-'+k,'line-color',INK])
  ];
  /* Capas de datos que aclaran el suelo entero: encima de ellas el contorno oscuro de la vía necesita más cuerpo. */
  const LIT=['demo-density','demo-provinces','demo-communities','cross-fill','terrain-altitude'];
  let map=null,on=false,paused=false,queued=false,casing=null,lit=false,last=null;
  const day=new Map(),watchers=new Set();
  const dark=()=>{const t=root.document?.documentElement.dataset.theme;return t?t==='dark':Boolean(root.matchMedia?.('(prefers-color-scheme: dark)').matches);};
  const wanted=mode=>!paused&&dark()&&(mode===undefined||mode==='simple'||D.isStyle(mode));
  const isLit=()=>LIT.some(id=>map.getLayer(id)&&map.getLayoutProperty(id,'visibility')!=='none');
  function paint(){
    if(on&&last&&isLit()!==lit)rail(...last);
    for(const [id,property,value] of LAYERS){
      const key=id+'|'+property;if(!map.getLayer(id))continue;
      if(on&&!day.has(key)){day.set(key,map.getPaintProperty(id,property));map.setPaintProperty(id,property,typeof value==='function'?value(day.get(key)):value);}
      else if(!on&&day.has(key)){map.setPaintProperty(id,property,day.get(key)??null);day.delete(key);}
    }
  }
  function apply(target,next){
    if(map!==target){map=target;map.on('styledata',()=>{if(!on||queued)return;queued=true;setTimeout(()=>{queued=false;if(on)paint();},0);});}
    if(on===next)return;
    on=next;root.document.documentElement.dataset.mapNight=on?'1':'0';paint();
  }
  /* Contorno de las vías según la paleta elegida: claro para los colores que no llegan a 3:1, oscuro para el resto. */
  function rail(palette,flow){
    if(!map?.getLayer('rail-casing'))return;
    const keys=['line-color','line-width','line-opacity'];
    if(!on){if(casing){keys.forEach((k,i)=>map.setPaintProperty('rail-casing',k,casing[i]));map.setLayerZoomRange('rail-casing',6,24);casing=null;}return;}
    casing||=keys.map(k=>map.getPaintProperty('rail-casing',k));
    last=[palette,flow];lit=isLit();const body=lit?2.4:0;
    const low=palette.items.filter(i=>fails(i.color)).map(i=>i.id);
    map.setLayerZoomRange('rail-casing',0,24);
    const pick=(yes,no)=>low.length?['case',['in',['coalesce',['get',palette.prop],'unknown'],['literal',low]],yes,no]:no;
    map.setPaintProperty('rail-casing','line-color',pick(CONTOUR,PAPER));
    // Con el grosor por tráfico, el contorno crece con la vía; si no, el de siempre. De lejos, el oscuro es fino para no comerse los rótulos.
    map.setPaintProperty('rail-casing','line-width',flow?flow.map((v,i)=>i>3&&i%2===0?['+',v,1.6+body]:v)
      :['interpolate',['linear'],['zoom'],5,pick(2.2,1.5+body),7,pick(2.8,2.2+body),9,3.6+body,12,5.6+body,16,8+body]);
    map.setPaintProperty('rail-casing','line-opacity',1);
  }
  function notify(){for(const fn of watchers)fn();}
  const api={INK,PAPER,GROUND,ROAD,CONTOUR,TRAIN,luminance,contrast,fails,lift,wanted,apply,rail,active:()=>on,
    // Un módulo que cambia de noche el valor de día de una propiedad tratada aquí: se guarda y se verá al volver al día.
    setDay:(target,id,property,value)=>{const key=id+'|'+property;if(on&&day.has(key))day.set(key,value);else target.setPaintProperty(id,property,value);},
    dashed:value=>on?each(value,c=>lift(c)):value,
    watch:fn=>{watchers.add(fn);return()=>watchers.delete(fn);},
    pause:value=>{if(paused===value)return;paused=value;if(dark())notify();}};
  if(root.document){
    let last=dark();const check=()=>{const now=dark();if(now!==last){last=now;notify();}};
    new MutationObserver(check).observe(root.document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    root.matchMedia('(prefers-color-scheme: dark)').addEventListener('change',check);
  }
  if(typeof module!=='undefined')module.exports=api;
  root.AtlasNight=api;
})(typeof window==='undefined'?globalThis:window);
