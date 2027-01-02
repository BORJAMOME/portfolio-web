/* Análisis de la oferta: mapa de carga por tramo (capas/analisis-mapa.json, tools/build-cabina-analisis.mjs) y comparación de comunidades.
   Cada eje guarda el perfil de sus trenes por tipo y franja; aquí se filtra, se pinta y se listan los tramos más cargados. */
(function(){
  'use strict';
  const {$,el,svg,fmt,f1,p0,mill,plural,pct,ciudad,estacion,note,legend,dataTable,responsive,ticks,aviso,tip:pista,conTip,lista,cifras,info,segmentos,boton,tabla,barra}=window.AN,med=window.AN_MODELO.med;
  const W=1000,KX=Math.cos(40*Math.PI/180),K=W/(12.9*KX),X=lon=>(lon+9.45)*KX*K,Y=lat=>(43.95-lat)*K,H=Math.ceil(Y(35.9)),ZMAX=40;
  const CORTES=[[250,[10,30,60,120,250]],[90,[5,15,30,60,90]],[30,[2,5,10,20,30]],[0,[1,2,3,5,8]]],GROSOR=[0,.9,1.5,2.3,3.3,4.5,6];
  const nombre=n=>ciudad(estacion(n));

  function shell(){
    const c=$('#c-tramos'),caja=el('div','an-map');caja.append(el('p','an-carga','Cargando el mapa…'));c.replaceChildren(caja);
    let hecho=false;const io=new IntersectionObserver(es=>{if(hecho||!es.some(e=>e.isIntersecting))return;hecho=true;io.disconnect();
      Promise.all([AN.capa('analisis-mapa'),AN.recorridos().catch(()=>({provincias:[]}))]).then(([m,r])=>mapa(m,c,caja,r.provincias)).catch(e=>{
        console.error('mapa',e);
        caja.replaceChildren(el('p','an-carga','No se ha podido cargar el mapa. Recarga la página para reintentar.'));
      });
    },{rootMargin:'400px'});
    io.observe(c);
  }
  function mapa(m,c,caja,provincias){
    const nF=m.franjas.length,TIPOS=[...m.grupos,'Cercanías'],CER=m.grupos.length,on=new Set(TIPOS.map((_,i)=>i));let fr=-1;
    /* filtros */
    const chips=el('div','an-seg');chips.setAttribute('role','group');chips.setAttribute('aria-label','Tipo de tren');
    const bt=TIPOS.map((t,i)=>{const b=boton(t,()=>{if(on.size===TIPOS.length){on.clear();on.add(i);}else if(on.has(i)&&on.size>1)on.delete(i);else on.add(i);pinta();},'');chips.append(b);return b;}),todos=boton('Todos',()=>{TIPOS.forEach((_,i)=>on.add(i));pinta();},'');
      chips.prepend(todos);
    const fs=segmentos('Franja horaria',[[-1,'Todo el día'],...m.franjas.map((f,i)=>[i,f])],-1,v=>{fr=+v;pinta();});
    const grupo=(t,x)=>{const d=el('div','an-filtro');d.append(el('span',null,t),x);return d;},avi=el('p','cb-note');
    const ley=el('ul','legend an-ley'),res=el('p','an-read');res.setAttribute('aria-live','polite');
    const filtros=el('div','an-map-filtros');filtros.append(grupo('Tipo de tren',chips),grupo('Hora de paso',fs.box));caja.before(filtros,avi);caja.after(res);
    /* lienzo */
    const s=svg('svg',{viewBox:`0 0 ${W} ${H}`,tabindex:0,role:'group','aria-label':'Mapa de la España peninsular con los trenes de cada tramo. Con el teclado: más y menos para acercar y alejar, flechas para moverse y 0 para ver todo. Los tramos más cargados están en la tabla.'});
    const camino=p=>p.map((q,i)=>(i?'L':'M')+X(q[0]).toFixed(1)+','+Y(q[1]).toFixed(1)).join(''),capa=svg('g'),rot=svg('g',{'aria-hidden':'true'}),marca=svg('path',{class:'marcada',d:''});
    s.append(svg('path',{d:m.regiones.map(r=>r.map(a=>camino(a)+'Z').join('')).join(''),class:'land'}),svg('path',{d:provincias.map(p=>p[1].map(a=>camino(a)+'Z').join('')).join(''),class:'prov'}),capa,marca,rot);
    const volver=boton('Ver toda España',()=>{z=1;cx=W/2;cy=H/2;aplica();},'an-volver'),ficha=el('div','an-ficha');volver.hidden=true;ficha.hidden=true;ficha.setAttribute('aria-live','polite');
    const zm=el('div','an-zoom');zm.setAttribute('role','group');zm.setAttribute('aria-label','Zoom del mapa');
    for(const [t,n,f] of [['+','Acercar',()=>acerca(1.6,{x:cx,y:cy})],['−','Alejar',()=>acerca(1/1.6,{x:cx,y:cy})]]){const b=boton(t,f,'');b.setAttribute('aria-label',n);zm.append(b);}
    const cajaLey=el('div','an-ley-caja');cajaLey.append(el('strong',null,'Trenes al día'),ley);caja.replaceChildren(s,volver,zm,cajaLey,ficha);const tip=aviso(caja);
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
      cajaLey.firstChild.textContent=fr<0?'Trenes al día':'Trenes en esa franja';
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
    const top=$('#c-tramos-top');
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

  /* ══ 8 · Comunidades ══ */
  const CORTAS={'Comunidad de Madrid':'Madrid','País Vasco/Euskadi':'País Vasco','Principado de Asturias':'Asturias','Comunitat Valenciana':'C. Valenciana','Región de Murcia':'Murcia','Comunidad Foral de Navarra':'Navarra','Castilla-La Mancha':'Castilla-La Mancha',
    'Cataluña/Catalunya':'Cataluña'};
  const MET=[
    {k:'uso',t:'Trenes al día por cada km de vía',u:'trenes',f:c=>c.trenkm/c.km,q:'Uso de la red. Es la medida que mejor dice si la vía se aprovecha.'},
    {k:'oferta',t:'Km de tren al día por cada 1.000 habitantes',u:'km',f:c=>1000*c.trenkm/c.pob,q:'Servicio que recibe cada vecino, sumando todos los trenes que pasan.'},
    {k:'hab',t:'Km de vía por cada 100.000 habitantes',u:'km',f:c=>c.km_100k,q:'Cuánta red toca a cada uno.'},
    {k:'sup',t:'Metros de vía por km² de territorio',u:'m',f:c=>c.m_km2,q:'Cuánto cubre la red el territorio.'},
    {k:'km',t:'Km de vía',u:'km',f:c=>c.km,q:'Tamaño de la red, sin contar dos veces la vía doble.'},
    {k:'elec',t:'Red electrificada',u:'%',f:c=>100*c.km_el/(c.km-c.km_el_sin),q:'Sin catenaria hacen falta trenes diésel o de batería.'},
    {k:'doble',t:'Red de vía doble',u:'%',f:c=>100*c.km_doble/c.km_vias,q:'En vía única los trenes se esperan para cruzarse: es el primer límite para poner más.'},
    {k:'av',t:'Red de alta velocidad',u:'%',f:c=>100*c.km_av/c.km,q:'Parte de la red preparada para alta velocidad.'},
    {k:'cer',t:'Parte de los trenes que son de Cercanías',u:'%',f:c=>100*c.trenkm_cer/c.trenkm,q:'Medida en km recorridos por los trenes.'},
    {k:'est',t:'Población con estación en su municipio',u:'%',f:c=>100*c.pob_est/c.pob,q:'Con al menos un tren un miércoles. No dice cuántos pasan.'}];
  const val=(m,v)=>m.u==='%'?pct(v):(v<10?f1(v):fmt(v))+' '+m.u;
  function densidad(D){
    const X=D.densidad,c=$('#c-densidad'),C=X.comunidades.map(x=>({...x,nom:CORTAS[x.n]||x.n})),s=k=>C.reduce((a,x)=>a+x[k],0),M=Object.fromEntries(MET.map(m=>[m.k,m]));
    const T={km:s('km'),km_el:s('km_el'),km_el_sin:s('km_el_sin'),km_av:s('km_av'),km_doble:s('km_doble'),km_vias:s('km_vias'),trenkm:s('trenkm'),trenkm_cer:s('trenkm_cer'),pob:s('pob'),pob_est:s('pob_est'),area:s('area')};
    T.km_100k=T.km/T.pob*1e5;T.m_km2=T.km*1000/T.area;
    let kx='hab',ky='uso',sel=C.find(x=>x.nom==='Extremadura')||C[0];
    const sx=lista('d-x','Eje horizontal',MET.map(m=>[m.k,m.t]),kx),sy=lista('d-y','Eje vertical',MET.map(m=>[m.k,m.t]),ky),sc=lista('d-c','Comunidad',[...C].sort((a,b)=>a.nom.localeCompare(b.nom,'es')).map(x=>[x.n,x.nom]),sel.n);
    const tools=el('div','an-tools');tools.append(sy.box,sx.box,sc.box);
    const fig=conTip(el('div')),fic=el('div'),dos=el('div','an-dos'),ran=conTip(el('div')),rb=el('div'),hal=el('ol','an-hallazgos');dos.append(fig,fic);ran.append(rb);
    c.replaceChildren(el('h3',null,'Red frente a uso: dónde hay vía y dónde hay trenes'),
      cifras([{v:fmt(T.km)+' km',t:'de red con tren de viajeros'},{v:pct(M.elec.f(T)),t:'electrificada'},{v:pct(M.doble.f(T)),t:'de vía doble'},{v:fmt(M.uso.f(T)),t:'trenes al día por un km medio',cls:'k-g0'}]),
      tools,dos,el('h3','an-sep','Lo que dicen los datos'),hal,el('h3','an-sep','Clasificación'),ran);
    info(c,'Cómo lo leería un analista',[(()=>{const u=el('ul','plain');for(const t of [
      'Tener mucha red y tener mucho servicio son cosas distintas. Por eso se cruzan dos medidas en lugar de ordenar por una.',
      'Las rayas son la comunidad mediana. Separan cuatro grupos, y cada uno pide una decisión distinta.',
      'Los totales engañan entre comunidades de tamaños muy distintos: divide siempre por habitantes, por km² o por km de vía.',
      'Que dos medidas vayan juntas no dice cuál causa la otra: hay más trenes donde vive más gente, y también más vía.'])u.append(el('li',null,t));return u;})()]);
    const chart=responsive(fig,w=>{
      const H=Math.min(470,Math.max(360,w*.68)),L=46,B=44,Tp=14,R=14,mx=M[kx],my=M[ky],vx=C.map(mx.f),vy=C.map(my.f),Mx=Math.max(...vx)*1.08,My=Math.max(...vy)*1.08,Xx=v=>L+(w-L-R)*v/Mx,Yy=v=>H-B-(H-B-Tp)*v/My,g=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,
        class:'svgchart an-disp','aria-hidden':'true'}),ax=med(vx),ay=med(vy);
      for(const t of ticks(Mx,5))if(t<=Mx)g.append(svg('line',{x1:Xx(t),x2:Xx(t),y1:Tp,y2:H-B,class:t?'grid':'axis'}),svg('text',{x:Xx(t),y:H-B+18,'text-anchor':'middle'},fmt(t)));
      for(const t of ticks(My,5))if(t<=My)g.append(svg('line',{x1:L,x2:w-R,y1:Yy(t),y2:Yy(t),class:t?'grid':'axis'}),svg('text',{x:L-7,y:Yy(t)+4,'text-anchor':'end'},fmt(t)));
      g.append(svg('line',{x1:Xx(ax),x2:Xx(ax),y1:Tp,y2:H-B,class:'goal'}),svg('line',{x1:L,x2:w-R,y1:Yy(ay),y2:Yy(ay),class:'goal'}),
        svg('text',{x:w-R,y:H-6,'text-anchor':'end',class:'lab'},mx.t+(mx.u==='%'?', %':'')+' →'),svg('text',{x:L+6,y:Tp+4,class:'lab an-halo'},'↑ '+my.t+(my.u==='%'?', %':'')));
      const r=x=>5+15*Math.sqrt(x.pob/9e6),caj=[],pts=[...C].sort((a,b)=>b.pob-a.pob);
      for(const x of pts){const k=svg('circle',{cx:Xx(mx.f(x)),cy:Yy(my.f(x)),r:r(x).toFixed(1),class:'burb'+(x===sel?' yo':'')});k.addEventListener('click',()=>elige(x));
        g.append(pista(k,[x.nom,...(kx===ky?[my]:[my,mx]).map(m=>m.t+': '+val(m,m.f(x))),'Población: '+mill(x.pob)]));caj.push([Xx(mx.f(x))-r(x),Yy(my.f(x))-r(x),Xx(mx.f(x))+r(x),Yy(my.f(x))+r(x)]);}
      const choca=b=>b[0]<L||b[2]>w||b[1]<Tp+12||caj.some(o=>b[0]<o[2]&&b[2]>o[0]&&b[1]<o[3]&&b[3]>o[1]);
      for(const x of [sel,...pts.filter(p=>p!==sel)]){const X0=Xx(mx.f(x)),Y0=Yy(my.f(x)),a=x.nom.length*7.2,q=r(x);
        const o=[[X0+q+4,Y0+4,'start'],[X0-q-4,Y0+4,'end'],[X0,Y0-q-5,'middle'],[X0,Y0+q+14,'middle']].map(([tx,ty,an])=>{const x0=an==='start'?tx:an==='end'?tx-a:tx-a/2;return {tx,ty,an,b:[x0,ty-11,x0+a,ty+3]};}).find(z=>!choca(z.b));
        if(!o)continue;caj.push(o.b);g.append(svg('text',{x:o.tx,y:o.ty,'text-anchor':o.an,class:(x===sel?'v':'lab')+' an-halo'},x.nom));}
      return g;
    },'Comunidades según dos medidas de la red ferroviaria; los valores están en la clasificación y en la tabla');
    /* Ficha: cada medida de la comunidad frente al conjunto (100 = igual que el conjunto). */
    const ficha=()=>{
      const G=[[1,1,'Mucha red por habitante y mucho uso'],[1,0,'Mucha red por habitante y pocos trenes'],[0,1,'Poca red por habitante y muchos trenes'],[0,0,'Poca red por habitante y pocos trenes']],a=M.hab.f(sel)>=med(C.map(M.hab.f)),b=M.uso.f(sel)>=med(C.map(M.uso.f));
      const QUE={'11':'La red está aprovechada: lo siguiente es vigilar la capacidad.','10':'Hay vía de sobra para los trenes que pasan: la pregunta es si falta demanda, frecuencia o velocidad.',
        '01':'Poca vía y muy cargada: más trenes piden vía doble, señalización o trenes más largos.','00':'Ni red ni servicio: hay que mirar qué población queda sin tren.'}[`${+a}${+b}`];
      const ul=el('ul','an-perfil');
      for(const k of ['uso','oferta','hab','sup','elec','doble','av','cer','est']){const m=M[k],v=m.f(sel),z=m.f(T),i=100*v/z,li=el('li'),p=el('span','an-perfil-p'),q=el('span',i>=100?'mas':'menos'),d=Math.min(100,Math.abs(i-100));q.style.width=d/2+'%';
        q.style[i>=100?'left':'right']='50%';p.append(q);
        li.append(el('span','nm',m.t),el('span','v',val(m,v)),p);pista(li,[m.t,`${sel.nom}: ${val(m,v)}`,`Conjunto: ${val(m,z)}`,m.q]);ul.append(li);}
      const w=conTip(el('div'));w.append(ul);
      fic.replaceChildren(el('h4','an-h4',sel.nom),el('p','an-result',G.find(g=>g[0]===+a&&g[1]===+b)[2]+'. '+QUE),w,legend([['c-navy','Por encima del conjunto'],['c-extra','Por debajo']]));};
    const orden=()=>{const m=M[ky],r=[...C].sort((a,b)=>m.f(b)-m.f(a)),mx=Math.max(...r.map(m.f)),ul=el('ul','an-rank');
      for(const x of r){const li=el('li',x===sel?'hi':null),n=el('span','nm'),b=barra([[x===sel?'c-navy':'c-ctx',m.f(x)]],mx);n.append(boton(x.nom,()=>elige(x),'an-link'));pista(b,[x.nom,m.t+': '+val(m,m.f(x)),'Conjunto: '+val(m,m.f(T))]);li.append(n,b,el('span','v',val(m,m.f(x))));
        ul.append(li);}
      rb.replaceChildren(el('p','sub',m.t+'. '+m.q),ul);};
    /* Hallazgos: se calculan, no están escritos a mano. */
    (()=>{
      const u=[...C].sort((a,b)=>b.trenkm-a.trenkm),dosM=u.slice(0,2),pt=100*dosM.reduce((a,x)=>a+x.trenkm,0)/T.trenkm,pk=100*dosM.reduce((a,x)=>a+x.km,0)/T.km,uso=[...C].sort((a,b)=>M.uso.f(a)-M.uso.f(b)),un=C.filter(x=>M.doble.f(x)<30),sin=[...C].sort((a,
        b)=>M.elec.f(a)-M.elec.f(b)),fu=[...C].sort((a,b)=>(b.pob-b.pob_est)-(a.pob-a.pob_est))[0],red=[...C].sort((a,b)=>b.km-a.km).slice(0,3);
      for(const [t,x] of [
        ['El servicio está mucho más concentrado que la vía',`${dosM.map(x=>x.nom).join(' y ')} mueven el ${pct(pt)} de los km de tren con el ${pct(pk)} de la red.`],
        ['Más red no es más tren',`${red.map(x=>x.nom).join(', ').replace(/, ([^,]*)$/,' y $1')} tienen la red más larga. Por un km medio de esas tres pasan ${red.map(x=>fmt(M.uso.f(x))).join(', ').replace(/, ([^,]*)$/,' y $1')} trenes al día; en el conjunto, ${fmt(M.uso.f(T))}.`],
        ['La distancia entre extremos es enorme',`En ${uso.at(-1).nom} pasan ${fmt(M.uso.f(uso.at(-1)))} trenes al día por un km medio; en ${uso[0].nom}, ${f1(M.uso.f(uso[0]))}. Es una diferencia de ${fmt(M.uso.f(uso.at(-1))/M.uso.f(uso[0]))} a 1.`],
        ['La vía única limita a más de una',`En ${un.length} comunidades, menos del 30 % de la red es de vía doble: ${un.map(x=>x.nom).sort((a,b)=>a.localeCompare(b,'es')).join(', ')}. Ahí, añadir trenes obliga a encajar cruces.`],
        ['Dónde falta catenaria',`${sin.slice(0,3).map(x=>`${x.nom} (${pct(M.elec.f(x))})`).join(', ').replace(/, ([^,]*)$/,' y $1')} tienen la red menos electrificada. Allí hacen falta trenes diésel, híbridos o de batería.`],
        ['Dónde hay más gente sin estación en su municipio',`${fu.nom}: ${mill(fu.pob-fu.pob_est)} de habitantes. En el conjunto, el ${pct(100-M.est.f(T))} de la población.`]]){const li=el('li');li.append(el('strong',null,t),el('span',null,x));hal.append(li);}
    })();
    const elige=x=>{sel=x;sc.sel.value=x.n;todo();},todo=()=>{chart.repaint();ficha();orden();};
    sx.sel.addEventListener('change',()=>{kx=sx.valor;todo();});sy.sel.addEventListener('change',()=>{ky=sy.valor;todo();});sc.sel.addEventListener('change',()=>elige(C.find(x=>x.n===sc.valor)));todo();
    c.append(note('Tamaño del círculo: población. Red: ejes con tren de viajeros un miércoles, sin repetir la vía doble (IGN). Trenes: todos los servicios y empresas, en los dos sentidos. Población: INE. Sin Canarias, Baleares, Ceuta ni Melilla, que no están en la red estatal.'),
      dataTable([{label:'Comunidad',key:'nom'},...['km','uso','oferta','hab','sup','elec','doble','est'].map((k,i)=>({label:{km:'Km de vía',uso:'Trenes por km',oferta:'Km de tren por 1.000 hab.',hab:'Km por 100.000 hab.',sup:'m por km²',elec:'Electrif. %',doble:'Doble %',
        est:'Pob. con estación %'}[k],n:true,opt:i>1,get:x=>f1(M[k].f(x))}))],C,'Medidas de cada comunidad'));
  }
  AN.secciones.push([shell,'mapa','c-tramos'],[densidad,'comunidades','c-densidad']);
})();
