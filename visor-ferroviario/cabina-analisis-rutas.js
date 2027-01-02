/* Análisis de la oferta, sección 3: los rodeos. La vía frente a la línea recta en un mapa cuadrado y el mismo viaje en otros medios.
   Trazado y mapa gris: AN.geo (cabina-analisis-geo.js). Tiempos por carretera, a pie y en bicicleta: capas/analisis-mercado.json. */
(function(){
  'use strict';
  const {$,el,svg,fmt,dur,plural,ciudad,estacion,rutaCorta,note,legend,responsive,lista,buscador,boton,tabla,SERV}=window.AN,MD=window.AN_MODELO,{trazado,limites,cercaDe,mapaGris}=window.AN.geo;

  /* Iconos de los medios: Material Icons, de Google (Apache 2.0). */
  const ICONO={
    avion:'M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z',
    coche:'M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99z'
      +'M6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z',
    bus:'M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10z'
      +'m3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z',
    tren:'M12 2c-4 0-8 .5-8 4v9.5C4 17.43 5.57 19 7.5 19L6 20.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 19c1.93 0 3.5-1.57 3.5-3.5V6c0-3.5-3.58-4-8-4zM7.5 17c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5'
      +'S8.33 17 7.5 17zm3.5-7H6V6h5v4zm2 0V6h5v4h-5zm3.5 7c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
    pie:'M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9L7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7z',
    bici:'M15.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM5 12c-2.8 0-5 2.2-5 5s2.2 5 5 5 5-2.2 5-5-2.2-5-5-5zm0 8.5c-1.9 0-3.5-1.6-3.5-3.5s1.6-3.5 3.5-3.5 3.5 1.6 3.5 3.5-1.6 3.5-3.5 3.5z'
      +'m5.8-10l2.4-2.4.8.8c1.3 1.3 3 2.1 5.1 2.1V9c-1.5 0-2.7-.6-3.6-1.5l-1.9-1.9c-.5-.4-1-.6-1.6-.6s-1.1.2-1.4.6L7.8 8.4c-.4.4-.6.9-.6 1.4 0 .6.2 1.1.6 1.4L11 14v5h2v-6.2l-2.2-2.3z'
      +'M19 12c-2.8 0-5 2.2-5 5s2.2 5 5 5 5-2.2 5-5-2.2-5-5-5zm0 8.5c-1.9 0-3.5-1.6-3.5-3.5s1.6-3.5 3.5-3.5 3.5 1.6 3.5 3.5-1.6 3.5-3.5 3.5z'};
  const icono=k=>{const s=svg('svg',{viewBox:'0 0 24 24',width:24,height:24,'aria-hidden':'true',class:'an-ico'});s.append(svg('path',{d:ICONO[k]}));return s;};
  /* Los seis medios, siempre en el mismo orden. */
  const MEDIOS=[['avion','Avión'],['coche','Coche'],['bus','Autobús'],['tren','Tren'],['pie','Andando'],['bici','Bicicleta']];

  /* Respaldo sin WebGL, en SVG: solo la zona de la ruta, con las provincias de fondo, la vía y la línea recta. */
  function mapaRuta(w,REC,g){
    const [a,b,c,d]=limites(g),kx=Math.cos((b+d)/2*Math.PI/180),dx=Math.max((c-a)*kx,.25),dy=Math.max(d-b,.25),H=Math.round(Math.max(300,Math.min(w<520?380:480,w*dy/dx+90))),m=w<520?34:56,e=Math.min((w-2*m)/dx,(H-2*m)/dy),X=x=>w/2+(x-(a+c)/2)*kx*e,Y=y=>H/2-(y-(b+d)/2)*e;
    const s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart an-mapita','aria-hidden':'true'}),cam=(p,cierra)=>p.map((q,i)=>(i?'L':'M')+X(q[0]).toFixed(1)+','+Y(q[1]).toFixed(1)).join('')+(cierra?'Z':'');
    let dib='';for(const [,rs] of REC.provincias)for(const r of rs){const [x0,y0,x1,y1]=limites(r);if(X(x1)<0||X(x0)>w||Y(y1)>H||Y(y0)<0)continue;dib+=cam(r,1);}
    s.append(svg('path',{d:dib,class:'prov'}));const p0=g[0],p1=g.at(-1),A=[X(p0[0]),Y(p0[1])],B=[X(p1[0]),Y(p1[1])],oc=[];
    const libre=(x,y,t)=>{const an=t.length*7.2,q=[x-4,y-14,x+an+4,y+5];if(q[2]>w||q[0]<0||q[1]<0||q[3]>H||oc.some(o=>q[0]<o[2]&&q[2]>o[0]&&q[1]<o[3]&&q[3]>o[1]))return false;oc.push(q);return true;};
    s.append(svg('path',{d:cam(g),class:'via-b'}),svg('path',{d:cam(g),class:'via'}),svg('line',{x1:A[0],y1:A[1],x2:B[0],y2:B[1],class:'recta'}));
    return {s,A,B,libre,X,Y,w,H};
  }

  /* Mapa cuadrado de la ruta: la vía, la línea recta, los km de cada una y, en una esquina, en qué parte de España está. */
  function mapaRodeo(caja){
    let M=null,marcas=[],pedido=null,falla=false;const lienzo=el('div','an-lienzo'),mini=el('div','an-mini'),mas=el('div','an-zoom');
    for(const [t,n,z] of [['+','Acercar',1],['−','Alejar',-1]]){const b=boton(t,()=>M&&M.map.easeTo({zoom:M.map.getZoom()+z*.8,duration:250}),'z');b.setAttribute('aria-label',n);mas.append(b);}
    caja.append(lienzo,mas,mini);
    const pide=()=>pedido||(pedido=mapaGris(lienzo,{bounds:[[-9.4,36],[3.3,43.8]],dragRotate:false,pitchWithRotate:false,
      fuentes:{via:{type:'geojson',data:{type:'FeatureCollection',features:[]}},recta:{type:'geojson',data:{type:'FeatureCollection',features:[]}}},
      medio:[{id:'v0',type:'line',source:'via',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':9}},{id:'v1',type:'line',source:'via',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#c2610f','line-width':5}},
        {id:'l0',type:'line',source:'recta',paint:{'line-color':'#fff','line-width':6}},{id:'l1',type:'line',source:'recta',paint:{'line-color':'#111','line-width':3,'line-dasharray':[2,1.4]}}]}).then(x=>{M=x;x.map.touchZoomRotate.disableRotation();return x;}));
    const chapa=(cls,t)=>{const e=el('div',cls);e.setAttribute('role','img');e.setAttribute('aria-label',t);e.append(el('span',null,t));return e;};
    function silueta(REC,[a,b,c,d]){
      const X=x=>(x+9.4)*9.6,Y=y=>(43.9-y)*12.4,s=svg('svg',{viewBox:'0 0 124 100','aria-hidden':'true'});let dib='';
      for(const [,rs] of REC.provincias)for(const r of rs)dib+=r.map((q,i)=>(i?'L':'M')+X(q[0]).toFixed(1)+','+Y(q[1]).toFixed(1)).join('')+'Z';
      const w=Math.max(7,X(c)-X(a)),h=Math.max(7,Y(b)-Y(d)),x=(X(a)+X(c)-w)/2,y=(Y(b)+Y(d)-h)/2;
      s.append(svg('path',{d:dib,class:'pais'}),svg('rect',{x:x-2,y:y-2,width:w+4,height:h+4,class:'zona'}));mini.replaceChildren(s);
    }
    return {async pon(REC,z,x){
      caja.setAttribute('aria-label',`Mapa de ${rutaCorta(x.n)}: ${fmt(x.recta)} km en línea recta y ${fmt(x.km)} km por la vía`);
      const [o,f]=x.n.split(' → ').map(estacion),caj=limites(z.g);silueta(REC,caj);
      if(falla)return respaldo(REC,z,o,f);
      try{await pide();}catch(e){console.error('mapa de rodeos',e);falla=true;return respaldo(REC,z,o,f);}
      M.sinRepetir([o,f]);const {map,ml}=M,A=z.g[0],B=z.g.at(-1),pon=(id,c)=>map.getSource(id).setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:c}});
      map.resize();pon('via',z.g);pon('recta',[A,B]);for(const m of marcas)m.remove();marcas=[];
      map.fitBounds([[caj[0],caj[1]],[caj[2],caj[3]]],{padding:{left:76,right:76,top:70,bottom:80},duration:0,maxZoom:11});
      // Los km de la vía, donde más se aparta de la recta, y los de la recta en su mitad, cada uno hacia su lado.
      const p=map.project(A),q=map.project(B),L=Math.hypot(q.x-p.x,q.y-p.y)||1,lado=c=>((q.x-p.x)*(c.y-p.y)-(q.y-p.y)*(c.x-p.x))/L;let lejos=z.g[z.g.length>>1],dm=0;
      for(const g of z.g){const d=lado(map.project(g));if(Math.abs(d)>Math.abs(dm)){dm=d;lejos=g;}}
      const s=dm<0?-1:1,nx=-(q.y-p.y)/L*s,ny=(q.x-p.x)/L*s,mas=(e,c,op)=>marcas.push(new ml.Marker({element:e,...op}).setLngLat(c).addTo(map)),W=lienzo.clientWidth,
        fuera=(c,k,an)=>{const u=map.project(c),x=u.x+nx*k*(1+Math.abs(nx)*1.6);return {offset:[Math.max(an,Math.min(W-an,x))-u.x,ny*k]};},mitad=[(A[0]+B[0])/2,(A[1]+B[1])/2];
      mas(chapa('an-km via',fmt(x.km)+' km por la vía'),lejos,fuera(lejos,26,84));mas(chapa('an-km recta',fmt(x.recta)+' km en recta'),mitad,fuera(mitad,-26,74));
      const arriba=p.y<=q.y;for(const [c,t,up] of [[A,o,arriba],[B,f,!arriba]]){const e=chapa('an-cabo'+(up?'':' ab'),t);mas(e,c,{anchor:up?'bottom':'top',offset:[0,up?8:-8]});}
    }};
    function respaldo(REC,z,o,f){const R=mapaRuta(Math.max(280,caja.clientWidth),REC,z.g);for(const [p,t] of [[R.A,o],[R.B,f]])R.s.append(svg('circle',{cx:p[0],cy:p[1],r:6.5,class:'dot'}),svg('text',{x:Math.max(60,Math.min(R.w-60,p[0])),y:p[1]-12,'text-anchor':'middle',class:'lab an-halo'},t));
      lienzo.replaceChildren(R.s);mini.hidden=mas.hidden=true;}
  }

  function rodeo(D){
    const L=D.rodeo.lista.map(x=>({...x,extra:x.km-x.recta,mas:x.kmh?(x.km-x.recta)/x.kmh*60:null})),VR=D.velocidad.rutas,F={fam:'',tipo:'',dist:'',min:3,q:''};
    let sel=null,REC=null,MER=null;
    const sin=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const dib=$('#c-rodeo'),c=$('#c-rodeo-tabla'),tit=el('h3'),clave=el('div','an-clave'),mapa=el('div','an-cuadro'),aviso=el('p','an-carga2','Cargando el mapa…'),med=el('div','an-medios'),tb=el('div'),cab=el('p','an-read'),dos=el('div','an-dos an-mitad'),iz=el('div'),de=el('div');
    cab.setAttribute('aria-live','polite');clave.setAttribute('aria-live','polite');mapa.setAttribute('role','group');
    iz.append(aviso,mapa);de.append(el('h4','an-h4','El mismo viaje en otros medios'),med);dos.append(iz,de);dib.replaceChildren(tit,clave,dos);
    const MAPA=mapaRodeo(mapa);
    const dibuja=()=>{if(!REC||!sel)return;const z=trazado(REC,sel.i,sel.km);mapa.hidden=!z;aviso.hidden=!!z;aviso.textContent='Esta ruta no tiene un trazado continuo que dibujar.';if(z)MAPA.pon(REC,z,sel);};
    const f1s=lista('r-f','Servicio',[['','Todos'],...SERV.map(f=>[f,f])],''),f2=lista('r-t','Vía',[['','Todas'],['Alta velocidad','Alta velocidad'],['Mixta','Mixta'],['Convencional','Convencional']],''),
      f3=lista('r-d','Distancia en recta',[['','Todas'],['50-150','50–150 km'],['150-300','150–300 km'],['300-9999','Más de 300 km']],''),f4=lista('r-m','Trenes al día',[[1,'Todas'],[3,'3 o más'],[5,'5 o más'],[10,'10 o más']],3),f6=buscador('r-q','Buscar','Estación o marca');
    const tools=el('div','an-tools');tools.append(...[f1s,f2,f3,f4,f6].map(x=>x.box));
    c.replaceChildren(el('h3',null,'Elige la ruta'),tools,cab,tb);

    /* El rodeo en tres segundos: lo que sobra, en grande, y las dos distancias a la misma escala. */
    const cuenta=x=>{
      const e=Math.max(0,x.extra),g=el('div','an-clave-n'),b=el('div','an-clave-b'),M=Math.max(x.km,x.recta),fila=(t,partes,v)=>{const p=el('div','pista');p.setAttribute('aria-hidden','true');
        for(const [cls,k,txt] of partes){const s=el('span',cls);s.style.width=100*k/M+'%';if(txt)s.append(el('b',null,txt));p.append(s);}b.append(el('span','nm',t),p,el('strong',null,v));};
      if(e<1)g.append(el('strong',null,'Sin rodeo'),el('span',null,'el tren va casi en línea recta'));
      else g.append(el('strong',null,fmt(e)+' km de más'),el('span',null,x.mas?`y ${dur(x.mas)} más de viaje`:''));
      fila('En línea recta',[['recta',x.recta]],fmt(x.recta)+' km');fila('En tren',[['via',Math.min(x.km,x.recta)],['extra',e,e/M>.13?'+'+fmt(e):'']],fmt(x.km)+' km');clave.replaceChildren(g,b);
    };
    const compara=()=>{
      if(!sel)return;const r=VR[sel.i],car=MER?.carretera.pares[r.par],[o,d]=r.c,vk=o&&d&&o!==d?[o,d].sort().join('|'):null,vu=vk&&MER?.vuelos.pares[vk];
      if(!MER){med.replaceChildren(el('p','an-nada','Cargando los tiempos…'));return;}
      const xs=new Map(MD.medios(r,sel.recta,car,!!vu).map(x=>[x.k,x])),pon=(k,km,min)=>{if(km&&min)xs.set(k,{k,min,ant:0,km,est:true,lento:true});};if(car){pon('pie',car[2],car[3]);pon('bici',car[4],car[5]);}
      const tot=x=>x.min+x.ant,rap=[...xs.values()].sort((a,b)=>tot(a)-tot(b)),M=Math.max(...rap.filter(x=>!x.lento).map(tot)),ul=el('ul','an-modos');
      for(const [k,t] of MEDIOS){const x=xs.get(k),li=el('li',(k==='tren'?'tren':'')+(x===rap[0]?' gana':'')+(x?'':' sin')),ic=el('span','ic'),n=el('span','nm',t),p=el('span','pista'),v=el('span','v');ic.append(icono(k));p.setAttribute('aria-hidden','true');
        if(!x)v.append(el('small',null,k==='avion'?'Sin vuelo directo':'Sin dato'));
        else{const T=tot(x),corta=T>M*1.001,b=el('span','b'+(corta?' corta':''));b.style.width=Math.min(100,100*T/M)+'%';if(x.ant){const a=el('i');a.style.width=100*x.ant/T+'%';b.append(a);}p.append(b);if(x===rap[0])n.append(el('em',null,'El más rápido'));
          v.append(el('strong',null,(x.est?'≈ ':'')+(T>=1440?fmt(T/60)+' h':dur(T))));if(x.lento&&T>480)v.append(el('small',null,plural(Math.ceil(T/480),'día','días')+' a 8 h'));else if(x.ant)v.append(el('small',null,x.ant+' min de antelación'));}
        li.append(ic,n,p,v);ul.append(li);}
      const corta=[...xs.values()].some(x=>tot(x)>M*1.001);
      med.replaceChildren(ul,legend([['c-navy','Total viaje'],['c-ant','Tiempo de antelación']]),...(corta?[el('p','cb-note','La barra con el borde roto sigue: no cabe a la misma escala.')]:[]));
    };
    const elige=x=>{const otra=x!==sel;sel=x;tit.textContent=rutaCorta(x.n);if(otra){cuenta(x);dibuja();compara();}
      tb.querySelectorAll('tr').forEach(t=>t.classList.toggle('an-sel',t.dataset&&t.dataset.i===String(L.indexOf(x))));};
    const orden={col:'Alarga el camino',baja:true,alCambiar:()=>{draw();[...tb.querySelectorAll('.an-ord')].find(b=>b.firstChild.data===orden.col)?.focus();}};
    const draw=()=>{
      const [a,b]=F.dist?F.dist.split('-').map(Number):[0,1e9],q=sin(F.q.trim());
      const rows=L.filter(x=>(!F.fam||x.fam===F.fam)&&(!F.tipo||x.tipo===F.tipo)&&x.recta>=a&&x.recta<b&&x.trenes>=F.min&&(!q||sin(x.n+' '+x.marca).includes(q))),M=Math.max(1,...rows.map(x=>x.extra)),med0=MD.med(rows.map(x=>x.exceso));
      cab.replaceChildren(...(rows.length?[el('strong',null,plural(rows.length,'ruta','rutas')),'. La típica hace ',el('strong',null,fmt(100+med0)+' km'),' por cada 100 en línea recta. Pulsa el título de una columna para ordenar.']:['Ninguna ruta cumple los filtros.']));
      const t=tabla([{label:'Ruta',ord:x=>rutaCorta(x.n),nodo:x=>{
        const b=boton(rutaCorta(x.n),()=>{elige(x);if(dib.getBoundingClientRect().top<0)dib.scrollIntoView({block:'start',behavior:'smooth'});},'an-link');b.dataset.i=L.indexOf(x);return b;}},{label:'Servicio',ord:x=>x.marca,get:x=>x.marca,opt:true},
        {label:'En línea recta',n:true,opt:true,ord:x=>x.recta,get:x=>fmt(x.recta)+' km'},{label:'En tren',n:true,opt:true,ord:x=>x.km,get:x=>fmt(x.km)+' km'},
        {label:'Km de más',cls:'an-c-barra',ord:x=>x.extra,nodo:x=>{const d=el('div','an-celda'),p=el('span','an-barra'),s=el('span','c-extra');p.setAttribute('aria-hidden','true');s.style.width=100*Math.max(0,x.extra)/M+'%';p.append(s);d.append(p,el('strong',null,fmt(x.extra)+' km'));return d;}},
        {label:'Alarga el camino',n:true,ord:x=>x.exceso,get:x=>'un '+x.exceso+' %'},{label:'Tiempo de más',n:true,opt:true,ord:x=>x.mas,get:x=>x.mas===null?null:dur(x.mas)},{label:'Trenes al día',ord:x=>x.trenes,key:'trenes',n:true,opt:true}],rows,{caption:'Rodeo de cada ruta',alto:true,orden});
      t.querySelectorAll('tbody tr').forEach(tr=>{const b=tr.querySelector('.an-link');if(b)tr.dataset.i=b.dataset.i;});
      tb.replaceChildren(t);const primera=[...rows].sort((x,y)=>y.exceso-x.exceso)[0];
      if(rows.length&&!rows.includes(sel))elige(primera);else if(sel)elige(sel);
    };
    for(const [ctl,k,num] of [[f1s,'fam'],[f2,'tipo'],[f3,'dist'],[f4,'min',1]])ctl.sel.addEventListener('change',()=>{F[k]=num?+ctl.valor:ctl.valor;draw();});
    f6.inp.addEventListener('input',()=>{F.q=f6.inp.value;draw();});
    draw();
    cercaDe(dib,()=>{AN.recorridos().then(x=>{REC=x;dibuja();}).catch(()=>AN.fail('No se ha podido cargar el mapa de rodeos.'));AN.capa('analisis-mercado').then(x=>{MER=x;compara();}).catch(()=>{med.replaceChildren(el('p','an-nada',
      'No se han podido cargar los tiempos de los otros medios.'));});});
    dib.append(note('El tren, con el horario publicado; los minutos de más, a su velocidad media. Con ≈, estimaciones. Coche, andar y bicicleta: por carretera y caminos con OpenStreetMap (OSRM), sin tráfico ni descansos. '
      +'Avión: 40 minutos más la distancia a 780 km/h, solo donde vuelan más de 20.000 personas al año. Autobús: el coche más un 8 % y 15 minutos de paradas. La antelación es la que supone la CNMC. No cuenta llegar a la estación o al aeropuerto.'));
    c.append(note('Km de más: los que hace el tren por encima de la línea recta. «Un 83 %» quiere decir que, por cada 100 km en recta, hace 183. Rutas de 50 km en recta o más. Un rodeo grande suele ser un tren que pasa antes por otra ciudad.'));
  }
  AN.secciones.splice(2,0,[rodeo,'rodeos','c-rodeo']);
})();
