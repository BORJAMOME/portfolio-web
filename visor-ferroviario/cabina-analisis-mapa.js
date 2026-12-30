/* Análisis de la oferta: mapa de carga por tramo (capas/analisis-mapa.json, tools/build-cabina-analisis.mjs).
   Cada eje guarda el perfil de sus trenes por tipo y franja; aquí se filtra, se pinta y se listan los tramos más cargados. */
(function(){
  'use strict';
  const {$,el,svg,fmt,plural,ciudad,estacion,note,aviso,segmentos,boton,tabla,barra}=window.AN;
  const W=1000,KX=Math.cos(40*Math.PI/180),K=W/(12.9*KX),X=lon=>(lon+9.45)*KX*K,Y=lat=>(43.95-lat)*K,H=Math.ceil(Y(35.9)),ZMAX=40;
  const CORTES=[[250,[10,30,60,120,250]],[90,[5,15,30,60,90]],[30,[2,5,10,20,30]],[0,[1,2,3,5,8]]],GROSOR=[0,.9,1.5,2.3,3.3,4.5,6];
  const nombre=n=>ciudad(estacion(n));

  function shell(){
    const c=$('#c-mapa'),caja=el('div','an-map');caja.append(el('p','an-carga','Cargando el mapa…'));c.replaceChildren(caja);
    let hecho=false;const io=new IntersectionObserver(es=>{if(hecho||!es.some(e=>e.isIntersecting))return;hecho=true;io.disconnect();
      fetch('capas/analisis-mapa.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(m=>
        mapa(m,c,caja)).catch(e=>{
        console.error('mapa',e);
        caja.replaceChildren(el('p','an-carga','No se ha podido cargar el mapa. Recarga la página para reintentar.'));
      });
    },{rootMargin:'400px'});
    io.observe(c);
  }
  function mapa(m,c,caja){
    const nF=m.franjas.length,TIPOS=[...m.grupos,'Cercanías'],CER=m.grupos.length,on=new Set(TIPOS.map((_,i)=>i));let fr=-1;
    /* filtros */
    const chips=el('div','an-seg');chips.setAttribute('role','group');chips.setAttribute('aria-label','Tipo de tren');
    const bt=TIPOS.map((t,i)=>{const b=boton(t,()=>{if(on.size===TIPOS.length){on.clear();on.add(i);}else if(on.has(i)&&on.size>1)on.delete(i);else on.add(i);pinta();},'');chips.append(b);return b;}),todos=boton('Todos',()=>{TIPOS.forEach((_,i)=>on.add(i));pinta();},'');chips.prepend(todos);
    const fs=segmentos('Franja horaria',[[-1,'Todo el día'],...m.franjas.map((f,i)=>[i,f])],-1,v=>{fr=+v;pinta();});
    const grupo=(t,x)=>{const d=el('div','an-filtro');d.append(el('span',null,t),x);return d;},avi=el('p','cb-note');
    const ley=el('ul','legend an-ley'),res=el('p','an-read');res.setAttribute('aria-live','polite');
    caja.before(grupo('Tipo de tren',chips),grupo('Hora de paso',fs.box),avi);caja.after(ley,res);
    /* lienzo */
    const s=svg('svg',{viewBox:`0 0 ${W} ${H}`,tabindex:0,role:'group','aria-label':'Mapa de la España peninsular con los trenes de cada tramo. Con el teclado: más y menos para acercar y alejar, flechas para moverse y 0 para ver todo. Los tramos más cargados están en la tabla.'});
    const camino=p=>p.map((q,i)=>(i?'L':'M')+X(q[0]).toFixed(1)+','+Y(q[1]).toFixed(1)).join(''),capa=svg('g'),rot=svg('g',{'aria-hidden':'true'}),marca=svg('path',{class:'marcada',d:''});
    s.append(svg('path',{d:m.regiones.map(r=>r.map(a=>camino(a)+'Z').join('')).join(''),class:'land'}),capa,marca,rot);
    const volver=boton('Ver toda la península',()=>{z=1;cx=W/2;cy=H/2;aplica();},'an-volver'),ficha=el('div','an-ficha');volver.hidden=true;ficha.hidden=true;ficha.setAttribute('aria-live','polite');
    caja.replaceChildren(s,volver,ficha);const tip=aviso(caja);
    let z=1,cx=W/2,cy=H/2,cortes=CORTES[0][1],val=[],vx=[],sel=null;
    const geo=[...m.ign.map((r,i)=>({i,p:r[0],cer:r[1],g:r[2]})),...m.cer_extra.map((r,i)=>({i:'x'+i,p:-1,cer:r[0],g:r[1]}))].map(e=>{
      const xy=e.g.map(q=>[X(q[0]),Y(q[1])]);let a=1e9,b=1e9,c2=-1e9,d=-1e9;
      for(const [x,y] of xy){a=Math.min(a,x);b=Math.min(b,y);c2=Math.max(c2,x);d=Math.max(d,y);}return {...e,xy,bb:[a,b,c2,d]};});
    const q=n=>{let k=1;for(const c of cortes)if(n>c)k++;return k;},u=()=>{const a=W/z/(s.clientWidth||W),b=H/z/(s.clientHeight||H);return Math.max(a,b);};   // unidades del dibujo por píxel
    const suma=(p,g,f)=>{let a=0;if(p<0)return 0;const v=m.perfiles[p];for(let i=0;i<v.length;i+=2)if((g===null?on.has(Math.floor(v[i]/nF)):Math.floor(v[i]/nF)===g)&&(f<0||v[i]%nF===f))a+=v[i+1];return a;};
    function pinta(){
      const cer=on.has(CER)&&fr<0,todo=on.size===TIPOS.length;
      bt.forEach((b,i)=>b.setAttribute('aria-pressed',String(on.has(i)&&!todo)));todos.setAttribute('aria-pressed',String(todo));bt[CER].disabled=fr>=0;
      avi.textContent=fr>=0?'Con una franja elegida no se suman las Cercanías: su recuento es del día entero.':'';
      const por=m.perfiles.map((_,i)=>suma(i,null,fr));val=geo.map(e=>(e.p<0?0:por[e.p])+(cer?e.cer:0));
      const max=val.reduce((a,b)=>Math.max(a,b),0);cortes=CORTES.find(([k])=>max>k)?.[1]||CORTES.at(-1)[1];
      const by=[[],[],[],[],[],[],[]];val.forEach((n,i)=>{if(n)by[q(n)].push(camino(geo[i].g));});
      capa.replaceChildren();for(let k=1;k<=6;k++)if(by[k].length)capa.append(svg('path',{d:by[k].join(''),class:'via q'+k,'data-q':k}));
      ley.replaceChildren(...cortes.concat(Infinity).map((c,i)=>{const li=el('li'),ic=el('i','q'+(i+1));ic.style.height=Math.max(2,GROSOR[i+1]*1.6)+'px';const a=i?cortes[i-1]+1:1;li.append(ic,c===Infinity?'Más de '+cortes.at(-1):a===c?String(c):a+'–'+c);return li;}));
      ley.append(el('li',null,fr<0?'trenes al día':'trenes en esa franja'));
      if(sel!==null&&!val[sel])cierra();else if(sel!==null)detalle(sel);
      aplica();tablaTop(max);
    }
    let raf=0;
    function aplica(){
      z=Math.max(1,Math.min(ZMAX,z));const w=W/z,h=H/z;cx=Math.max(w/2,Math.min(W-w/2,cx));cy=Math.max(h/2,Math.min(H-h/2,cy));
      s.setAttribute('viewBox',`${(cx-w/2).toFixed(2)} ${(cy-h/2).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`);s.style.touchAction=z>1?'none':'pan-y';volver.hidden=z<=1.01;
      if(raf)return;
      raf=requestAnimationFrame(()=>{
        raf=0;
        const k=u(),f=Math.min(2,1+Math.log2(z)*.22)*Math.max(.55,Math.min(1,(s.clientWidth||W)/800));
        capa.childNodes.forEach(p=>p.setAttribute('stroke-width',(GROSOR[+p.dataset.q]*f*k).toFixed(3)));
        marca.setAttribute('stroke-width',(9*k).toFixed(3));
        rotulos(k);
      });
    }
    /* Nombres: más cuanto más cerca, sin pisarse (van de más a menos importantes). */
    function rotulos(k){
      const nivel=z<1.5?1:z<4.5?2:z<9?3:4,w=Math.max(W/z,s.clientWidth*k),h=Math.max(H/z,s.clientHeight*k),x0=cx-w/2,y0=cy-h/2,ocup=[],fs=13,out=[];
      for(const [n,lon,lat,nv] of m.lugares){if(nv>nivel)break;const x=X(lon),y=Y(lat);if(x<x0||x>x0+w||y<y0||y>y0+h)continue;
        const t=nv<=2?ciudad(n):estacion(n),px=(x-x0)/k,py=(y-y0)/k,an=t.length*fs*.56,iz=px+an+12>w/k,b=[iz?px-an-12:px-4,py-fs-6,iz?px+4:px+an+12,py+6];
        if(ocup.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]))continue;ocup.push(b);
        out.push(svg('circle',{cx:x.toFixed(2),cy:y.toFixed(2),r:((nv===1?3.5:nv===2?3:2.2)*k).toFixed(3),class:'punto'}),
          svg('text',
            {x:(x+(iz?-7:7)*k).toFixed(2),y:(y-5*k).toFixed(2),'font-size':((nv<=2?fs+1:fs-1)*k).toFixed(3),'stroke-width':(3*k).toFixed(3),
              'text-anchor':iz?'end':'start',class:'place n'+nv},
            t));
        if(out.length>140)break;
      }
      rot.replaceChildren(...out);
    }
    const pt=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(s.getScreenCTM().inverse());
    const cerca=(p,px)=>{const r=px*u(),d2=(ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay,L=dx*dx+dy*dy,t=L?Math.max(0,Math.min(1,((p.x-ax)*dx+(p.y-ay)*dy)/L)):0;return (ax+t*dx-p.x)**2+(ay+t*dy-p.y)**2;};
      let best=-1,bd=r*r;
      for(let i=0;i<geo.length;i++){
        if(!val[i])continue;
        const b=geo[i].bb;
        if(p.x<b[0]-r||p.x>b[2]+r||p.y<b[1]-r||p.y>b[3]+r)continue;
        const v=geo[i].xy;
        for(let j=1;j<v.length;j++){
          const d=d2(v[j-1][0],v[j-1][1],v[j][0],v[j][1]);
          if(d<bd-1e-9||(Math.abs(d-bd)<1e-9&&best>=0&&val[i]>val[best])){bd=d;best=i;}
        }
      }
      return best;
    };
    const medio=e=>e.g[e.g.length>>1],LUG=m.lugares.filter(l=>l[3]>2),CAP=m.lugares.filter(l=>l[3]<=2),dist=(a,b)=>Math.hypot((a[0]-b[0])*KX,a[1]-b[1])*111.32;
    const junto=e=>{const p=medio(e);let b=null,bd=1e9;for(const l of LUG){const d=dist(p,[l[1],l[2]]);if(d<bd){bd=d;b=l;}}if(!b)return '—';
      const c=CAP.map(l=>[dist(p,[l[1],l[2]]),ciudad(l[0])]).sort((x,y)=>x[0]-y[0])[0],n=nombre(b[0]);return c[0]<30&&!n.includes(c[1])?n+' ('+c[1]+')':n;};
    const desglose=e=>[...m.grupos.map((g,i)=>[g,suma(e.p,i,fr)]),['Cercanías',fr<0?e.cer:0]].filter((x,i)=>x[1]&&on.has(i<m.grupos.length?i:CER)).sort((a,b)=>b[1]-a[1]);
    const porFranja=e=>m.franjas.map((f,i)=>[f,suma(e.p,null,i)]);
    const cierra=()=>{sel=null;ficha.hidden=true;marca.setAttribute('d','');};
    function detalle(i){
      sel=i;const e=geo[i],d=desglose(e),M=Math.max(...d.map(x=>x[1])),f=porFranja(e),F=Math.max(...f.map(x=>x[1]));marca.setAttribute('d',camino(e.g));
      const lin=(a,max,cls)=>{const l=el('ul','an-rank');for(const [t,n] of a){const li=el('li');li.append(el('span','nm',t),barra([[cls,n]],max),el('span','v',fmt(n)));l.append(li);}return l;};
      const x=boton('×',()=>{cierra();s.focus({preventScroll:true});},'an-x');x.setAttribute('aria-label','Cerrar');
      ficha.replaceChildren(x,el('h4',null,'Junto a '+junto(e)),el('p',null,plural(val[i],'tren','trenes')+(fr<0?' al día':' · '+m.franjas[fr].toLowerCase())),lin(d,M,'c-lila'));
      if(F&&fr<0)ficha.append(el('h5',null,'Por horas'+(e.cer&&on.has(CER)?' (sin Cercanías)':'')),lin(f,F,'c-lila2'));ficha.hidden=false;
    }
    /* gestos */
    const P=new Map();let ini=null,ult=0;
    const acerca=(f,p)=>{const z2=Math.max(1,Math.min(ZMAX,z*f)),r=z/z2;cx=p.x+(cx-p.x)*r;cy=p.y+(cy-p.y)*r;z=z2;aplica();};
    addEventListener('scroll',()=>{ult=performance.now();},{passive:true});
    let tope=0;
    s.addEventListener('wheel',
      e=>{
        const t=performance.now();
        if(!e.ctrlKey&&t-ult<250)return;
        if(z<=1.001&&e.deltaY>0){if(t-tope<300){e.preventDefault();tope=t;}return;}
        e.preventDefault();
        tip.quita();
        acerca(Math.exp(-Math.max(-120,Math.min(120,e.deltaY*(e.deltaMode?30:1)))*.0025),pt(e));
        if(z<=1.001)tope=t;
      },
      {passive:false});
    s.addEventListener('dblclick',e=>{e.preventDefault();acerca(2,pt(e));});
    const dos=()=>{const [a,b]=[...P.values()];return {d:Math.hypot(a.x-b.x,a.y-b.y),clientX:(a.x+b.x)/2,clientY:(a.y+b.y)/2};};
    s.addEventListener('pointerdown',e=>{P.set(e.pointerId,{x:e.clientX,y:e.clientY});if(P.size===1)ini={x:e.clientX,y:e.clientY,cx,cy,mov:false};else if(P.size===2){ini.mov=true;ini.pin=dos().d;}});
    s.addEventListener('pointermove',e=>{
      if(!P.has(e.pointerId)){
        if(e.pointerType==='mouse'){
          const i=cerca(pt(e),7);
          s.classList.toggle('mano',i>=0);
          const r=caja.getBoundingClientRect();
          if(i<0)
            tip.quita();
          else{
            const d=desglose(geo[i]).slice(0,4).filter(x=>on.has(TIPOS.indexOf(x[0])));
            tip.pon(e.clientX-r.left,e.clientY-r.top,
              [plural(val[i],'tren','trenes'),'Junto a '+junto(geo[i]),...d.map(x=>x[0]+': '+fmt(x[1]))]);
          }
        }
        return;
      }
      P.set(e.pointerId,{x:e.clientX,y:e.clientY});if(!ini)return;
      if(P.size===2){const d=dos();if(ini.pin)acerca(d.d/ini.pin,pt(d));ini.pin=d.d;return;}
      if(ini.pin)return;const k=u(),dx=e.clientX-ini.x,dy=e.clientY-ini.y;if(!ini.mov&&Math.abs(dx)+Math.abs(dy)<5)return;if(!ini.mov){ini.mov=true;s.setPointerCapture(e.pointerId);tip.quita();}if(z>1){cx=ini.cx-dx*k;cy=ini.cy-dy*k;aplica();}});
    const fin=e=>{const era=ini;P.delete(e.pointerId);if(P.size)return;ini=null;if(e.type==='pointerup'&&era&&!era.mov){const i=cerca(pt(e),e.pointerType==='mouse'?8:16);if(i>=0)detalle(i);else cierra();}};
    s.addEventListener('pointerup',fin);s.addEventListener('pointercancel',fin);s.addEventListener('pointerleave',()=>tip.quita());
    s.addEventListener('keydown',
      e=>{
        const p={x:cx,y:cy},m1=60*u(),
          A={'+':()=>acerca(1.5,p),'=':()=>acerca(1.5,p),'-':()=>acerca(1/1.5,p),'0':()=>volver.click(),ArrowLeft:()=>{cx-=m1;aplica();},
            ArrowRight:()=>{cx+=m1;aplica();},ArrowUp:()=>{cy-=m1;aplica();},ArrowDown:()=>{cy+=m1;aplica();},Escape:cierra};
      if(!A[e.key]||e.ctrlKey||e.metaKey||e.altKey||z<=1.001&&e.key.startsWith('Arrow'))return;e.preventDefault();A[e.key]();});
    /* tramos más cargados: el mayor de cada zona, separados al menos 25 km */
    const top=$('#c-mapa-top');
    function tablaTop(max){
      const ord=val.map((n,i)=>[n,i]).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]),out=[];
      for(const [n,i] of ord){const p=medio(geo[i]);if(out.some(o=>dist(o.p,p)<25))continue;out.push({n,i,p,donde:junto(geo[i])});if(out.length===10)break;}
      res.replaceChildren(...(out.length?['El tramo más cargado está junto a ',el('strong',null,out[0].donde),`, con ${plural(out[0].n,'tren','trenes')}`,out[1]?`; le sigue ${out[1].donde}, con ${fmt(out[1].n)}.`:'.']:['Ningún tren cumple estos filtros.']));
      top.replaceChildren(el('h3',null,'Los tramos con más trenes'),el('p','sub','El más cargado de cada zona, con los filtros del mapa. Pulsa uno para verlo.'),
        tabla(
          [
            {label:'Junto a',
              nodo:r=>
                boton(r.donde,()=>{z=Math.max(z,9);cx=X(r.p[0]);cy=Y(r.p[1]);aplica();detalle(r.i);caja.scrollIntoView({block:'nearest'});},
                  'an-link')},
            {label:'Trenes',cls:'an-c-barra',
              nodo:r=>{const d=el('div','an-celda');d.append(barra([['c-navy',r.n]],max),el('strong',null,fmt(r.n)));return d;}},
            {label:'Qué trenes son',opt:true,
              get:r=>desglose(geo[r.i]).filter(x=>on.has(TIPOS.indexOf(x[0]))).slice(0,3).map(x=>x[0]+' '+fmt(x[1])).join(' · ')},
            {label:'Hora con más paso',opt:true,
              get:r=>{const f=porFranja(geo[r.i]).sort((a,b)=>b[1]-a[1])[0];return fr>=0?m.franjas[fr]:f[1]?f[0]:'—';}}],
            out,{caption:'Tramos con más trenes al día'}),
        note('Trenes programados en los dos sentidos. En las estaciones grandes un tramo puede recoger todas las líneas que entran. La hora de paso es aproximada y no incluye Cercanías.'));
    }
    new ResizeObserver(()=>aplica()).observe(s);pinta();
  }
  AN.secciones.push([shell,'mapa']);
})();
