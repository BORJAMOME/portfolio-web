/* Geometría de representación, separada de la vía real: una banda por familia.
   Coordena sentidos de tramos, empalmes y bifurcaciones antes de desplazar las bandas.
   Las consultas y exportaciones de datos siguen usando la geometría original. */
(function(root){
  'use strict';
  const merc=c=>[c[0]/360+.5,.5-Math.asinh(Math.tan(c[1]*Math.PI/180))/(2*Math.PI)];
  const geo=p=>[(p[0]-.5)*360,Math.atan(Math.sinh((.5-p[1])*2*Math.PI))*180/Math.PI];
  const node=c=>Math.round(c[0]*1e5)+','+Math.round(c[1]*1e5);
  const casing=color=>/^#[\da-f]{6}$/i.test(color)&&[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)>.74?'#657365':'#fffef9';
  const unit=(a,b)=>{const x=b[0]-a[0],y=b[1]-a[1],n=Math.hypot(x,y)||1;return[x/n,y/n];};
  function combine(entries){
    // Solo se unen segmentos con los mismos extremos (redondeo de representación ≈1 m).
    // Las formas GTFS que no coinciden con la vía conservan su trazado de origen.
    // Cada segmento guarda qué entradas pasan por él como un estado compartido: hay un millón de segmentos y pocos estados.
    const ids=new Map(),atoms=new Map(),states=[],signatures=new Map(),paths=[];
    const point=c=>{const k=(Math.round(c[0]*1e5)+18e6)*2e7+Math.round(c[1]*1e5)+9e6;let n=ids.get(k);if(n===undefined)ids.set(k,n=ids.size);return n;};
    const enter=(state,index,{fid,keys})=>{
      const from=states[state],known=from?.next.get(index);if(known!==undefined)return known;
      const next={keys:new Set(from?.keys),fids:new Set(from?.fids),next:new Map()};for(const key of keys)next.keys.add(key);next.fids.add(fid);
      const text=[...next.keys].sort().join('|')+':'+[...next.fids].sort().join('|');if(!signatures.has(text))signatures.set(text,signatures.size+1);next.signature=signatures.get(text);
      const n=states.push(next)-1;next.next.set(index,n);from?.next.set(index,n);return n;
    };
    entries.forEach((entry,index)=>{
      const parts=entry.geometry.type==='LineString'?[entry.geometry.coordinates]:entry.geometry.type==='MultiLineString'?entry.geometry.coordinates:[];
      let first;
      for(const points of parts){const path=[];let previous=points.length?point(points[0]):0;
        for(let i=1;i<points.length;i++){
          const a=previous,b=point(points[i]);previous=b;if(a===b)continue;const id=a<b?a*67108864+b:b*67108864+a,state=atoms.get(id);
          atoms.set(id,state===undefined?(first??=enter(undefined,index,entry)):enter(state,index,entry));path.push(id,points[i-1],points[i]);
        }paths.push(path);
      }
    });
    const byEdge=new Map(),features=new Map();let count=0;
    for(const path of paths){let coordinates=[],signature=0,current=null;
      const flush=()=>{if(coordinates.length<2)return;const id='band:'+count++;byEdge.set(id,new Set(current.keys));features.set(id,{type:'Feature',geometry:{type:'LineString',coordinates},properties:{fid:[...current.fids][0],fids:[...current.fids]}});coordinates=[];};
      for(let i=0;i<path.length;i+=3){
        const state=atoms.get(path[i]);if(state===-1){flush();signature=0;continue;}atoms.set(path[i],-1);const atom=states[state];
        if(signature!==atom.signature){flush();coordinates=[path[i+1],path[i+2]];signature=atom.signature;current=atom;}else coordinates.push(path[i+2]);
      }flush();
    }
    return{byEdge,features};
  }
  // Douglas-Peucker sobre puntos proyectados. Los extremos se conservan: las bandas siguen empalmando.
  function simplify(pts,distance){
    if(pts.length<3)return pts;
    const limit=distance*distance,keep=new Uint8Array(pts.length),stack=[[0,pts.length-1]];keep[0]=keep[pts.length-1]=1;
    while(stack.length){
      const [a,b]=stack.pop(),[ax,ay]=pts[a],dx=pts[b][0]-ax,dy=pts[b][1]-ay,length=dx*dx+dy*dy;let far=limit,index=-1;
      for(let i=a+1;i<b;i++){
        const px=pts[i][0]-ax,py=pts[i][1]-ay,t=length?Math.max(0,Math.min(1,(px*dx+py*dy)/length)):0,ex=px-t*dx,ey=py-t*dy,d=ex*ex+ey*ey;
        if(d>far){far=d;index=i;}
      }
      if(index>0){keep[index]=1;stack.push([a,index],[index,b]);}
    }
    return pts.filter((_,i)=>keep[i]);
  }
  const scaleOf=zoom=>512*2**Math.max(3,Math.min(17,zoom));
  // Lo que no depende de la escala ni de la cámara: orden de las bandas, empalmes y sentido de cada tramo.
  function prepare(byEdge,order,getFeature,style){
    const edges=[],nodes=new Map(),ports=new Map();
    const styles=new Map(),appearance=key=>{if(!styles.has(key))styles.set(key,style(key));return styles.get(key);};
    for(const [fid,keys]of byEdge){
      const feature=getFeature(fid);if(!feature)continue;
      const parts=feature.geometry.type==='LineString'?[feature.geometry.coordinates]:feature.geometry.type==='MultiLineString'?feature.geometry.coordinates:[];
      for(const coordinates of parts){
        const clean=coordinates.filter((p,i)=>!i||p[0]!==coordinates[i-1][0]||p[1]!==coordinates[i-1][1]);if(clean.length<2)continue;
        const present=[...new Set([...order.filter(k=>keys.has(k)),...[...keys].filter(k=>!order.includes(k)).sort()])];
        const e={i:edges.length,fid,points:clean.map(merc),properties:feature.properties,ends:[node(clean[0]),node(clean.at(-1))],keys:present,off:{}};
        const widths=present.map(k=>appearance(k).width||2.6),total=widths.reduce((a,b)=>a+b,0)+Math.max(0,present.length-1)*1.35;let cursor=-total/2;
        present.forEach((k,i)=>{e.off[k]=cursor+widths[i]/2;cursor+=widths[i]+1.35;});edges.push(e);
        for(let end=0;end<2;end++){const id=e.i+':'+end,p={id,e,end};ports.set(id,p);if(!nodes.has(e.ends[end]))nodes.set(e.ends[end],[]);nodes.get(e.ends[end]).push(p);}
      }
    }
    // En cada nudo se empareja primero la continuación más recta. Una cadena conserva el sentido
    // aunque los registros IGN consecutivos estén digitalizados en direcciones opuestas.
    const pairs=new Map();
    for(const list of nodes.values()){
      const choices=[];
      for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++){
        const vector=p=>{const pts=p.e.points,i=p.end?pts.length-1:0,j=p.end?pts.length-2:1;return unit(pts[i],pts[j]);},u=vector(list[a]),v=vector(list[b]);
        choices.push({a:list[a],b:list[b],dot:u[0]*v[0]+u[1]*v[1]});
      }
      choices.sort((a,b)=>a.dot-b.dot||a.a.id.localeCompare(b.a.id));
      for(const c of choices)if(c.dot<.25&&!pairs.has(c.a.id)&&!pairs.has(c.b.id)){pairs.set(c.a.id,c.b);pairs.set(c.b.id,c.a);}
    }
    const visited=new Set();
    function walk(port){while(port&&!visited.has(port.e.i)){const e=port.e;visited.add(e.i);e.reverse=port.end===1;port=pairs.get(e.i+':'+(1-port.end));}}
    for(const p of [...ports.values()].filter(p=>!pairs.has(p.id)).sort((a,b)=>a.e.ends[a.end].localeCompare(b.e.ends[b.end])))walk(p);
    for(const p of ports.values())if(!visited.has(p.e.i))walk(p);
    for(const e of edges)if(e.reverse){e.points.reverse();e.ends.reverse();}
    return {edges,appearance};
  }
  /* Desplaza las bandas para una escala y una cámara. Con `tolerance` (píxeles) se descartan antes los puntos que no se
     distinguen: con toda la oferta sobran entre 7 y 9 de cada 10, y eran la mayor parte de la espera. */
  function render({edges,appearance},zoom=9,view={},tolerance=0){
    const scale=scaleOf(zoom),cosine=Math.cos(Math.max(0,Math.min(75,Number(view.pitch)||0))*Math.PI/180),angle=(Number(view.bearing)||0)*Math.PI/180,cb=Math.cos(angle),sb=Math.sin(angle);
    const compensate=n=>{
      const length=Math.hypot(...n)||1,tx=n[1]/length,ty=-n[0]/length;
      const x=tx*cb+ty*sb,y=-tx*sb+ty*cb,gain=Math.hypot(x,y*cosine)/cosine;
      return[n[0]*gain,n[1]*gain];
    };
    const targets=new Map();
    function normal(pts,i){
      const prev=unit(pts[Math.max(0,i-1)],pts[i===0?1:i]),next=unit(pts[i],pts[Math.min(pts.length-1,i+1)]);
      if(i===pts.length-1)return[-prev[1],prev[0]];
      if(i===0)return[-next[1],next[0]];
      const nx=-prev[1]-next[1],ny=prev[0]+next[0],n=Math.hypot(nx,ny);if(n<.01)return[-next[1],next[0]];
      const u=[nx/n,ny/n],gain=Math.min(2.5,1/Math.max(.4,u[0]*-next[1]+u[1]*next[0]));return[u[0]*gain,u[1]*gain];
    }
    for(const e of edges){
      const pts=e.path=tolerance?simplify(e.points,tolerance/scale):e.points,ends=e.ends;e.normals=pts.map((_,i)=>compensate(normal(pts,i)));
      for(const key of e.keys)for(const end of [0,1]){
        const i=end?pts.length-1:0,n=e.normals[i],off=e.off[key]/scale,id=ends[end]+'|'+key;
        const p=[pts[i][0]+n[0]*off,pts[i][1]+n[1]*off];if(!targets.has(id))targets.set(id,[]);targets.get(id).push(p);
      }
    }
    for(const [id,points]of targets)targets.set(id,[points.reduce((sum,p)=>sum+p[0],0)/points.length,points.reduce((sum,p)=>sum+p[1],0)/points.length]);
    const features=[];
    for(const e of edges)for(const key of e.keys){
      const st=appearance(key),off=e.off[key]/scale,pts=e.path,lengths=[0];
      for(let i=1;i<pts.length;i++)lengths.push(lengths[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
      const total=lengths.at(-1),start=targets.get(e.ends[0]+'|'+key),end=targets.get(e.ends[1]+'|'+key),transition=Math.min(total/2,18/scale);
      // Añadir puntos de transición incluso a segmentos IGN de solo dos vértices.
      const expanded=[];
      for(let i=0;i<pts.length;i++){
        expanded.push({p:pts[i],n:e.normals[i],d:lengths[i]});
        if(i===pts.length-1)continue;
        for(const d of [transition,total-transition].filter(d=>d>lengths[i]&&d<lengths[i+1]).sort((a,b)=>a-b)){
          const t=(d-lengths[i])/(lengths[i+1]-lengths[i]);expanded.push({p:[pts[i][0]+(pts[i+1][0]-pts[i][0])*t,pts[i][1]+(pts[i+1][1]-pts[i][1])*t],n:[e.normals[i][0]+(e.normals[i+1][0]-e.normals[i][0])*t,e.normals[i][1]+(e.normals[i+1][1]-e.normals[i][1])*t],d});
        }
      }
      const first=[pts[0][0]+e.normals[0][0]*off,pts[0][1]+e.normals[0][1]*off],last=[pts.at(-1)[0]+e.normals.at(-1)[0]*off,pts.at(-1)[1]+e.normals.at(-1)[1]*off];
      const coordinates=expanded.map(({p,n,d})=>{
        const a=transition?Math.max(0,1-d/transition):0,b=transition?Math.max(0,1-(total-d)/transition):0;
        return geo([p[0]+n[0]*off+(start[0]-first[0])*a+(end[0]-last[0])*b,p[1]+n[1]*off+(start[1]-first[1])*a+(end[1]-last[1])*b]);
      });
      features.push({type:'Feature',geometry:{type:'LineString',coordinates},properties:{...e.properties,fid:e.properties?.fid??e.fid,key,color:st.color,casing:casing(st.color),code:st.code||'',w:st.width||2.6,off:0,dash:st.dash?1:0}});
    }
    return features;
  }
  const build=(byEdge,order,getFeature,style,zoom,view)=>render(prepare(byEdge,order,getFeature,style),zoom,view);
  /* Conjunto de rutas que se está dibujando: se prepara una vez y se dibuja en cada cambio de escala.
     entries: [clave de geometría, fid, claves de color, geometría]; la geometría solo hace falta la primera vez.
     Un fallo al preparar se guarda y sale al dibujar, que es donde se espera la respuesta. */
  function session(){
    const geometries=new Map();let set=null,failed=null;
    return{
      set({entries,order,styles}){
        set=failed=null;try{
          for(const [id,,,geometry]of entries)if(geometry)geometries.set(id,geometry);
          const {byEdge,features}=combine(entries.map(([id,fid,keys])=>({fid,keys,geometry:geometries.get(id)})));
          set=prepare(byEdge,order,id=>features.get(id),key=>styles[key]);
        }catch(e){failed=e;}
      },
      draw({detail,...view}){
        if(failed)throw failed;
        return set?render(set,view.zoom,view,detail?0:.2):[];
      }
    };
  }
  /* Con miles de tramos el cálculo dura varios segundos: se hace en un Worker (este mismo archivo) para no bloquear la página.
     Si el navegador no puede crearlo o falla, se calcula aquí con las mismas funciones: más lento, mismo resultado. */
  const source=typeof document==='undefined'?null:document.currentScript?.src;
  function engine(){
    let worker=null,local=null,current=null,id=0;const waiting=new Map(),sent=new Set();
    function useLocal(){
      worker?.terminate();worker=null;local=session();if(current)local.set(current);
      for(const {view,resolve,reject}of waiting.values())try{resolve(local.draw(view));}catch(e){reject(e);}
      waiting.clear();
    }
    try{
      if(!source)throw new Error('sin archivo de origen');
      worker=new Worker(source);
      worker.onmessage=({data})=>{const w=waiting.get(data.id);if(data.error){console.warn('Bandas de Tren: '+data.error);useLocal();return;}waiting.delete(data.id);w?.resolve(data.features);};
      worker.onerror=e=>{e.preventDefault();console.warn('Bandas de Tren sin Worker: '+(e.message||'no se ha podido cargar'));useLocal();};
    }catch{worker=null;local=session();}
    return{
      set(next){
        current=next;if(local){local.set(next);return;}
        worker.postMessage({set:{...next,entries:next.entries.map(([key,fid,keys,geometry])=>sent.has(key)?[key,fid,keys]:(sent.add(key),[key,fid,keys,geometry]))}});
      },
      draw:view=>new Promise((resolve,reject)=>{
        if(local){try{resolve(local.draw(view));}catch(e){reject(e);}return;}
        waiting.set(++id,{view,resolve,reject});worker.postMessage({id,view});
      })
    };
  }
  if(typeof WorkerGlobalScope!=='undefined'&&root instanceof WorkerGlobalScope){
    const s=session();
    root.onmessage=({data})=>{
      if(data.set){s.set(data.set);return;}
      try{root.postMessage({id:data.id,features:s.draw(data.view)});}catch(e){root.postMessage({id:data.id,error:e.message});}
    };
  }
  const api={build,combine,simplify,session,engine,merc,geo,casing};if(typeof module!=='undefined')module.exports=api;root.AtlasServiceBands=api;
})(typeof window==='undefined'?globalThis:window);
