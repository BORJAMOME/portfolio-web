/* Cartelas unidas: el punto conserva su posición; el rótulo busca espacio alrededor.
   Solo se componen candidatos visibles y el nombre seleccionado siempre tiene prioridad. */
(function(root){
  'use strict';
  const label=p=>String(p.label||p.DESCRIPCION||p.name||p.nombre||'Estación');
  const identity=f=>String(f.properties?.urbanSid||f.properties?.sid||f.properties?.CODIGO||f.geometry.coordinates.join(','));
  function create(map,{open=()=>{}}={}){
    const host=document.createElement('div');host.className='station-cartelas';host.setAttribute('role','group');host.setAttribute('aria-label','Estaciones del mapa');map.getCanvasContainer().append(host);
    let selected=null,frame=0,dirty=true,lastSignature='',layout=[];
    const pointLayers=['stations','cx-stops','urban-stations'];
    const oldLabels=['station-labels','station-badges','cx-stop-labels','urban-station-labels'];
    function request(){dirty=true;}
    function selectedFeature(feature){if(!feature?.geometry)return null;return {type:'Feature',geometry:feature.geometry,properties:{...feature.properties,label:label(feature.properties||{})}};}
    function candidates(){
      const layers=pointLayers.filter(id=>map.getLayer(id)&&map.getLayoutProperty(id,'visibility')!=='none');
      const out=layers.length?map.queryRenderedFeatures({layers}):[],seen=new Set(),items=[];
      if(selected)items.push({...selected,_selected:true});
      out.sort((a,b)=>(Number(b.properties.rank||b.properties.trains)||0)-(Number(a.properties.rank||a.properties.trains)||0));
      for(const f of out){
        const id=identity(f),coordinate=f.geometry.coordinates,key=coordinate.map(v=>Number(v).toFixed(4)).join(',');
        if(seen.has(id)||seen.has(key))continue;seen.add(id);seen.add(key);
        if(selected&&(id===identity(selected)||key===selected.geometry.coordinates.map(v=>Number(v).toFixed(4)).join(',')))continue;
        if(map.getZoom()<8.3&&Number(f.properties.rank||f.properties.trains||0)<120)continue;
        items.push(f);if(items.length>=120)break;
      }
      return items;
    }
    function render(){
      frame=0;if(!dirty)return;dirty=false;
      // Las capas de puntos siguen dando colisiones y zonas de selección; una sola cartela por estación.
      for(const id of oldLabels)if(map.getLayer(id)&&map.getLayoutProperty(id,'visibility')!=='none')map.setLayoutProperty(id,'visibility','none');
      const rect=map.getContainer().getBoundingClientRect(),width=rect.width,height=rect.height,mobile=width<760;
      const list=candidates().map(f=>({f,p:map.project(f.geometry.coordinates)})).filter(({p})=>p.x>0&&p.x<width&&p.y>0&&p.y<height);
      const signature=list.map(({f,p})=>identity(f)+':'+Math.round(p.x)+','+Math.round(p.y)+':'+!!f._selected).join('|')+':'+width+':'+height;
      if(signature===lastSignature)return;lastSignature=signature;host.replaceChildren();layout=[];
      const occupied=[];
      for(const id of ['tools','info','legend','route-bar']){
        const el=document.getElementById(id);if(!el||el.hidden)continue;const r=el.getBoundingClientRect();
        if(r.width&&r.height)occupied.push([r.left-rect.left-5,r.top-rect.top-5,r.right-rect.left+5,r.bottom-rect.top+5]);
      }
      const hits=box=>occupied.some(b=>box[0]<b[2]&&box[2]>b[0]&&box[1]<b[3]&&box[3]>b[1]);
      for(const {f,p}of list){
        if(layout.length>=(mobile?22:48)&&!f._selected)break;
        const name=label(f.properties),button=document.createElement('button');button.type='button';button.className='station-cartela';button.textContent=name;button.setAttribute('aria-label','Ver estación '+name);button.dataset.connected='true';
        if(f._selected)button.setAttribute('aria-current','true');host.append(button);
        const bw=button.offsetWidth,bh=button.offsetHeight,gap=13;
        const positions=[[p.x+gap,p.y-bh/2,'right'],[p.x-gap-bw,p.y-bh/2,'left'],[p.x-bw/2,p.y-gap-bh,'above'],[p.x-bw/2,p.y+gap,'below']];
        let chosen=positions.find(([x,y])=>x>=5&&y>=5&&x+bw<=width-5&&y+bh<=height-5&&!hits([x-3,y-3,x+bw+3,y+bh+3]));
        // Si no hay hueco se omite una cartela secundaria; nunca se corta el nombre seleccionado.
        if(!chosen&&f._selected){chosen=[Math.max(5,Math.min(width-bw-5,p.x+gap)),Math.max(5,Math.min(height-bh-5,p.y-bh/2)),'right'];}
        if(!chosen){button.remove();continue;}
        const [x,y,side]=chosen;button.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px)`;button.dataset.side=side;
        const endX=Math.max(x,Math.min(x+bw,p.x)),endY=Math.max(y,Math.min(y+bh,p.y)),dx=endX-p.x,dy=endY-p.y;
        const leader=document.createElement('span');leader.className='station-cartela-leader';leader.style.left=p.x+'px';leader.style.top=p.y+'px';leader.style.width=Math.hypot(dx,dy)+'px';leader.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
        const dot=document.createElement('span');dot.className='station-cartela-dot'+(f._selected?' is-selected':'');dot.style.left=p.x+'px';dot.style.top=p.y+'px';
        host.prepend(leader,dot);button.onclick=e=>{e.stopPropagation();selected=selectedFeature(f);lastSignature='';request();open(f);};
        occupied.push([x-5,y-5,x+bw+5,y+bh+5]);layout.push({name,x,y,w:bw,h:bh,px:p.x,py:p.y,selected:!!f._selected});
      }
    }
    function schedule(){if(dirty&&!frame)frame=requestAnimationFrame(render);}
    for(const event of ['move','resize','sourcedata','styledata'])map.on(event,request);
    map.on('render',schedule);
    const observer=new MutationObserver(()=>{lastSignature='';request();});
    for(const id of ['tools','info','legend']){const el=document.getElementById(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['hidden','class','data-cat']});}
    const api={select(feature){selected=selectedFeature(feature);lastSignature='';request();map.triggerRepaint();},
      refresh(){lastSignature='';request();map.triggerRepaint();},
      snapshot:()=>layout.map(item=>({...item})),
      draw(ctx,scale=1,items=layout){
        // La exportación usa el mismo trazado y los mismos saltos de línea que el mapa.
        ctx.save();ctx.scale(scale,scale);
        items.forEach(item=>{
          ctx.strokeStyle='#637269';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(item.px,item.py);ctx.lineTo(Math.max(item.x,Math.min(item.x+item.w,item.px)),Math.max(item.y,Math.min(item.y+item.h,item.py)));ctx.stroke();
          ctx.fillStyle='#fffef9';ctx.beginPath();ctx.roundRect(item.x,item.y,item.w,item.h,5);ctx.fill();ctx.stroke();ctx.fillStyle='#223b2c';ctx.font=(item.selected?'600 13px':'600 12px')+' system-ui';
          const pad=9,words=item.name.split(/\s+/),lines=[];let line='';
          for(const word of words){const next=line?line+' '+word:word;if(ctx.measureText(next).width>item.w-pad*2&&line){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);
          lines.forEach((text,n)=>ctx.fillText(text,item.x+pad,item.y+6+12+n*16));
          ctx.fillStyle='#fffef9';ctx.beginPath();ctx.arc(item.px,item.py,item.selected?5:3.5,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#314e3d';ctx.lineWidth=2;ctx.stroke();
        });ctx.restore();
      },destroy(){observer.disconnect();for(const event of ['move','resize','sourcedata','styledata'])map.off(event,request);map.off('render',schedule);cancelAnimationFrame(frame);host.remove();}};
    root.AtlasStationCartelas=api;schedule();return api;
  }
  root.AtlasStationLabels={create};
})(window);
