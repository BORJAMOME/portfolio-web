/* Análisis de la oferta (analisis-oferta.html) y de la demanda (analisis-demanda.html): los cuadros que pintan capas/cabina.json
   (tools/build-cabina.mjs) con las piezas de cabina-piezas.js. Este archivo lleva los indicadores de las dos páginas, la cobertura y el
   servicio; cabina-red.js, el resto. Los simuladores de las mismas páginas están en cabina-analisis*.js.
   Oferta = lo que se pone: trenes, paradas, horarios, velocidad y vía. Demanda = lo que hace el viajero: viajes, ocupación, precio y elección.
   Cada capítulo lleva el id de su tarjeta y solo se pinta en la página que la tiene.
   Universo: trenes de alta velocidad, Avant, Intercity y Regional con horario público. Cercanías no entra en ninguna cifra.
   Reglas: el título es una pregunta o el nombre de lo que se mide; la conclusión se calcula y va en su franja; el método, en el
   botón «i»; las cifras exactas, en «Ver los datos». */
(function(){
  'use strict';
  const C=window.CB,{$,el,svg,fmt,f1,pc,pc0,signed,mill,longDate,dur,plural,lugar,estacion,mide,hover,cam,a,link,card,resultado,chip,chips,datos}=C;
  const FAMS=['Alta velocidad','Avant','Intercity','Regional'],SV=['sv-av','sv-avant','sv-ic','sv-reg'];
  const MARCAS={AVE:'op-ave',Avlo:'op-avlo',OUIGO:'op-ouigo',iryo:'op-iryo'};

  const DEMANDA=document.body.dataset.pagina==='demanda';

  const visorHash=/^#(%7B|\{)/i.test(location.hash)?location.hash:'';   // solo el estado del mapa; «#red» es una sección de esta página
  for(const x of [$('#back'),$('#back-foot')])x.href='index.html'+visorHash;

  /* ════════ Indicadores ════════ */
  let nk=0;
  function kpi({label,valor,unidad,lado,sub,info,href}){
    const id='kpi-i-'+(++nk),b=el('button','cq-kpi-i','i'),pop=el('span','cq-kpi-pop',...info.map((t,i)=>el('span',i===info.length-1?'src':null,t)));
    b.type='button';b.setAttribute('aria-label','Qué mide y fuente: '+label);b.setAttribute('aria-describedby',id);pop.id=id;pop.setAttribute('role','tooltip');
    const w=el('span','cq-kpi-w',b,pop);b.addEventListener('click',()=>w.classList.toggle('open'));b.addEventListener('blur',()=>w.classList.remove('open'));
    b.addEventListener('keydown',e=>{if(e.key==='Escape')w.classList.remove('open');});
    const v=el('a','cq-kpi-v',valor,unidad?el('small',null,unidad):null);v.href=href;
    return el('div','cq-kpi',el('div','cq-kpi-h',el('span','cq-kpi-l',label),w),el('div','cq-kpi-f',v,lado?el('span','cq-kpi-lado',lado):null),el('div','cq-kpi-s',...sub));
  }
  const delta=(v,u=' %')=>el('span','cq-delta '+(v<0?'baja':'sube'),signed(v,u));
  const pintaKpis=l=>{$('#kpis').classList.add('n'+l.length);$('#kpis').replaceChildren(...l);};
  function kpisOferta(J){
    const O=J.oferta,cob=J.cobertura,u=cob.por_umbral.find(x=>x.n===10),ref='Horarios del '+longDate(O.referencia.laborable)+'.',T=O.trenes,k=O.concentracion.todos;
    const dia=(t,v)=>el('span','cq-kpi-d',t+' ',el('b',null,fmt(v)),' ',delta(Math.round(100*(v/T.lab-1))));
    const l=[
      kpi({label:'Cobertura municipal estimada',valor:fmt(u.pct),unidad:'%',lado:fmt(u.municipios)+' de '+fmt(cob.municipios)+' municipios',href:'#cobertura',sub:['con 10 o más trenes al día cerca'],
        info:['Población de la península que vive en un municipio con 10 o más trenes de larga y media distancia al día, en su término o a '+cob.radio+' km o menos de su centro.','INE, '+C.date(cob.fecha)+'. '+ref]}),
      kpi({label:'Trenes un día laborable',valor:fmt(T.lab),lado:C.fecha(O.referencia.laborable,{weekday:'short',day:'numeric',month:'short'}).replace(/[.,]/g,''),href:'#servicio',sub:[dia('Sáb.',T.sab),dia('Dom.',T.dom)],
        info:['Trenes de alta velocidad, Avant, Intercity y Regional. Cada tren cuenta una vez, pare donde pare. El día es el miércoles de la primera semana completa que cubren todos los horarios.',ref+' Renfe, OUIGO e iryo.']}),
      kpi({label:'Estaciones con tren',valor:fmt(O.estaciones_con_tren),href:'#c-pareto',sub:[el('b',null,fmt(k.n50)),' reúnen la mitad de las paradas'],
        info:['Estaciones donde para al menos un tren de larga o media distancia en un día laborable.',ref]})];
    const R=J.red.ld,e=R.electrica.find(x=>x.id==='yes');
    l.push(kpi({label:'Red electrificada',valor:fmt(100*e.km/R.km),unidad:'%',href:'#red',sub:['de '+fmt(R.km)+' km de Adif'],
      info:['Kilómetros con catenaria sobre el total de la red de Adif, Adif Alta Velocidad y el enlace con Francia.','IGN y Adif, noviembre de 2026.']}));
    pintaKpis(l);
  }
  function kpisDemanda(J){
    const V=J.mercado?.viajeros,l=[];
    if(V)l.push(kpi({label:'Viajeros en 12 meses',valor:f1(Math.round(V.total12.m12/100)/10),unidad:'M',href:'#uso',sub:[delta(V.total12.var12),' que un año antes'],
      info:['Millones de viajeros de alta velocidad, media distancia y resto de larga distancia en los últimos 12 meses.','INE, hasta '+C.month(V.ultimo)+'.']}));
    if(V)for(const [k,label] of [['av','Viajeros de alta velocidad'],['media','Viajeros de media distancia']]){
      const m=V.series[k].meses.map(x=>x[1]),t=(p,q)=>m.slice(p,q).reduce((x,y)=>x+y,0);
      l.push(kpi({label,valor:f1(Math.round(t(-12)/100)/10),unidad:'M',href:'#uso',sub:[delta(+(100*(t(-12)/t(-24,-12)-1)).toFixed(1)),' que un año antes'],info:['Millones de viajeros en los últimos 12 meses.','INE, hasta '+C.month(V.ultimo)+'.']}));}
    const S=J.cnmc?.serie;
    if(S){const q=x=>100*x[1]/(x[1]+x[2]+x[3]),x=S.at(-1),y=S.at(-5);
      l.push(kpi({label:'Cuota de Renfe en alta velocidad',valor:fmt(q(x)),unidad:'%',href:'#competencia',sub:[delta(+(q(x)-q(y)).toFixed(1),' pt'),' en un año'],
        info:['Parte de los viajeros de los cinco corredores con competencia que viaja con Renfe en el último trimestre.','CNMC, '+trimestre(x[0])+'.']}));}
    pintaKpis(l);
    $('#ref-viajeros').textContent=V?'Viajeros hasta '+C.month(V.ultimo):'Sin datos de viajeros';$('#ref-cnmc').textContent=S?'Competencia: '+trimestre(S.at(-1)[0]):'Sin datos de competencia';
  }
  const trimestre=C.trimestre;

  /* ════════ Lo esencial de la oferta: cada lectura con su cifra y su gráfico ════════ */
  function renderEsencial(J){
    const O=J.oferta,R=J.red.ld,cob=J.cobertura,k=cob.umbrales.indexOf(10),fuera=cob.grandes.filter(m=>m[7][k]),l=[];
    const F=[...O.familias].map(f=>({n:f.nombre,v:100*(f.sab/f.lab-1)})).sort((x,y)=>x.v-y.v),ult=F.at(-1);
    l.push([fmt(fuera.length),'municipios de más de 20.000 habitantes no tienen cerca 10 trenes al día. Suman '+mill(fuera.reduce((s,m)=>s+m[3],0))+' de habitantes.','#cobertura','Verlos en el mapa']);
    l.push([signed(Math.round(F[0].v)),'de trenes '+F[0].n+' el sábado. '+ult.n+' es lo que menos baja ('+signed(Math.round(ult.v))+').','#c-familia','Ver la semana']);
    const hs=R.tipo.find(x=>x.id==='hs');
    l.push([pc0(100*hs.tkm/R.tkm),'del tráfico va por vías de alta velocidad, que son el '+pc0(100*hs.km/R.km)+' de la red.','#red','Ver la red']);
    $('#hallazgos').replaceChildren(...l.map(([n,t,h,e])=>el('li',null,el('strong',null,n),el('p',null,t),link(h,e))));
  }

  /* ════════ 1 · Cobertura: mapa y lista de los mismos municipios ════════ */
  const paradas=l=>l.length>2?estacion(l[0])+', '+estacion(l[1])+' y otras':l.map(estacion).join(' y ');
  function renderCobertura(J){
    const cob=J.cobertura,NS=cob.umbrales,st={n:10,ver:'fuera',todos:false};
    const c=card('c-cobertura','Municipios de más de '+fmt(cob.grande)+' habitantes, con tren y sin tren cerca',null,[
      'Tener tren cerca: ese número de trenes al día en el término municipal o a '+cob.radio+' km o menos de su centro, en línea recta.',
      'Cada tren cuenta una vez: solo se suman estaciones por las que pasan rutas distintas, como Abando y La Concordia en Bilbao.',
      'Solo larga y media distancia: un municipio marcado en naranja puede tener Cercanías, metro o tranvía.',
      'El porcentaje de población cuenta los '+fmt(cob.municipios)+' municipios de la península, no solo los que se ven en el mapa.',
      'Población del INE a '+C.date(cob.fecha)+'. Horarios del '+longDate(J.oferta.referencia.laborable)+'.']);
    const cifras=el('div'),dos=el('div','cq-dos'),izq=el('div'),der=el('div','cq-lado'),res=resultado();
    c.append(C.mandos(C.segmented(NS.map(n=>[n,n===1?'Al menos 1':n+' o más']),st.n,v=>{st.n=v;st.todos=false;pinta();},'Trenes al día')),cifras,dos,res);dos.append(izq,der);
    const k=()=>NS.indexOf(st.n),fuera=()=>cob.grandes.filter(m=>m[7][k()]);
    const host=C.responsive(izq,w=>C.mapa(cob.contorno,{
      puntos:z=>[...cob.grandes].sort((x,y)=>(x[7][k()]?1:0)-(y[7][k()]?1:0)||y[3]-x[3]).map(m=>({k:m[0]+'|'+m[1],c:m[4],r:Math.max(2.4,Math.sqrt(m[3])/58*Math.min(1,z)),cls:m[7][k()]?'fuera':'dentro',m,t:lugar(m[0])})),
      rotulos:L=>L.filter(p=>p.cls==='fuera').sort((x,y)=>y.m[3]-x.m[3]).slice(0,w<480?6:12),
      lee:p=>{const m=p.m,v=m[7][k()];return [lugar(m[0]),m[1]+' · '+fmt(m[3])+' habitantes',v?'A '+f1(v[1])+' km de '+estacion(v[0])+' ('+plural(v[2],'tren','trenes')+' al día)':plural(m[5],'tren','trenes')+' al día en '+paradas(m[6])];}})(w),'Mapa');
    izq.append(C.legend([['sw-dentro r','Con tren cerca'],['sw-fuera r','Sin tren cerca'],['sw-nada','El tamaño es la población']]));
    const cab=C.segmented([['fuera','Quién se queda fuera'],['ca','Por comunidad']],st.ver,v=>{st.ver=v;lista();},'Qué ver en la lista',false),cuerpo=el('div','cq-lista-w');der.append(cab,cuerpo);
    function lista(){
      if(st.ver==='ca'){
        const L=cob.comunidades.map(x=>({n:x.n,v:100*x.servida[k()]/x.pob})).sort((x,y)=>y.v-x.v),nac=cob.por_umbral[k()].pct;
        const ul=el('ul','cq-lista ca');for(const x of L){const b=el('span','cq-barra');b.style.width=x.v+'%';const m=el('i','cq-ref');m.style.left=nac+'%';
          ul.append(el('li',null,el('span','n',x.n),el('span','v',pc0(x.v)),el('span','cq-pista',b,m)));}
        cuerpo.replaceChildren(el('p','cq-lista-t','Población con tren cerca. La marca vertical es la media, '+pc0(nac)+'.'),ul);return;
      }
      const L=fuera(),ver=st.todos?L:L.slice(0,8),ul=el('ul','cq-lista');
      for(const m of ver){const v=m[7][k()],li=el('li',null,a(lugar(m[0]),cam(m[4],11),'n'),el('span','v',fmt(m[3])+' hab.'),el('span','d','A '+f1(v[1])+' km de '+estacion(v[0])));li.dataset.k=m[0]+'|'+m[1];ul.append(li);}
      cuerpo.replaceChildren(el('p','cq-lista-t','De más a menos población, con la estación más cercana que sí llega.'),ul);
      if(L.length>8){const b=el('button','btn-ghost',st.todos?'Ver solo 8':'Ver los '+fmt(L.length));b.type='button';b.addEventListener('click',()=>{st.todos=!st.todos;lista();});cuerpo.append(b);}
      cuerpo.classList.toggle('larga',st.todos);
    }
    function pinta(){
      const u=cob.por_umbral[k()],L=fuera(),hab=L.reduce((s,m)=>s+m[3],0),cuantos=st.n===1?'al menos un tren':st.n+' o más trenes';
      cifras.replaceChildren(chips(chip(pc0(u.pct),'de la población, con '+cuantos+' al día cerca','k1'),chip(fmt(u.municipios),'municipios con tren cerca, de '+fmt(cob.municipios)),
        chip(fmt(L.length),'municipios grandes sin él, de '+fmt(cob.grandes.length),'k2'),chip(mill(hab),'de personas viven en ellos','k2')));
      const pv=new Map();for(const m of L)pv.set(m[1],(pv.get(m[1])||0)+1);const [p,n]=[...pv].sort((x,y)=>y[1]-x[1])[0]||[];
      res.textContent=L.length?`${p} concentra ${fmt(n)} de los ${fmt(L.length)} municipios grandes que se quedan fuera. El mayor es ${lugar(L[0][0])}, con ${fmt(L[0][3])} habitantes.`:'Ningún municipio grande se queda fuera.';
      host.relabel('Mapa de la península: '+fmt(L.length)+' municipios de más de '+fmt(cob.grande)+' habitantes sin '+cuantos+' al día cerca');host.repaint();lista();
    }
    pinta();C.enlaza(dos);
    c.append(datos([{label:'Municipio',get:r=>lugar(r[0]),nw:1},{label:'Provincia',get:r=>r[1],muted:1,opt:1},{label:'Habitantes',get:r=>r[3],n:1},{label:'Trenes al día',get:r=>r[5],n:1},
      {label:'Estación',get:r=>r[6].length?paradas(r[6]):'Ninguna a '+cob.radio+' km',muted:1}],cob.grandes,'Municipios de más de '+fmt(cob.grande)+' habitantes y trenes que tienen cerca'));
  }

  /* ════════ 2 · Servicio ════════ */
  const DIAS=['L','M','X','J','V','S','D'],DIAL=['lunes','martes','miércoles','jueves','viernes','sábado','domingo'];
  function renderFamilia(O){
    const c=card('c-familia','Trenes por servicio y día de la semana',null,['Cada tren cuenta una vez al día, pare donde pare.',
      'Semana del '+C.date(O.semana[0])+' al '+C.date(O.semana[6])+': la primera completa que cubren los horarios de Renfe, OUIGO e iryo.','AVE incluye AVE Euromed. Avant es media distancia por vía de alta velocidad.',
      'Cada fila de columnas tiene su propia escala: compara los días de un servicio, no los servicios entre sí.']);
    const filas=[...O.marcas_av.map(m=>({...m,cls:MARCAS[m.nombre],g:'Alta velocidad'})),...O.familias.filter(f=>f.nombre!=='Alta velocidad').map(f=>({...f,cls:SV[FAMS.indexOf(f.nombre)],g:f.nombre==='Avant'?'Media distancia rápida':'Larga y media distancia'}))];
    const tot={nombre:'Total',dias:O.semana.map((_,i)=>O.familias.reduce((s,f)=>s+f.dias[i],0)),cls:'sv-gris'},top=Math.max(...filas.map(f=>f.lab)),W=el('div','cq-sem');
    W.append(el('div','cq-sem-f cab',el('span',null,'Servicio'),el('span',null,'Trenes un miércoles'),el('span','dias',...DIAS.map(d=>el('i',null,d))),el('span','fin','Sábado frente a miércoles')));
    for(const f of [...filas,tot]){
      const lab=f.dias[2],b=el('span','cq-sem-b '+f.cls);b.style.width=Math.min(100,100*lab/top)+'%';const mx=Math.max(...f.dias),ds=el('span','dias');
      f.dias.forEach((v,i)=>{const h=el('i',(i>4?'f ':'')+f.cls);h.style.height=Math.max(6,100*v/mx)+'%';ds.append(hover(el('span',null,h),()=>[f.nombre+' · '+DIAL[i],plural(v,'tren','trenes'),i===2?null:signed(Math.round(100*(v/lab-1)))+' frente al miércoles']));});
      W.append(el('div','cq-sem-f'+(f===tot?' tot':''),el('span','nom',f.nombre),el('span','bar',f===tot?null:el('span','cq-pista',b),el('b',null,fmt(lab))),ds,el('span','fin',signed(Math.round(100*(f.dias[5]/lab-1))))));}
    const F=O.familias,sab=[...filas].sort((x,y)=>x.dias[5]/x.lab-y.dias[5]/y.lab),reg=F.find(f=>f.nombre==='Regional'),mas=sab.filter(f=>f.dias[5]>f.lab).map(f=>f.nombre),res=resultado();
    res.textContent=`${fmt(100*reg.lab/tot.dias[2])} de cada 100 trenes son regionales. El sábado, ${sab[0].nombre} es el que más recorta (${signed(Math.round(100*(sab[0].dias[5]/sab[0].lab-1)))})`+(mas.length?`; ${mas.join(' y ')} pone más trenes que un miércoles.`:'.');
    c.append(W,res,datos([{label:'Servicio',key:'nombre',nw:1},...DIAS.map((d,i)=>({label:d,get:r=>r.dias[i],n:1}))],[...filas,{...tot,_cls:'tot'}],'Trenes por servicio y día'),
      link('#punta','Ver a qué horas salen'));
  }

  /* Concentración: curva por servicio, corte movible y clases A, B y C. */
  function renderPareto(O){
    const c=card('c-pareto','¿Cuántas estaciones hacen falta para reunir la mayoría de las paradas?',null,['Una parada es un tren que se detiene en una estación un día laborable, cuente o no como origen o destino.',
      'Las estaciones van de más a menos paradas del servicio elegido. La curva suma sus paradas.','Clase A: las que reúnen la primera mitad. Clase B: hasta el 80 %. Clase C: el resto.','La diagonal discontinua es cómo sería la curva si todas tuvieran las mismas paradas.']);
    const st={f:-1,p:80},val=s=>st.f<0?s[5]:s[6][st.f],cifras=el('div'),dos=el('div','cq-dos ancho'),izq=el('div'),der=el('div','cq-lado'),res=resultado();let L=[],cum=[0],tot=0;
    const corte=p=>cum.findIndex(v=>v>=tot*p/100-1e-9);
    const r=C.rango('Paradas que quieres reunir',{min:10,max:95,step:5,value:st.p,texto:v=>v+' %'},v=>{st.p=v;pinta();});
    c.append(C.mandos(C.segmented([[-1,'Todos'],...FAMS.map((f,i)=>[i,f])],-1,v=>{st.f=v;calcula();pinta();},'Servicio'),r),cifras,dos,res);dos.append(izq,der);
    function calcula(){L=O.estaciones.map(s=>[s,val(s)]).filter(x=>x[1]).sort((x,y)=>y[1]-x[1]);cum=[0];for(const x of L)cum.push(cum.at(-1)+x[1]);tot=cum.at(-1);}
    calcula();
    const host=C.responsive(izq,w=>{
      const h=Math.max(280,Math.min(380,w*.55)),l=46,R=14,T=14,B=44,n=L.length,X=i=>l+(w-l-R)*i/n,Y=v=>T+(h-T-B)*(1-v/100),s=C.lienzoSvg(w,h),k=corte(st.p),q=[0,corte(50),corte(80),n];
      ['a','b','c'].forEach((z,i)=>{s.append(svg('rect',{x:X(q[i]),y:T,width:Math.max(0,X(q[i+1])-X(q[i])),height:h-T-B,class:'cq-z '+z}));
        if(X(q[i+1])-X(q[i])>16)s.append(svg('text',{x:(X(q[i])+X(q[i+1]))/2,y:h-B-8,'text-anchor':'middle',class:'cq-zt'},z.toUpperCase()));});
      for(const v of [0,25,50,75,100])s.append(svg('line',{x1:l,x2:w-R,y1:Y(v),y2:Y(v),class:v?'grid':'axis'}),svg('text',{x:l-8,y:Y(v)+4,'text-anchor':'end'},v+' %'));
      const pt=C.paso(n,w<480?3:5);for(let i=0;i<=n;i+=pt)s.append(svg('text',{x:X(i),y:h-B+18,'text-anchor':i?'middle':'start'},fmt(i)));
      s.append(svg('text',{x:l+(w-l-R)/2,y:h-6,'text-anchor':'middle'},'Estaciones, de más a menos paradas'),svg('line',{x1:X(0),y1:Y(0),x2:X(n),y2:Y(100),class:'cq-igual'}));
      s.append(svg('path',{class:'cq-ln '+(st.f<0?'sv-tot':SV[st.f]),d:'M'+cum.map((v,i)=>X(i).toFixed(1)+' '+Y(100*v/tot).toFixed(1)).join('L')}));
      const cx=X(k),cy=Y(100*cum[k]/tot),t=plural(k,'estación','estaciones')+' · '+st.p+' %',an=mide(t,14,600),izqda=cx+an+24>w-R;
      s.append(svg('path',{d:`M${l} ${cy}H${cx}V${h-B}`,class:'cq-corte'}),svg('circle',{cx,cy,r:6,class:'cq-pt '+(st.f<0?'sv-tot':SV[st.f])}),
        svg('text',{x:izqda?w-R:cx+12,y:cy+22,'text-anchor':izqda?'end':'start',class:'cq-et fuerte'},t));
      const g=svg('line',{y1:T,y2:h-B,class:'guide',visibility:'hidden'}),hit=svg('rect',{x:l,y:T,width:w-l-R,height:h-T-B,class:'hit'});s.append(g,hit);
      hover(hit,e=>{const b=s.getBoundingClientRect(),i=Math.max(1,Math.min(n,Math.round(((e.clientX-b.left)*w/b.width-l)/(w-l-R)*n)));g.setAttribute('x1',X(i));g.setAttribute('x2',X(i));g.setAttribute('visibility','visible');
        return [estacion(L[i-1][0][0]),'Puesto '+fmt(i)+' de '+fmt(n)+' · '+plural(L[i-1][1],'parada','paradas'),'Hasta aquí, el '+pc(100*cum[i]/tot)+' de las paradas'];},()=>g.setAttribute('visibility','hidden'));
      return s;},'Curva de concentración');
    function pinta(){
      const n=L.length,k=corte(st.p),A=corte(50),B=corte(80),nom=st.f<0?'larga y media distancia':FAMS[st.f],m=(i,j)=>(cum[j]-cum[i])/(j-i);
      cifras.replaceChildren(chips(chip(fmt(n),'estaciones con paradas de '+nom),chip(fmt(k),'reúnen el '+st.p+' % de las paradas','k1'),chip(pc0(100*k/n),'de las estaciones con servicio','k1')));
      der.replaceChildren(C.table([{label:'Clase',key:'z',nw:1},{label:'Estaciones',key:'n',n:1},{label:'Paradas',key:'p',n:1},{label:'Trenes al día',key:'m',n:1}],
        [['A',0,A],['B',A,B],['C',B,n]].map(([z,i,j])=>({z:el('span','cq-clase '+z.toLowerCase(),z),n:j-i,p:pc0(100*(cum[j]-cum[i])/tot),m:f1(j>i?+m(i,j).toFixed(1):null)}))),
        el('p','cq-lista-t','Las cinco primeras'),el('ol','cq-top',...L.slice(0,5).map(x=>el('li',null,a(estacion(x[0][0]),cam(x[0][1],13.5)),el('b',null,fmt(x[1]))))));
      let j=n,s=0;while(j>1&&s+L[j-1][1]<=L[0][1])s+=L[--j][1];const col=n-j;
      res.textContent=col>1?`${estacion(L[0][0][0])}, la primera, tiene tantas paradas como las ${fmt(col)} últimas estaciones juntas.`:`${estacion(L[0][0][0])}, la primera, reúne el ${pc(100*L[0][1]/tot)} de las paradas.`;
      host.relabel(`Curva de concentración de ${nom}: ${fmt(k)} de ${fmt(n)} estaciones reúnen el ${st.p} % de las paradas`);host.repaint();
    }
    pinta();
    c.append(datos([{label:'Servicio',key:'s',nw:1},{label:'Estaciones',key:'e',n:1},{label:'Reúnen el 50 %',key:'a',n:1},{label:'Reúnen el 80 %',key:'b',n:1},{label:'Índice de Gini',key:'g',n:1}],
      ['todos',...FAMS].map(f=>{const x=O.concentracion[f];return {s:f==='todos'?'Todos':f,e:x.estaciones,a:x.n50,b:x.n80,g:new Intl.NumberFormat('es-ES',{minimumFractionDigits:2}).format(x.gini)};}),
      'Concentración de las paradas por servicio. Gini: 0, todas iguales; 1, todo en una'));
  }

  /* Ranking de estaciones y mapa: los mismos filtros mueven los dos. */
  function renderEstaciones(J){
    const E=J.oferta.estaciones,st={f:-1,ca:'',pr:'',n:10};
    const c=card('c-estaciones','Estaciones con más trenes',null,['Trenes de larga y media distancia con parada un día laborable ('+longDate(J.oferta.referencia.laborable)+').','El color de cada tramo es el servicio. El mapa muestra la península; la lista, todas las estaciones.']);
    const val=s=>st.f<0?s[5]:s[6][st.f],uniq=l=>[...new Set(l.filter(Boolean))].sort((x,y)=>x.localeCompare(y,'es'));
    const fPr=C.select('Provincia',[['','Todas']],'',v=>{st.pr=v;st.n=10;pinta();}),prov=()=>fPr.fill([['','Todas'],...uniq(E.filter(s=>!st.ca||s[2]===st.ca).map(s=>s[3])).map(x=>[x,x])],'');
    const fCa=C.select('Comunidad',[['','Todas'],...uniq(E.map(s=>s[2])).map(x=>[x,x])],'',v=>{st.ca=v;st.pr='';st.n=10;prov();pinta();});prov();
    const dos=el('div','cq-dos ancho'),izq=el('div'),der=el('div','cq-lado'),res=resultado(),mas=el('div');
    c.append(C.mandos(C.segmented([[-1,'Todos'],...FAMS.map((f,i)=>[i,f])],-1,v=>{st.f=v;st.n=10;pinta();},'Servicio'),fCa,fPr),C.legend(FAMS.map((f,i)=>[SV[i],f])),dos,res);dos.append(izq,der);
    const lista=()=>E.filter(s=>(!st.ca||s[2]===st.ca)&&(!st.pr||s[3]===st.pr)&&val(s)>0).sort((x,y)=>val(y)-val(x));let L=lista();
    const lee=s=>[estacion(s[0]),[s[4]&&lugar(s[4]),s[3]].filter((x,i,l)=>x&&l.indexOf(x)===i).join(' · '),...FAMS.map((f,i)=>s[6][i]?[SV[i],f,fmt(s[6][i])]:null),'Total: '+plural(s[5],'tren','trenes')];
    const host=C.responsive(der,w=>C.mapa(J.cobertura.contorno,{puntos:z=>[...L].reverse().map(s=>({k:s[0],c:s[1],r:Math.max(1.6,Math.sqrt(val(s))*1.05*Math.min(1,z)),cls:'est '+(st.f<0?'sv-gris':SV[st.f]),s,t:estacion(s[0])})),
      rotulos:P=>[...P].reverse().slice(0,st.n).slice(0,w<420?5:10),lee:p=>lee(p.s)})(w),'Mapa de estaciones');
    izq.append(mas);
    function pinta(){
      L=lista();const top=L.slice(0,st.n),sum=L.reduce((x,s)=>x+val(s),0);mas.replaceChildren();
      if(!L.length){mas.append(el('p','cb-empty','No hay estaciones de ese servicio con estos filtros.'));res.hidden=true;host.repaint();return;}
      res.hidden=false;const max=val(L[0]),ul=el('ol','cq-rank');
      top.forEach((s,i)=>{const p=el('span','cq-rk-p');FAMS.forEach((f,j)=>{const v=st.f<0?s[6][j]:j===st.f?s[6][j]:0;if(!v)return;const x=el('span','cq-tr '+SV[j]);x.style.width=(100*v/max)+'%';p.append(x);});hover(p,()=>lee(s));
        const li=el('li',null,el('span','i',fmt(i+1)),a(estacion(s[0]),cam(s[1],13.5),'n'),el('b',null,fmt(val(s))),p);li.dataset.k=s[0];ul.append(li);});
      mas.append(ul);
      if(L.length>10){const b=el('button','btn-ghost',st.n<L.length?'Ver 10 más':'Ver solo 10');b.type='button';b.addEventListener('click',()=>{st.n=st.n<L.length?st.n+10:10;pinta();});mas.append(b);}
      const donde=st.pr||st.ca||'España',t=top.slice(0,10).reduce((x,s)=>x+val(s),0);
      res.textContent=L.length>10?`Las 10 primeras reúnen el ${pc0(100*t/sum)} de las paradas${st.f<0?'':' de '+FAMS[st.f]} en ${donde}, de ${fmt(L.length)} estaciones.`:`${donde} tiene ${plural(L.length,'estación','estaciones')} con este servicio y ${fmt(sum)} paradas al día.`;
      host.relabel('Mapa de las '+fmt(L.length)+' estaciones con el filtro elegido');host.repaint();
    }
    pinta();C.enlaza(dos);
    c.append(datos([{label:'Estación',get:s=>s[0]},{label:'Municipio',get:s=>s[4]&&lugar(s[4]),muted:1,opt:1},{label:'Provincia',get:s=>s[3],muted:1,opt:1},{label:'Trenes',get:s=>s[5],n:1},...FAMS.map((f,i)=>({label:f,get:s=>s[6][i],n:1,opt:1}))],E,
      'Trenes con parada un día laborable, por estación y servicio'));
  }

  /* Velocidad: todas las relaciones entre capitales, y la elegida en sus dos sentidos. */
  function renderVelocidad(O){
    const V=O.velocidad.map(v=>({...v,o:lugar(v.origen),d:lugar(v.destino),f:FAMS.indexOf(v.fam)})),caps=[...new Set(V.map(v=>v.o))].sort((x,y)=>x.localeCompare(y,'es'));
    const st={o:'Madrid',d:'Barcelona'},de=o=>V.filter(v=>v.o===o),busca=(o,d)=>V.find(v=>v.o===o&&v.d===d);
    const c=card('c-velocidad','Velocidad media del tren directo más rápido entre capitales',null,['Kilómetros por la vía entre las dos estaciones, divididos entre el tiempo del tren más rápido, con sus paradas.',
      'Los kilómetros se estiman sobre el trazado del IGN: mediana de hasta cinco recorridos. Pueden diferir algo de los oficiales.','Cada sentido lleva su propio tren y su propio tiempo. Solo trenes directos del '+longDate(O.referencia.laborable)+'.']);
    const fO=C.select('Origen',caps.map(x=>[x,x]),st.o,v=>{st.o=v;if(!busca(st.o,st.d))st.d=de(st.o).sort((x,y)=>y.kmh-x.kmh)[0].d;llena();pinta();}),fD=C.select('Destino',[],'',v=>{st.d=v;pinta();});
    const gira=el('button','btn-ghost cq-gira','Dar la vuelta');gira.type='button';gira.addEventListener('click',()=>{[st.o,st.d]=[st.d,st.o];fO.sel.value=st.o;llena();pinta();});
    const llena=()=>fD.fill(de(st.o).map(v=>[v.d,v.d]).sort((x,y)=>x[0].localeCompare(y[0],'es')),st.d);llena();
    const dos=el('div','cq-dos ancho'),izq=el('div'),der=el('div','cq-lado'),res=resultado();c.append(C.mandos(fO,fD,gira),dos,res);dos.append(izq,der);
    izq.append(C.legend(FAMS.map((f,i)=>[SV[i]+' r',f])));
    const host=C.responsive(izq,w=>{
      const h=Math.max(320,Math.min(440,w*.62)),l=46,R=16,T=26,B=44,mx=Math.max(...V.map(v=>v.km))*1.03,my=Math.ceil(Math.max(...V.map(v=>v.kmh))/50)*50,X=v=>l+(w-l-R)*v/mx,Y=v=>T+(h-T-B)*(1-v/my),s=C.lienzoSvg(w,h);
      for(let v=0;v<=my;v+=50)s.append(svg('line',{x1:l,x2:w-R,y1:Y(v),y2:Y(v),class:v?'grid':'axis'}),svg('text',{x:l-8,y:Y(v)+4,'text-anchor':'end'},v));
      s.append(svg('text',{x:2,y:14},'km/h'),svg('text',{x:l+(w-l-R)/2,y:h-6,'text-anchor':'middle'},'Kilómetros de recorrido'));
      const px=w<480?400:200;for(let v=0;v<=mx;v+=px)s.append(svg('text',{x:X(v),y:h-B+18,'text-anchor':v?'middle':'start'},fmt(v)));
      const sel=busca(st.o,st.d),et=C.etiquetas(w,h,13,l+2);
      for(const v of [...V].sort((x,y)=>(x.o===st.o)-(y.o===st.o))){const es=v===sel,x=svg('circle',{cx:X(v.km),cy:Y(v.kmh),r:es?8:v.o===st.o?5.5:3,class:'cq-c '+SV[v.f]+(es?' sel':v.o===st.o?' hi':' lo')});
        et.reserva(X(v.km)-3,Y(v.kmh)-3,v.o===st.o?6:0,v.o===st.o?6:0);
        hover(x,()=>[v.o+' → '+v.d,[SV[v.f],v.marca,fmt(v.kmh)+' km/h'],dur(v.min)+' · '+fmt(v.km)+' km']);x.addEventListener('click',()=>{st.o=v.o;st.d=v.d;fO.sel.value=st.o;llena();pinta();});s.append(x);}
      if(sel)et.pon(s,X(sel.km),Y(sel.kmh),sel.d,{r:8,cls:'fuerte',obliga:true});
      const mios=de(st.o).filter(v=>v!==sel).sort((x,y)=>y.km-x.km);for(const v of mios)et.pon(s,X(v.km),Y(v.kmh),v.d,{r:5,peso:400,px:13});
      return s;},'Dispersión de distancia y velocidad');
    function ficha(v,o,d){
      if(!v)return el('div','cq-od',el('p','cq-od-t',o+' → '+d),el('p','cq-od-d','Sin tren directo en este sentido.'));
      return el('div','cq-od '+SV[v.f],el('p','cq-od-t',o+' → '+d),el('p','cq-od-v',fmt(v.kmh),el('small',null,'km/h')),el('p','cq-od-d',v.marca+' · '+dur(v.min)+' · '+fmt(v.km)+' km'),el('p','cq-od-e',estacion(v.de)+' → '+estacion(v.a)));
    }
    function pinta(){
      const v=busca(st.o,st.d),w=busca(st.d,st.o),L=de(st.o).sort((x,y)=>y.kmh-x.kmh),i=L.indexOf(v)+1,ul=el('ol','cq-top');
      gira.disabled=!w;gira.title=w?'':'No hay tren directo en el otro sentido';
      for(const x of L.slice(0,6)){const b=C.boton(x.d,()=>{st.d=x.d;fD.sel.value=x.d;pinta();},x===v);ul.append(el('li',x===v?'sel':null,b,el('b',null,fmt(x.kmh)+' km/h')));}
      der.replaceChildren(el('div','cq-ods',ficha(v,st.o,st.d),ficha(w,st.d,st.o)),el('p','cq-lista-t','Los destinos más rápidos desde '+st.o),ul);
      // Compara con las relaciones de distancia parecida (±25 %): la velocidad sube con los kilómetros.
      const cerca=V.filter(x=>x!==v&&x!==w&&Math.abs(x.km/v.km-1)<=.25).map(x=>x.kmh).sort((x,y)=>x-y),m=cerca.length?cerca[cerca.length>>1]:null,dif=m?v.kmh-m:0;
      res.textContent=`${v.d} es el ${fmt(i)}.º destino más rápido de ${fmt(L.length)} desde ${st.o}.`+
        (cerca.length<5?'':Math.abs(dif)<5?' Va como lo normal en viajes de longitud parecida.':` Va ${fmt(Math.abs(dif))} km/h más ${dif>0?'rápido':'lento'} que lo normal en viajes de longitud parecida (${fmt(m)} km/h).`);
      host.relabel(`Distancia y velocidad de ${fmt(V.length)} relaciones. ${st.o} → ${st.d}: ${fmt(v.kmh)} km/h`);host.repaint();
    }
    pinta();
    c.append(datos([{label:'Relación',get:v=>v.o+' → '+v.d},{label:'Servicio',key:'marca'},{label:'Km',key:'km',n:1},{label:'Tiempo',get:v=>dur(v.min),n:1},{label:'Km/h',key:'kmh',n:1}],V,'Las '+fmt(V.length)+' relaciones directas entre capitales'));
  }

  /* ── índice: capítulo visible ── */
  function tocSpy(){
    const links=[...document.querySelectorAll('.cb-toc a[href^="#"]')],map=new Map(links.map(x=>[x.getAttribute('href').slice(1),x]));
    const io=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){links.forEach(x=>x.removeAttribute('aria-current'));map.get(e.target.id)?.setAttribute('aria-current','true');}},{rootMargin:'-30% 0px -65% 0px'});
    document.querySelectorAll('.cb-section').forEach(s=>io.observe(s));
  }
  /* Un enlace directo a una sección llega antes que los gráficos, que la empujan hacia abajo: se recoloca al pintarlos, salvo que ya se esté leyendo. */
  let tocado=false;for(const e of ['wheel','touchmove','keydown','pointerdown'])addEventListener(e,()=>{tocado=true;},{once:true,passive:true});
  function aSeccion(){const s=!visorHash&&!tocado&&location.hash.length>1&&document.getElementById(location.hash.slice(1));if(s)s.scrollIntoView({behavior:'instant'});}
  function avisa(t){const x=$('#alert');x.hidden=false;x.textContent=t;}

  async function start(){
    tocSpy();let J;
    try{const r=await fetch('capas/cabina.json',{cache:'no-cache'});if(!r.ok)throw new Error(r.status);J=await r.json();}
    catch{avisa('No se han podido cargar los datos. Recarga la página.');return;}
    if(document.fonts?.ready)await document.fonts.ready;   // las etiquetas se miden con la letra definitiva
    // Cada bloque falla por separado: un error no deja la página en blanco.
    for(const [name,fn,id] of [['indicadores',DEMANDA?kpisDemanda:kpisOferta,'kpis'],['lo esencial',renderEsencial,'hallazgos'],['cobertura',renderCobertura,'c-cobertura'],['trenes por servicio',J=>renderFamilia(J.oferta),'c-familia'],
      ['concentración',J=>renderPareto(J.oferta),'c-pareto'],['estaciones',renderEstaciones,'c-estaciones'],['velocidad',J=>renderVelocidad(J.oferta),'c-velocidad'],...C.capitulos]){
      if(!document.getElementById(id))continue;
      try{fn(J);}catch(e){console.error(name,e);avisa('No se ha podido pintar el bloque «'+name+'». El resto de la página sigue disponible.');}
    }
    aSeccion();
    // Aviso si la semana de referencia cae en un periodo de servicio reducido (capas/cortes.json · servicio_reducido).
    try{const r=await fetch('capas/cortes.json',{cache:'no-cache'}),ref=J.oferta.semana;if(!r.ok)throw new Error(r.status);
      const av=(await r.json()).cortes.map(x=>x.servicio_reducido).filter(x=>x&&x.desde<=ref[6]&&x.hasta>=ref[0]);
      $('#avisos').replaceChildren(...av.map(x=>el('p','cq-aviso',el('strong',null,x.titulo),' '+x.texto)));$('#avisos').hidden=!av.length;if(av.length)aSeccion();
    }catch(e){console.error('avisos',e);}
  }
  addEventListener('DOMContentLoaded',start);
})();
