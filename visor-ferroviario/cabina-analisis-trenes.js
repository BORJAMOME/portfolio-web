/* Análisis de la oferta y de la demanda: los simuladores que miran cada tren (capas/analisis-trenes.json): paradas, hora punta e ida y vuelta en el
   día. Los cálculos están en cabina-analisis-modelo.js. */
(function(){
  'use strict';
  const {$,el,svg,fmt,f1,dur,hm,mill,plural,pct,ciudad,estacion,note,legend,dataTable,responsive,ticks,range,tip,conTip,lista,boton,cifras,info,tabla,barra,SERV}=window.AN,MD=window.AN_MODELO;
  const DIAS=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];

  /* Origen, destino y servicio. Avisa con cb() cuando cambia algo. */
  function selectorOD(id,{T,trenes},{o,d,dia},cb){
    const nom=i=>T.lugares[i][1]?ciudad(T.lugares[i][0]):estacion(T.lugares[i][0]),S={o,d,fam:'',dia:dia??2};
    const fams=()=>S.fam?[S.fam]:null,grupos=(ids,txt)=>{const or=(a,b)=>nom(a).localeCompare(nom(b),'es'),cap=ids.filter(i=>T.lugares[i][1]).sort(or),r=ids.filter(i=>!T.lugares[i][1]).sort(or);
      return [{grupo:'Capitales',ops:cap.map(i=>[i,txt(i)])},{grupo:'Otras estaciones',ops:r.map(i=>[i,txt(i)])}].filter(g=>g.ops.length);};
    const todos=[...new Set(trenes.flatMap(t=>t.est.slice(0,-1).map(e=>T.estaciones[e][3])))];
    const so=lista(id+'-o','Desde',grupos(todos,nom),o),sd=lista(id+'-d','Hasta',[]),sf=lista(id+'-f','Servicio',[['','Todos'],...SERV.map(f=>[f,f])],'');
    const destinos=()=>{const n=MD.destinos(T,trenes,S.o,{dia:S.dia,fams:fams()});if(!n.has(S.d)&&n.size)S.d=[...n].sort((a,b)=>b[1]-a[1])[0][0];sd.pon(n.size?grupos([...n.keys()],i=>nom(i)+' ('+n.get(i)+')'):[[S.d,'Sin trenes directos']],S.d);};
    const gira=boton('⇄',()=>{[S.o,S.d]=[S.d,S.o];so.sel.value=String(S.o);destinos();cb();},'an-reset an-gira');gira.setAttribute('aria-label','Cambiar el sentido');
    so.sel.addEventListener('change',()=>{S.o=+so.valor;destinos();cb();});sd.sel.addEventListener('change',()=>{S.d=+sd.valor;cb();});sf.sel.addEventListener('change',()=>{S.fam=sf.valor;destinos();cb();});
    destinos();
    return {cajas:[so.box,gira,sd.box,sf.box],S,nom,fams,destinos,viajes:()=>MD.directos(T,trenes,S.o,S.d,{dia:S.dia,fams:fams()}),titulo:()=>nom(S.o)+' → '+nom(S.d)};
  }
  const lugar=(T,n)=>T.lugares.findIndex(l=>l[1]&&l[0].startsWith(n));
  const min1=m=>f1(m)+' min';

  /* ══ 4 · Paradas ══ */
  /* Un punto por estación, colocado por los minutos que cuesta parar en ella; los que coinciden se apilan. */
  function medianas({T,trenes}){
    const c=$('#c-paradas-fam'),fig=conTip(el('div')),nomE=s=>estacion(T.estaciones[s][0]),C=MD.comparaciones(trenes),TOPE=20,R=4.5;
    const fuera=C.flatMap(f=>f.est.filter(x=>x.total>TOPE).map(x=>({...x,fam:f.fam})));
    c.replaceChildren(el('h3',null,'Minutos que añade cada parada intermedia, por servicio'),
      el('p','sub','Cada punto es una estación: cuánto más tarda el tren que para en ella que el que pasa de largo. La raya es lo habitual.'),fig);
    responsive(fig,w=>{
      const est=w<620,L=est?6:128,D=est?6:236,X=v=>L+(w-L-D)*v/TOPE,paso=R*2+1;
      const filas=C.map(f=>{const col=new Map(),pts=f.est.filter(x=>x.total<=TOPE).map(x=>{const k=Math.round((X(x.total)-L)/paso),n=col.get(k)||0;col.set(k,n+1);return {...x,k,n};});return {...f,pts,alto:Math.max(est?0:44,Math.max(...col.values(),1)*paso)};});
      const cab=est?46:14,H=filas.reduce((a,f)=>a+f.alto+cab+18,0)+30,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart an-enjambre','aria-hidden':'true'});
      for(const t of ticks(TOPE,4))s.append(svg('line',{x1:X(t),x2:X(t),y1:6,y2:H-24,class:t?'grid':'axis'}),svg('text',{x:X(t),y:H-6,'text-anchor':t===0?'start':t===TOPE?'end':'middle'},t?'+'+t+' min':'0'));
      let y=0;
      for(const f of filas){
        y+=cab+f.alto+6;
        const mx=X(f.total),nota=f.est.length<5?'solo '+f.est.length+' estaciones':f.est.length+' estaciones';
        s.append(svg('line',{x1:L,x2:w-D,y1:y,y2:y,class:'axis'}));
        for(const p of f.pts)s.append(tip(svg('circle',{cx:L+p.k*paso+R,cy:y-R-1-p.n*paso,r:R,class:'dot'}),[nomE(p.s)+': '+min1(p.total),
          min1(p.frenar)+' al frenar y arrancar, '+min1(p.anden)+' en el andén',
          `${nomE(p.ej.a)} → ${nomE(p.ej.b)}: ${p.ej.paran} paran y ${p.ej.pasan} pasan de largo`]));
        s.append(svg('line',{x1:mx,x2:mx,y1:y-f.alto,y2:y+8,class:'an-med'}));
        if(est)s.append(svg('text',{x:L,y:y-f.alto-26,class:'v'},f.fam+': '+min1(f.total)),svg('text',{x:L,y:y-f.alto-11,class:'lab'},nota));
        else{const a=y-34;
          s.append(svg('text',{x:L-12,y:y-4,'text-anchor':'end',class:'v'},f.fam),svg('text',{x:w-D+14,y:a,class:'v'},min1(f.total)+' por parada'),
            svg('text',{x:w-D+14,y:a+17,class:'lab'},`${f1(f.frenar)} al frenar y arrancar`),svg('text',{x:w-D+14,y:a+33,class:'lab'},`${f1(f.anden)} en el andén · ${nota}`));}
        y+=12;
      }
      return s;
    },'Minutos que añade cada parada: '+C.map(f=>f.fam+', '+f1(f.total)).join('; '));
    const ol=el('ol','an-explain');
    ['Se buscan dos estaciones por las que pasan trenes que paran en medio y trenes que no.',
      'Se resta lo que tardan unos y otros. La diferencia es lo que se pierde al frenar y volver a coger velocidad.',
      'Se suman los minutos que el tren está quieto en el andén. Cuanto más rápido va, más caro le sale parar.'].forEach((t,i)=>{const li=el('li',null,t);li.dataset.n=i+1;ol.append(li);});
    info(c,'Cómo se calcula',[ol,note('Se comparan los horarios de toda la semana, siempre del mismo servicio y del mismo tramo. El horario va en minutos enteros: una diferencia de un minuto puede ser redondeo.')]);
    c.append(note('Los valores de frenar y de andén son medianas por separado, y por eso no siempre suman el total. En Regional, el horario suele dar la misma hora para llegar y salir: los segundos de andén van dentro de la marcha.'
        +(fuera.length?' Fuera del gráfico por pasar de '+TOPE+' min: '+fuera.map(x=>nomE(x.s)+' ('+x.fam+', '+f1(x.total)+')').join('; ')+'.':'')+' Cercanías no sale: casi todos sus trenes paran en todas.'),
      dataTable([{label:'Estación',get:r=>nomE(r.s)},{label:'Servicio',key:'fam'},{label:'Frenar y arrancar, min',n:true,opt:true,get:r=>f1(r.frenar)},{label:'Andén, min',n:true,opt:true,get:r=>f1(r.anden)},{label:'Total, min',n:true,get:r=>f1(r.total)},
        {label:'Tramo comparado',opt:true,get:r=>nomE(r.ej.a)+' → '+nomE(r.ej.b)}],C.flatMap(f=>f.est.map(x=>({...x,fam:f.fam}))).sort((a,b)=>b.total-a.total),'Lo que cuesta parar en cada estación'));
  }

  /* Dos tarjetas con los mismos mandos: en Oferta, lo que tarda el tren (c-paradas-sim); en Demanda, si habría viajeros para esa parada (c-paradas-vale). */
  function simulador(X){
    const {T,trenes,coste}=X,c=$('#c-paradas-sim'),v=$('#c-paradas-vale'),E=T.estaciones,nomE=s=>estacion(E[s][0]);
    let V=[],base=null,P=null,on=new Set(),anden=new Map();
    const od=selectorOD('p',X,{o:lugar(T,'Madrid'),d:lugar(T,'Barcelona')},()=>carga());
    const st=lista('p-t','Tren de partida',[]);st.box.classList.add('an-ancho');
    const tools=el('div','an-tools');tools.append(...od.cajas,st.box);
    const kp=el('div'),fig=conTip(el('div')),acc=el('div','an-tools'),tb=el('div'),res=el('p','an-read'),real=el('p','an-read');res.setAttribute('aria-live','polite');
    if(c)c.replaceChildren(el('h3',null,'Simulador: quita y pon paradas'),tools,kp,fig,legend([['c-navy','En marcha'],['c-parada','Frenar y arrancar'],['c-anden','Quieto en el andén']]),res,real,acc,tb);
    acc.append(boton('Como hoy',()=>{on=new Set(P.paradas.filter(p=>p.hoy).map(p=>p.s));anden.clear();draw();}),boton('Sin paradas',()=>{on.clear();draw();}),boton('Parar en todas',()=>{on=new Set(P.paradas.map(p=>p.s));draw();}));
    const activas=()=>P.paradas.filter(p=>on.has(p.s)).map(p=>({...p,anden:anden.get(p.s)??p.anden}));
    const chart=c&&responsive(fig,w=>{
      if(!P)return svg('svg',{width:w,height:10});
      const hoy=MD.recorrido(P.limpio,P.paradas.filter(p=>p.hoy)),cero=MD.recorrido(P.limpio,[]),tuyo=MD.recorrido(P.limpio,activas()),filas=[['Tu tren',tuyo,1],['Hoy',hoy],['Sin paradas',cero]];
      const L=w<520?0:96,Rm=w<520?4:74,max=Math.max(hoy.total,tuyo.total)*1.01,Xx=m=>L+(w-L-Rm)*m/max,alt=28,arriba=74,paso=w<520?74:52,H=arriba+3*paso+22,sale=base.sale;
      const s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart an-gantt','aria-hidden':'true'}),cada=[10,15,30,60,120].find(x=>max/x<=(w<520?5:9))||240;
      for(let m=0;m<=max;m+=cada)s.append(svg('line',{x1:Xx(m),x2:Xx(m),y1:arriba-6,y2:H-20,class:'grid'}),svg('text',{x:Math.max(Xx(m),12),y:H-5,'text-anchor':'middle'},m?dur(m):'0'));
      filas.forEach(([n,r,mio],i)=>{const y=arriba+i*paso,trozo=(a,b,cls,lin)=>{if(b-a>1e-6)s.append(tip(svg('rect',{x:Xx(a),y,width:Math.max(1.5,Xx(b)-Xx(a)),height:alt,class:cls}),lin));};
        if(w<520)s.append(svg('text',{x:0,y:y-(mio?-alt-14:5),class:'lab'},n+' · '+dur(r.total)));else s.append(svg('text',{x:L-10,y:y+alt/2+5,'text-anchor':'end',class:mio?'v':'lab'},n),svg('text',{x:Xx(r.total)+8,y:y+alt/2+5,class:'v'},dur(r.total)));
        let de=nomE(base.t.est[base.i]),m=0;
        for(const p of [...r.paradas,{s:base.t.est[base.j],ini:r.total,fin:r.total}]){
          trozo(m,p.ini,'marcha'+(mio?'':' ctx'),[`${de} → ${nomE(p.s)}`,`En marcha: ${dur(p.ini-m)}`,`De ${hm(sale+m)} a ${hm(sale+p.ini)}`]);
          if(p.fin>p.ini){const lin=[nomE(p.s)+': '+min1(p.coste),`${min1(p.sale-p.llega)} en el andén y ${min1(p.coste-p.sale+p.llega)} al frenar y arrancar`,`Llega a las ${hm(sale+p.llega)} y sale a las ${hm(sale+p.sale)}`];
            trozo(p.ini,p.llega,'parada',lin);trozo(p.llega,p.sale,'anden',lin);trozo(p.sale,p.fin,'parada',lin);}
          de=nomE(p.s);m=p.fin;}});
      // Nombres de las paradas de tu tren, en dos alturas para que no se pisen; si no caben, los da la tabla.
      const fin=[-99,-99];for(const p of [{s:base.t.est[base.i],x:0,m:0},...tuyo.paradas.map(p=>({s:p.s,m:p.llega})),{s:base.t.est[base.j],m:tuyo.total}]){const x=Xx(p.m),t=nomE(p.s),an=t.length*7.4,iz=x-an/2<L,de=x+an/2>w,a=iz?Math.max(L,0):de?w-an:x-an/2,k=fin[0]<a-6?0:fin[1]<a-6?1:-1;
        s.append(svg('line',{x1:x,x2:x,y1:k===1?22:k===0?44:arriba-8,y2:arriba,class:'mark'}));if(k<0)continue;fin[k]=a+an;s.append(svg('text',{x:iz?a:de?w:x,y:k?16:38,'text-anchor':iz?'start':de?'end':'middle',class:'lab'},t));}
      return s;
    },'Duración de tu tren, del de hoy y del mismo tren sin paradas');
    /* Un tren de verdad con esas mismas paradas: así se ve cuánto se equivoca el simulador. */
    const contraste=total=>{
      const S=[...on].sort((a,b)=>a-b).join(),q=V.filter(x=>x!==base&&x.t.marca===base.t.marca&&!x.t.sinLlegada&&x.t.est[x.i]===base.t.est[base.i]&&x.t.est[x.j]===base.t.est[base.j]&&x.t.est.slice(x.i+1,x.j).sort((a,b)=>a-b).join()===S);
      if(!q.length)return real.replaceChildren('Ningún otro '+base.t.marca+' de ese día hace justo esas paradas: no hay con qué comprobar el resultado.');
      const m=MD.med(q.map(x=>x.min)),d=Math.round(total-m);
      real.replaceChildren(`Comprobación: ${q.length===1?'el '+base.t.marca+' de las '+hm(q[0].sale)+' hace':'hay '+q.length+' '+base.t.marca+' que hacen'} justo esas paradas y ${q.length===1?'tarda':'tardan'} `,el('strong',null,dur(m)),
        d?`. El simulador se desvía ${Math.abs(d)} min.`:'. El simulador acierta.');
    };
    const draw=()=>{
      if(v)vale();if(!c)return;
      const hoy=P.total,r=MD.recorrido(P.limpio,activas()),d=Math.round(r.total)-hoy,sale=base.sale,cu=new Map(r.paradas.map(p=>[p.s,p])),h0=new Map(MD.recorrido(P.limpio,P.paradas.filter(p=>p.hoy)).paradas.map(p=>[p.s,p]));
      kp.replaceChildren(cifras([{v:dur(hoy),t:'hoy'},{v:dur(P.limpio),t:'sin paradas'},{v:dur(r.total),t:'tu tren',cls:'k-g0'},{v:Math.abs(d)+' min',t:d?`${d>0?'más lento':'más rápido'} que hoy (${pct(100*Math.abs(d)/hoy)})`:'de diferencia con hoy'}]));
      chart.repaint();
      res.replaceChildren('Parar supone ',el('strong',null,dur(r.extra)),' de los ',dur(r.total),' de tu tren: un ',el('strong',null,pct(100*r.extra/r.total)),' del viaje.');contraste(r.total);
      const foco=document.activeElement?.id;
      const fila=(s,m,m0)=>({s,m,m0,fijo:true}),rows=[fila(base.t.est[base.i],0,0),...P.paradas.map(p=>({...p,m:cu.get(p.s)?.llega,m0:h0.get(p.s)?.llega,anden:anden.get(p.s)??p.anden})),fila(base.t.est[base.j],r.total,hoy)].map(x=>({...x,_cls:x.fijo||on.has(x.s)?'':'an-off'}));
      tb.replaceChildren(tabla([
        {label:'Para',
          nodo:p=>{
            if(p.fijo)return el('span','an-nada','Siempre');
            const l=el('label','an-si'),i=el('input');
            i.type='checkbox';
            i.id='p-c'+p.s;
            i.checked=on.has(p.s);
            i.setAttribute('aria-label','Parar en '+nomE(p.s));
            i.onchange=()=>{i.checked?on.add(p.s):on.delete(p.s);draw();};
            l.append(i);
            return l;
          }},
        {label:'Estación',nodo:p=>{const x=el('span',null,nomE(p.s));if(!p.fijo&&!p.hoy)x.append(' ',el('small','an-nada','hoy no para'));return x;}},
        {label:'Hora de tu tren',n:true,get:p=>p.m===undefined?'—':hm(sale+p.m)},{label:'Hora de hoy',n:true,opt:true,get:p=>p.m0===undefined?'—':hm(sale+p.m0)},
        {label:'Min en andén',n:true,opt:true,
          nodo:p=>{
            if(p.fijo)return el('span','an-nada','—');
            const i=el('input','an-num');
            Object.assign(i,{type:'number',min:0,max:20,step:1,value:p.anden,id:'p-a'+p.s});
            i.disabled=!on.has(p.s);
            i.setAttribute('aria-label','Minutos en el andén de '+nomE(p.s));
            i.onchange=()=>{anden.set(p.s,Math.max(0,Math.min(20,+i.value||0)));draw();};
            return i;
          }},
        {label:'Frenar y arrancar',n:true,opt:true,get:p=>p.fijo?'—':(p.medido?'':'≈ ')+min1(p.frenar)},{label:'Cuesta en total',n:true,get:p=>p.fijo?'—':(p.medido?'':'≈ ')+min1(p.frenar+p.anden)}],rows,{caption:'Paradas del tren simulado',alto:rows.length>14}));
      if(foco)document.getElementById(foco)?.focus();
    };

    /* ¿Compensa? A bordo, cuota y precio de la CNMC; el patrón para saber si una ciudad daría esos viajeros es Madrid–Zaragoza. */
    const nada=note('Entre estas dos ciudades no hay trenes directos ese día.'),vb=el('div'),vt=el('div'),vf=conTip(el('div')),N={},
      CORR={Barcelona:'Madrid-Barcelona',València:'Madrid-Valencia','Alacant/Alicante':'Madrid-Alicante',Sevilla:'Madrid-Sevilla',Málaga:'Madrid-Málaga'},PROD={Avant:'MD AV',Intercity:'LD Convencional',Regional:'MD Convencional'};
    if(v)v.replaceChildren(el('h3',null,'¿Compensa añadir una parada?'),
      el('p','sub','Una parada nueva alarga el viaje de todos los de a bordo y algunos se van. Compensa si en esa ciudad suben o bajan bastantes para cubrirlos. Los datos de partida son reales; el resultado es una estimación.'),...(c?[]:[tools,nada]),vb);
    const QUE={dato:'Dato publicado',calc:'Calculado con datos',est:'Estimación',sup:'Supuesto nuestro'},origen=d=>[
      ['Viajeros a bordo y ocupación','calc',`Viajeros, plazas y trenes por km de la CNMC, de ${d.desde.replace('T',' T')} a ${d.hasta.replace('T',' T')}. Es la media de ${d.de}, no la de este tren.`],
      ...(d.precio?[['Ingreso por viajero','dato','CNMC, media de 2025 en la ruta.']]:[]),['Habitantes','dato','INE, el municipio de la estación.'],
      ['Minutos que alarga','calc','Horarios publicados: trenes que paran frente a trenes que no. Si no hay con qué comparar, el valor habitual de su clase.'],
      ['Cuota del tren','est',d.sabe?'Modelo de la CNMC para 2024. La del coche no se puede comprobar: no hay datos reales.':'No existe para esta ruta. Se supone que todos podrían irse.'],
      ['Viajeros que se van','est','Sensibilidad (0,0345) y valor de la hora (15 €) del modelo de la CNMC'+(base.t.fam==='Alta velocidad'?'.':', pensado para la alta velocidad: aquí es una aproximación.')],
      ['Hacen falta','sup','Dos por cada uno que se va: quien sube a mitad de camino paga, de media, medio trayecto.'],
      ['Cabe esperar','sup','Que cada ciudad viaje tanto como Zaragoza a Madrid. No es una previsión de viajeros.']];
    const patron=()=>{const z=lugar(T,'Zaragoza'),m=lugar(T,'Madrid'),r=X.mercado.p2p.rutas['Madrid-Zaragoza'],pob=T.lugares[z][1],n=MD.directos(T,trenes,z,m).length+MD.directos(T,trenes,m,z).length;return {hab:r.viajeros/pob,tren:r.viajeros/365/n,n};};
    const datos=()=>{
      const a=T.lugares[od.S.o][0],b=T.lugares[od.S.d][0],k=a==='Madrid'?CORR[b]:b==='Madrid'?CORR[a]:null,tri=X.cnmc.trimestral;
      if(base.t.fam==='Alta velocidad'){
        const t=k?tri[k]||tri['Madrid-Málaga/Granada']:Object.values(CORR).map(x=>tri[x]||tri['Madrid-Málaga/Granada']).reduce((A,B)=>A.slice(-4).map((x,i)=>x.map((y,j)=>j?y+B.slice(-4)[i][j]:y)));
        return {...MD.porTren(t),de:k?'los trenes del corredor '+k.replace('-','–'):'los cinco corredores de alta velocidad',cuota:k?X.mercado.cuotas.rutas[k][0]:0,precio:k?X.mercado.p2p.rutas[k].ingreso:null,sabe:!!k};}
      return {...MD.porTren(tri[PROD[base.t.fam]]),de:{Avant:'los Avant',Intercity:'la larga distancia convencional',Regional:'la media distancia convencional'}[base.t.fam],cuota:0,precio:null,sabe:false};
    };
    const vale=()=>{
      const mod=X.D.demanda.modelo,d=datos(),Z=N.z||(N.z=patron());
      const rows=P.paradas.map(p=>{const m=p.frenar+(anden.get(p.s)??p.anden),l=E[p.s][3],pob=T.lugares[l][1],q=MD.compensa({min:m,abordo:d.viajeros,cuota:d.cuota,mod}),n=pob?MD.directos(T,trenes,od.S.o,l).filter(x=>x.t!==base.t).length+1:0;
        return {s:p.s,hoy:p.hoy,min:m,...q,pob,n,cabe:pob?pob*Z.hab/365/2/n:null};});
      for(const r of rows)r.v=r.cabe===null?'sin':r.cabe>=1.25*r.faltan?'si':r.cabe>=.8*r.faltan?'justo':'no';
      const con=rows.filter(r=>r.cabe!==null).sort((a,b)=>b.cabe/b.faltan-a.cabe/a.faltan),max=Math.max(1,...rows.map(r=>Math.max(r.faltan,r.cabe||0)));
      const VER={si:'Compensaría',justo:'Muy justo',no:'No compensaría',sin:'Sin población con que comparar'};
      vb.replaceChildren(cifras([{v:fmt(d.viajeros),t:'viajeros a bordo, de media'},{v:pct(d.ocupacion),t:'de las plazas ocupadas'},{v:d.sabe?pct(d.cuota):'Sin dato',t:d.sabe?'de los viajes en tren, según el modelo de la CNMC':'de cuota del tren: se usa el caso peor'},
        {v:d.precio?f1(d.precio)+' €':'Sin dato',t:'ingreso medio por viajero, sin IVA'}]),vf,vt);
      const ul=el('ul','an-vale');
      for(const r of [...rows].sort((a,b)=>(a.cabe===null)-(b.cabe===null)||(b.cabe||0)/b.faltan-(a.cabe||0)/a.faltan)){
        const li=el('li','v-'+r.v),pista=el('span','an-vale-p'),b1=el('span','an-vale-b');b1.style.width=100*(r.cabe||0)/max+'%';const raya=el('span','an-vale-r');raya.style.left=100*r.faltan/max+'%';pista.append(b1,raya);
        li.append(el('span','nm',nomE(r.s)+(r.hoy?'':' (nueva)')),pista,el('span','ver',VER[r.v]));
        tip(li,[nomE(r.s)+(r.hoy?', hoy para':', hoy no para'),`Alarga el viaje ${min1(r.min)} y se van ${f1(r.van)} viajeros${d.precio?` (${fmt(r.van*d.precio)} €)`:''}`,`Hacen falta ${Math.ceil(r.faltan)} que suban o bajen allí`,
          r.cabe===null?'No es capital de provincia: sin población en estos datos':`Cabe esperar ${fmt(r.cabe)}: ${mill(r.pob)} hab. y ${plural(r.n,'tren','trenes')} al día en este sentido`]);
        ul.append(li);}
      vf.replaceChildren(rows.length?ul:note('Entre estas dos estaciones no hay paradas posibles.'));
      const mejor=con.find(r=>!r.hoy&&r.v==='si')||con[0];
      vt.replaceChildren(legend([['c-navy','Viajeros que cabe esperar en ese tren'],['lg-raya','Los que hacen falta para que compense']]),
        ...(mejor?[el('p','an-result',`${nomE(mejor.s)}: hacen falta ${Math.ceil(mejor.faltan)} viajeros y cabe esperar unos ${fmt(mejor.cabe)}. ${VER[mejor.v]}.`)]:[]),
        tabla([{label:'Parada',get:r=>nomE(r.s)+(r.hoy?'':' (nueva)')},{label:'Alarga, min',n:true,opt:true,get:r=>f1(r.min)},{label:'Se van',n:true,opt:true,get:r=>f1(r.van)},...(d.precio?[{label:'Ingresos perdidos por tren',n:true,opt:true,get:r=>fmt(r.van*d.precio)+' €'}]:[]),
          {label:'Hacen falta',n:true,get:r=>Math.ceil(r.faltan)},{label:'Cabe esperar',n:true,get:r=>r.cabe===null?'—':fmt(r.cabe)},{label:'Resultado',cls:'an-ver',nodo:r=>el('span','v-'+r.v,VER[r.v])}],rows,{caption:'Viajeros necesarios para que compense cada parada',
            alto:rows.length>14}),el('h4','an-h4 an-sep','Qué es real y qué es estimado'),
          tabla([{label:'Cifra',get:x=>x[0]},{label:'Qué es',cls:'an-que',nodo:x=>el('span','q-'+x[1],QUE[x[1]])},{label:'De dónde sale',get:x=>x[2]}],origen(d),{caption:'Qué cifras son reales y cuáles estimadas'}));
    };
    if(v)info(v,'De dónde sale cada número',[(()=>{const u=el('ul','plain'),Z=patron();for(const t of [
      'A bordo: viajeros-km entre tren-km de los cuatro últimos trimestres (CNMC). Es la carga media de todo el recorrido.',
      'Se van: la CNMC calcula que cada euro de más en el coste del viaje quita viajeros al tren, y valora la hora en 15 €. Se aplica a los minutos que alarga la parada.',
      'Cuota: qué parte de los viajes va en tren. Es teórica: la calcula el modelo de la CNMC para 2024, porque no hay datos reales del coche. Solo existe en cinco rutas. En las demás se supone que todos podrían irse, que es el caso peor.',
      'Hacen falta: dos por cada uno que se va, porque quien sube o baja a mitad de camino paga, de media, medio trayecto.',
      `Cabe esperar: si la ciudad viajara como Zaragoza a Madrid, ${f1(Z.hab)} viajes por habitante al año (CNMC 2025 e INE), repartidos entre los trenes del día. En Zaragoza salen ${fmt(Z.tren)} viajeros por tren.`])u.append(el('li',null,t));return u;})(),
      note('Los datos de partida son publicados; el resultado es una estimación. Parte de esos viajeros vendría de otros trenes que ya paran allí. No cuenta la energía ni el canon de parar.')]);

    const pone=k=>{base=V[k];P=MD.plan(T,trenes,coste,base);on=new Set(P.paradas.filter(p=>p.hoy).map(p=>p.s));anden.clear();draw();};
    const carga=()=>{V=od.viajes();const vacio=!V.length;for(const x of [kp,fig,acc,tb,res,real,vb])x.hidden=vacio;nada.hidden=!vacio;
      if(vacio){st.pon([['','Sin trenes directos']]);return;}
      // De partida, un tren con pocas paradas y, entre ellas, la más habitual de la ruta: así se ve qué pasa al quitarla.
      const veces=new Map(),medias=x=>x.t.est.slice(x.i+1,x.j);for(const x of V)for(const e of medias(x))veces.set(e,(veces.get(e)||0)+1);const comun=x=>Math.max(...medias(x).map(e=>veces.get(e)));
      const bueno=V.map((x,i)=>[x,i]).filter(([x])=>x.paradas>0&&!x.t.sinLlegada).sort((a,b)=>a[0].paradas-b[0].paradas||comun(b[0])-comun(a[0])||a[0].min-b[0].min)[0]?.[1]??0;
      st.pon(V.map((x,i)=>[i,`${hm(x.sale)} · ${x.t.marca}${x.t.num?' '+x.t.num:''} · ${dur(x.min)} · ${plural(x.paradas,'parada','paradas')}`]),bueno);pone(bueno);};
    st.sel.addEventListener('change',()=>pone(+st.valor));carga();
    if(c)c.append(note('Las horas de hoy son las publicadas. Lo que cuesta cada parada sale de comparar trenes que hacen el mismo tramo parando y sin parar; con ≈ no hay con qué comparar y se usa el valor habitual. '
      +'Probado con trenes reales, se equivoca 1,5 minutos en alta velocidad y unos 5 en Regional e Intercity (error mediano). No mira si hay hueco en la vía para el nuevo horario.'));
  }

  /* ══ 5 · Hora punta y hora valle ══ */
  const FR={punta:'Hora punta',llano:'Hora llana',valle:'Hora valle'},hora=h=>`De ${h} a ${h+1} h`;
  function punta(X){
    const {T}=X,c=$('#c-punta');let V=[],F=null,n=[];
    const od=selectorOD('h',X,{o:lugar(T,'Madrid'),d:lugar(T,'Barcelona')},()=>draw()),sd=lista('h-dia','Día',DIAS.map((d,i)=>[i,d]),2);
    const tools=el('div','an-tools');tools.append(...od.cajas,sd.box);
    const kp=el('div'),fig=conTip(el('div')),res=el('p','an-result'),sem=conTip(el('div')),semT=el('div');res.setAttribute('aria-live','polite');sem.append(semT);
    c.replaceChildren(el('h3',null,'Trenes que salen cada hora'),tools,kp,fig,
      legend([['f-punta','Punta: un 25 % más de trenes que la media, o más'],['f-llano','Llano: cerca de la media'],['f-valle','Valle: un 25 % menos, o aún menos']]),res,el('h3','an-sep','La semana entera'),el('p','sub','Más intenso, más trenes. Pulsa un día para verlo arriba.'),sem);
    info(c,'Para qué sirve en el trabajo',[(()=>{const u=el('ul','plain');for(const t of [
      'Coeficiente de punta: trenes de la hora más cargada entre los de una hora media. Con 1, el servicio es uniforme; por encima de 2, muy concentrado.',
      'Intervalo: minutos entre un tren y el siguiente. Es lo que espera quien pierde el suyo.',
      'Decide el parque: los trenes que hacen falta los marca la hora punta, aunque el resto del día sobren.',
      'Decide el precio: en punta se vende casi solo; en valle hay que bajarlo para llenar.'])u.append(el('li',null,t));return u;})()]);
    const chart=responsive(fig,w=>{
      const H=330,L=8,B=78,Tp=26,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart','aria-hidden':'true'});if(!F)return s;
      const h0=Math.min(5,F.a),k=24-h0,bw=(w-L*2)/k,max=Math.max(...n,2),Y=v=>H-B-(H-B-Tp)*v/max,Xm=m=>L+(m/60-h0)*bw,yr=H-28;
      s.append(svg('line',{x1:L,x2:w-L,y1:Y(0),y2:Y(0),class:'axis'}));
      for(let h=h0;h<24;h++){const x=L+(h-h0)*bw,q=V.filter(v=>Math.floor(v.sale/60)%24===h);
        if(n[h]){s.append(tip(svg('rect',{x:x+bw*.1,y:Y(n[h]),width:bw*.8,height:Y(0)-Y(n[h]),rx:2,class:'f-'+F.tipo[h]}),[`${hora(h)}: ${plural(n[h],'tren','trenes')}`,`${FR[F.tipo[h]]}: ${f1(n[h]/F.media)} veces la media`,'Salen a las '+q.slice(0,
          8).map(v=>hm(v.sale)).join(', ')+(q.length>8?'…':'')]),
          svg('text',{x:x+bw/2,y:Y(n[h])-6,'text-anchor':'middle',class:'v'},n[h]));}
        if(w>560||(h-h0)%3===0)s.append(svg('text',{x:x+bw/2,y:H-B+18,'text-anchor':'middle'},h));}
      s.append(svg('line',{x1:L,x2:w-L,y1:Y(F.media),y2:Y(F.media),class:'goal'}),svg('text',{x:w-L,y:Y(F.media)-6,'text-anchor':'end',class:'lab an-halo'},'Media: '+f1(F.media)+' por hora'));
      // Regleta: cada raya es un tren, a su minuto de salida; el mayor hueco va señalado.
      const g=[...MD.huecos(V)].sort((a,b)=>b.min-a.min)[0];s.append(svg('line',{x1:L,x2:w-L,y1:yr,y2:yr,class:'grid'}));
      if(g){const a=Xm(g.desde),b=Xm(g.hasta),t=dur(g.min)+' sin tren';s.append(svg('rect',{x:a,y:yr-10,width:Math.max(1,b-a),height:20,class:'an-hueco'}));if(b-a>t.length*6.6)s.append(svg('text',{x:(a+b)/2,y:yr+5,'text-anchor':'middle',class:'lab'},t));}
      for(const v of V){const x=Xm(v.sale),y=[`${hm(v.sale)} · ${v.t.marca}${v.t.num?' '+v.t.num:''}`,`Llega a las ${hm(v.llega)}: ${dur(v.min)}, ${plural(v.paradas,'parada','paradas')}`];
        s.append(svg('line',{x1:x,x2:x,y1:yr-10,y2:yr+10,class:'an-tren'}),tip(svg('rect',{x:x-4,y:yr-14,width:8,height:28,class:'an-toca'}),y));}
      return s;
    },'Trenes que salen a cada hora, con las horas punta, llanas y valle, y la hora de salida de cada tren');
    const semana=()=>{
      const S=od.S,filas=DIAS.map((_,d)=>MD.porHora(MD.directos(T,X.trenes,S.o,S.d,{dia:d,fams:od.fams()}))),M=Math.max(1,...filas.flat()),h0=Math.min(5,...filas.map(f=>f.findIndex(x=>x)).filter(x=>x>=0)),w=el('div','an-white an-calor'),t=el('table');
      t.append(el('caption','visually-hidden','Trenes por día de la semana y hora de salida'));
      const tr=el('tr');tr.append(el('td'));for(let h=h0;h<24;h++){const th=el('th','n',h);th.scope='col';tr.append(th);}const tt=el('th','n','Total');tt.scope='col';tr.append(tt);const th=el('thead');th.append(tr);const b=el('tbody');
      filas.forEach((f,d)=>{
        const r=el('tr',d===S.dia?'an-sel':null),k=el('th'),bt=boton(DIAS[d],()=>{S.dia=d;sd.sel.value=String(d);od.destinos();draw();},'an-link');k.scope='row';bt.setAttribute('aria-pressed',String(d===S.dia));k.append(bt);r.append(k);
        for(let h=h0;h<24;h++)r.append(tip(el('td','q'+(f[h]?Math.max(1,Math.ceil(5*f[h]/M)):0),f[h]||''),[`${DIAS[d]}, ${hora(h).toLowerCase()}`,f[h]?plural(f[h],'tren','trenes'):'Ningún tren']));
        r.append(el('td','n tot',f.reduce((x,y)=>x+y,0)));b.append(r);});
      t.append(th,b);w.append(t);semT.replaceChildren(w);};
    const draw=()=>{
      V=od.viajes();n=MD.porHora(V);F=MD.franjas(n);semana();const no=!F;for(const x of [kp,fig,res])x.hidden=no;if(no)return;
      const H=MD.huecos(V),en=k=>H.filter(h=>F.tipo[Math.floor(h.desde/60)%24]===k).map(h=>h.min),media=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null,ip=media(en('punta')),iv=media(en('valle')),mayor=[...H].sort((a,b)=>b.min-a.min)[0];
      const hp=F.tipo.map((t,h)=>t==='punta'?h:-1).filter(h=>h>=0),tp=hp.reduce((a,h)=>a+n[h],0);
      kp.replaceChildren(cifras([{v:f1(F.coef),t:'coeficiente de punta',cls:'k-g0'},{v:pct(100*tp/F.total),t:'de los trenes, en punta'},{v:ip===null?'—':fmt(ip)+' min',t:'entre trenes en punta'},{v:iv===null?'—':fmt(iv)+' min',t:'entre trenes en valle'}]));chart.repaint();
      const rangos=[];for(const h of hp){const u=rangos.at(-1);if(u&&u[1]===h)u[1]=h+1;else rangos.push([h,h+1]);}
      const txt=F.total<8?`Solo hay ${plural(F.total,'tren','trenes')} ese día: con tan pocos, hablar de punta y valle dice poco.`:hp.length&&hp.length<F.horas?`Punta: ${rangos.map(([a,b])=>'de '+a+' a '+b).join(', ')} h.`:'El servicio es uniforme: no hay horas punta claras.';
      res.textContent=txt+(mayor?` El mayor hueco sin tren va de ${hm(mayor.desde)} a ${hm(mayor.hasta)} (${dur(mayor.min)}).`:'');};
    sd.sel.addEventListener('change',()=>{od.S.dia=+sd.valor;od.destinos();draw();});draw();
  }
  /* Viajeros por hora y trenes por hora en Cercanías: el único servicio con viajeros por franja publicados. */
  function cercanias(X){
    const c=$('#c-punta-dem'),DE={Madrid:['MADRID'],'Rodalies de Catalunya':['BARCELONA'],València:['VALENCIA'],Málaga:['MLAGA'],Sevilla:['SEVILLA'],Bilbao:['BILBAO','PAIS VASCO AM'],Asturias:['ASTURIAS','ASTURIAS AM'],'San Sebastián':['SAN SEBASTIN'],'Murcia–Alicante':['MURCIA'],
      Cantabria:['CANTABRIA','CANTABRIA AM'],Cádiz:['CDIZ']};
    const M=X.mercado.cercanias,TR=X.D.cercanias_horas,noms=Object.keys(DE).filter(k=>TR[k]&&DE[k].every(x=>M.nucleos[x])),suma=a=>a.reduce((x,y)=>x+y,0);
    const via=k=>Array.from({length:24},(_,h)=>DE[k].reduce((a,x)=>a+M.nucleos[x][2*h]+M.nucleos[x][2*h+1],0));
    let k=noms[0],Q=null;const sn=lista('hc-n','Núcleo',noms.map(x=>[x,x]),k),rm=range('hc-m',{label:'Trenes que cambio de hora',min:0,max:100,step:1,value:0,unit:v=>plural(v,'tren','trenes'),scale:['0','100']}),pan=el('div','an-panel an-fila');pan.append(sn.box,rm.box);
    const kp=el('div'),fig=conTip(el('div')),res=el('p','an-result');res.setAttribute('aria-live','polite');
    c.replaceChildren(el('h3',null,'¿Salen los trenes a la hora a la que viaja la gente?'),el('p','sub','En Cercanías se puede comprobar: es el único servicio que publica viajeros por franja horaria.'),pan,kp,fig,res);
    const chart=responsive(fig,w=>{
      const H=430,L=w<560?8:44,D=8,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart','aria-hidden':'true'});if(!Q)return s;
      const hs=Q.v.map((_,h)=>h).filter(h=>h>=5),bw=(w-L-D)/hs.length,A=232,pv=Q.v.map(x=>100*x/suma(Q.v)),pt=Q.n.map(x=>100*x/suma(Q.n)),mx=Math.max(...pv,...pt),Y=v=>A-(A-26)*v/mx,x=h=>L+(h-5)*bw;
      s.append(svg('text',{x:L,y:12,class:'v'},w<520?'Viajeros y trenes de cada hora, % del día':'Parte del día que viaja y parte de los trenes que salen, cada hora'));
      for(const t of ticks(mx,4))if(t<=mx)s.append(svg('line',{x1:L,x2:w-D,y1:Y(t),y2:Y(t),class:t?'grid':'axis'}),...(L>20?[svg('text',{x:L-6,y:Y(t)+4,'text-anchor':'end'},t+' %')]:[]));
      const pts=[];for(const h of hs){s.append(svg('rect',{x:x(h)+bw*.12,y:Y(pv[h]),width:bw*.76,height:Y(0)-Y(pv[h]),class:'f-llano'}));pts.push(`${x(h)+bw/2},${Y(pt[h])}`);}
      s.append(svg('polyline',{points:pts.join(' '),class:'fit'}));for(const h of hs)s.append(svg('circle',{cx:x(h)+bw/2,cy:Y(pt[h]),r:4,class:'dot'}));
      // Abajo, viajeros por tren frente a la media: hacia arriba van más llenos; hacia abajo, más vacíos.
      const y0=350,top=Math.max(1,...Q.i.filter(z=>z!==null).map(z=>Math.abs(z-1))),esc=52/top;s.append(svg('text',{x:L,y:272,class:'v'},'Viajeros por tren frente a la media del día'),svg('line',{x1:L,x2:w-D,y1:y0,y2:y0,class:'axis'}));
      for(const h of hs){const z=Q.i[h];if(z!==null){const a=(z-1)*esc,al=Math.max(1,Math.abs(a));s.append(svg('rect',{x:x(h)+bw*.12,y:a>0?y0-al:y0,width:bw*.76,height:al,class:a>0?'parada':'viaje'}));if(bw>34)s.append(svg('text',{x:x(h)+bw/2,y:a>0?y0-al-5:y0+al+14,
        'text-anchor':'middle',class:'lab'},'×'+f1(z)));}
        if(w>560||(h-5)%4===0)s.append(svg('text',{x:x(h)+bw/2,y:H-6,'text-anchor':'middle'},h));
        s.append(tip(svg('rect',{x:x(h),y:20,width:bw,height:H-26,class:'an-toca'}),[hora(h),`Viaja el ${f1(pv[h])} % de la gente (${fmt(Q.v[h])})`,`Sale el ${f1(pt[h])} % de los trenes (${fmt(Q.n[h])})`,z===null?'Sin trenes':`Cada tren lleva ${f1(z)} veces la media`]));}
      return s;
    },'Viajeros y trenes de Cercanías por hora, y viajeros por tren frente a la media');
    const draw=()=>{const v=via(k),t=TR[k],m=MD.mueve(v,t,+rm.inp.value),i0=MD.carga(v,t),i=MD.carga(v,m.n),de=a=>a.map((x,h)=>[x,h]).filter(x=>x[0]!==null).sort((a,b)=>b[0]-a[0])[0],a=de(i0),b=de(i);Q={v,n:m.n,i};chart.repaint();
      kp.replaceChildren(cifras([{v:fmt(suma(v)),t:'viajeros al día'},{v:fmt(suma(t)),t:'trenes al día'},{v:f1(Math.max(...v)/(suma(v)/v.filter(x=>x).length)),t:'coeficiente de punta de los viajeros'},{v:'×'+f1(b[0]),t:'viajeros por tren en la hora más llena',cls:'k-extra'}]));
      res.textContent=+rm.inp.value===0?`De ${a[1]} a ${a[1]+1} h, cada tren lleva ${f1(a[0])} veces los viajeros de un tren medio. Mueve trenes de las horas vacías a las llenas y mira cuánto baja.`
        :m.hechos?`Con ${plural(m.hechos,'tren cambiado de hora','trenes cambiados de hora')}, sin añadir ninguno, la hora más llena pasa de ${f1(a[0])} a ${f1(b[0])} veces la media.${m.hechos<+rm.inp.value?' Mover más ya no mejora nada.':''}`:'Mover trenes ya no mejora nada.';};
    sn.sel.addEventListener('change',()=>{k=sn.valor;draw();});rm.inp.addEventListener('input',draw);draw();
    c.append(legend([['f-llano','Viajeros'],['lg-fit','Trenes'],['c-parada','Más llenos que la media'],['c-ctx','Más vacíos']]),
      note(`Viajeros que suben en un laborable medio, por media hora: Renfe Data, ${M.anio}, el último año con ese detalle. Trenes: el horario de hoy, por su hora de salida. Cuenta igual un tren largo que uno corto y suma los dos sentidos: en punta, el sentido cargado va aún más lleno.`));
  }

  /* ══ 6 · Ida y vuelta en el día ══ */
  function jornada(X){
    const {T,trenes}=X,c=$('#c-horas'),caps=T.lugares.map((l,i)=>[i,ciudad(l[0]),l[1]]).filter(x=>x[2]).sort((a,b)=>a[1].localeCompare(b[1],'es')),A0=300,A1=1440,CORTA=12;
    let o=lugar(T,'Madrid'),dia=2,min=6,desde=360,orden='util',todas=false;
    const so=lista('j-o','Vivo en',caps.map(x=>[x[0],x[1]]),o),sd=lista('j-d','Día',DIAS.map((d,i)=>[i,d]),2),
      ss=lista('j-s','Puedo salir a partir de',Array.from({length:16},(_,i)=>300+60*i).map(m=>[m,'Las '+m/60]),360),
      sm=range('j-h',{label:'Horas que necesito allí',min:1,max:12,step:1,value:6,unit:'h',scale:['1 h','12 h']}),
      sor=lista('j-r','Ordenar por',[['util','Más horas allí'],['pob','Más habitantes'],['min','Viaje más corto'],['trenes','Más trenes']],'util');
    const tools=el('div','an-panel an-fila');tools.append(so.box,sd.box,ss.box,sm.box,sor.box);
    const kp=el('div'),res=el('p','an-result'),caja=conTip(el('div')),lin=el('div'),pie=el('div');res.setAttribute('aria-live','polite');caja.append(lin);
    c.replaceChildren(el('h3',null,'Tu día en cada capital'),tools,kp,res,legend([['c-navy','Horas útiles en la ciudad'],['c-espera','En el tren'],['c-falta','No llega a las horas que pides']]),caja,pie,
      note('Trenes directos de media y larga distancia. A la ida, el que llega antes; a la vuelta, el último que llega antes de medianoche. No cuenta ir a la estación ni volver de ella.'));
    const pos=m=>100*(Math.min(A1,Math.max(A0,m))-A0)/(A1-A0),trozo=(a,b,cls,txt,lineas)=>{const s=el('span',cls,txt);s.style.left=pos(a)+'%';s.style.width=Math.max(.3,pos(b)-pos(a))+'%';return tip(s,lineas);};
    const tren=v=>`${v.t.marca}${v.t.num?' '+v.t.num:''}, ${dur(v.min)}`;
    const eje=()=>{const d=el('div','an-dia an-dia-eje'),p=el('div','an-dia-p');for(let h=6;h<=24;h+=3){const s=el('span',null,h+' h');s.style.left=pos(h*60)+'%';p.append(s);}d.append(el('span'),p,el('span','fin','Allí'));d.setAttribute('aria-hidden','true');return d;};
    const fila=r=>{
      const d=el('li','an-dia'+(r.ok?'':' no')),n=el('div','nm'),p=el('div','an-dia-p');n.append(el('strong',null,r.nom),el('small',null,plural(r.trenes,'tren','trenes')+' · '+mill(r.pob)+' hab.'));
      if(r.j){const {ida,vuelta}=r.j;
        p.append(trozo(ida.sale,ida.llega,'ida',null,[`Ida: ${hm(ida.sale)} → ${hm(ida.llega)}`,tren(ida)]));
        if(r.util>0){const m=trozo(ida.llega,vuelta.sale,'util',null,[`${dur(r.util)} en ${r.nom}`,`De ${hm(ida.llega)} a ${hm(vuelta.sale)}`]);if(pos(vuelta.sale)-pos(ida.llega)>17)m.append(el('b',null,hm(ida.llega)),el('b',null,hm(vuelta.sale)));p.append(m);}
        p.append(trozo(vuelta.sale,vuelta.llega,'vuelta',null,[`Vuelta: ${hm(vuelta.sale)} → ${hm(vuelta.llega)}`,tren(vuelta)]));
      }else p.append(el('em',null,r.despues?'Sin vuelta antes de medianoche':r.trenes?'No hay ida a partir de esa hora':'No hay ida directa'));
      d.append(n,p,el('strong','fin',r.util>0?dur(r.util):'No da'));return d;};
    const draw=()=>{
      const rows=[],nada=[];for(const [d,nom,pob] of caps){if(d===o)continue;const ida=MD.directos(T,trenes,o,d,{dia}),vu=MD.directos(T,trenes,d,o,{dia});if(!ida.length&&!vu.length)continue;const j0=MD.jornada(ida,vu,{desde}),j=j0&&j0.util>0?j0:null,h=MD.huecos(ida).sort((a,b)=>b.min-a.min)[0];
        const ok=!!j&&j.util>=min*60;(ok?rows:nada).push({nom,pob,j,ok,util:j?j.util:-1,trenes:ida.length,despues:ida.some(x=>x.sale>=desde),viaje:Math.min(...ida.map(x=>x.min)),hueco:h?h.min:null});}
      const f={util:(a,b)=>b.util-a.util,pob:(a,b)=>b.pob-a.pob,min:(a,b)=>a.viaje-b.viaje,trenes:(a,b)=>b.trenes-a.trenes}[orden];rows.sort(f);nada.sort(f);
      const hab=rows.reduce((a,r)=>a+r.pob,0),muchos=nada.filter(r=>r.trenes>=8).sort((a,b)=>b.trenes-a.trenes)[0],ver=[...rows,...nada];
      kp.replaceChildren(cifras([{v:fmt(rows.length),t:'capitales con '+min+' h allí o más',cls:'k-g0'},{v:fmt(nada.length),t:'con tren, pero sin tiempo'},{v:mill(hab),t:'habitantes a tu alcance'}]));
      res.textContent=muchos&&desde<=540?`${muchos.nom} tiene ${muchos.trenes} trenes al día y aun así no da para ${min} h: importa más a qué hora salen que cuántos hay.`
        :rows.length?`${rows[0].nom} es la primera de la lista: llegas a las ${hm(rows[0].j.ida.llega)} y sales a las ${hm(rows[0].j.vuelta.sale)}.`:`Si sales a partir de las ${desde/60}, no da para ${min} h en ninguna capital. Baja las horas o sal antes.`;
      const ul=el('ul','an-dias');ul.append(...ver.slice(0,todas?99:CORTA).map(fila));lin.replaceChildren(eje(),ul);
      const b=ver.length>CORTA?[boton(todas?'Ver menos':`Ver las ${ver.length} capitales`,()=>{todas=!todas;draw();})]:[];
      pie.replaceChildren(...b,dataTable([{label:'Capital',key:'nom'},{label:'Horas allí',n:true,get:r=>r.util>0?dur(r.util):'No da'},{label:'Sales',n:true,opt:true,get:r=>r.j?hm(r.j.ida.sale):'—'},{label:'Llegas',n:true,get:r=>r.j?hm(r.j.ida.llega):'—'},{label:'Vuelves',n:true,
        get:r=>r.j?hm(r.j.vuelta.sale):'—'},{label:'En casa',n:true,opt:true,get:r=>r.j?hm(r.j.vuelta.llega):'—'},
        {label:'Viaje más corto',n:true,opt:true,get:r=>dur(Number.isFinite(r.viaje)?r.viaje:null)},{label:'Trenes de ida',n:true,opt:true,key:'trenes'},{label:'Mayor hueco',n:true,opt:true,get:r=>dur(r.hueco)}],ver,'Horas útiles en cada capital yendo y volviendo en el día'));
    };
    so.sel.addEventListener('change',()=>{o=+so.valor;draw();});sd.sel.addEventListener('change',()=>{dia=+sd.valor;draw();});ss.sel.addEventListener('change',()=>{desde=+ss.valor;draw();});sor.sel.addEventListener('change',()=>{orden=sor.valor;draw();});
    sm.inp.addEventListener('input',()=>{min=+sm.inp.value;draw();});draw();
  }

  const con=f=>D=>AN.trenes().then(X=>f({...X,D})),conMercado=f=>D=>Promise.all([AN.trenes(),AN.capa('cnmc'),AN.capa('analisis-mercado')]).then(([X,cnmc,mercado])=>f({...X,D,cnmc,mercado}));
  AN.secciones.push([con(medianas),'minutos por parada','c-paradas-fam'],[con(simulador),'simulador de paradas','c-paradas-sim'],[con(punta),'hora punta','c-punta'],[con(jornada),'ida y vuelta','c-horas'],
    [conMercado(simulador),'parada nueva','c-paradas-vale'],[conMercado(cercanias),'viajeros por hora','c-punta-dem']);
})();
