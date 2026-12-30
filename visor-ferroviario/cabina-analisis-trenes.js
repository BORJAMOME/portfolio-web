/* Análisis de la oferta: los simuladores que miran cada tren (capas/analisis-trenes.json): paradas, hora punta e ida y vuelta en el
   día. Los cálculos están en cabina-analisis-modelo.js. */
(function(){
  'use strict';
  const {$,el,svg,fmt,f1,p0,dur,hm,mill,plural,pct,ciudad,estacion,note,legend,responsive,ticks,range,aviso,lista,boton,cifras,info,tabla,SERV}=window.AN,MD=window.AN_MODELO;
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

  /* ══ 4 · Paradas ══ */
  function medianas(D){
    const P=D.paradas,rows=P.familias,c=$('#c-paradas-fam');
    c.replaceChildren(el('h3',null,'Minutos que añade cada parada intermedia, por servicio'),el('p','sub','El punto es lo habitual; la barra, la mitad central de las rutas.'));
    const min=Math.min(0,...rows.map(f=>f.p25)),max=5*Math.ceil(Math.max(...rows.map(f=>f.p75))/5);
    responsive(c,w=>{
      const rh=40,H=rows.length*rh+30,L=Math.min(130,w*.34),Rm=70,X=v=>L+(w-L-Rm)*(v-min)/(max-min),s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart','aria-hidden':'true'});
      for(const t of ticks(max,w<520?2:4))s.append(svg('line',{x1:X(t),x2:X(t),y1:4,y2:H-22,class:t?'grid':'axis'}),svg('text',{x:X(t),y:H-6,'text-anchor':'middle'},t+' min'));
      rows.forEach((f,i)=>{
        const y=8+i*rh+rh/2;
        s.append(svg('text',{x:L-10,y:y+5,'text-anchor':'end',class:'lab'},f.fam+(f.relaciones<5?' *':'')),
          svg('rect',{x:X(f.p25),y:y-9,width:Math.max(2,X(f.p75)-X(f.p25)),height:18,rx:3,class:'box'}),
          svg('circle',{cx:X(f.mediana),cy:y,r:7,class:'dot'}),svg('text',{x:w-Rm+10,y:y+5,class:'v'},f1(f.mediana)+' min'));
      });
      return s;
    },'Minutos que añade cada parada intermedia: '+rows.map(f=>f.fam+', '+f1(f.mediana)).join('; '));
    const ol=el('ol','an-explain');
    ['Se buscan rutas en las que unos trenes paran más que otros.',
      'Se compara cuánto tarda cada uno con sus paradas: así sale cuántos minutos añade una más.',
      'Esos minutos incluyen frenar, estar en el andén y volver a coger velocidad. Por eso cuesta más parar un tren rápido.'].forEach((t,i)=>{
      const li=el('li',null,t);li.dataset.n=i+1;ol.append(li);});
    info(c,'Cómo se calcula y por qué importa',[ol,note('Importa porque cada parada suma viajeros en esa ciudad y resta tiempo a todos los que siguen a bordo. Un límite: un tren con más paradas también puede ir por otra vía o a otra hora.')]);
    if(rows.some(f=>f.relaciones<5))c.append(note('* Menos de cinco rutas comparables: es una orientación. Por debajo de cero, el tren con más paradas tarda menos por otros motivos.'));
  }
  function simulador(X){
    const {T,trenes,coste}=X,c=$('#c-paradas-sim'),v=$('#c-paradas-vale'),E=T.estaciones,nomE=s=>estacion(E[s][0]);
    let V=[],base=null,P=null,on=new Set(),anden=new Map();
    const od=selectorOD('p',X,{o:lugar(T,'Madrid'),d:lugar(T,'Barcelona')},()=>carga());
    const st=lista('p-t','Tren de partida',[]);st.box.classList.add('an-ancho');
    const tools=el('div','an-tools');tools.append(...od.cajas,st.box);
    const kp=el('div'),fig=el('div','an-rel'),acc=el('div','an-tools'),tb=el('div'),res=el('p','an-read');res.setAttribute('aria-live','polite');
    c.replaceChildren(el('h3',null,'Simulador: quita y pon paradas'),tools,kp,fig,legend([['c-navy','En marcha'],['c-parada','Tiempo que cuesta parar: frenar, andén y arrancar']]),res,acc,tb);
    acc.append(boton('Como hoy',()=>{on=new Set(P.paradas.filter(p=>p.hoy).map(p=>p.s));anden.clear();draw();}),boton('Sin paradas',()=>{on.clear();draw();}),boton('Parar en todas',()=>{on=new Set(P.paradas.map(p=>p.s));draw();}));
    const activas=()=>P.paradas.filter(p=>on.has(p.s)).map(p=>({...p,anden:anden.get(p.s)??p.anden}));
    const chart=responsive(fig,w=>{
      if(!P)return svg('svg',{width:w,height:10});
      const hoy=MD.recorrido(P.limpio,P.paradas.filter(p=>p.hoy)),cero=MD.recorrido(P.limpio,[]),tuyo=MD.recorrido(P.limpio,activas()),filas=[['Tu tren',tuyo,1],['Hoy',hoy],['Sin paradas',cero]];
      const L=w<520?0:96,Rm=w<520?4:74,max=Math.max(hoy.total,tuyo.total)*1.01,Xx=m=>L+(w-L-Rm)*m/max,alt=26,arriba=74,paso=w<520?72:50,H=arriba+3*paso+22;
      const s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart an-gantt','aria-hidden':'true'}),cada=[10,15,30,60,120].find(x=>max/x<=(w<520?5:9))||240;
      for(let m=0;m<=max;m+=cada)s.append(svg('line',{x1:Xx(m),x2:Xx(m),y1:arriba-6,y2:H-20,class:'grid'}),svg('text',{x:Math.max(Xx(m),12),y:H-5,'text-anchor':'middle'},m?dur(m):'0'));
      filas.forEach(([n,r,mio],i)=>{const y=arriba+i*paso;
        if(w<520)s.append(svg('text',{x:0,y:y-(mio?-alt-14:5),class:'lab'},n+' · '+dur(r.total)));else s.append(svg('text',{x:L-10,y:y+alt/2+5,'text-anchor':'end',class:mio?'v':'lab'},n),svg('text',{x:Xx(r.total)+8,y:y+alt/2+5,class:'v'},dur(r.total)));
        s.append(svg('rect',{x:Xx(0),y,width:Xx(r.total)-Xx(0),height:alt,rx:3,class:'marcha'+(mio?'':' ctx')}));
        for(const p of r.paradas)s.append(svg('rect',{x:Xx(p.ini),y,width:Math.max(2,Xx(p.fin)-Xx(p.ini)),height:alt,class:'parada'}));});
      // Nombres de las paradas de tu tren, en dos alturas para que no se pisen; si no caben, los da la tabla.
      const fin=[-99,-99];for(const p of [{s:base.t.est[base.i],x:0,m:0},...tuyo.paradas.map(p=>({s:p.s,m:p.llega})),{s:base.t.est[base.j],m:tuyo.total}]){const x=Xx(p.m),t=nomE(p.s),an=t.length*7.4,iz=x-an/2<L,de=x+an/2>w,a=iz?Math.max(L,0):de?w-an:x-an/2,k=fin[0]<a-6?0:fin[1]<a-6?1:-1;
        s.append(svg('line',{x1:x,x2:x,y1:k===1?22:k===0?44:arriba-8,y2:arriba,class:'mark'}));if(k<0)continue;fin[k]=a+an;s.append(svg('text',{x:iz?a:de?w:x,y:k?16:38,'text-anchor':iz?'start':de?'end':'middle',class:'lab'},t));}
      return s;
    },'Duración de tu tren, del de hoy y del mismo tren sin paradas');
    const draw=()=>{
      const hoy=P.total,r=MD.recorrido(P.limpio,activas()),d=Math.round(r.total)-hoy,sale=base.sale,cu=new Map(r.paradas.map(p=>[p.s,p])),h0=new Map(MD.recorrido(P.limpio,P.paradas.filter(p=>p.hoy)).paradas.map(p=>[p.s,p]));
      kp.replaceChildren(cifras([{v:dur(hoy),t:'hoy'},{v:dur(P.limpio),t:'sin paradas'},{v:dur(r.total),t:'tu tren',cls:'k-g0'},{v:(d>0?'+':d<0?'−':'')+Math.abs(d)+' min',t:d?`${pct(100*Math.abs(d)/hoy)} ${d>0?'más':'menos'} que hoy`:'igual que hoy'}]));
      chart.repaint();
      res.replaceChildren('Parar supone ',el('strong',null,dur(r.extra)),' de los ',dur(r.total),' de tu tren: un ',el('strong',null,pct(100*r.extra/r.total)),' del viaje.');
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
        {label:'Hora de tu tren',n:true,get:p=>p.m===undefined?'—':hm(sale+p.m)},{label:'Desde la salida',n:true,opt:true,get:p=>p.m===undefined?'—':p.m?dur(p.m):'0 min'},{label:'Hora de hoy',n:true,opt:true,get:p=>p.m0===undefined?'—':hm(sale+p.m0)},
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
        {label:'Coste de parar',n:true,get:p=>p.fijo?'—':'+'+f1(p.frenar+p.anden)+' min'+(p.medido?'':' ≈')},{label:'Del viaje de hoy',n:true,opt:true,get:p=>p.fijo?'—':'+'+f1(100*(p.frenar+p.anden)/hoy)+' %'}],rows,{caption:'Paradas del tren simulado',alto:rows.length>14}));
      if(foco)document.getElementById(foco)?.focus();
      vale();
    };
    /* ¿Compensa? Viajeros que se pierden por los minutos de más: P·λ·VT·Δt·(1 − cuota), con λ y VT de la CNMC. */
    const rp=range('p-v1',{label:'Viajeros que siguen a bordo',min:50,max:500,step:10,value:300,unit:'viajeros',scale:['50','500']}),rc=range('p-v2',{label:'De cada 100 viajeros de la ruta, van en tren',min:10,max:90,step:5,value:50,unit:'',scale:['10','90']}),vb=el('div');
    const pan=el('div','an-panel an-fila');pan.append(rp.box,rc.box);v.replaceChildren(el('h3',null,'¿Compensa añadir una parada?'),el('p','sub','Cuántos viajeros nuevos tendrían que subir para cubrir los que se van porque el viaje es más largo.'),pan,vb);
    const vale=()=>{const mod=X.D.demanda.modelo,k=+rp.inp.value*mod.lambda*mod.valor_tiempo/60*(1-+rc.inp.value/100),rows=P.paradas.map(p=>({s:p.s,hoy:p.hoy,min:p.frenar+(anden.get(p.s)??p.anden)})).map(p=>({...p,va:p.min*k,hor:p.min*+rp.inp.value/60}));
      vb.replaceChildren(
        tabla(
          [{label:'Parada',get:p=>nomE(p.s)+(p.hoy?'':' (nueva)')},{label:'Minutos que añade',n:true,opt:true,get:p=>f1(p.min)},
            {label:'Horas que suman todos los de a bordo',n:true,opt:true,get:p=>f1(p.hor)},
            {label:'Viajeros que se irían',n:true,get:p=>f1(p.va)},
            {label:'Compensa si suben',n:true,nodo:p=>el('strong',null,Math.max(1,Math.ceil(p.va))+' o más')}],
          rows,
          {caption:'Viajeros necesarios para que compense cada parada',alto:rows.length>14,
            vacio:'Entre estas dos estaciones no hay paradas posibles.'}),
        note('Es una estimación: usa la sensibilidad al tiempo del modelo de la CNMC (15 € por hora) y los dos valores que pones arriba, que son supuestos tuyos. Cuenta viajeros, no ingresos: quien sube a mitad de camino paga menos.'));};
    for(const r of [rp,rc])r.inp.addEventListener('input',vale);
    const pone=k=>{base=V[k];P=MD.plan(T,trenes,coste,base);on=new Set(P.paradas.filter(p=>p.hoy).map(p=>p.s));anden.clear();draw();};
    const carga=()=>{V=od.viajes();const vacio=!V.length;for(const x of [kp,fig,acc,tb,res])x.hidden=vacio;v.hidden=vacio;
      if(vacio){st.pon([['','Sin trenes directos']]);return;}
      // De partida, un tren con pocas paradas y, entre ellas, la más habitual de la ruta: así se ve qué pasa al quitarla.
      const veces=new Map(),medias=x=>x.t.est.slice(x.i+1,x.j);for(const x of V)for(const e of medias(x))veces.set(e,(veces.get(e)||0)+1);const comun=x=>Math.max(...medias(x).map(e=>veces.get(e)));
      const bueno=V.map((x,i)=>[x,i]).filter(([x])=>x.paradas>0&&!x.t.sinLlegada).sort((a,b)=>a[0].paradas-b[0].paradas||comun(b[0])-comun(a[0])||a[0].min-b[0].min)[0]?.[1]??0;
      st.pon(V.map((x,i)=>[i,`${hm(x.sale)} · ${x.t.marca}${x.t.num?' '+x.t.num:''} · ${dur(x.min)} · ${plural(x.paradas,'parada','paradas')}`]),bueno);pone(bueno);};
    st.sel.addEventListener('change',()=>pone(+st.valor));carga();
    c.append(note('El coste de cada parada sale de comparar trenes de la misma clase que hacen el mismo tramo, parando y sin parar. Lleva '
      +'≈ cuando no hay con qué comparar y se usa el valor habitual. Al probarlo con trenes reales de la misma ruta, se equivoca '
      +'1,5 minutos en alta velocidad y unos 5 en Regional e Intercity (error mediano). No mira si hay hueco en la vía para '
      +'el nuevo horario.'));
  }

  /* ══ 5 · Hora punta y hora valle ══ */
  function punta(X){
    const {T}=X,c=$('#c-punta'),c2=$('#c-punta-dem');let V=[],F=null,n=[];
    const od=selectorOD('h',X,{o:lugar(T,'Madrid'),d:lugar(T,'Barcelona')},()=>draw()),sd=lista('h-dia','Día',DIAS.map((d,i)=>[i,d]),2);
    const tools=el('div','an-tools');tools.append(...od.cajas,sd.box);
    const def=el('div','an-defs');
    for(const [k,t,x] of [['punta','Punta','Horas con un 25 % más de trenes que la media, o más.'],
      ['llano','Llano','Horas cercanas a la media.'],['valle','Valle','Horas con un 25 % menos de trenes que la media, o aún menos.']]){
      const d=el('div');d.append(el('i','f-'+k),el('strong',null,t),el('span',null,x));def.append(d);}
    const kp=el('div'),fig=el('div','an-rel'),res=el('p','an-read'),sem=el('div');res.setAttribute('aria-live','polite');
    c.replaceChildren(el('h3',null,'Trenes que salen cada hora'),tools,def,kp,fig,res,el('h3','an-sep','La semana entera'),el('p','sub','Cuanto más intenso el color, más trenes salen a esa hora.'),sem);
    info(c,'Para qué sirve en el trabajo',
      [(()=>{
        const u=el('ul','plain');
        for(const t of [
          'Coeficiente de punta: trenes de la hora más cargada entre la media. Con 1 el servicio es uniforme; por encima de 2, muy concentrado.',
          'Intervalo: minutos entre un tren y el siguiente. Es lo que nota el viajero que pierde el suyo.',
          'Decide el parque: los trenes que hacen falta los marca la hora punta, aunque el resto del día sobren.',
          'Decide el precio: en punta se vende casi solo; en valle hay que bajar el precio para llenar.'])
          u.append(el('li',null,t));
        return u;
      })()]);
    const chart=responsive(fig,w=>{
      const H=230,L=30,B=24,Tp=22,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart','aria-hidden':'true'});if(!F)return s;
      const h0=Math.min(5,F.a),k=24-h0,bw=(w-L-6)/k,max=Math.max(...n,2),Y=v=>H-B-(H-B-Tp)*v/max;
      for(const t of ticks(max,4))if(Number.isInteger(t)&&t<=max)s.append(svg('line',{x1:L,x2:w-6,y1:Y(t),y2:Y(t),class:t?'grid':'axis'}),svg('text',{x:L-6,y:Y(t)+4,'text-anchor':'end'},t));
      s.append(svg('line',{x1:L,x2:w-6,y1:Y(F.media),y2:Y(F.media),class:'goal'}));
      for(let h=h0;h<24;h++){
        const x=L+(h-h0)*bw;
        if(n[h])
          s.append(svg('rect',{x:x+bw*.12,y:Y(n[h]),width:bw*.76,height:Y(0)-Y(n[h]),rx:2,class:'f-'+F.tipo[h]}),
            svg('text',{x:x+bw/2,y:Y(n[h])-5,'text-anchor':'middle',class:'v an-halo'},n[h]));
        if(w>560||(h-h0)%3===0)s.append(svg('text',{x:x+bw/2,y:H-6,'text-anchor':'middle'},h));
      }
      s.append(svg('text',{x:w-8,y:Y(F.media)-6,'text-anchor':'end',class:'lab an-halo'},'Media: '+f1(F.media)+' por hora'));return s;
    },'Trenes que salen a cada hora, con las horas punta, llanas y valle');
    // Demanda supuesta
    const r1=range('h-neg',{label:'Viajeros de negocios',min:0,max:100,step:5,value:40,unit:'%',scale:['Todo ocio','Todo negocios']}),
      r2=range('h-oc',{label:'Ocupación media del día',min:40,max:100,step:5,value:80,unit:'%',scale:['40 %','100 %']}),
      r3=range('h-pl',{label:'Plazas por tren',min:200,max:600,step:10,value:400,unit:'plazas',scale:['200','600']}),
      r4=range('h-mv',{label:'Trenes que cambio de hora',min:0,max:10,step:1,value:0,unit:'',scale:['0','10']});
    const pan=el('div','an-panel an-fila');pan.append(r1.box,r2.box,r3.box,r4.box);const kd=el('div'),fd=el('div'),rd=el('p','an-read');rd.setAttribute('aria-live','polite');
    c2.replaceChildren(el('h3',null,'¿Están los trenes a la hora a la que viaja la gente?'),
      el('p','sub',
        'Compara las plazas de cada hora con una demanda supuesta. Mueve trenes de las horas vacías a las llenas y mira qué cambia.'),
      pan,kd,fd,legend([['c-libres','Plazas vacías'],['c-navy','Plazas ocupadas'],['c-extra','Viajeros sin plaza a esa hora']]),rd,
      note('La demanda por horas es un supuesto, no un dato: no hay cifras públicas por hora. Los viajes de negocios se concentran '
        +'entre las 6 y las 9 y entre las 16 y las 19; los de ocio, entre las 9 y las 17. Las plazas por tren y la ocupación '
        +'las eliges tú. En la realidad, muchos de los que no caben cambian de hora o pagan más.'));
    let Q=null;
    const cd=responsive(fd,w=>{
      const H=240,L=44,B=24,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart','aria-hidden':'true'});if(!Q||!F)return s;
      const h0=Math.min(5,F.a),bw=(w-L-6)/(24-h0),max=Math.max(...Q.horas.map(x=>Math.max(x.plazas,x.demanda)),1),Y=v=>H-B-(H-B-10)*v/max;
      for(const t of ticks(max,4))if(t<=max)s.append(svg('line',{x1:L,x2:w-6,y1:Y(t),y2:Y(t),class:t?'grid':'axis'}),svg('text',{x:L-6,y:Y(t)+4,'text-anchor':'end'},fmt(t)));
      Q.horas.forEach((q,h)=>{
        if(h<h0)return;
        const x=L+(h-h0)*bw+bw*.1,W=bw*.8;
        if(q.plazas)s.append(svg('rect',{x,y:Y(q.plazas),width:W,height:Y(0)-Y(q.plazas),class:'libres'}));
        if(q.sube)s.append(svg('rect',{x,y:Y(q.sube),width:W,height:Y(0)-Y(q.sube),class:'marcha'}));
        if(q.demanda>q.plazas+.5)s.append(svg('rect',{x,y:Y(q.demanda),width:W,height:Y(q.plazas)-Y(q.demanda),class:'parada'}));
        if(w>560||(h-h0)%3===0)s.append(svg('text',{x:x+W/2,y:H-6,'text-anchor':'middle'},h));
      });
      return s;
    },'Plazas y demanda supuesta por hora');
    const dem=()=>{if(!F){return;}
      const pl=+r3.inp.value,tot=F.total*pl*+r2.inp.value/100,d=MD.demandaHoras(F,tot,+r1.inp.value/100),antes=MD.reparto(n,pl,d),mv=MD.mueve(n,pl,d,+r4.inp.value);Q=MD.reparto(mv.n,pl,d);cd.repaint();
      kd.replaceChildren(cifras([{v:fmt(tot),t:'quieren viajar'},{v:fmt(Q.fuera),t:'no caben a su hora',cls:'k-extra'},{v:fmt(Q.vacias),t:'plazas vacías'},{v:pct(100*(tot-Q.fuera)/(F.total*pl)),t:'ocupación real'}]));
      const g=antes.fuera-Q.fuera;
      rd.replaceChildren(...(+r4.inp.value===0
        ?[`Con el horario de hoy, ${fmt(antes.fuera)} viajeros no encontrarían plaza a su hora mientras ${fmt(antes.vacias)} plazas salen vacías a otras.`]
        :mv.hechos
          ?['Con ',el('strong',null,plural(mv.hechos,'tren cambiado de hora','trenes cambiados de hora')),', sin añadir ninguno, caben ',
            el('strong',null,fmt(g)+' viajeros más'),mv.hechos<+r4.inp.value?'. Mover más ya no mejora nada.':'.']
        :['Mover trenes ya no mejora nada: el horario encaja con esta demanda.']));
    };
    for(const r of [r1,r2,r3,r4])r.inp.addEventListener('input',dem);
    const tip=aviso(sem);sem.className='an-rel';
    const semana=()=>{
      const S=od.S,filas=DIAS.map((_,d)=>MD.porHora(MD.directos(T,X.trenes,S.o,S.d,{dia:d,fams:od.fams()}))),M=Math.max(1,...filas.flat()),
        h0=Math.min(5,...filas.map(f=>f.findIndex(x=>x)).filter(x=>x>=0)),w=el('div','an-white an-calor'),t=el('table');
      t.append(el('caption','visually-hidden','Trenes por día de la semana y hora de salida'));
      const tr=el('tr');tr.append(el('th',null,''));for(let h=h0;h<24;h++){const th=el('th','n',h);th.scope='col';tr.append(th);}const tt=el('th','n','Total');tr.append(tt);const th=el('thead');th.append(tr);const b=el('tbody');
      filas.forEach((f,d)=>{
        const r=el('tr',d===S.dia?'an-sel':null),k=el('th');
        k.scope='row';
        k.append(boton(DIAS[d],()=>{S.dia=d;sd.sel.value=String(d);od.destinos();draw();},'an-link'));
        r.append(k);
        for(let h=h0;h<24;h++)r.append(el('td','q'+(f[h]?Math.max(1,Math.ceil(5*f[h]/M)):0),f[h]||''));
        r.append(el('td','n tot',f.reduce((x,y)=>x+y,0)));
        b.append(r);
      });
      t.append(th,b);w.append(t);sem.replaceChildren(w);};
    const draw=()=>{
      V=od.viajes();n=MD.porHora(V);F=MD.franjas(n);semana();const no=!F;for(const x of [kp,fig,res])x.hidden=no;c2.hidden=no;if(no)return;
      const H=MD.huecos(V),en=k=>H.filter(h=>F.tipo[Math.floor(h.desde/60)%24]===k).map(h=>h.min),media=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null,ip=media(en('punta')),iv=media(en('valle')),mayor=[...H].sort((a,b)=>b.min-a.min)[0];
      const hp=F.tipo.map((t,h)=>t==='punta'?h:-1).filter(h=>h>=0),tp=hp.reduce((a,h)=>a+n[h],0),vs=F.tipo.filter(t=>t==='valle').length;
      kp.replaceChildren(cifras([{v:f1(F.coef),t:'coeficiente de punta',cls:'k-g0'},{v:pct(100*tp/F.total),t:'de los trenes, en punta'},{v:ip===null?'—':fmt(ip)+' min',t:'entre trenes en punta'},{v:iv===null?'—':fmt(iv)+' min',t:'entre trenes en valle'}]));chart.repaint();
      const rangos=[];for(const h of hp){const u=rangos.at(-1);if(u&&u[1]===h)u[1]=h+1;else rangos.push([h,h+1]);}
      res.replaceChildren(
        ...(F.total<8?[`Solo hay ${plural(F.total,'tren','trenes')} ese día: con tan pocos, hablar de punta y valle dice poco. `]
          :hp.length&&hp.length<F.horas
            ?['Punta: ',el('strong',null,rangos.map(([a,b])=>'de '+a+' a '+b).join(', ')),
              `. La hora más cargada lleva ${f1(F.coef)} veces los trenes de una hora media. `]
          :['El servicio es uniforme: no hay horas punta claras. ']),
        ...(mayor?['El mayor hueco sin tren va de ',el('strong',null,hm(mayor.desde)+' a '+hm(mayor.hasta)),` (${dur(mayor.min)}).`]:[]));
      dem();};
    sd.sel.addEventListener('change',()=>{od.S.dia=+sd.valor;od.destinos();draw();});draw();
  }

  /* ══ 6 · Ida y vuelta en el día ══ */
  function jornada(X){
    const {T,trenes}=X,c=$('#c-horas'),caps=T.lugares.map((l,i)=>[i,ciudad(l[0]),l[1]]).filter(x=>x[2]).sort((a,b)=>a[1].localeCompare(b[1],'es'));
    let o=lugar(T,'Madrid'),dia=2,min=6,desde=360,orden='util',solo='';
    const so=lista('j-o','Vivo en',caps.map(x=>[x[0],x[1]]),o),sd=lista('j-d','Día',DIAS.map((d,i)=>[i,d]),2),
      ss=lista('j-s','Salgo de casa a partir de',[300,360,420,480,540].map(m=>[m,'Las '+m/60]),360),
      sm=range('j-h',{label:'Horas que necesito allí',min:1,max:12,step:1,value:6,unit:'h',scale:['1 h','12 h']}),
      sor=lista('j-r','Ordenar por',[['util','Más horas allí'],['pob','Más habitantes'],['min','Viaje más corto'],['trenes','Más trenes']],
        'util');
    const tools=el('div','an-tools');tools.append(so.box,sd.box,ss.box,sm.box,sor.box);sm.box.classList.add('an-field');
    const kp=el('div'),res=el('p','an-read'),tb=el('div');res.setAttribute('aria-live','polite');
    c.replaceChildren(el('h3',null,'Tu jornada en cada capital'),tools,kp,res,tb,
      legend([['c-ctx','De viaje'],['c-navy','Horas útiles en la ciudad']]),
      note('Trenes directos de media y larga distancia. Se coge el que llega antes a la ida y el último de vuelta que llega antes de medianoche. No cuenta ir y volver de las estaciones. La ventana de cada fila va de las 5 a las 24.'));
    const draw=()=>{
      const rows=[],nada=[];for(const [d,nom,pob] of caps){if(d===o)continue;const ida=MD.directos(T,trenes,o,d,{dia}),vu=MD.directos(T,trenes,d,o,{dia});if(!ida.length&&!vu.length)continue;const j=MD.jornada(ida,vu,{desde}),h=MD.huecos(ida).sort((a,b)=>b.min-a.min)[0];
        const r={nom,pob,j,util:j?j.util:-1,trenes:ida.length,viaje:Math.min(...ida.map(x=>x.min)),hueco:h?h.min:null};(j&&j.util>=min*60?rows:nada).push(r);}
      const f={util:(a,b)=>b.util-a.util,pob:(a,b)=>b.pob-a.pob,min:(a,b)=>a.viaje-b.viaje,trenes:(a,b)=>b.trenes-a.trenes}[orden];rows.sort(f);nada.sort(f);
      const hab=rows.reduce((a,r)=>a+r.pob,0),muchos=nada.filter(r=>r.trenes>=8).sort((a,b)=>b.trenes-a.trenes)[0];
      kp.replaceChildren(cifras([{v:fmt(rows.length),t:'capitales con '+min+' h allí o más',cls:'k-g0'},{v:fmt(nada.length),t:'con tren, pero sin tiempo'},{v:mill(hab),t:'habitantes a tu alcance'}]));
      res.replaceChildren(...(muchos
        ?[`${muchos.nom} tiene ${muchos.trenes} trenes al día y aun así no da para ${min} h: `,
          el('strong',null,'importa más a qué hora salen que cuántos hay'),'.']
        :rows.length
          ?[`Con ${min} h allí, `,el('strong',null,rows[0].nom),
            ` es la primera de la lista: llegas a las ${hm(rows[0].j.ida.llega)} y sales a las ${hm(rows[0].j.vuelta.sale)}.`]
        :['Ninguna capital cumple: baja las horas o sal antes.']));
      const X0=300,XM=1140,
        linea=r=>{
          const s=svg('svg',{viewBox:'0 0 228 16',width:228,height:16,class:'svgchart an-linea','aria-hidden':'true'}),
            x=m=>228*(Math.min(1440,Math.max(X0,m))-X0)/XM;
          s.append(svg('rect',{x:0,y:7,width:228,height:2,class:'libres'}));
          if(r.j){
            const {ida,vuelta}=r.j;
            s.append(svg('rect',{x:x(ida.sale),y:4,width:Math.max(1,x(ida.llega)-x(ida.sale)),height:8,class:'viaje'}),
              svg('rect',{x:x(vuelta.sale),y:4,width:Math.max(1,x(vuelta.llega)-x(vuelta.sale)),height:8,class:'viaje'}));
            if(r.util>0)s.append(svg('rect',{x:x(ida.llega),y:2,width:x(vuelta.sale)-x(ida.llega),height:12,rx:2,class:'marcha'}));
          }
          return s;
        };
      const todos=[...rows,...nada.map(r=>({...r,_cls:'an-off'}))];
      tb.replaceChildren(tabla(
        [{label:'Capital',key:'nom'},{label:'Horas allí',n:true,nodo:r=>el('strong',null,r.util>0?dur(r.util):'No da')},
          {label:'El día',nodo:linea,opt:true},{label:'Llegas',n:true,get:r=>r.j?hm(r.j.ida.llega):'—'},
          {label:'Sales de vuelta',n:true,get:r=>r.j?hm(r.j.vuelta.sale):'—'},
          {label:'Viaje más corto',n:true,opt:true,get:r=>dur(Number.isFinite(r.viaje)?r.viaje:null)},
          {label:'Trenes al día',n:true,opt:true,key:'trenes'},{label:'Mayor hueco sin tren',n:true,opt:true,get:r=>dur(r.hueco)},
          {label:'Habitantes',n:true,opt:true,key:'pob'}],
        todos,{caption:'Horas útiles en cada capital yendo y volviendo en el día',alto:true}));
    };
    so.sel.addEventListener('change',()=>{o=+so.valor;draw();});
    sd.sel.addEventListener('change',()=>{dia=+sd.valor;draw();});
    ss.sel.addEventListener('change',()=>{desde=+ss.valor;draw();});
    sor.sel.addEventListener('change',()=>{orden=sor.valor;draw();});
    sm.inp.addEventListener('input',()=>{min=+sm.inp.value;draw();});
    draw();
  }

  AN.secciones.splice(3,0,[medianas,'coste de las paradas'],[D=>AN.trenes().then(X=>{const Y={...X,D};for(const f of [simulador,punta,jornada])f(Y);}),'simuladores por tren']);
})();
