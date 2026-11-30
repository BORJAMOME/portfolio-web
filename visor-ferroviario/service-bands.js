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
    const atoms=new Map(),paths=[];
    for(const entry of entries){
      const parts=entry.geometry.type==='LineString'?[entry.geometry.coordinates]:entry.geometry.type==='MultiLineString'?entry.geometry.coordinates:[];
      for(const points of parts){const path=[];let previous=points.length?node(points[0]):'';
        for(let i=1;i<points.length;i++){
          const a=previous,b=node(points[i]);previous=b;if(a===b)continue;const id=a<b?a+';'+b:b+';'+a;
          if(!atoms.has(id))atoms.set(id,{keys:new Set(),fids:new Set()});const atom=atoms.get(id);
          for(const key of entry.keys)atom.keys.add(key);atom.fids.add(entry.fid);path.push({id,a:points[i-1],b:points[i]});
        }paths.push(path);
      }
    }
    const seen=new Set(),byEdge=new Map(),features=new Map();let count=0;
    for(const path of paths){let coordinates=[],signature='',current=null;
      const flush=()=>{if(coordinates.length<2)return;const id='band:'+count++;byEdge.set(id,new Set(current.keys));features.set(id,{type:'Feature',geometry:{type:'LineString',coordinates},properties:{fid:[...current.fids][0],fids:[...current.fids]}});coordinates=[];};
      for(const p of path){
        if(seen.has(p.id)){flush();signature='';continue;}seen.add(p.id);const atom=atoms.get(p.id),sig=atom.signature??=( [...atom.keys].sort().join('|')+':'+[...atom.fids].sort().join('|'));
        if(signature!==sig){flush();coordinates=[p.a,p.b];signature=sig;current=atom;}else coordinates.push(p.b);
      }flush();
    }
    return{byEdge,features};
  }
  function build(byEdge,order,getFeature,style,zoom=9,view={}){
    const scale=512*2**Math.max(3,Math.min(17,zoom)),edges=[],nodes=new Map(),ports=new Map();
    const styles=new Map(),appearance=key=>{if(!styles.has(key))styles.set(key,style(key));return styles.get(key);};
    const cosine=Math.cos(Math.max(0,Math.min(75,Number(view.pitch)||0))*Math.PI/180),angle=(Number(view.bearing)||0)*Math.PI/180,cb=Math.cos(angle),sb=Math.sin(angle);
    const compensate=n=>{
      const length=Math.hypot(...n)||1,tx=n[1]/length,ty=-n[0]/length;
      const x=tx*cb+ty*sb,y=-tx*sb+ty*cb,gain=Math.hypot(x,y*cosine)/cosine;
      return[n[0]*gain,n[1]*gain];
    };
    for(const [fid,keys]of byEdge){
      const feature=getFeature(fid);if(!feature)continue;
      const parts=feature.geometry.type==='LineString'?[feature.geometry.coordinates]:feature.geometry.type==='MultiLineString'?feature.geometry.coordinates:[];
      for(const coordinates of parts){
        const clean=coordinates.filter((p,i)=>!i||p[0]!==coordinates[i-1][0]||p[1]!==coordinates[i-1][1]);if(clean.length<2)continue;
        const present=[...new Set([...order.filter(k=>keys.has(k)),...[...keys].filter(k=>!order.includes(k)).sort()])];
        const e={i:edges.length,fid,points:clean.map(merc),ends:[node(clean[0]),node(clean.at(-1))],keys:present,off:{}};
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
    const targets=new Map();
    function shifted(e){
      const pts=e.reverse?e.points.slice().reverse():e.points;
      return {pts,ends:e.reverse?e.ends.slice().reverse():e.ends};
    }
    function normal(pts,i){
      const prev=unit(pts[Math.max(0,i-1)],pts[i===0?1:i]),next=unit(pts[i],pts[Math.min(pts.length-1,i+1)]);
      if(i===pts.length-1)return[-prev[1],prev[0]];
      if(i===0)return[-next[1],next[0]];
      const nx=-prev[1]-next[1],ny=prev[0]+next[0],n=Math.hypot(nx,ny);if(n<.01)return[-next[1],next[0]];
      const u=[nx/n,ny/n],gain=Math.min(2.5,1/Math.max(.4,u[0]*-next[1]+u[1]*next[0]));return[u[0]*gain,u[1]*gain];
    }
    for(const e of edges){
      const {pts,ends}=shifted(e);e.path=pts;e.nodes=ends;e.normals=pts.map((_,i)=>compensate(normal(pts,i)));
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
      const total=lengths.at(-1),start=targets.get(e.nodes[0]+'|'+key),end=targets.get(e.nodes[1]+'|'+key),transition=Math.min(total/2,18/scale);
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
      features.push({type:'Feature',geometry:{type:'LineString',coordinates},properties:{...getFeature(e.fid)?.properties,fid:getFeature(e.fid)?.properties?.fid??e.fid,key,color:st.color,casing:casing(st.color),code:st.code||'',w:st.width||2.6,off:0,dash:st.dash?1:0}});
    }
    return features;
  }
  const api={build,combine,merc,geo,casing};if(typeof module!=='undefined')module.exports=api;root.AtlasServiceBands=api;
})(typeof window==='undefined'?globalThis:window);
