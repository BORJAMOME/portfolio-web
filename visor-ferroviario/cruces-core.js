/* Cálculos de Cruzar datos. Sin DOM; ceros, faltantes y periodos tienen significados distintos. */
(function(root){
  'use strict';
  const finite=x=>typeof x==='number'&&Number.isFinite(x);
  // Filas: nivel de oferta (sin tren, intermedia, alta). Columnas: situación del INE de menos a más desfavorable.
  // Tonos de naturaleza: arena y arcilla (sin tren), musgo (oferta intermedia), agua y bosque (oferta alta).
  // El más oscuro y cálido es siempre «situación desfavorable y sin tren».
  const colors=['#fbedd4','#dca286','#812208','#d7d899','#9a9649','#5d651c','#98cdce','#68969a','#165b5b'];
  const NEAR_KM=2,FAR_KM=10;
  const xFields={income:{worry:'low',name:'Renta neta por persona',unit:'€/persona/año',digits:0,source:'income'},
    older:{cuts:[20,30],name:'Población de 65 o más años',unit:'%',digits:1,source:'older'},
    population:{name:'Población',unit:'habitantes',digits:0,source:'population'},
    density:{name:'Densidad municipal',unit:'hab./km²',digits:1,source:'population'},
    growth:{worry:'low',name:'Variación anual de población',unit:'%',digits:1,source:'population'}};
  const yFields={calls:{name:'Paradas programadas',unit:'paradas/día',digits:0},
    rate:{name:'Paradas por 10.000 habitantes',unit:'paradas/día/10.000 hab.',digits:1},
    stations:{name:'Estaciones con servicio',unit:'estaciones',digits:0},
    distance:{reverse:true,cuts:[NEAR_KM,FAR_KM],name:'Distancia desde el centroide a una estación',unit:'km en línea recta',digits:1}};
  const days={weekday:'laborable',saturday:'sábado',sunday:'domingo'};
  const referenceKeys={weekday:'laborable',saturday:'sabado',sunday:'domingo'};
  function normalize(raw={}){
    raw=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
    const x=Object.hasOwn(xFields,raw.x)?raw.x:'income';
    return {on:raw.on===true,x,y:Object.hasOwn(yFields,raw.y)?raw.y:'calls',year:Number.isInteger(raw.year)&&raw.year>=2021&&raw.year<=2026?raw.year:x==='income'?2024:2026,
      day:Object.hasOwn(days,raw.day)?raw.day:'weekday',province:typeof raw.province==='string'&&/^(0[1-9]|[1-4]\d|5[0-2])$/.test(raw.province)?raw.province:'',
      q:typeof raw.q==='string'?raw.q.slice(0,80):'',log:raw.log===true,plot:raw.plot!==false,
      selected:Array.isArray(raw.selected)?[...new Set(raw.selected.filter(x=>typeof x==='string'&&/^\d{5}$/.test(x)))].slice(0,8132):[]};
  }
  function xValue(key,row,i,area){
    const population=row?.p?.[i];
    if(key==='income')return finite(row?.r?.[i])?row.r[i]:null;
    if(!finite(population))return null;
    if(key==='population')return population;
    if(key==='older')return population>0&&finite(row?.o?.[i])?100*row.o[i]/population:null;
    if(key==='density')return finite(area)&&area>0?population/area:null;
    const previous=row?.p?.[i-1];
    return i>0&&finite(previous)&&previous>0?100*(population-previous)/previous:null;
  }
  function yValue(key,row,rail,i,day){
    if(!rail||!rail.covered)return null;
    const k=['weekday','saturday','sunday'].indexOf(day),calls=rail.calls[k];
    if(key==='calls')return finite(calls)?calls:null;
    if(key==='stations')return finite(rail.stations[k])?rail.stations[k]:null;
    if(key==='distance')return finite(rail.nearest[k])?rail.nearest[k]:null;
    const population=row?.p?.[i];
    return finite(calls)&&finite(population)&&population>0?calls/population*10000:null;
  }
  function rows(features,ine,rail,state){
    const i=ine.meta.years.indexOf(state.year);
    return features.map(f=>{const p=f.properties,r=ine.rows[p.id],s=rail.rows[p.id];return {id:p.id,name:p.name,province:p.province,community:p.community,x:xValue(state.x,r,i,p.area),y:yValue(state.y,r,s,i,state.day),population:r?.p?.[i]??null,center:s?.center||null};});
  }
  const clean=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
  function filter(rows,state){const q=clean(state.q);return rows.filter(r=>(!state.province||r.id.slice(0,2)===state.province)&&(!q||clean(r.name+' '+r.id).includes(q)));}
  function quantile(sorted,q){if(!sorted.length)return null;const p=(sorted.length-1)*q,a=Math.floor(p);return sorted[a]+(sorted[Math.min(a+1,sorted.length-1)]-sorted[a])*(p-a);}
  function scale(values,zero=false,fixed){
    const sorted=values.filter(finite).sort((a,b)=>a-b);
    if(!sorted.length)return {kind:'empty',cuts:[]};
    if(fixed)return {kind:'fixed',cuts:fixed};
    if(sorted[0]===sorted.at(-1))return {kind:'constant',cuts:[sorted[0],sorted[0]]};
    const positive=sorted.filter(x=>x>0);
    if(zero&&sorted[0]===0&&sorted.filter(x=>x===0).length>=sorted.length/3&&positive.length)return {kind:'zero',cuts:[0,quantile(positive,.5)]};
    return {kind:'terciles',cuts:[quantile(sorted,1/3),quantile(sorted,2/3)]};
  }
  function bin(value,s){return !finite(value)||s.kind==='empty'?-1:s.kind==='constant'?1:value<=s.cuts[0]?0:value<=s.cuts[1]?1:2;}
  // Sin cortes con sentido propio se usan terciles (y cero + mediana en la oferta).
  function classify(rows,state={}){
    const valid=rows.filter(r=>finite(r.x)&&finite(r.y)),x=scale(valid.map(r=>r.x),false,xFields[state.x]?.cuts),
      y=scale(valid.map(r=>r.y),true,yFields[state.y]?.cuts);
    return {x,y,bins:new Map(rows.map(r=>{const a=bin(r.x,x),b=bin(r.y,y);return [r.id,a<0||b<0?-1:b*3+a];}))};
  }
  const worryBin=state=>xFields[state.x]?.worry==='low'?0:2;
  const noServiceBin=state=>yFields[state.y]?.reverse?2:0;
  /* Colores en el orden de las casillas (fila de oferta × 3 + columna del INE) para el indicador elegido. */
  function colorsFor(state){return colors.map((_,i)=>{const a=i%3,b=Math.floor(i/3);return colors[(yFields[state.y]?.reverse?2-b:b)*3+(xFields[state.x]?.worry==='low'?2-a:a)];});}
  const lacksService=(row,state)=>state.y==='distance'?row.y>FAR_KM:row.y===0;
  /* Población sin tren por grupo del indicador del INE. Pondera habitantes: contar municipios distorsiona. */
  function gaps(rows,classes,state){
    const empty=()=>({n:0,without:0,population:0,populationWithout:0});
    const groups=[empty(),empty(),empty()],total=empty();
    for(const r of rows){
      const bin=classes.bins.get(r.id);if(!(bin>=0)||!finite(r.population))continue;
      const lacks=lacksService(r,state);
      for(const g of [groups[bin%3],total]){g.n++;g.population+=r.population;if(lacks){g.without++;g.populationWithout+=r.population;}}
    }
    for(const g of [...groups,total])g.share=g.population>0?g.populationWithout/g.population:null;
    return {groups,total};
  }
  function focus(rows,classes,state,limit=8){const a=worryBin(state);return rows.filter(r=>classes.bins.get(r.id)>=0&&classes.bins.get(r.id)%3===a&&lacksService(r,state)&&finite(r.population)).sort((p,q)=>q.population-p.population).slice(0,limit);}
  function scopeText(state,provinceName,count){
    const n=new Intl.NumberFormat('es-ES').format(count);
    if(state.q)return 'En '+(count===1?'el municipio filtrado':'los '+n+' municipios filtrados');
    return state.province&&provinceName?'En la provincia de '+provinceName:'';
  }
  function gapText(worryLabel,otherLabel,unit,points){
    const value=new Intl.NumberFormat('es-ES',{maximumFractionDigits:1}).format(Math.abs(points));
    if(value==='0')return 'Los grupos «'+worryLabel+'» y «'+otherLabel+'» ('+unit+') quedan igualados.';
    return 'En el grupo «'+worryLabel+'» ('+unit+') el porcentaje es '+value+' puntos '+(points>0?'mayor':'menor')+' que en «'+otherLabel+'».';
  }
  const tickText=y=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:y<1?3:y<10?1:0}).format(y);
  function yearsFor(key,ine){return ine.meta.years.filter((year,i)=>Object.values(ine.rows).some(r=>finite(xValue(key,r,i,1)))) ;}
  function summary(rows){
    const valid=rows.filter(r=>finite(r.x)&&finite(r.y));if(!valid.length)return {n:0,r:null,medianX:null,medianY:null};
    const meanX=valid.reduce((s,r)=>s+r.x,0)/valid.length,meanY=valid.reduce((s,r)=>s+r.y,0)/valid.length;
    let xx=0,yy=0,xy=0;for(const r of valid){xx+=(r.x-meanX)**2;yy+=(r.y-meanY)**2;xy+=(r.x-meanX)*(r.y-meanY);}
    return {n:valid.length,r:valid.length>1&&xx&&yy?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):null,medianX:quantile(valid.map(r=>r.x).sort((a,b)=>a-b),.5),medianY:quantile(valid.map(r=>r.y).sort((a,b)=>a-b),.5)};
  }
  function cell(value){if(value===null||value===undefined)return '';if(finite(value))return String(Math.round(value*1000000)/1000000);let text=String(value);if(/^[=+@\-\t\r]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';}
  function csv(rows,state,meta,offer){
    const header=['codigo_ine','municipio','provincia','indicador_x','valor_x','unidad_x','anio_ine','indicador_y','valor_y','unidad_y','fecha_oferta','fuente_x','fuente_y','nota'];
    const source=meta[state.x==='income'?'income':'population'];
    const date=offer.reference[referenceKeys[state.day]];
    const sourceURL=row=>{const table=source.table||(source.tables?.includes(30824)?30824:source.tableByProvince?.[row.id.slice(0,2)]?.[0]);return table?'https://www.ine.es/jaxiT3/Tabla.htm?t='+table:source.url;};
    return '\ufeff'+[header,...rows.map(r=>[r.id,r.name,r.province,xFields[state.x].name,r.x,xFields[state.x].unit,state.year,yFields[state.y].name,r.y,yFields[state.y].unit,date,sourceURL(r),'Horarios integrados del visor: Renfe, OUIGO e iryo',
      'Oferta de la semana publicada; no es una serie histórica ferroviaria. Paradas sumadas por estación; un tren puede parar en varias. Sin dato se exporta vacío.'])].map(row=>row.map(cell).join(';')).join('\r\n')+'\r\n';
  }
  const api={finite,scopeText,gapText,tickText,colors,colorsFor,gaps,focus,lacksService,worryBin,noServiceBin,FAR_KM,xFields,yFields,days,normalize,xValue,yValue,rows,filter,quantile,scale,bin,classify,yearsFor,summary,csv};
  if(typeof module!=='undefined')module.exports=api;root.AtlasCrossCore=api;
})(typeof window==='undefined'?globalThis:window);
