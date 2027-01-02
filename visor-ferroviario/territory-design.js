/* Identidad del territorio. Las vistas Plano y 3D comparten estas recetas;
   los colores ferroviarios pertenecen a taxonomia.js y nunca se recolorean aquí. */
(function(root){
  'use strict';
  const styles={
    terracotta:{name:'Terracota',paper:'#fcf3ea',surface:'#fffaf4',forest:'#e8bea2',grass:'#f2d9bd',crop:'#f6e6d1',built:'#e8cdc0',
      water:'#dddeda',river:'#aebdb6',road:'#d2b39a',major:'#bc997f',boundary:'#bca994',text:'#344640',muted:'#7b7667',shadow:'#96755d',
      highlight:'#fff9f1',accent:'#d8c6b2',strength:.34},
    sand:{name:'Arena',paper:'#f8f3e8',surface:'#fffaf0',forest:'#d3c5a9',grass:'#e6dcc4',crop:'#efe6d5',built:'#e0d7c4',water:'#d4ded9',
      river:'#afc2b7',road:'#cec1a7',major:'#b3a487',boundary:'#b5aa92',text:'#3c4941',muted:'#797966',shadow:'#988775',highlight:'#fffaf0',
      accent:'#d6cbb5',strength:.43},
    ink:{name:'Azul tinta',paper:'#f0f4f6',surface:'#f9fcfd',forest:'#b7cad8',grass:'#d7e3e9',crop:'#e8edf0',built:'#d2dce4',
      water:'#c1d8e1',river:'#95b5c3',road:'#bac8d2',major:'#9faeba',boundary:'#a6b8c6',text:'#2c4658',muted:'#6d8190',shadow:'#748d9f',
      highlight:'#f9fcfd',accent:'#c4d4df',strength:.32},
    editorial:{name:'Editorial',paper:'#f6f5f1',surface:'#fffefb',forest:'#e8e9e3',grass:'#eeeee7',crop:'#f1f0e9',built:'#dedfd9',
      water:'#d6e2e3',river:'#a6bfc1',road:'#c6c3b9',major:'#b4afa5',boundary:'#bcbeb5',text:'#394742',muted:'#7a8076',shadow:'#91988c',
      highlight:'#fffefb',accent:'#d9ddd3',strength:.24},
    green:{name:'Verde',paper:'#f1f3eb',surface:'#fafcf5',forest:'#afc5a7',grass:'#d1ddc3',crop:'#e5e8d5',built:'#e0e3d9',water:'#b9d2d0',
      river:'#95b6b2',road:'#bcc5b2',major:'#a9b49f',boundary:'#aebca1',text:'#314b3d',muted:'#73836b',shadow:'#7f9276',highlight:'#fafcf5',
      accent:'#c9d6bc',strength:.36},
    relief:{name:'Relieve claro',paper:'#f5f4ee',surface:'#fffef7',forest:'#eceee7',grass:'#f0f0e9',crop:'#f4f2eb',built:'#e5e5de',
      water:'#d4deda',river:'#a8bfba',road:'#cbc9bf',major:'#b8b5aa',boundary:'#b7bcaf',text:'#35473d',muted:'#7c8474',shadow:'#7f8b78',
      highlight:'#fffef7',accent:'#cbd2c0',strength:.68}
  };
  /* De noche los seis diseños comparten esta base oscura, con un matiz del color de cada uno. Las superficies quedan todas en
     la misma franja de luminosidad para que una vía que se lee sobre una se lea sobre las demás. La luz del relieve no aclara
     por encima de ellas: el terreno se dibuja con la sombra. */
  const night={paper:'#14181d',surface:'#1b2026',forest:'#17201b',grass:'#1a2120',crop:'#191e20',built:'#1b2026',water:'#0d2029',river:'#28505f',
    road:'#252b32',major:'#303841',boundary:'#4b5560',text:'#d6d4cb',muted:'#a3a59f',shadow:'#06080a',highlight:'#1a1f25',accent:'#161a1f'};
  const TINTED=['paper','surface','forest','grass','crop','built','road','major','highlight','accent'],SURFACES=['paper','forest','grass','crop','built','water'];
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  function nightStyle(style){
    const out={...style,...night,sky:'#0b1016',fog:night.paper},tone=rgb(style.forest),mean=(tone[0]+tone[1]+tone[2])/3;
    // El matiz solo resta: nunca aclara un canal, así que tampoco baja el contraste de las vías.
    for(const key of TINTED)out[key]='#'+rgb(night[key]).map((v,i)=>Math.round(v*Math.min(1,1+1.5*(tone[i]/mean-1))).toString(16).padStart(2,'0')).join('');
    return out;
  }
  const ids=Object.keys(styles),defaultStyle='terracotta';
  const references=['simple','positron','ign-gris','versatiles-gris','versatiles-color','ign','pnoa','topographic'];
  const contextDefaults={places:true,roads:true,water:true,vegetation:true,boundaries:true};
  const validStyle=id=>Object.hasOwn(styles,id)?id:defaultStyle;
  const isStyle=id=>typeof id==='string'&&Object.hasOwn(styles,id);
  const profileKeys=[...ids,...references];
  function profile(value={}){
    const out={};
    if(!value||typeof value!=='object'||Array.isArray(value))return out;
    if(typeof value.shade==='boolean')out.shade=value.shade;
    if(Number.isFinite(value.strength)&&value.strength>=.2&&value.strength<=1)out.strength=value.strength;
    if(['day','warm','studio'].includes(value.lighting))out.lighting=value.lighting;
    if(['soft','crisp','slope','zenith'].includes(value.reliefStyle))out.reliefStyle=value.reliefStyle;
    if(['cartographic','natural','bosque','meseta','suizo','elevation'].includes(value.palette))out.palette=value.palette;
    return out;
  }
  function defaults(id){return {shade:id!=='pnoa',strength:styles[id]?.strength??.35,lighting:'day',reliefStyle:'soft',palette:'cartographic'};}
  function profiles(raw){
    const out={};if(!raw||typeof raw!=='object'||Array.isArray(raw))return out;
    for(const id of profileKeys)if(Object.hasOwn(raw,id))out[id]=profile(raw[id]);
    return out;
  }
  function context(raw={}){
    const out={...contextDefaults};
    if(raw&&typeof raw==='object'&&!Array.isArray(raw))for(const id of Object.keys(out))if(typeof raw[id]==='boolean')out[id]=raw[id];
    return out;
  }
  function territory(raw){
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
    const out={};if(isStyle(raw.style))out.style=raw.style;
    if(raw.context&&typeof raw.context==='object'&&!Array.isArray(raw.context))out.context=context(raw.context);
    return out;
  }
  function role(layer){
    const id=layer.id,source=layer['source-layer']||'';
    if(/water|waterway/.test(source))return 'water';
    if(/transportation|aeroway/.test(source))return 'roads';
    if(/boundary/.test(source)||/boundary/.test(id))return 'boundaries';
    if(/landcover|park/.test(source)||(/landuse/.test(source)&&!/residential/.test(id)))return 'vegetation';
    if(layer.type==='symbol')return 'places';
    return null;
  }
  function paint(layer,theme){
    const id=layer.id,kind=role(layer),result={};
    if(layer.type==='background')result['background-color']=theme.paper;
    if(layer.type==='fill'){
      result['fill-color']=kind==='water'?theme.water:/wood|forest|park/.test(id)?theme.forest:/grass/.test(id)?theme.grass:/farmland|crop/.test(id)?theme.crop:/building|residential|industrial/.test(id)?theme.built:theme.paper;
      if(layer.paint?.['fill-outline-color'])result['fill-outline-color']=theme.road;
      if(kind==='vegetation')result['fill-opacity']=.66;
    }
    if(layer.type==='line')result['line-color']=kind==='water'?theme.river:kind==='boundaries'?theme.boundary:/casing|case|runway/.test(id)?theme.surface:/major|motorway|trunk/.test(id)?theme.major:theme.road;
    if(layer.type==='symbol'&&layer.layout?.['text-field']){
      result['text-color']=/city|town|capital/.test(id)?theme.text:theme.muted;
      result['text-halo-color']=theme.paper;result['text-halo-width']=1.4;
    }
    return result;
  }
  const api={styles,night:nightStyle,surfaces:SURFACES,ids,defaultStyle,references,contextDefaults,validStyle,isStyle,defaults,profile,profiles,context,territory,role,paint};
  if(typeof module!=='undefined')module.exports=api;
  root.AtlasTerritoryDesign=api;
})(typeof window==='undefined'?globalThis:window);
