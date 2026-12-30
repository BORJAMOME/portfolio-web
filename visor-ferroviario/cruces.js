/* Cruzar datos: una selección municipal compartida entre mapa, dispersión, tabla, URL y CSV. */
(function(root){
  'use strict';
  const C=root.AtlasCrossCore,$=s=>document.querySelector(s),el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const nf=new Intl.NumberFormat('es-ES'),num=(value,digits=1)=>C.finite(value)?new Intl.NumberFormat('es-ES',{maximumFractionDigits:digits}).format(value):'Sin dato';
  const referenceKeys={weekday:'laborable',saturday:'sabado',sunday:'domingo'};
  const compact=()=>matchMedia('(max-width:760px),(max-height:520px)').matches;
  let map,onChange,resources,promise,revision=0,state=C.normalize({log:true}),allRows=[],visible=[],classes,hover=null,points=[],brush=null,page=0,frame;
  const selected=()=>new Set(state.selected),date=()=>resources?.rail.meta.reference[referenceKeys[state.day]]||'';
  const source=()=>resources?.ine.meta[state.x==='income'?'income':'population'];
  const valid=r=>C.finite(r.x)&&C.finite(r.y);
  function option(value,text){const o=el('option',null,text);o.value=value;return o;}
  function rangeLabel(scale,index,digits){
    if(scale.kind==='empty')return 'Sin dato';if(scale.kind==='constant')return index===1?num(scale.cuts[0],digits):'Sin municipios';
    if(scale.kind==='zero'&&index===0)return '0';
    return index===0?'≤ '+num(scale.cuts[0],digits):index===1?'> '+num(scale.cuts[0],digits)+' a '+num(scale.cuts[1],digits):'> '+num(scale.cuts[1],digits);
  }
  function key(){
    const box=el('div','cross-key'),matrix=el('div','cross-key-matrix');
    matrix.setAttribute('role','img');matrix.setAttribute('aria-label','Escala de dos variables: el indicador del INE aumenta a la derecha y '+(state.y==='distance'?'la distancia a una estación':'la oferta')+' aumenta hacia arriba.');
    for(let y=2;y>=0;y--)for(let x=0;x<3;x++){
      const cell=el('span','cross-key-cell'+(x===C.worryBin(state)&&y===C.noServiceBin(state)?' cross-key-focus':''));
      cell.style.background=C.colorsFor(state)[y*3+x];
      cell.title=C.xFields[state.x].name+': '+rangeLabel(classes.x,x,C.xFields[state.x].digits)+' · '+C.yFields[state.y].name+': '
        +rangeLabel(classes.y,y,C.yFields[state.y].digits)+' · '+nf.format(visible.filter(r=>classes.bins.get(r.id)===y*3+x).length)
        +' municipios';
      matrix.append(cell);
    }
    box.append(matrix,el('div','cross-key-axis','↑ '+C.yFields[state.y].name),el('div','cross-key-axis',C.xFields[state.x].name+' →'));
    box.append(el('div','cross-key-ranges','INE: '+[0,1,2].map(i=>rangeLabel(classes.x,i,C.xFields[state.x].digits)).join(' · ')+' '+C.xFields[state.x].unit));
    box.append(el('div','cross-key-ranges','Oferta: '+[0,1,2].map(i=>rangeLabel(classes.y,i,C.yFields[state.y].digits)).join(' · ')+' '+C.yFields[state.y].unit));
    box.append(el('div','cross-key-ranges','La casilla marcada es la situación más desfavorable. '+(classes.y.kind==='zero'?'Oferta: cero y dos grupos de valores positivos. ':'')+'Cortes nacionales fijos para este indicador y año. Gris: sin datos cruzables.'));
    return box;
  }
  const OPACITY=.72,MISSING='#cfcfca';
  const fillColor=()=>['match',['coalesce',['feature-state','crossBin'],-1],...C.colorsFor(state).flatMap((c,i)=>[i,c]),MISSING];
  const pct=share=>share===null?'sin dato':new Intl.NumberFormat('es-ES',{style:'percent',maximumFractionDigits:1}).format(share);
  const lackText=()=>state.y==='distance'?'con el centro a más de '+C.FAR_KM+' km de una estación con servicio':state.y==='stations'?'sin estación con servicio':'sin paradas de Renfe, OUIGO ni iryo ese día';
  function insight(){
    const box=$('#cross-insight'),list=$('#cross-focus'),data=C.gaps(visible,classes,state);box.replaceChildren();list.replaceChildren();
    if(!data.total.population)return;
    const x=C.xFields[state.x],worry=C.worryBin(state),other=2-worry;
    const scope=C.scopeText(state,state.province?$('#cross-province').selectedOptions[0]?.textContent:'',visible.length);
    box.append(el('p','cross-headline',(scope?scope+', el ':'El ')+pct(data.total.share)+' de la población vive en un municipio '+lackText()+' ('+nf.format(data.total.populationWithout)+' habitantes).'));
    box.append(el('p','cross-bars-title',x.name+' ('+x.unit+'): población '+lackText()));
    const bars=el('ul','cross-bars');
    data.groups.forEach((g,i)=>{
      const row=el('li',i===worry?'is-worry':null),track=el('span','cross-bar-track'),fill=el('span','cross-bar-fill');
      fill.style.width=(g.share||0)*100+'%';track.append(fill);track.setAttribute('aria-hidden','true');
      row.append(el('span','cross-bar-label',rangeLabel(classes.x,i,x.digits)),track,el('span','cross-bar-value',pct(g.share)));
      row.title=nf.format(g.without)+' de '+nf.format(g.n)+' municipios';bars.append(row);
    });
    box.append(bars);
    const a=data.groups[worry].share,b=data.groups[other].share;
    if(a!==null&&b!==null)box.append(el('p','cross-note',C.gapText(rangeLabel(classes.x,worry,x.digits),rangeLabel(classes.x,other,x.digits),x.unit,(a-b)*100)+' Describe una coincidencia territorial, no una causa. No cuenta FGC, Euskotren, FGV, metros ni tranvías.'));
    const top=C.focus(visible,classes,state);
    if(!top.length)return;
    list.append(el('h3',null,'Más poblados en la casilla desfavorable y '+lackText()),el('p','cross-note','Algunos pueden tener metro, tranvía o tren autonómico, que no se cuentan.'));
    const ol=el('ol');
    for(const r of top){
      const item=el('li'),button=el('button',null);button.type='button';button.dataset.code=r.id;button.setAttribute('aria-pressed',String(state.selected.includes(r.id)));
      button.append(el('span',null,r.name),el('small',null,nf.format(r.population)+' hab. · '+num(r.x,x.digits)+' '+x.unit));
      button.onclick=()=>{choose([r.id]);if(state.selected.includes(r.id))fit();$('#cross-focus button[data-code="'+r.id+'"]')?.focus({preventScroll:true});};
      item.append(button);ol.append(item);
    }
    list.append(ol);
  }
  function ensureLayers(){
    if(map.getLayer('cross-fill'))return;
    const before=map.getStyle().layers.find(l=>/^(rail(?:-|$)|theme(?:-|$)|cx-|population-)/.test(l.id))?.id;
    map.addLayer({id:'cross-fill',type:'fill',source:'demo-municipalities',layout:{visibility:'none'},paint:{'fill-color':fillColor(),'fill-opacity':['case',['boolean',['feature-state','crossShow'],false],OPACITY,0]}},before);
    map.addLayer(
      {id:'cross-outline',type:'line',source:'demo-municipalities',layout:{visibility:'none'},
        paint:{'line-color':'#263854','line-width':['case',['boolean',['feature-state','crossSelected'],false],2.7,1.8],
          'line-opacity':['case',
            ['all',['boolean',['feature-state','crossShow'],false],
              ['any',['boolean',['feature-state','crossSelected'],false],['boolean',['feature-state','crossHover'],false]]],
            1,0]}},
      before);
    map.on('click',event=>{
      if(!state.on||!resources)return;
      const feature=map.queryRenderedFeatures(event.point,{layers:['cross-fill']})[0];
      if(feature&&visible.some(r=>r.id===String(feature.properties.id)))choose([String(feature.properties.id)],event.originalEvent?.shiftKey);
    });
    map.on('mousemove',event=>{if(!state.on||!resources)return;const f=map.queryRenderedFeatures(event.point,{layers:['cross-fill']})[0];setHover(f?String(f.properties.id):null);});
    map.on('mouseout',()=>setHover(null));
  }
  function setHover(id){
    if(hover===id)return;
    if(hover&&map?.getSource('demo-municipalities'))map.setFeatureState({source:'demo-municipalities',id:hover},{crossHover:false});
    hover=id;
    if(hover&&state.on&&map?.getSource('demo-municipalities'))map.setFeatureState({source:'demo-municipalities',id:hover},{crossHover:true});
    scheduleDraw();
  }
  async function load(){
    return promise??=Promise.all([root.AtlasDemography.prepare(),
      fetch('capas/cruces-ine.json').then(r=>{if(!r.ok)throw Error('Indicadores del INE no disponibles');return r.json();}),
      fetch('capas/cruces-oferta.json').then(r=>{if(!r.ok)throw Error('Oferta municipal no disponible');return r.json();})])
      .then(([demo,ine,rail])=>{if(ine.meta?.municipalities!==demo.municipalities.features.length||!rail.rows)throw Error('Las ediciones municipales no coinciden');resources={demo,ine,rail};ensureLayers();return resources;})
      .catch(error=>{promise=null;throw error;});
  }
  function syncControls(){
    $('#cross-toggle').checked=state.on;$('#cross-options').hidden=!state.on;$('#cross-x').value=state.x;$('#cross-y').value=state.y;$('#cross-day').value=state.day;$('#cross-search').value=state.q;$('#cross-log').checked=state.log;
    if(!resources)return;
    const years=C.yearsFor(state.x,resources.ine).sort((a,b)=>b-a);if(!years.includes(state.year))state.year=years[0];
    $('#cross-year').replaceChildren(...years.map(year=>option(String(year),String(year))));$('#cross-year').value=String(state.year);
    const provinces=new Map(resources.demo.municipalities.features.map(f=>[f.properties.id.slice(0,2),f.properties.province]));
    if(!provinces.has(state.province))state.province='';
    $('#cross-province').replaceChildren(option('','Toda España'),...[...provinces].sort((a,b)=>a[1].localeCompare(b[1],'es')).map(([code,name])=>option(code,name)));$('#cross-province').value=state.province;
  }
  function showSources(){
    const content=$('#cross-source-content');content.replaceChildren();
    const s=source(),p=el('p');
    p.append(document.createTextNode(C.xFields[state.x].name+' · '+state.year+'. '));
    const a=el('a',null,state.x==='income'?'INE · Atlas de renta de los hogares':'INE · Censo anual de población');
    a.href=s.url;
    a.target='_blank';
    a.rel='noopener';
    p.append(a);
    content.append(p);
    content.append(el('p',null,
      'Unidad: '+C.xFields[state.x].unit+'. '
        +(state.x==='income'?'Renta nominal. Los valores no publicados se muestran sin dato.'
          :state.x==='older'?resources.ine.meta.older.method
          :state.x==='growth'?'Variación respecto al año anterior del mismo municipio.'
          :state.x==='density'?resources.demo.meta.densityMethod
          :'Población residente a 1 de enero del año elegido.')));
    content.append(el('p',null,resources.rail.meta.scope),el('p',null,resources.rail.meta.method),
      el('p',null,
        'La oferta corresponde a '+date()
          +' y se mantiene al cambiar el año del INE: el visor no dispone de una serie histórica ferroviaria. Los filtros de Vías y Tren no modifican esta muestra de horarios.'),
      el('p',null,
        'Cada punto es un municipio. Las barras y el titular ponderan por habitantes del año elegido. Mayores de 65 y distancia usan cortes fijos (20 y 30 %; '
          +2+' y '+C.FAR_KM
          +' km); el resto, terciles de municipios. Los cortes de color se calculan sobre los municipios con ambos indicadores disponibles en España; los filtros territoriales no cambian esos cortes.'),
      el('p',null,
        'Cartografía municipal INE 2025; códigos contrastados con el Censo 2026. Consulta del INE: '+resources.ine.meta.consulted
          +'. Fuera de la muestra de horarios se conserva sin dato.'));
  }
  function renderTable(){
    const size=25,total=Math.max(1,Math.ceil(visible.length/size));page=Math.min(Math.max(0,page),total-1);
    const body=$('#cross-table'),set=selected();body.replaceChildren();
    for(const row of visible.slice(page*size,(page+1)*size)){
      const tr=el('tr'),name=el('td',null,row.name);name.append(el('small',null,row.id+' · '+row.province));
      const check=el('input');check.type='checkbox';check.checked=set.has(row.id);check.dataset.code=row.id;check.setAttribute('aria-label','Seleccionar '+row.name);check.onchange=()=>{choose([row.id],true);$('#cross-table input[data-code="'+row.id+'"]')?.focus({preventScroll:true});};
      const td=el('td');td.append(check);tr.append(name,el('td',null,num(row.x,C.xFields[state.x].digits)),el('td',null,num(row.y,C.yFields[state.y].digits)),td);body.append(tr);
    }
    $('#cross-page').textContent=(page+1)+' / '+total;$('#cross-prev').disabled=page===0;$('#cross-next').disabled=page>=total-1;
    $('#cross-th-x').textContent=C.xFields[state.x].unit;$('#cross-th-y').textContent=C.yFields[state.y].unit;
    $('#cross-table-note').textContent=nf.format(visible.length)+' municipios filtrados. Sin selección, el CSV incluye todos los municipios filtrados; con selección, solo los elegidos. Los faltantes se exportan vacíos.';
  }
  function render(){
    syncControls();$('#cross-chart').hidden=!state.on||!state.plot;
    if(!resources){if(!state.on)$('#cross-status').textContent='';return;}
    ensureLayers();
    // Con el relleno municipal debajo, las vías necesitan un borde claro más ancho para leerse.
    if(map.getLayer('cx-casing'))map.setPaintProperty('cx-casing','line-width',['+',['get','w'],state.on?3:1.3]);
    map.setLayoutProperty('cross-fill','visibility',state.on?'visible':'none');map.setLayoutProperty('cross-outline','visibility',state.on?'visible':'none');
    if(!state.on){$('#cross-status').textContent='';onChange?.();return;}
    allRows=C.rows(resources.demo.municipalities.features,resources.ine,resources.rail,state);visible=C.filter(allRows,state);classes=C.classify(allRows,state);
    map.setPaintProperty('cross-fill','fill-color',fillColor());
    const visibleIds=new Set(visible.map(r=>r.id));state.selected=state.selected.filter(id=>visibleIds.has(id));const set=selected();
    for(const row of allRows)map.setFeatureState({source:'demo-municipalities',id:row.id},{crossBin:classes.bins.get(row.id),crossShow:visibleIds.has(row.id),crossSelected:set.has(row.id)});
    const validCount=visible.filter(valid).length,chosen=visible.filter(r=>set.has(r.id));
    $('#cross-key').replaceChildren(key());$('#cross-periods').textContent='INE: '+state.year+' · Oferta: '+date()+'. Cambiar el año del INE mantiene la oferta de esa fecha.';
    $('#cross-plot-subtitle').textContent=C.xFields[state.x].name+' · '+state.year+' × '+C.yFields[state.y].name+' · '+date();
    $('#cross-status').textContent=nf.format(validCount)+' de '+nf.format(visible.length)+' municipios con ambos datos. '+nf.format(visible.length-validCount)+' sin dato cruzable.';
    $('#cross-selection').textContent=(chosen.length?nf.format(chosen.length)+' seleccionados · ':'')+nf.format(validCount)+' municipios en el gráfico';
    $('#cross-fit').disabled=!chosen.length;$('#cross-clear').disabled=!chosen.length;$('#cross-csv').disabled=!visible.length;
    insight();showSources();renderTable();scheduleDraw();onChange?.();
  }
  function choose(ids,add=false){
    const allowed=new Set(visible.map(r=>r.id));ids=ids.filter(id=>allowed.has(id));
    if(add){const set=selected();for(const id of ids)if(set.has(id))set.delete(id);else set.add(id);state.selected=[...set];}
    else state.selected=ids.length===1&&state.selected.length===1&&state.selected[0]===ids[0]?[]:[...new Set(ids)];
    render();
  }
  async function setOn(value){
    const rev=++revision;state.on=Boolean(value);syncControls();
    if(!value){render();return;}
    $('#cross-options').inert=true;$('#cross-status').textContent='Preparando el cruce municipal…';
    try{await load();if(rev!==revision)return;root.AtlasDemography.hideFills();if(!$('#info').hidden)$('#close').click();render();}
    catch(error){if(rev!==revision)return;state.on=false;syncControls();$('#cross-chart').hidden=true;$('#cross-status').textContent='No se ha podido cargar el cruce. '+error.message+'. Vuelve a activarlo para reintentar.';onChange?.();}
    finally{if(rev===revision)$('#cross-options').inert=false;}
  }
  function scheduleDraw(){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw);}
  function draw(){
    const canvas=$('#cross-canvas'),rect=canvas.getBoundingClientRect();if(!state.on||!resources||!rect.width||!rect.height)return;
    const width=rect.width,height=rect.height,dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
    const data=visible.filter(valid),L=58,R=15,T=12,B=48,w=width-L-R,h=height-T-B;
    const style=getComputedStyle(canvas),token=(name,fallback)=>style.getPropertyValue(name).trim()||fallback,muted=token('--muted','#586278'),line=token('--line','#dce2eb'),ink=token('--ink','#263854');
    ctx.fillStyle=muted;ctx.font='11px "Plus Jakarta Sans",sans-serif';
    if(!data.length){ctx.textAlign='center';ctx.fillText('No hay municipios con ambos datos.',width/2,height/2);points=[];return;}
    // Los municipios sin oferta tienen franja propia: apilados en el eje tapaban todo lo demás.
    const band=state.y!=='distance'&&data.some(r=>r.y===0)?34:0,ph=h-(band?band+10:0);
    const log=state.log,positive=data.map(r=>r.y).filter(y=>y>0),ymax=Math.max(...positive,1),ymin=log&&positive.length?Math.min(1,10**Math.floor(Math.log10(Math.min(...positive)))):0;
    const tx=y=>log?Math.log10(Math.max(y,ymin||.1)):y,low=log?Math.log10(ymin||.1):0,high=log?Math.max(tx(ymax),low+1):ymax;
    const xs=data.map(r=>r.x),xmin=Math.min(...xs),xmax=Math.max(...xs),span=xmax-xmin||Math.max(Math.abs(xmin)*.1,1),lo=xmin>=0?Math.max(0,xmin-span*.04):xmin-span*.04,hi=xmax+span*.04;
    const px=x=>L+(x-lo)/(hi-lo)*w,py=y=>T+ph-(tx(y)-low)/(high-low)*ph;
    const jitter=id=>(Number(id)*2654435761%1000)/1000;
    ctx.strokeStyle=line;ctx.lineWidth=1;
    const ticks=log?Array.from({length:Math.floor(high-low)+1},(_,k)=>10**(low+k)):[0,1,2,3,4].map(k=>ymax*k/4);
    for(const y of ticks){ctx.beginPath();ctx.moveTo(L,py(y));ctx.lineTo(width-R,py(y));ctx.stroke();ctx.textAlign='right';ctx.fillText(C.tickText(y),L-7,py(y)+4);}
    if(band){const top=T+ph+10;ctx.fillStyle=line;ctx.globalAlpha=.35;ctx.fillRect(L,top,w,band);ctx.globalAlpha=1;ctx.fillStyle=muted;ctx.textAlign='right';ctx.fillText('Sin',L-7,top+band/2);ctx.fillText('oferta',L-7,top+band/2+12);}
    ctx.textAlign='center';for(let k=0;k<=4;k++)ctx.fillText(num(lo+(hi-lo)*k/4,C.xFields[state.x].digits),L+w*k/4,T+h+17);
    const set=selected(),palette=C.colorsFor(state);points=data.map(row=>({row,x:px(row.x),y:band&&row.y===0?T+ph+14+jitter(row.id)*(band-8):py(row.y)}));
    for(const selectedPass of [false,true])
      for(const point of points){
        const chosen=set.has(point.row.id);
        if(chosen!==selectedPass)continue;
        ctx.globalAlpha=set.size&&!chosen ? .24 : .8;
        ctx.fillStyle=palette[classes.bins.get(point.row.id)];
        ctx.beginPath();
        ctx.arc(point.x,point.y,chosen?4:2.6,0,Math.PI*2);
        ctx.fill();
        ctx.strokeStyle=chosen?ink:'#6b7480';
        ctx.lineWidth=chosen?1:.4;
        ctx.stroke();
      }
    ctx.globalAlpha=1;const point=points.find(p=>p.row.id===hover);if(point){ctx.fillStyle='#fff';ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.beginPath();ctx.arc(point.x,point.y,5,0,Math.PI*2);ctx.fill();ctx.stroke();}
    ctx.fillStyle=muted;ctx.textAlign='center';ctx.font='10px "Plus Jakarta Sans",sans-serif';ctx.fillText(C.xFields[state.x].name+' ('+C.xFields[state.x].unit+')',L+w/2,height-7);
    ctx.save();ctx.translate(11,T+ph/2);ctx.rotate(-Math.PI/2);ctx.fillText(C.yFields[state.y].unit+(log?' · log':''),0,0);ctx.restore();
    if(brush){const x=Math.min(brush.start.x,brush.end.x),y=Math.min(brush.start.y,brush.end.y),bw=Math.abs(brush.end.x-brush.start.x),bh=Math.abs(brush.end.y-brush.start.y);ctx.fillStyle='#273a5f18';ctx.strokeStyle='#273a5f';ctx.lineWidth=1;ctx.fillRect(x,y,bw,bh);ctx.strokeRect(x,y,bw,bh);}
  }
  function nearest(x,y){let best=null,distance=14**2;for(const p of points){const d=(p.x-x)**2+(p.y-y)**2;if(d<distance){best=p;distance=d;}}return best;}
  function pointer(event){const r=$('#cross-canvas').getBoundingClientRect();return {x:event.clientX-r.left,y:event.clientY-r.top};}
  function tooltip(point){
    const tip=$('#cross-tooltip');
    tip.hidden=!point;
    if(point)
      tip.textContent=point.row.name+' · '+point.row.province+'\n'+C.xFields[state.x].name+': '+num(point.row.x,C.xFields[state.x].digits)
        +' '+C.xFields[state.x].unit+'\n'+C.yFields[state.y].name+': '+num(point.row.y,C.yFields[state.y].digits)+' '
        +C.yFields[state.y].unit;
  }
  function fit(){
    const set=selected(),features=resources.demo.municipalities.features.filter(f=>set.has(f.properties.id));if(!features.length)return;
    const b=[Infinity,Infinity,-Infinity,-Infinity];
    for(const f of features){
      const scan=coords=>{
        if(typeof coords[0]==='number'){
          b[0]=Math.min(b[0],coords[0]);
          b[1]=Math.min(b[1],coords[1]);
          b[2]=Math.max(b[2],coords[0]);
          b[3]=Math.max(b[3],coords[1]);
        }
        else coords.forEach(scan);
      };
      scan(f.geometry.coordinates);
    }
    const container=map.getContainer(),width=container.clientWidth,height=container.clientHeight;
    const pad=compact()?(innerWidth>innerHeight?{top:70,bottom:24,left:24,right:Math.min(390,width*.45)}:{top:80,bottom:height*.5,left:24,right:24}):{top:105,bottom:80,left:Math.min($('#tools').hidden?24:$('#tools').offsetWidth+24,width*.32),right:Math.min(480,width*.37)};
    map.fitBounds([[b[0],b[1]],[b[2],b[3]]],{padding:pad,maxZoom:11,duration:matchMedia('(prefers-reduced-motion:reduce)').matches?0:600});
  }
  function csv(){const set=selected();return C.csv(set.size?visible.filter(r=>set.has(r.id)):visible,state,resources.ine.meta,resources.rail.meta);}
  function showChart(){if(!state.on||!resources)return;state.plot=true;$('#cross-chart').hidden=false;if(compact()&&!$('#tools').hidden)$('#tools-close').click();scheduleDraw();$('#cross-title').focus({preventScroll:true});onChange?.();}
  function init(options){
    ({map,onChange}=options);
    $('#cross-x').replaceChildren(...Object.entries(C.xFields).map(([id,f])=>option(id,f.name)));
    $('#cross-y').replaceChildren(...Object.entries(C.yFields).map(([id,f])=>option(id,f.name)));
    $('#cross-toggle').onchange=e=>setOn(e.target.checked);
    for(const [id,key]of [['cross-x','x'],['cross-y','y'],['cross-day','day'],['cross-province','province']])$('#'+id).onchange=e=>{state[key]=e.target.value;page=0;render();};
    $('#cross-year').onchange=e=>{state.year=Number(e.target.value);page=0;render();};
    let timer;$('#cross-search').oninput=e=>{const value=e.target.value;clearTimeout(timer);timer=setTimeout(()=>{state.q=value;page=0;render();},180);};
    $('#cross-log').onchange=e=>{state.log=e.target.checked;render();};$('#cross-show-chart').onclick=showChart;
    $('#cross-chart-close').onclick=()=>{state.plot=false;$('#cross-chart').hidden=true;const back=!$('#tools').hidden&&$('#tools').dataset.cat==='demografia'?$('#cross-show-chart'):compact()?$('#toggle-panel'):$('#rail [data-cat="demografia"]');back?.focus({preventScroll:true});onChange?.();};
    $('#cross-clear').onclick=()=>{state.selected=[];render();};$('#cross-fit').onclick=fit;
    $('#cross-csv').onclick=()=>{if(!resources)return;root.AtlasExport.deliver([{name:'cruce-'+state.x+'-'+state.y+'-'+state.year+'.csv',blob:new Blob([csv()],{type:'text/csv;charset=utf-8'})}]);};
    $('#cross-prev').onclick=()=>{page--;renderTable();};$('#cross-next').onclick=()=>{page++;renderTable();};
    const canvas=$('#cross-canvas');
    canvas.addEventListener('pointerdown',event=>{if(event.button!==0)return;const p=pointer(event);brush={start:p,end:p,add:event.shiftKey};canvas.setPointerCapture(event.pointerId);tooltip(null);event.preventDefault();});
    canvas.addEventListener('pointermove',event=>{const p=pointer(event);if(brush){brush.end=p;scheduleDraw();}else{const point=nearest(p.x,p.y);setHover(point?.row.id||null);tooltip(point);}});
    canvas.addEventListener('pointerup',event=>{if(!brush)return;const end=pointer(event),old=brush;brush=null;const dx=Math.abs(end.x-old.start.x),dy=Math.abs(end.y-old.start.y);
      if(dx<5&&dy<5){const p=nearest(end.x,end.y);if(p)choose([p.row.id],old.add);}else choose(points.filter(p=>p.x>=Math.min(old.start.x,end.x)&&p.x<=Math.max(old.start.x,end.x)&&p.y>=Math.min(old.start.y,end.y)&&p.y<=Math.max(old.start.y,end.y)).map(p=>p.row.id),old.add);
      if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);scheduleDraw();});
    canvas.addEventListener('pointercancel',()=>{brush=null;scheduleDraw();});canvas.addEventListener('pointerleave',()=>{if(!brush){setHover(null);tooltip(null);}});
    canvas.addEventListener('keydown',event=>{if(!points.length)return;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)){
      event.preventDefault();
      const index=points.findIndex(p=>p.row.id===hover),step=['ArrowLeft','ArrowDown'].includes(event.key)?-1:1,
        next=event.key==='Home'?0:event.key==='End'?points.length-1:Math.max(0,Math.min(points.length-1,index+step));
      setHover(points[next].row.id);
      tooltip(points[next]);
      canvas.setAttribute('aria-label',
        points[next].row.name+': '+num(points[next].row.x)+' '+C.xFields[state.x].unit+', '+num(points[next].row.y)+' '
          +C.yFields[state.y].unit+'. Enter para seleccionar.');
    }else if(event.key==='Enter'||event.key===' '){event.preventDefault();if(hover)choose([hover],event.shiftKey);}else if(event.key==='Escape'){brush=null;tooltip(null);setHover(null);scheduleDraw();}});
    new ResizeObserver(scheduleDraw).observe(canvas);syncControls();
  }
  root.AtlasCross={init,ready:()=>!state.on||Boolean(resources),state:()=>state.on?{...state,selected:[...state.selected]}:undefined,
    async restore(raw){state=C.normalize(raw);page=0;await setOn(state.on);},deactivate:()=>setOn(false),
    legend(){if(!state.on||!resources||!classes)return null;const box=el('div'),title=el('strong','cross-legend-title','Cruce municipal · '+state.year);box.append(title,key());return box;},
    legendItems(){
      if(!state.on||!resources||!classes)return [];
      return C.colorsFor(state).map((color,i)=>
        ({color,fill:true,opacity:OPACITY,
          name:'Cruce '+state.year+' · '+C.xFields[state.x].name+' '+rangeLabel(classes.x,i%3,C.xFields[state.x].digits)+' '
            +C.xFields[state.x].unit+' × '+C.yFields[state.y].name+' '+rangeLabel(classes.y,Math.floor(i/3),C.yFields[state.y].digits)+' '
            +C.yFields[state.y].unit+' · oferta '+date()})).concat({
        color:MISSING,fill:true,name:'Cruce municipal · sin datos cruzables'});
    },
    summary:()=>state.on&&resources?C.xFields[state.x].name+' '+state.year+' × '+C.yFields[state.y].name+' · oferta '+date()+' · '+nf.format(state.selected.length)+' municipios seleccionados':'',
    rows:()=>visible.map(r=>({...r})),selection:()=>[...state.selected],exportCSV:()=>resources?csv():null,
    plotPoints:()=>points.map(p=>({id:p.row.id,x:p.x,y:p.y})),select:ids=>choose(ids),showChart};
})(window);
