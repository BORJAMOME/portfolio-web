/* Análisis de la oferta, sección 2: la carrera entre un tren de verdad y el tuyo, sobre el mapa. Trazado, mapa gris y altitudes: AN.geo
   (cabina-analisis-geo.js). Horarios y adelantamientos: cabina-analisis-modelo.js. */
(function(){
  'use strict';
  const {$,el,svg,fmt,dur,plural,estacion,rutaCorta,note,dataTable,responsive,range,aviso,lista,segmentos,boton,tabla,SERV,TIPO}=window.AN,MD=window.AN_MODELO,{trazado,limites,cercaDe,mapaGris,altitudes,FOTO,RELIEVE}=window.AN.geo;
  const COLOR={real:'#ff9f1c',tuyo:'#c23fa6'},quieto=m=>m<=0?'Pasa sin parar':m<1?'Menos de 1 min':dur(m);

  function pista(){
    const caja=el('div','an-pista'),escena=el('div','an-escena'),lienzo=el('div','an-lienzo'),panel=el('div','an-marcador'),avi=el('p','an-pista-aviso'),globo=el('div','an-logro'),cam=el('div','an-pista-cam'),giro=el('div','an-zoom an-giro'),
      mandos=el('div','an-tools an-mandos'),fin=el('p','an-result'),perfil=el('div','an-perfil'),pasos=el('div','an-pasos-t');
    fin.setAttribute('aria-live','polite');avi.hidden=globo.hidden=true;escena.append(lienzo,globo,avi,giro);caja.append(escena,panel,cam);
    const S={ruta:null,z:null,Q:null,v:160,para:false,t:0,corre:false,camara:'todo',capa:'gris',seg:60,adel:[],tope:1,paso:{real:[],tuyo:[]},van:{real:0,tuyo:0},alt:null,giro:0,zoom:null,pitch:58,mano:false},reduce=matchMedia('(prefers-reduced-motion: reduce)');
    let map=null,listo=false,ml=null,fondo0=[],sinRepetir=null,trenes=null,marcas=[],rumbo=null,prev=0,ultimo=0,pedido=false,celdas=[],P=null;
    const reloj=el('strong','an-reloj'),lugar=el('p','an-lugar'),fila=(cls,n)=>{const d=el('div','an-fila-tren '+cls),pos=el('span','pos'),a=el('span','nm',n),k=el('b'),q=el('span','q'),g=el('span','g');d.append(pos,a,k,q,g);return {d,pos,a,k,q,g};},
      F={real:fila('real','Hoy'),tuyo:fila('tuyo','Tu tren')},torre=el('div','an-torre');
    torre.append(F.real.d,F.tuyo.d);panel.append(reloj,torre,lugar);
    const sale=boton('Aceptar y salir',()=>{S.corre?para():S.t>=S.tope||!S.t?empieza():sigue();},'an-principal'),otra=boton('Volver a la salida',()=>{para();S.t=0;limpia();pinta(true);rotulo();resumen();});
    const vel=segmentos('Duración de la carrera',[[30,'30 s'],[60,'1 min'],[180,'3 min']],60,v=>{S.seg=+v;}),grupo=(t,x)=>{const d=el('div','an-filtro');d.append(el('span',null,t),x);return d;};
    mandos.append(sale,otra,grupo('La carrera dura',vel.box));
    const camara=segmentos('Cámara',[['todo','Toda la ruta'],['real','Sigo al de hoy'],['tuyo','Sigo al tuyo']],'todo',v=>{S.camara=v;rumbo=null;S.giro=0;S.zoom=null;S.pitch=58;globo.hidden=true;encuadra(true);pinta(true);}),
      capa=segmentos('Fondo del mapa',[['gris','Datawrapper'],['foto','Foto aérea']],'gris',v=>{S.capa=v;fondo();});
    cam.append(camara.box,capa.box);

    /* Acercar, girar y volver al norte. Siguiendo a un tren, el giro se suma a su rumbo. */
    function manda(k){
      if(!listo)return;const g={izq:-30,der:30}[k]||0,z={mas:.7,menos:-.7}[k]||0;
      if(S.camara==='todo')return map.easeTo({bearing:k==='norte'?0:map.getBearing()+g,zoom:map.getZoom()+z,pitch:k==='norte'?0:map.getPitch(),duration:reduce.matches?0:350});
      if(k==='norte')S.giro=-(rumbo||0);else S.giro+=g;S.zoom=Math.max(8,Math.min(14.5,(S.zoom??zoomBase())+z));sigueA(true);
    }
    for(const [k,t,n] of [['mas','+','Acercar'],['menos','−','Alejar'],['izq','↺','Girar el mapa a la izquierda'],['der','↻','Girar el mapa a la derecha'],['norte','N','Poner el norte arriba']]){const b=boton(t,()=>manda(k),k);b.setAttribute('aria-label',n);b.title=n;giro.append(b);}

    function fondo(){
      caja.classList.toggle('foto',S.capa==='foto');if(!listo)return;const foto=S.capa==='foto';map.setLayoutProperty('foto','visibility',foto?'visible':'none');
      for(const l of fondo0)if(l.type!=='symbol'&&l.type!=='background')map.setLayoutProperty(l.id,'visibility',foto?'none':'visible');
    }
    const zoomBase=()=>caja.clientWidth>760?12:11.4;
    function encuadra(anima){
      if(!listo||!S.z)return;
      if(S.camara==='todo'){map.setTerrain(null);const [a,b,c,d]=limites(S.z.g),ancho=caja.clientWidth>760;
        map.fitBounds([[a,b],[c,d]],{padding:ancho?{left:440,right:170,top:120,bottom:50}:{left:46,right:60,top:80,bottom:96},duration:anima&&!reduce.matches?900:0,pitch:0,bearing:0,maxZoom:12});}
      else{map.setTerrain({source:'relieve',exaggeration:1.3});sigueA(true);}
    }
    function sigueA(seco){
      if(S.mano)return;
      const km=MD.posicion(S.camara==='real'?S.z.p:S.Q,S.t).km,c=S.z.en(km),d=S.z.en(Math.min(S.ruta.km,km+5)),at=km>S.ruta.km-5?S.z.en(km-5):null,[p,q]=at?[at,c]:[c,d];
      const quiero=Math.atan2((q[0]-p[0])*Math.cos(c[1]*Math.PI/180),q[1]-p[1])*180/Math.PI;const dif=rumbo===null?0:((quiero-rumbo+540)%360)-180;rumbo=rumbo===null||seco?quiero:rumbo+dif*.04;
      map.jumpTo({center:c,zoom:S.zoom??zoomBase(),pitch:reduce.matches?0:S.pitch,bearing:rumbo+S.giro});
    }
    async function monta(){
      if(map||pedido)return;pedido=true;
      try{
        const linea={'line-cap':'round','line-join':'round'},M=await mapaGris(lienzo,{bounds:limites(S.z?S.z.g:[[-9.4,36],[3.3,43.8]]),maxPitch:70,dragRotate:true,
          fuentes:{relieve:RELIEVE,foto:{type:'raster',tiles:[FOTO],tileSize:256,maxzoom:18,attribution:'© IGN · SCNE (CC BY 4.0)'},ruta:{type:'geojson',lineMetrics:true,data:{type:'FeatureCollection',features:[]}}},
          abajo:[{id:'foto',type:'raster',source:'foto',layout:{visibility:'none'}}],
          medio:[{id:'r0',type:'line',source:'ruta',layout:linea,paint:{'line-color':'#fff','line-width':9,'line-opacity':.95}},{id:'r1',type:'line',source:'ruta',layout:linea,paint:{'line-color':'#1c1c1c','line-width':4.5}},
            {id:'r2',type:'line',source:'ruta',layout:{'line-join':'round'},paint:{'line-width':4.5,'line-gradient':tramoHecho(0)}}]});
        map=M.map;ml=M.ml;fondo0=M.fondo;sinRepetir=M.sinRepetir;listo=true;caja.classList.add('ok');
        // Si la persona mueve el mapa mientras sigue a un tren, se respeta su giro, su inclinación y su zoom.
        map.on('movestart',e=>{if(e.originalEvent)S.mano=true;});
        map.on('moveend',e=>{if(S.mano&&e.originalEvent){S.mano=false;if(S.camara!=='todo'){S.giro=map.getBearing()-(rumbo||0);S.zoom=map.getZoom();S.pitch=map.getPitch();}}rotulos();});
        let ult=0;map.on('move',()=>{const a=performance.now();if(a-ult>140){ult=a;rotulos();}});
        const disco=(cls,t)=>{const e=el('div','an-disco '+cls);e.setAttribute('role','img');e.setAttribute('aria-label',t);e.append(el('span',null,t));return new ml.Marker({element:e});};
        trenes={real:disco('real','Hoy'),tuyo:disco('tuyo','Tu tren')};fondo();dibuja();
      }catch(e){console.error('carrera',e);map=null;listo=false;lienzo.replaceChildren(el('p','an-carga','El navegador no puede dibujar el mapa (necesita WebGL). El perfil de abajo enseña la misma carrera.'));caja.classList.add('sin');}
    }
    const tramoHecho=f=>['step',['line-progress'],COLOR[S.camara==='tuyo'?'tuyo':'real'],Math.max(1e-5,Math.min(.99999,f)),'rgba(255,255,255,0)'];

    /* Nombre de cada parada encima de su círculo. Si dos se pisan, uno sube con un tallo; si no cabe, vuelve al acercar el mapa. */
    function rotulos(){
      if(!listo||!marcas.length)return;const W=lienzo.clientWidth,H=lienzo.clientHeight,oc=[],m=marcas.filter(x=>x.i!==undefined).map(x=>({...x,p:map.project(x.m.getLngLat())})).filter(x=>x.p.x>-60&&x.p.x<W+60&&x.p.y>0&&x.p.y<H+80);
      m.sort((a,b)=>b.ext-a.ext||a.p.y-b.p.y);
      for(const x of m){const an=x.an||(x.an=x.s.offsetWidth||x.t.length*8);marcas[x.k].an=an;let n=0;
        // Un nombre que se sale por el borde se mete hacia dentro; el círculo no se mueve.
        const dx=Math.max(an/2+6,Math.min(W-an/2-6,x.p.x))-x.p.x,cx=x.p.x+dx;
        for(;n<7;n++){const y=x.p.y-12-n*19,q=[cx-an/2-3,y-19,cx+an/2+3,y];if(!oc.some(o=>q[0]<o[2]&&q[2]>o[0]&&q[1]<o[3]&&q[3]>o[1])){oc.push(q);break;}}
        x.e.classList.toggle('muda',n===7);x.e.style.setProperty('--dx',dx.toFixed(1)+'px');x.e.style.setProperty('--alto',(n===7?0:n*19)+'px');oc.push([x.p.x-6,x.p.y-6,x.p.x+6,x.p.y+6]);}
    }
    function limpia(){marcas.filter(m=>m.adel).forEach(m=>m.m.remove());marcas=marcas.filter(m=>!m.adel);avi.hidden=globo.hidden=true;S.vistos=S.espera=0;S.van={real:0,tuyo:0};marcas.forEach(m=>m.e?.classList.remove('hecha'));celdas.flat().forEach(c=>c.classList.remove('ya'));P?.repaint();}
    const nomP=i=>estacion(S.nom(S.z.p[i][0]));
    function dibuja(){
      if(!S.z?.p||!listo)return;
      map.getSource('ruta').setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:S.z.g}});for(const m of marcas)m.m.remove();const n=S.z.p.length-1;
      sinRepetir(S.z.p.map((_,i)=>nomP(i)));marcas=S.z.p.map((q,i)=>{const ext=!i||i===n?1:0,e=el('div','an-parada'+(ext?' ext':'')),t=nomP(i),s=el('span',null,t);e.setAttribute('role','img');e.setAttribute('aria-label',t);e.append(s,el('i'));
        return {i,k:i,ext,t,e,s,m:new ml.Marker({element:e,anchor:'bottom',offset:[0,6]}).setLngLat(S.z.en(q[1])).addTo(map)};});
      for(const k of ['real','tuyo'])trenes[k].setLngLat(S.z.g[0]).addTo(map);encuadra(false);rotulos();
    }

    /* Perfil del terreno, como el de una etapa ciclista: las paradas y los dos trenes, a la vista aunque la cámara siga a uno. */
    const conG=aviso(perfil);
    P=responsive(perfil,w=>{
      const H=178,L=6,D=6,A=62,B=H-24,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'an-perfil-s','aria-hidden':'true'});if(!S.z?.p)return s;
      const K=S.ruta.km,X=k=>L+(w-L-D)*k/K,al=(S.alt||[]).filter(v=>v!==null),mx=Math.max(400,...al),Y=v=>B-(B-A)*(v||0)/mx,n=S.alt?S.alt.length-1:1,pts=S.alt?S.alt.map((v,i)=>[X(K*i/n),Y(v)]):[[X(0),B],[X(K),B]];
      const linea='M'+pts.map(q=>q[0].toFixed(1)+','+q[1].toFixed(1)).join('L'),area=linea+`L${X(K)},${B}L${X(0)},${B}Z`,cp=svg('clipPath',{id:'an-hecho'}),r=svg('rect',{x:0,y:0,width:0,height:H});cp.append(r);
      s.append(cp,svg('path',{d:area,class:'t'}),svg('path',{d:area,class:'th','clip-path':'url(#an-hecho)'}),svg('path',{d:linea,class:'tl'}));
      for(let k=0,p=[10,20,25,50,100,200].find(x=>K/x<=(w<520?4:9))||200;k<=K;k+=p)s.append(svg('text',{x:X(k),y:H-6,'text-anchor':k?X(k)>w-24?'end':'middle':'start'},fmt(k)+(k?'':' km')));
      const fin=[-99,-99,-99],m=S.z.p.length-1;
      const pon=i=>{const x=X(S.z.p[i][1]),t=nomP(i),an=t.length*6.7,a=Math.max(0,Math.min(w-an,x-an/2)),ultimo=i===m,tope=w-nomP(m).length*6.7-10;let f=-1;
        for(let j=0;j<3&&f<0;j++)if(fin[j]<a-7&&(ultimo||j||a+an<tope))f=j;
        s.append(svg('line',{x1:x,x2:x,y1:f<0?A-6:f*17+16,y2:B,class:'p'}));if(f>=0){fin[f]=a+an;s.append(svg('text',{x:a,y:f*17+12,class:'pn'+(i&&!ultimo?'':' ext')},t));}};
      S.z.p.forEach((_,i)=>pon(i));
      const g={};for(const k of ['tuyo','real']){g[k]=svg('g',{class:'tren '+k});g[k].append(svg('line',{y1:A-8,y2:B}),svg('circle',{r:7,cy:0}));s.append(g[k]);}
      P&&(P.mueve=(k,km)=>{const i=n*km/K,y=S.alt?Y(S.alt[Math.round(i)]):B;g[k].setAttribute('transform',`translate(${X(km).toFixed(1)},0)`);g[k].lastChild.setAttribute('cy',y.toFixed(1));if(k===(S.camara==='tuyo'?'tuyo':'real'))r.setAttribute('width',X(km));});
      queueMicrotask(()=>{if(P?.mueve&&S.Q)for(const [k,p] of [['real',S.z.p],['tuyo',S.Q]])P.mueve(k,MD.posicion(p,S.t).km);});
      return s;
    },'Perfil del terreno por donde va la ruta, con sus paradas y la posición de los dos trenes');
    perfil.addEventListener('pointermove',e=>{if(!S.z?.p)return;const b=perfil.getBoundingClientRect(),w=b.width,x=e.clientX-b.left,km=Math.max(0,Math.min(S.ruta.km,S.ruta.km*(x-6)/(w-12))),a=S.alt?.[Math.round((S.alt.length-1)*km/S.ruta.km)];
      if(!conG.el.isConnected)perfil.append(conG.el);conG.pon(x,60,['Km '+fmt(km)+' · '+S.z.donde(km),...(a===null||a===undefined?[]:['Terreno a unos '+fmt(Math.round(a/10)*10)+' m de altitud'])]);});
    perfil.addEventListener('pointerleave',()=>conG.quita());

    const cual=q=>q==='real'?'el tren de hoy':'tu tren';
    function marcaAdel(a){
      const donde=a.parada?'la parada de '+nomP(a.parada):S.z.donde(a.km),t=`${a.quien==='real'?'El de hoy':'Tu tren'} adelanta en ${donde} (km ${fmt(a.km)})`;
      avi.textContent=t;avi.hidden=false;clearTimeout(S.reloj);S.reloj=setTimeout(()=>{avi.hidden=true;},4500);avi.className='an-pista-aviso '+a.quien;
      if(listo){const m=el('div','an-cruce '+a.quien),n=`Adelanta ${cual(a.quien)} · km ${fmt(a.km)}`;m.setAttribute('role','img');m.setAttribute('aria-label',n);m.append(el('span',null,n));
        marcas.push({adel:true,m:new ml.Marker({element:m,anchor:'top',offset:[0,14]}).setLngLat(S.z.en(a.km)).addTo(map)});}
    }
    /* Parada superada: bocadillo sobre el tren al que sigue la cámara. */
    function logro(k,x){
      const n=S.z.p.length-1,fin=x.i===n,o=S.paso[k==='real'?'tuyo':'real'][x.i-1],d=o.t-x.t,cab=el('p','cab'),pips=el('span','pips'),dl=el('dl');
      cab.append(el('i',null,'✓'),fin?'Destino':x.para?`Parada ${x.i} de ${n-1}`:`Paso ${x.i} de ${n-1}`);if(n<=16)for(let i=1;i<=n;i++)pips.append(el('i',i<=x.i?'si':null));
      for(const [t,v] of [['De viaje',dur(x.t)],[fin?'Paradas hechas':'Se para',fin?fmt(S.paso[k].filter(y=>y.para).length-1):x.para?x.quieto?quieto(x.quieto):'Menos de 1 min':'No para'],['Recorrido',fmt(x.km)+' km']]){const c=el('div');c.append(el('dt',null,t),el('dd',null,v));dl.append(c);}
      const pie=el('p','pie '+(d>0?'gana':'pierde'),Math.abs(d)<.5?'Los dos llegan a la vez':`${fmt(Math.max(1,Math.abs(d)))} min ${d>0?'antes':'después'} que ${cual(k==='real'?'tuyo':'real')}`);
      globo.className='an-logro '+k;globo.replaceChildren(cab,el('strong','est',nomP(x.i)),pips,dl,pie);globo.hidden=true;void globo.offsetWidth;globo.hidden=false;clearTimeout(S.relojG);if(!fin)S.relojG=setTimeout(()=>{globo.hidden=true;},4200);
      // El reloj se detiene un momento en cada parada, para poder leerla; con muchas paradas, menos.
      if(!fin&&x.para)S.espera=performance.now()+1000*Math.min(1.8,16/n);
    }
    function avanza(k,seguido){
      const L=S.paso[k];let x=null;while(S.van[k]<L.length&&L[S.van[k]].t<=S.t+1e-6){x=L[S.van[k]++];celdas[x.i]?.[k==='real'?0:1]?.classList.add('ya');if(seguido)marcas.find(m=>m.i===x.i)?.e.classList.add('hecha');}
      if(x&&S.camara===k&&S.corre)logro(k,x);
    }
    function pinta(fuerza){
      const z=S.z;if(!z?.p)return;const R={real:MD.posicion(z.p,S.t),tuyo:MD.posicion(S.Q,S.t)},ahora=performance.now(),sig=S.camara==='tuyo'?'tuyo':'real';
      if(listo){for(const k of ['real','tuyo'])trenes[k].setLngLat(z.en(R[k].km));if(S.camara!=='todo')sigueA(fuerza);}
      for(const k of ['real','tuyo']){P?.mueve?.(k,R[k].km);avanza(k,k===sig);}while(S.vistos<S.adel.length&&S.adel[S.vistos].t<=S.t)marcaAdel(S.adel[S.vistos++]);
      if(!fuerza&&ahora-ultimo<120)return;ultimo=ahora;if(listo)map.setPaintProperty('r2','line-gradient',tramoHecho(R[sig].km/S.ruta.km));
      const d=R.real.km-R.tuyo.km,del=Math.abs(d)<.5?null:d>0?'real':'tuyo',fines={real:z.p.at(-1)[2]-z.p[0][3],tuyo:S.Q.at(-1)[2]};
      reloj.textContent=S.t?dur(S.t):'En la salida';F.real.a.textContent='Hoy · '+S.ruta.marca;
      const llegan=S.t>=fines.real&&S.t>=fines.tuyo,gana=llegan?Math.abs(fines.real-fines.tuyo)<.5?null:fines.real<fines.tuyo?'real':'tuyo':del;
      for(const k of ['real','tuyo']){const f=F[k],r=R[k],ya=S.t>=fines[k],paradoEn=k==='real'||S.para?r.parada:null;
        f.d.classList.toggle('va',gana===k);f.d.style.order=gana&&gana!==k?2:1;f.pos.textContent=gana?gana===k?'1':'2':'–';
        f.k.textContent=!S.t?'':ya?dur(fines[k]):fmt(r.kmh)+' km/h';f.q.textContent=!S.t?k==='real'?'Sale a las '+AN.hm(z.p[0][3]):S.para?'Para donde el de hoy':'No para':ya?'Ha llegado':paradoEn?'Parado en '+nomP(paradoEn):'Por '+z.donde(r.km);
        f.g.textContent=!S.t||!gana?'':gana===k?'Primero':llegan?'+'+dur(Math.abs(fines.real-fines.tuyo)):'a '+fmt(Math.abs(d))+' km';}
      if(!S.t)lugar.textContent='Pulsa «Aceptar y salir»: salen los dos a la vez.';
      else{const km=R[sig].km,pr=S.paso[sig].find(x=>x.t>S.t),a=S.alt?.[Math.round((S.alt.length-1)*km/S.ruta.km)];
        lugar.replaceChildren(...(pr?[el('span',null,(pr.i===z.p.length-1?'Destino':'Siguiente')+(S.camara==='todo'?' del de hoy':'')),
          el('b',null,nomP(pr.i)),el('span',null,`a ${fmt(pr.km-km)} km y ${dur(Math.max(0,pr.t-S.t))}`)]:[el('b',null,'Fin del viaje')]),
          ...(a===null||a===undefined?[]:[el('span','alt','Altitud: '+fmt(Math.round(a/10)*10)+' m')]));}
    }
    function resumen(){
      fin.hidden=false;const z=S.z;if(!z?.p){fin.textContent='Este tren no tiene un horario con paradas que se pueda dibujar.';return;}
      const tr=z.p.at(-1)[2]-z.p[0][3],t2=Math.round(S.Q.at(-1)[2]),d=tr-t2,n=S.adel.length,donde=a=>a.parada?'en la parada de '+nomP(a.parada):'cerca de '+z.donde(a.km);
      fin.textContent=(d>0?`Gana tu tren por ${dur(d)}`:d<0?`Gana el de hoy por ${dur(-d)}`:'Llegan a la vez')+` (${dur(t2)} el tuyo, ${dur(tr)} el de hoy). `+
        (n?S.adel.slice(0,4).map((a,i)=>`${i?'Después':'Primero'} adelanta ${cual(a.quien)} ${donde(a)}, en el km ${fmt(a.km)}`).join('. ')+(n>4?` y así ${n} veces en total.`:'.'):'Nadie adelanta: el que sale más rápido va delante todo el viaje.');
    }
    /* Paso por cada parada, como los parciales de una carrera. */
    function parciales(){
      celdas=[];if(!S.z?.p){pasos.replaceChildren();return;}
      const rows=S.paso.real.map((x,j)=>({x,y:S.paso.tuyo[j]})),n=S.z.p.length-1;
      const t=tabla([{label:'Parada',get:r=>nomP(r.x.i)},{label:'Km',n:true,opt:true,get:r=>r.x.km},{label:'Hoy llega a los',n:true,get:r=>dur(r.x.t)},{label:'Hoy se para',n:true,opt:true,get:r=>r.x.i===n?'Destino':r.x.quieto?quieto(r.x.quieto):'Menos de 1 min'},
        {label:S.para?'Tu tren llega a los':'Tu tren pasa a los',n:true,get:r=>dur(r.y.t)},
        {label:'Va delante',get:r=>{const d=r.x.t-r.y.t;return Math.abs(d)<.5?'A la par':(d>0?'Tu tren':'El de hoy')+', por '+dur(Math.abs(d));}}],rows,{caption:'Minutos de viaje al llegar a cada parada',alto:rows.length>9});
      t.querySelectorAll('tbody tr').forEach((tr,j)=>{celdas[j+1]=[tr.children[2],tr.children[4]];});pasos.replaceChildren(el('h4','an-h4','Tiempo de viaje en cada parada'),t);
    }
    const rotulo=()=>{sale.textContent=S.corre?'Pausa':!S.t?'Aceptar y salir':S.t>=S.tope?'Repetir la carrera':'Seguir';};
    function para(){S.corre=false;rotulo();}
    function sigue(){S.corre=true;prev=performance.now();rotulo();requestAnimationFrame(paso);}
    function empieza(){if(!S.z?.p)return;S.t=0;limpia();rumbo=null;fin.hidden=true;if(caja.getBoundingClientRect().top<0||caja.getBoundingClientRect().bottom>innerHeight)caja.scrollIntoView({block:'center',behavior:reduce.matches?'instant':'smooth'});sigue();}
    function paso(ahora){if(!S.corre)return;if(ahora<S.espera){prev=ahora;return void requestAnimationFrame(paso);}
      S.t=Math.min(S.tope,S.t+Math.min(.1,Math.max(0,ahora-prev)/1000)*S.tope/S.seg);prev=ahora;if(!caja.isConnected)return;const u=S.t>=S.tope;pinta(u);if(u){para();resumen();}else requestAnimationFrame(paso);}
    return {nodos:[mandos,caja,perfil,fin,pasos],monta,
      pon(ruta,z,v,nom,conParadas){
        const otra0=ruta!==S.ruta||z!==S.z,ok=!!z?.p;Object.assign(S,{ruta,z,v,nom,para:conParadas});para();S.t=0;
        if(otra0){S.alt=null;if(z)altitudes(z,ruta.km).then(a=>{if(S.z===z){S.alt=a.some(x=>x!==null)?a:null;P.repaint();}});}
        if(ok){S.Q=MD.tuTren(z.p,v,conParadas);S.adel=MD.adelantamientos(z.p,S.Q);S.tope=Math.max(z.p.at(-1)[2]-z.p[0][3],S.Q.at(-1)[2]);const n=z.p.length-1;
          S.paso.real=z.p.slice(1).map((q,j)=>({i:j+1,km:q[1],t:q[2]-z.p[0][3],quieto:q[3]-q[2],para:true}));S.paso.tuyo=S.paso.real.map(x=>({...x,t:MD.llegaA(S.Q,x.km),para:conParadas||x.i===n,quieto:conParadas?x.quieto:0}));
        }else{S.adel=[];S.Q=null;S.paso={real:[],tuyo:[]};}
        parciales();limpia();caja.hidden=!z;perfil.hidden=pasos.hidden=!ok;sale.disabled=!ok;if(otra0)dibuja();pinta(true);rotulo();resumen();}};
  }

  function s2(D){
    const V=D.velocidad,TODAS=V.rutas,DEF=190,vmax=Math.ceil(Math.max(...TODAS.map(r=>r.kmh))/10)*10+5,vmin=Math.floor(Math.min(...TODAS.map(r=>r.kmh))/10)*10;
    let goal=DEF,fam='',para=false,R=TODAS,sel=TODAS.find(r=>/^Madrid.*A Coruña$/.test(r.n))||TODAS.find(r=>/^Madrid.*Barcelona-Sants$/.test(r.n))||TODAS[0],puntos=[],REC=null,ZS=null;
    const r=range('s2-v',{label:'Tu tren va siempre a',min:Math.max(40,vmin),max:210,step:5,value:DEF,unit:'km/h',scale:[Math.max(40,vmin)+' km/h','210 km/h']});
    const fs=lista('s2-f','Servicio',[['','Todos'],...SERV.map(f=>[f,f])],''),
      ops=()=>SERV.filter(f=>!fam||f===fam).map(f=>({grupo:f,ops:TODAS.map((x,i)=>[i,x]).filter(([,x])=>x.fam===f).sort((a,b)=>a[1].n.localeCompare(b[1].n,'es')).map(([i,x])=>[i,rutaCorta(x.n)+' · '+x.marca])})).filter(g=>g.ops.length);
    const rs=lista('s2-r','Tren de verdad',ops(),TODAS.indexOf(sel)),sp=segmentos('Paradas de tu tren',[['no','No para'],['si','Para donde el de hoy']],'no',v=>{para=v==='si';draw();}),bp=el('div','an-filtro');
    bp.append(el('span',null,'Paradas de tu tren'),sp.box);$('#s2-panel').replaceChildren(fs.box,rs.box,r.box,bp);
    const c=$('#s2-chart'),P=pista(),tit=el('h3'),sub=el('p','sub');c.replaceChildren(tit,sub,...P.nodos);
    const cargando=el('p','cb-note','Cargando el recorrido…');c.append(cargando);
    const c2=$('#s2-todas'),caja=el('div','an-rel'),res=el('p','an-read');res.setAttribute('aria-live','polite');
    c2.replaceChildren(el('h3',null,'Todas las rutas, de la más lenta a la más rápida'),el('p','sub','Cada punto es una ruta. A la derecha de la raya, las que ganan a tu tren si no para. Pasa el ratón para ver cuál es y pulsa para ponerla en la carrera.'),caja,res);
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
      tit.textContent=rutaCorta(sel.n);
      sub.textContent=`${fmt(sel.km)} km de vía. El de hoy, ${sel.marca}, tarda ${dur(sel.min)}: ${sel.kmh} km/h de media con sus paradas. El tuyo va siempre a ${goal} km/h y ${para?'para en las mismas estaciones y los mismos minutos':'no para'}.`;
      if(REC){if(ZS?.i!==i)ZS={i,z:trazado(REC,i,sel.km)};const z=ZS.z;cargando.hidden=!!z?.p;
        cargando.textContent=z?z.p?'':'No hay un tren de ese miércoles que cubra la ruta entera para dibujar la carrera.':'No hay un trazado continuo para dibujar esta ruta. Elige otra para ver la carrera.';P.pon(sel,z,goal,e=>REC.estaciones[e][0],para);}
      const ok=R.filter(x=>x.kmh>goal).length;res.replaceChildren('A ',el('strong',null,goal+' km/h'),' y sin parar, tu tren pierde contra ',el('strong',null,`${ok} de ${R.length}`),' rutas y gana al resto.');
    };
    r.inp.addEventListener('input',draw);rs.sel.addEventListener('change',()=>{sel=TODAS[+rs.valor];draw();});
    fs.sel.addEventListener('change',()=>{fam=fs.valor;R=TODAS.filter(x=>!fam||x.fam===fam);if(!R.includes(sel))sel=[...R].sort((a,b)=>b.trenes-a.trenes)[0];rs.pon(ops(),TODAS.indexOf(sel));draw();});
    draw();
    cercaDe(c,()=>AN.recorridos().then(x=>{REC=x;draw();return P.monta();}).catch(e=>{console.error('recorridos',e);cargando.textContent='No se ha podido cargar el recorrido. Recarga la página para reintentar.';}));
    c.append(note('El tren de hoy sale, para y llega a las horas de su horario; entre dos paradas va a la velocidad media de ese tramo, porque el horario no dice más. Tu tren arranca y frena al instante, así que en la realidad tardaría algo más. '
      +'Si sigues a un tren, el reloj se detiene un momento en cada parada para que la leas. La altitud es la del terreno, no la de la vía: en un túnel, el tren va por debajo. En el mapa gris, las manchas oscuras son zonas de población.'));
    c2.append(note('La velocidad es la media de una estación a otra, con las paradas incluidas. Es de alta velocidad la ruta que hace por esa vía el 80 % de sus km o más; convencional, menos del 20 %.'),
      dataTable([{label:'Ruta',get:x=>rutaCorta(x.n)},{label:'Marca',key:'marca',opt:true},{label:'Vía',key:'tipo',opt:true},{label:'Km',key:'km',n:true},{label:'Duración',n:true,get:x=>dur(x.min),opt:true},{label:'Km/h',key:'kmh',n:true},{label:'Trenes al día',key:'trenes',n:true,
        opt:true}],TODAS,'Velocidad media de cada ruta (un sentido)'));
  }
  AN.secciones.splice(1,0,[s2,'velocidad','s2-chart']);
})();
