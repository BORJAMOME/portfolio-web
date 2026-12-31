/* Análisis de la oferta: la carrera sobre el mapa y los rodeos. Los dos usan el trazado ordenado de cada ruta
   (capas/analisis-recorridos.json, tools/analisis/recorridos.mjs), que se descarga al acercarse a la sección.
   Mapa: MapLibre (vendor/), foto aérea y mapa del IGN y el relieve de terrain-ign/, el mismo del visor. */
(function(){
  'use strict';
  const {$,el,svg,fmt,dur,plural,ciudad,estacion,rutaCorta,note,legend,dataTable,responsive,range,aviso,lista,buscador,segmentos,boton,tabla,barra,SERV,TIPO}=window.AN,MD=window.AN_MODELO;
  const natural=n=>ciudad(n).replace(/^(.+), (El|La|Los|Las|L'|Els|Les|O|A|Os|As)$/,(_,a,b)=>b+(b.endsWith("'")?'':' ')+a);

  /* Trazado de una ruta: puntos [lon, lat], km acumulados (ajustados a los km oficiales) y municipios que cruza. */
  function trazado(R,i,total){
    const r=R.rutas[i];if(!r)return null;const g=[],mun=[];let base=0;
    for(const k of r.t){const n=Math.abs(k)-1,t=R.tramos[n],s=[];let x=0,y=0;for(let j=0;j<t.length;j+=2){x+=t[j];y+=t[j+1];s.push([x/1e4,y/1e4]);}
      const T=R.terminos[n],L=R.km[n];if(k<0){s.reverse();for(let j=T.length-1;j>=0;j--)mun.push([base+L-(T[j+1]?T[j+1][0]:L),R.municipios[T[j][1]]]);}else for(const [a,m] of T)mun.push([base+a,R.municipios[m]]);
      g.push(...(g.length?s.slice(1):s));base+=L;}
    const km=[0];for(let j=1;j<g.length;j++)km.push(km[j-1]+MD.metros([0,...g[j-1]],[0,...g[j]])/1000);
    const f=total/km.at(-1),fm=total/base,en=k=>{let a=0,b=g.length-1;const q=Math.max(0,Math.min(km[b],k/f));while(b-a>1){const c=a+b>>1;km[c]<=q?a=c:b=c;}const u=(q-km[a])/((km[b]-km[a])||1);return [g[a][0]+(g[b][0]-g[a][0])*u,g[a][1]+(g[b][1]-g[a][1])*u];};
    return {g,en,p:r.p,num:r.tren,donde:k=>{let n=mun[0]?.[1]||'';for(const [a,m] of mun){if(a*fm>k+.01)break;n=m;}return natural(n);}};
  }
  const limites=g=>g.reduce((b,[x,y])=>[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)],[1e9,1e9,-1e9,-1e9]);
  const cercaDe=(nodo,cb)=>{const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();cb();}},{rootMargin:'500px'});io.observe(nodo);};

  /* ══ 2 · La carrera ══ */
  const IGN=(capa,layer,f)=>`https://www.ign.es/wmts/${capa}?layer=${layer}&style=default&tilematrixset=GoogleMapsCompatible&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image/${f}&TileMatrix={z}&TileCol={x}&TileRow={y}`;
  let libre=null;
  const maplibre=()=>libre||(libre=new Promise((ok,ko)=>{
    const l=el('link');l.rel='stylesheet';l.href='vendor/maplibre-gl.css?v=ab1e70d59e';const s=el('script');s.src='vendor/maplibre-gl.js?v=a9c9e2aa36';s.onload=()=>ok(window.maplibregl);s.onerror=()=>{libre=null;ko(Error('maplibre'));};document.head.append(l,s);}));

  function pista(){
    const caja=el('div','an-pista'),lienzo=el('div','an-lienzo'),panel=el('div','an-marcador'),avi=el('p','an-pista-aviso'),cam=el('div','an-pista-cam'),via=el('div','an-via'),mandos=el('div','an-tools an-mandos'),fin=el('p','an-result');
    fin.setAttribute('aria-live','polite');avi.hidden=true;caja.append(lienzo,panel,cam,avi);
    const S={ruta:null,z:null,v:160,t:0,corre:false,camara:'todo',capa:'foto',seg:45,adel:[],tope:1},reduce=matchMedia('(prefers-reduced-motion: reduce)');
    let map=null,listo=false,ml=null,trenes=null,marcas=[],rumbo=null,prev=0,ultimo=0,pedido=false;
    const reloj=el('strong','an-reloj'),lugar=el('p','an-lugar'),fila=(cls,n)=>{const d=el('div','an-fila-tren '+cls),a=el('span','nm',n),k=el('b'),q=el('span','q');d.append(el('i'),a,k,q);return {d,a,k,q};},F1=fila('real',''),F2=fila('tuyo','Tu tren');
    panel.append(reloj,F1.d,F2.d,lugar);
    const sale=boton('Aceptar y salir',()=>{S.corre?para():S.t>=S.tope||!S.t?empieza():sigue();},'an-principal'),otra=boton('Volver a la salida',()=>{para();S.t=0;limpia();pinta(true);});
    const vel=segmentos('Duración de la carrera',[[20,'20 s'],[45,'45 s'],[120,'2 min']],45,v=>{S.seg=+v;}),grupo=(t,x)=>{const d=el('div','an-filtro');d.append(el('span',null,t),x);return d;};
    mandos.append(sale,otra,grupo('La carrera dura',vel.box));
    const camara=segmentos('Cámara',[['todo','Toda la ruta'],['real','Sigo al de hoy'],['tuyo','Sigo al tuyo']],'todo',v=>{S.camara=v;rumbo=null;encuadra(true);}),
      capa=segmentos('Fondo',[['foto','Foto aérea'],['mapa','Mapa']],'foto',v=>{S.capa=v;fondo();});
    cam.append(camara.box,capa.box);
    // Barra de la vía: las paradas y los dos trenes, siempre a la vista aunque la cámara siga a uno.
    const b1=el('span','an-via-t real'),b2=el('span','an-via-t tuyo'),riel=el('div','an-riel');riel.setAttribute('aria-hidden','true');via.append(riel);
    const pone=(e,km)=>{e.style.left=(100*km/S.ruta.km)+'%';};
    function fondo(){if(!listo)return;map.setLayoutProperty('foto','visibility',S.capa==='foto'?'visible':'none');map.setLayoutProperty('mapa','visibility',S.capa==='mapa'?'visible':'none');}
    function encuadra(anima){
      if(!listo||!S.z)return;
      if(S.camara==='todo'){map.setTerrain(null);const [a,b,c,d]=limites(S.z.g),ancho=caja.clientWidth>760;map.fitBounds([[a,b],[c,d]],{padding:ancho?{left:330,right:60,top:80,bottom:50}:{left:36,right:36,top:180,bottom:40},duration:anima&&!reduce.matches?900:0,pitch:0,bearing:0,
        maxZoom:12});}
      else{map.setTerrain({source:'relieve',exaggeration:1.3});sigueA(true);}
    }
    function sigueA(seco){
      const km=S.camara==='real'?MD.posicion(S.z.p,S.t).km:Math.min(S.ruta.km,S.v*S.t/60),c=S.z.en(km),d=S.z.en(Math.min(S.ruta.km,km+5)),at=km>S.ruta.km-5?S.z.en(km-5):null,[p,q]=at?[at,c]:[c,d];
      const quiero=Math.atan2((q[0]-p[0])*Math.cos(c[1]*Math.PI/180),q[1]-p[1])*180/Math.PI;let dif=rumbo===null?0:((quiero-rumbo+540)%360)-180;rumbo=rumbo===null||seco?quiero:rumbo+dif*.04;
      map.jumpTo({center:c,zoom:caja.clientWidth>760?12.2:11.6,pitch:reduce.matches?0:58,bearing:rumbo});
    }
    const rotula=(e,t)=>{e.setAttribute('role','img');e.setAttribute('aria-label',t);e.append(el('span',null,t));return e;},chapa=(cls,t)=>rotula(el('div','an-chapa '+cls),t);
    async function monta(){
      if(map||pedido)return;pedido=true;
      try{ml=await maplibre();
        map=new ml.Map({container:lienzo,attributionControl:false,maxPitch:70,minZoom:4,maxZoom:15,dragRotate:true,cooperativeGestures:true,
          locale:{'CooperativeGesturesHandler.WindowsHelpText':'Usa Ctrl + rueda para acercar','CooperativeGesturesHandler.MacHelpText':'Usa ⌘ + rueda para acercar','CooperativeGesturesHandler.MobileHelpText':'Usa dos dedos para mover el mapa',
            'NavigationControl.ZoomIn':'Acercar','NavigationControl.ZoomOut':'Alejar','NavigationControl.ResetBearing':'Orientar al norte','AttributionControl.ToggleAttribution':'Ver las fuentes del mapa'},
          bounds:limites(S.z?S.z.g:[[-9.4,36],[3.3,43.8]]),
          style:{version:8,sources:{foto:{type:'raster',tiles:[IGN('pnoa-ma','OI.OrthoimageCoverage','jpeg')],tileSize:256,maxzoom:18,attribution:'© IGN · SCNE (CC BY 4.0)'},mapa:{type:'raster',tiles:[IGN('ign-base','IGNBaseTodo','jpeg')],tileSize:256,maxzoom:17,
            attribution:'© IGN · SCNE (CC BY 4.0)'},
            relieve:{type:'raster-dem',tiles:[new URL('terrain-ign/',location.href).href+'{z}/{x}/{y}.png'],encoding:'terrarium',tileSize:256,minzoom:0,maxzoom:8,bounds:[-9.6,35.9,4.4,43.9]},ruta:{type:'geojson',data:{type:'FeatureCollection',features:[]}}},
          layers:[{id:'suelo',type:'background',paint:{'background-color':'#dcd8cf'}},{id:'foto',type:'raster',source:'foto'},{id:'mapa',type:'raster',source:'mapa',layout:{visibility:'none'}},
            {id:'r0',type:'line',source:'ruta',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':7,'line-opacity':.9}},{id:'r1',type:'line',source:'ruta',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#26251e',
              'line-width':3}}]}});
        map.addControl(new ml.AttributionControl({compact:true}),'bottom-right');map.addControl(new ml.NavigationControl({visualizePitch:true}),'bottom-right');
        map.on('error',()=>{});await new Promise(ok=>map.on('style.load',ok));listo=true;caja.classList.add('ok');
        trenes={real:new ml.Marker({element:chapa('real','Hoy'),anchor:'bottom',offset:[0,-6]}),tuyo:new ml.Marker({element:chapa('tuyo','Tu tren'),anchor:'top',offset:[0,6]})};fondo();dibuja();
      }catch(e){console.error('carrera',e);map=null;lienzo.replaceChildren(el('p','an-carga','El navegador no puede dibujar el mapa (necesita WebGL). La barra de abajo enseña la misma carrera.'));caja.classList.add('sin');}
    }
    function limpia(){marcas.filter(m=>m.adel).forEach(m=>m.m.remove());marcas=marcas.filter(m=>!m.adel);riel.querySelectorAll('.an-via-a').forEach(x=>x.remove());avi.hidden=true;S.vistos=0;}
    function dibuja(){
      riel.replaceChildren();if(!S.z?.p)return;
      S.z.p.forEach((q,i)=>{const e=el('span','an-via-p'+(i&&i<S.z.p.length-1?'':' ext')),n=estacion(S.nom(q[0]));pone(e,q[1]);e.title=n;if(!i||i===S.z.p.length-1)e.append(el('em',i?'fin':null,n));riel.append(e);});riel.append(b1,b2);
      if(!listo)return;
      map.getSource('ruta').setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:S.z.g}});for(const m of marcas)m.m.remove();
      marcas=S.z.p.map((q,i)=>{const e=el('div','an-parada'+(i&&i<S.z.p.length-1?'':' ext'));rotula(e,estacion(S.nom(q[0])));return {m:new ml.Marker({element:e,anchor:'left',offset:[-6,0]}).setLngLat(S.z.en(q[1])).addTo(map)};});
      trenes.real.setLngLat(S.z.g[0]).addTo(map);trenes.tuyo.setLngLat(S.z.g[0]).addTo(map);encuadra(false);
    }
    const cual=q=>q==='real'?'el tren de hoy':'tu tren';
    function marcaAdel(a){
      const donde=a.parada?'la parada de '+estacion(S.nom(S.z.p[a.parada][0])):S.z.donde(a.km),t=`${a.quien==='real'?'El de hoy':'Tu tren'} adelanta en ${donde} (km ${fmt(a.km)})`,e=el('span','an-via-a '+a.quien);pone(e,a.km);e.title=t;riel.append(e);
      avi.textContent=t;avi.hidden=false;clearTimeout(S.reloj);S.reloj=setTimeout(()=>{avi.hidden=true;},4500);avi.className='an-pista-aviso '+a.quien;
      if(listo){const m=el('div','an-cruce '+a.quien);rotula(m,`Adelanta ${cual(a.quien)} · km ${fmt(a.km)}`);marcas.push({adel:true,m:new ml.Marker({element:m,
        anchor:'bottom'}).setLngLat(S.z.en(a.km)).addTo(map)});}
    }
    function pinta(fuerza){
      const z=S.z;if(!z?.p)return;const r=MD.posicion(z.p,S.t),k2=Math.min(S.ruta.km,S.v*S.t/60),tr=z.p.at(-1)[2]-z.p[0][3],t2=60*S.ruta.km/S.v,ahora=performance.now();
      if(listo){trenes.real.setLngLat(z.en(r.km));trenes.tuyo.setLngLat(z.en(k2));if(S.camara!=='todo')sigueA(fuerza);}
      pone(b1,r.km);pone(b2,k2);while(S.vistos<S.adel.length&&S.adel[S.vistos].t<=S.t)marcaAdel(S.adel[S.vistos++]);
      if(!fuerza&&ahora-ultimo<120)return;ultimo=ahora;
      reloj.textContent=S.t?dur(S.t)+' de viaje':'En la salida';F1.a.textContent='Hoy ('+S.ruta.marca+')';F1.k.textContent=fmt(r.km)+' km';F2.k.textContent=fmt(k2)+' km';
      F1.q.textContent=!S.t?'sale a las '+AN.hm(z.p[0][3]):S.t>=tr?'ha llegado: '+dur(tr):r.parada?'parado en '+estacion(S.nom(z.p[r.parada][0])):fmt(r.kmh)+' km/h';F2.q.textContent=S.t>=t2?'ha llegado: '+dur(t2):fmt(S.v)+' km/h';
      const d=r.km-k2,del=Math.abs(d)<.5?null:d>0?'real':'tuyo';F1.d.classList.toggle('va',del==='real');F2.d.classList.toggle('va',del==='tuyo');
      lugar.textContent=!S.t?'Pulsa «Aceptar y salir»: salen los dos a la vez.':`${del?(del==='real'?'Va delante el de hoy':'Va delante el tuyo')+' por '+fmt(Math.abs(d))+' km. ':'Van a la par. '}Hoy: ${z.donde(r.km)}. Tuyo: ${z.donde(k2)}.`;
    }
    function resumen(){
      const z=S.z;if(!z?.p){fin.textContent='Este tren no tiene un horario con paradas que se pueda dibujar.';return;}
      const tr=z.p.at(-1)[2]-z.p[0][3],t2=Math.round(60*S.ruta.km/S.v),d=tr-t2,n=S.adel.length,donde=a=>a.parada?'en la parada de '+estacion(S.nom(z.p[a.parada][0])):'cerca de '+z.donde(a.km);
      fin.textContent=(d>0?`Gana tu tren por ${dur(d)}`:d<0?`Gana el de hoy por ${dur(-d)}`:'Llegan a la vez')+` (${dur(t2)} el tuyo, ${dur(tr)} el de hoy). `+
        (n?S.adel.slice(0,4).map((a,i)=>`${i?'Después':'Primero'} adelanta ${cual(a.quien)} ${donde(a)}, en el km ${fmt(a.km)}`).join('. ')+(n>4?` y así ${n} veces en total.`:'.'):'Nadie adelanta: el que sale más rápido va delante todo el viaje.');
    }
    const rotulo=()=>{sale.textContent=S.corre?'Pausa':!S.t?'Aceptar y salir':S.t>=S.tope?'Repetir la carrera':'Seguir';};
    function para(){S.corre=false;rotulo();}
    function sigue(){S.corre=true;prev=performance.now();rotulo();requestAnimationFrame(paso);}
    function empieza(){if(!S.z?.p)return;S.t=0;limpia();rumbo=null;fin.textContent='';if(caja.getBoundingClientRect().top<0||caja.getBoundingClientRect().bottom>innerHeight)caja.scrollIntoView({block:'center',behavior:reduce.matches?'instant':'smooth'});sigue();}
    function paso(ahora){if(!S.corre)return;S.t=Math.min(S.tope,S.t+Math.min(.1,(ahora-prev)/1000)*S.tope/S.seg);prev=ahora;if(!caja.isConnected)return;const u=S.t>=S.tope;pinta(u);if(u){para();resumen();}else requestAnimationFrame(paso);}
    return {nodos:[mandos,caja,via,fin],monta,
      pon(ruta,z,v,nom){const otra0=ruta!==S.ruta||z!==S.z;Object.assign(S,{ruta,z,v,nom});para();S.t=0;limpia();const ok=!!z?.p;caja.hidden=!z;via.hidden=!ok;sale.disabled=!ok;
        if(ok){S.adel=MD.adelantamientos(z.p,v);S.tope=Math.max(z.p.at(-1)[2]-z.p[0][3],60*ruta.km/v);}else S.adel=[];if(otra0)dibuja();pinta(true);if(S.camara==='todo')encuadra(false);rotulo();resumen();}};
  }

  function s2(D){
    const V=D.velocidad,TODAS=V.rutas,DEF=190,vmax=Math.ceil(Math.max(...TODAS.map(r=>r.kmh))/10)*10+5,vmin=Math.floor(Math.min(...TODAS.map(r=>r.kmh))/10)*10;
    let goal=DEF,fam='',R=TODAS,sel=TODAS.find(r=>/^Madrid.*A Coruña$/.test(r.n))||TODAS.find(r=>/^Madrid.*Barcelona-Sants$/.test(r.n))||TODAS[0],puntos=[],REC=null;
    const r=range('s2-v',{label:'Tu tren va siempre a',min:Math.max(40,vmin),max:210,step:5,value:DEF,unit:'km/h',scale:[Math.max(40,vmin)+' km/h','210 km/h']});
    const fs=lista('s2-f','Servicio',[['','Todos'],...SERV.map(f=>[f,f])],''),
      ops=()=>SERV.filter(f=>!fam||f===fam).map(f=>({grupo:f,ops:TODAS.map((x,i)=>[i,x]).filter(([,x])=>x.fam===f).sort((a,b)=>a[1].n.localeCompare(b[1].n,'es')).map(([i,x])=>[i,rutaCorta(x.n)+' · '+x.marca])})).filter(g=>g.ops.length);
    const rs=lista('s2-r','Tren de verdad',ops(),TODAS.indexOf(sel));
    $('#s2-panel').replaceChildren(fs.box,rs.box,r.box);
    const c=$('#s2-chart'),P=pista(),tit=el('h3'),sub=el('p','sub');c.replaceChildren(tit,sub,...P.nodos);
    const cargando=el('p','cb-note','Cargando el recorrido…');c.append(cargando);
    const c2=$('#s2-todas'),caja=el('div','an-rel'),res=el('p','an-read');res.setAttribute('aria-live','polite');
    c2.replaceChildren(el('h3',null,'Todas las rutas, de la más lenta a la más rápida'),el('p','sub','Cada punto es una ruta. A la derecha de la raya, las que ganan a tu tren. Pasa el ratón para ver cuál es y pulsa para ponerla en la carrera.'),caja,res);
    const TT=[['Alta velocidad','Vía de alta velocidad'],['Mixta','Vía mixta: un trozo de cada una'],['Convencional','Vía convencional']];
    const chart=responsive(caja,w=>{
      const L=8,Rm=10,rad=w<520?3:4,X=v=>L+(w-L-Rm)*(v-vmin)/(vmax-vmin),paso=2*rad+1,filas=[];puntos=[];let y=22;
      for(const [t,nom] of TT){const rows=R.filter(x=>x.tipo===t);if(!rows.length)continue;const col=new Map();
        for(const p of [...rows].sort((a,b)=>a.kmh-b.kmh)){const k=Math.round(X(p.kmh)/paso);if(!col.has(k))col.set(k,[]);col.get(k).push(p);}
        const alto=Math.max(3,...[...col.values()].map(a=>a.length))*paso+46;filas.push({t,nom,rows,y,alto});
        for(const [k,ps] of col)ps.forEach((p,i)=>puntos.push({p,x:k*paso,y:y+alto-10-i*paso}));y+=alto+8;}
      const H=y+20,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart an-pts','aria-hidden':'true'});
      s.append(svg('rect',{x:X(goal),y:14,width:Math.max(0,w-Rm-X(goal)),height:H-36,class:'gana'}));
      for(let t=Math.ceil(vmin/20)*20;t<=vmax;t+=w<520?40:20)s.append(svg('text',{x:X(t),y:H-4,'text-anchor':'middle'},t+(t+20>vmax?' km/h':'')));
      for(const f of filas){
        const g=f.rows.filter(x=>x.kmh>goal).length;
        s.append(svg('text',{x:L,y:f.y+12,class:'lab an-halo'},f.nom),
          svg('text',{x:L,y:f.y+28,class:'an-halo'},`Ganan ${g} de ${f.rows.length} · la típica va a ${fmt(MD.med(f.rows.map(x=>x.kmh)))} km/h`),
          svg('line',{x1:L,x2:w-Rm,y1:f.y+f.alto-10+rad+2,y2:f.y+f.alto-10+rad+2,class:'axis'}));
      }
      for(const q of puntos)s.append(svg('circle',{cx:q.x.toFixed(1),cy:q.y.toFixed(1),r:q.p===sel?rad+2.5:rad,class:'pt-'+TIPO[q.p.tipo]+(q.p.kmh>goal?'':' out')+(q.p===sel?' sel':'')}));
      s.append(svg('line',{x1:X(goal),x2:X(goal),y1:14,y2:H-20,class:'goal'}),svg('text',{x:Math.min(w-58,Math.max(58,X(goal))),y:10,'text-anchor':'middle',class:'v'},'Tu tren: '+goal+' km/h'));
      return s;
    },'Rutas repartidas por su velocidad, en tres filas según el tipo de vía');
    const tip=aviso(caja),cerca=e=>{const b=caja.querySelector('svg').getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;let m=null,md=18*18;for(const q of puntos){const d=(q.x-x)**2+(q.y-y)**2;if(d<md){md=d;m=q;}}return m;};
    caja.addEventListener('pointermove',e=>{const m=cerca(e);caja.classList.toggle('an-mano',!!m);if(!m)return tip.quita();tip.pon(m.x,m.y,[rutaCorta(m.p.n),`${m.p.marca} · ${m.p.kmh} km/h de media`,`${fmt(m.p.km)} km en ${dur(m.p.min)} · ${plural(m.p.trenes,'tren','trenes')} al día`]);});
    caja.addEventListener('pointerleave',()=>tip.quita());
    caja.addEventListener('click',e=>{const m=cerca(e);if(m){sel=m.p;if(fam&&sel.fam!==fam){fam='';fs.sel.value='';R=TODAS;rs.pon(ops());}rs.sel.value=String(TODAS.indexOf(sel));draw();}});
    const draw=()=>{
      goal=+r.inp.value;chart.repaint();const i=TODAS.indexOf(sel);
      tit.textContent=rutaCorta(sel.n);sub.textContent=`${fmt(sel.km)} km de vía. El de hoy, ${sel.marca}, tarda ${dur(sel.min)}: ${sel.kmh} km/h de media con sus paradas. El tuyo va siempre a ${goal} km/h y no para.`;
      if(REC){const z=trazado(REC,i,sel.km);cargando.hidden=!!z?.p;cargando.textContent=z?z.p?'':'No hay un tren de ese miércoles que cubra la ruta entera para dibujar la carrera.':'No hay un trazado continuo para dibujar esta ruta. Elige otra para ver la carrera.';P.pon(sel,z,goal,
        e=>REC.estaciones[e][0]);}
      const ok=R.filter(x=>x.kmh>goal).length;res.replaceChildren('A ',el('strong',null,goal+' km/h'),', tu tren pierde contra ',el('strong',null,`${ok} de ${R.length}`),' rutas y gana al resto.');
    };
    r.inp.addEventListener('input',draw);rs.sel.addEventListener('change',()=>{sel=TODAS[+rs.valor];draw();});
    fs.sel.addEventListener('change',()=>{fam=fs.valor;R=TODAS.filter(x=>!fam||x.fam===fam);if(!R.includes(sel))sel=[...R].sort((a,b)=>b.trenes-a.trenes)[0];rs.pon(ops(),TODAS.indexOf(sel));draw();});
    draw();
    cercaDe(c,()=>AN.recorridos().then(x=>{REC=x;draw();return P.monta();}).catch(e=>{console.error('recorridos',e);cargando.textContent='No se ha podido cargar el recorrido. Recarga la página para reintentar.';}));
    c.append(note('El tren de hoy sale, para y llega a las horas de su horario; entre dos paradas va a la velocidad media de ese tramo, porque el horario no dice más. La foto y el mapa son del IGN; el relieve, un poco exagerado, también.'));
    c2.append(note('La velocidad es la media de una estación a otra, con las paradas incluidas. Es de alta velocidad la ruta que hace por esa vía el 80 % de sus km o más; convencional, menos del 20 %.'),
      dataTable([{label:'Ruta',get:x=>rutaCorta(x.n)},{label:'Marca',key:'marca',opt:true},{label:'Vía',key:'tipo',opt:true},{label:'Km',key:'km',n:true},{label:'Duración',n:true,get:x=>dur(x.min),opt:true},{label:'Km/h',key:'kmh',n:true},{label:'Trenes al día',key:'trenes',n:true,
        opt:true}],TODAS,'Velocidad media de cada ruta (un sentido)'));
  }

  /* ══ 3 · Rodeos ══ */
  /* Mapa sencillo: solo la zona de la ruta, con las provincias de fondo, la vía y la línea recta. */
  function mapaRuta(w,REC,g){
    const [a,b,c,d]=limites(g),kx=Math.cos((b+d)/2*Math.PI/180),dx=Math.max((c-a)*kx,.25),dy=Math.max(d-b,.25),H=Math.round(Math.max(300,Math.min(w<520?380:480,w*dy/dx+90))),m=w<520?34:56,e=Math.min((w-2*m)/dx,(H-2*m)/dy),X=x=>w/2+(x-(a+c)/2)*kx*e,Y=y=>H/2-(y-(b+d)/2)*e;
    const s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart an-mapita','aria-hidden':'true'}),cam=(p,cierra)=>p.map((q,i)=>(i?'L':'M')+X(q[0]).toFixed(1)+','+Y(q[1]).toFixed(1)).join('')+(cierra?'Z':'');
    let dib='';for(const [,rs] of REC.provincias)for(const r of rs){const [x0,y0,x1,y1]=limites(r);if(X(x1)<0||X(x0)>w||Y(y1)>H||Y(y0)<0)continue;dib+=cam(r,1);}
    s.append(svg('path',{d:dib,class:'prov'}));const p0=g[0],p1=g.at(-1),A=[X(p0[0]),Y(p0[1])],B=[X(p1[0]),Y(p1[1])],oc=[];
    const libre=(x,y,t)=>{const an=t.length*7.2,q=[x-4,y-14,x+an+4,y+5];if(q[2]>w||q[0]<0||q[1]<0||q[3]>H||oc.some(o=>q[0]<o[2]&&q[2]>o[0]&&q[1]<o[3]&&q[3]>o[1]))return false;oc.push(q);return true;};
    s.append(svg('path',{d:cam(g),class:'via-b'}),svg('path',{d:cam(g),class:'via'}),svg('line',{x1:A[0],y1:A[1],x2:B[0],y2:B[1],class:'recta'}));
    return {s,A,B,libre,X,Y,w,H};
  }
  function rodeo(D){
    const L=D.rodeo.lista.map(x=>({...x,mas:x.kmh?(x.km-x.recta)/x.kmh*60:null})),VR=D.velocidad.rutas,F={fam:'',tipo:'',dist:'',min:3,orden:'mas',q:''};
    let sel=null,REC=null,MER=null;
    const sin=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
    const dib=$('#c-rodeo'),c=$('#c-rodeo-tabla'),fig=el('div'),med=el('div','an-medios'),txt=el('p','an-read'),tb=el('div'),cab=el('p','an-read'),tit=el('h3'),dos=el('div','an-dos');cab.setAttribute('aria-live','polite');txt.setAttribute('aria-live','polite');
    const iz=el('div'),de=el('div');iz.append(fig,legend([['lg-via','Por donde va el tren'],['lg-recta','En línea recta']]));de.append(el('h4','an-h4','El mismo viaje en otros medios'),med);dos.append(iz,de);dib.replaceChildren(tit,txt,dos);
    const ch=responsive(fig,w=>{
      const i=sel?.i,z=REC&&sel&&trazado(REC,i,sel.km);if(!z)return el('p','an-carga2',REC&&sel?'Esta ruta no tiene un trazado continuo que dibujar.':'Cargando el mapa…');
      const M=mapaRuta(w,REC,z.g),[o,f]=sel.n.split(' → ').map(estacion),pone=(p,t,q)=>{const an=t.length*8,iz=p[0]>q[0]?p[0]+an+14<w:p[0]-an-14<0,x=iz?p[0]+12:p[0]-12-an;M.libre(x,p[1]+5,t);M.s.append(svg('circle',{cx:p[0],cy:p[1],r:6.5,class:'dot'}),svg('text',{x:iz?p[0]+12:p[0]-12,
        y:p[1]+5,'text-anchor':iz?'start':'end',class:'lab an-halo'},t));};
      const cer=REC.capitales.filter(([,x,y])=>Math.hypot(M.X(x)-M.A[0],M.Y(y)-M.A[1])>26&&Math.hypot(M.X(x)-M.B[0],M.Y(y)-M.B[1])>26);
      pone(M.A,o,M.B);pone(M.B,f,M.A);for(const [n,x,y] of cer){const px=M.X(x),py=M.Y(y);if(px<8||py<16||px>w-8||py>M.H-8||!M.libre(px+7,py+4,ciudad(n)))continue;M.s.append(svg('circle',{cx:px,cy:py,r:2.6,class:'cap'}),svg('text',{x:px+7,y:py+4,class:'cap-t'},ciudad(n)));}
      return M.s;
    },'Mapa de la zona de la ruta con la vía y la línea recta');
    const f1s=lista('r-f','Servicio',[['','Todos'],...SERV.map(f=>[f,f])],''),f2=lista('r-t','Vía',[['','Todas'],['Alta velocidad','Alta velocidad'],['Mixta','Mixta'],['Convencional','Convencional']],''),
      f3=lista('r-d','Distancia en recta',[['','Todas'],['50-150','50–150 km'],['150-300','150–300 km'],['300-9999','Más de 300 km']],''),f4=lista('r-m','Trenes al día',[[1,'Todas'],[3,'3 o más'],[5,'5 o más'],[10,'10 o más']],3),
      f5=lista('r-o','Ordenar por',[['mas','Más rodeo'],['menos','Más directas'],['min','Más minutos de más'],['trenes','Más trenes']],'mas'),f6=buscador('r-q','Buscar','Estación o marca');
    const tools=el('div','an-tools');tools.append(...[f1s,f2,f3,f4,f5,f6].map(x=>x.box));
    c.replaceChildren(el('h3',null,'Elige la ruta'),tools,cab,tb);
    const compara=()=>{
      if(!sel)return;const r=VR[sel.i],coche=MER?.carretera.pares[r.par],[o,d]=r.c,vk=o&&d&&o!==d?[o,d].sort().join('|'):null,vu=vk&&MER?.vuelos.pares[vk];
      if(!MER){med.replaceChildren(el('p','an-nada','Cargando los tiempos…'));return;}
      const xs=MD.medios(r,sel.recta,coche,!!vu).sort((a,b)=>a.min+a.ant-b.min-b.ant),M=Math.max(...xs.map(x=>x.min+x.ant)),g=xs[0];
      const filas=xs.map(x=>{const li=el('li',x.k==='tren'?'hi':null),b=barra([[x.k==='tren'?'c-navy':'c-ctx',x.min],...(x.ant?[['c-espera',x.ant]]:[])],M);b.title=`${x.t}: ${dur(x.min)} de viaje${x.ant?' y '+x.ant+' min de antelación':''}, ${fmt(x.km)} km`;li.append(el('span','nm',
        x.t),b,el('span','v',(x.est?'≈ ':'')+dur(x.min+x.ant)));return li;}),u=el('ul','an-rank');u.append(...filas);
      const pie=coche?.[2]?`Andando son ${fmt(coche[2])} km: ${fmt(coche[3]/60)} horas de marcha, unos ${plural(Math.ceil(coche[3]/480),'día','días')} a 8 horas diarias.`:'';
      med.replaceChildren(u,legend([['c-navy','Viaje en tren'],['c-ctx','Viaje en otro medio'],['c-espera','Antelación en la estación o el aeropuerto']]),el('p','an-read',
        `${g.t==='Tren'?'Gana el tren':g.t==='Coche'?'Gana el coche':g.t==='Avión'?'Gana el avión':'Gana el autobús'}${xs[1]?': '+dur(xs[1].min+xs[1].ant-g.min-g.ant)+' menos que el '+xs[1].t.toLowerCase():''}. ${pie}`),
        el('p','cb-note',vu?`Entre esas ciudades volaron ${fmt(vu)} personas en ${MER.vuelos.anio}.`:'Sin vuelos regulares con más de 20.000 viajeros al año entre esas ciudades.'));
    };
    const elige=x=>{sel=x;ch.repaint();const extra=x.km-x.recta;tit.textContent=rutaCorta(x.n);
      txt.replaceChildren('En línea recta hay ',el('strong',null,fmt(x.recta)+' km'),'; el tren hace ',el('strong',null,fmt(x.km)+' km'),`, un ${x.exceso} % más.`,...(x.mas&&extra>0?[' A su velocidad media, ese rodeo son ',el('strong',null,dur(x.mas)),'.']:[]));compara();
      tb.querySelectorAll('tr').forEach(t=>t.classList.toggle('an-sel',t.dataset&&t.dataset.i===String(L.indexOf(x))));};
    const draw=()=>{
      const [a,b]=F.dist?F.dist.split('-').map(Number):[0,1e9],q=sin(F.q.trim());
      const rows=L.filter(x=>(!F.fam||x.fam===F.fam)&&(!F.tipo||x.tipo===F.tipo)&&x.recta>=a&&x.recta<b&&x.trenes>=F.min&&(!q||sin(x.n+' '+x.marca).includes(q)))
        .sort({mas:(x,y)=>y.exceso-x.exceso,menos:(x,y)=>x.exceso-y.exceso,min:(x,y)=>(y.mas||0)-(x.mas||0),trenes:(x,y)=>y.trenes-x.trenes}[F.orden]);
      const M=100+Math.max(20,...rows.map(x=>x.exceso)),med0=MD.med(rows.map(x=>x.exceso));
      cab.replaceChildren(...(rows.length?[el('strong',null,plural(rows.length,'ruta','rutas')),'. La típica hace ',el('strong',null,fmt(100+med0)+' km'),' por cada 100 en línea recta.']:['Ninguna ruta cumple los filtros.']));
      const t=tabla([{label:'Ruta',nodo:x=>boton(rutaCorta(x.n),()=>{elige(x);if(dib.getBoundingClientRect().top<0)dib.scrollIntoView({block:'start',behavior:'smooth'});},'an-link')},{label:'Servicio',get:x=>x.marca,opt:true},
        {label:'Km de más',cls:'an-c-barra',nodo:x=>{const d=el('div','an-celda');d.append(barra([['c-ctx',100],['c-extra',x.exceso]],M),el('strong',null,x.exceso+' %'));return d;}},
        {label:'Km en recta',key:'recta',n:true,opt:true},{label:'Km de vía',key:'km',n:true,opt:true},{label:'Minutos del rodeo',n:true,get:x=>x.mas===null?null:Math.round(x.mas)},{label:'Trenes al día',key:'trenes',n:true,opt:true}],rows,{caption:'Rodeo de cada ruta',alto:true});
      t.querySelectorAll('tbody tr').forEach((tr,i)=>{if(rows[i])tr.dataset.i=L.indexOf(rows[i]);});tb.replaceChildren(t);
      if(rows.length&&!rows.includes(sel))elige(rows[0]);else if(sel)elige(sel);
    };
    for(const [ctl,k,num] of [[f1s,'fam'],[f2,'tipo'],[f3,'dist'],[f4,'min',1],[f5,'orden']])ctl.sel.addEventListener('change',()=>{F[k]=num?+ctl.valor:ctl.valor;draw();});
    f6.inp.addEventListener('input',()=>{F.q=f6.inp.value;draw();});
    draw();
    cercaDe(dib,()=>{AN.recorridos().then(x=>{REC=x;ch.repaint();}).catch(()=>AN.fail('No se ha podido cargar el mapa de rodeos.'));AN.capa('analisis-mercado').then(x=>{MER=x;compara();}).catch(()=>{med.replaceChildren(el('p','an-nada',
      'No se han podido cargar los tiempos de los otros medios.'));});});
    dib.append(note('El tren, con el horario publicado. El coche y andar, calculados por carretera y caminos con OpenStreetMap (OSRM), sin tráfico ni descansos. '
      +'El avión (40 minutos más la distancia a 780 km/h) y el autobús (el coche más un 8 % y 15 minutos de paradas) son estimaciones. La antelación es la que supone la CNMC. No cuenta llegar a la estación o al aeropuerto.'));
    c.append(legend([['c-ctx','Los 100 km en línea recta'],['c-extra','Los km de más']]),note('Rutas de 50 km en recta o más. Un rodeo grande suele ser un tren que pasa antes por otra ciudad.'));
  }
  AN.secciones.splice(1,0,[s2,'velocidad'],[rodeo,'rodeos']);
})();
