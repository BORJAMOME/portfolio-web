/* Análisis de la oferta: simuladores de demanda. Parten de la clave «demanda» de capas/analisis.json (CNMC e INE) y del modelo de coste
   generalizado de la CNMC (INF/DTSP/269/25), en cabina-analisis-modelo.js. */
(function(){
  'use strict';
  const {$,el,svg,fmt,f1,p0,pf,dur,pct,note,legend,dataTable,responsive,ticks,range,lista,segmentos,boton,cifras,info,tabla}=window.AN,MD=window.AN_MODELO;
  const MES=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'],MESL=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const cambio=(a,b)=>{const d=100*(a/b-1);return Math.abs(d)<.5?'igual que hoy':(d>0?'+':'−')+p0.format(Math.abs(d))+' %';},ruta=r=>r.replace('-',' – ').replace('Valencia','València');
  const parrafos=a=>{const u=el('ul','plain');for(const t of a)u.append(el('li',null,t));return u;};

  /* ══ 9 · Precio, tiempo y frecuencia ══ */
  function palancas(D){
    const mod=D.demanda.modelo,C=D.demanda.corredores,c=$('#c-demanda');let k=C[0],vt=mod.valor_tiempo;
    const sc=lista('q-c','Corredor',C.map((x,i)=>[i,ruta(x.ruta)]),0),pan=el('div','an-panel');let R={};
    const perfil=segmentos('Cuánto valora el tiempo el viajero',[[mod.ocio,'Ocio'],[mod.valor_tiempo,'Media'],[mod.negocios,'Negocios']],vt,v=>{vt=+v;draw();});
    const cont=el('div','an-chart cb-card an-lisa'),kp=el('div'),fig=el('div'),res=el('p','an-read'),tb=el('div');res.setAttribute('aria-live','polite');
    const sim=el('div','an-sim');sim.append(pan,cont);c.replaceChildren(el('h3',null,'Las tres palancas de un corredor'),sim);
    cont.append(kp,el('h4','an-h4','Ingresos al año (millones de euros) según el precio medio del billete'),fig,legend([['lg-fit','Ingresos al año'],['lg-ring','Hoy'],['lg-dot','Tu escenario'],['lg-goal','Precio con más ingresos']]),res,tb);
    info(c,'Cómo funciona el modelo',
      [
        parrafos([
          'El viajero no solo paga el billete: también «paga» con su tiempo. La CNMC suma las dos cosas en euros y lo llama coste generalizado.',
          'Si ese coste baja, el tren gana cuota al coche, al avión y al autobús; si sube, la pierde. La fórmula es un logit con λ = 0,0345.',
          'Cada hora vale 15 € de media: 8 € en un viaje de ocio y 30 € en uno de negocios.',
          'Tener más trenes también ahorra tiempo: se espera menos al siguiente.']),
        note('Supone que el total de viajes de la ruta no cambia: solo se reparten entre modos. Por eso se queda corto al bajar mucho el precio, que también crea viajes nuevos.')]);
    const caben=(e,f)=>{const cap=k.viajeros/k.ocupacion*100*f/k.frecuencias,v=Math.min(e.viajeros,cap);return {...e,cap,dentro:v,ingresos:v*e.ingresos/e.viajeros,fuera:Math.max(0,e.viajeros-cap)};};
    const esc=o=>{const x={precio:k.precio,minutos:k.minutos,frecuencias:k.frecuencias,vt,...o};return caben(MD.escenario(k,mod,x),x.frecuencias);};
    const act=()=>({precio:+R.p.inp.value===Math.round(k.precio)?k.precio:+R.p.inp.value,minutos:+R.t.inp.value,frecuencias:+R.f.inp.value});
    const curva=()=>{const a=act(),out=[];for(let p=5;p<=150;p++)out.push([p,esc({...a,precio:p}).ingresos]);return out;};
    const chart=responsive(fig,w=>{
      if(!R.p)return svg('svg',{width:w,height:230});
      const Hh=230,L=52,B=34,T=12,pts=curva(),hoy=esc({}),yo=esc(act()),a=act(),max=Math.max(...pts.map(p=>p[1]),hoy.ingresos)*1.08,Xx=p=>L+(w-L-12)*(p-5)/145,Y=v=>Hh-B-(Hh-B-T)*v/max,mej=pts.reduce((m,p)=>p[1]>m[1]?p:m);
      const s=svg('svg',{viewBox:`0 0 ${w} ${Hh}`,width:w,height:Hh,class:'svgchart','aria-hidden':'true'});
      for(const t of ticks(max,4))if(t<=max)s.append(svg('line',{x1:L,x2:w-12,y1:Y(t),y2:Y(t),class:t?'grid':'axis'}),svg('text',{x:L-6,y:Y(t)+4,'text-anchor':'end'},fmt(t)));
      for(let p=25;p<=150;p+=25)s.append(svg('text',{x:Xx(p),y:Hh-14,'text-anchor':'middle'},p+' €'));
      s.append(svg('path',{d:pts.map((p,i)=>(i?'L':'M')+Xx(p[0]).toFixed(1)+','+Y(p[1]).toFixed(1)).join(''),class:'fit'}),
        svg('line',{x1:Xx(mej[0]),x2:Xx(mej[0]),y1:T,y2:Hh-B,class:'goal'}),
        svg('text',{x:Xx(mej[0])+(mej[0]>110?-6:6),y:T+10,'text-anchor':mej[0]>110?'end':'start',class:'v an-halo'},mej[0]+' €'),
        svg('circle',{cx:Xx(k.precio),cy:Y(hoy.ingresos),r:7,class:'d-valle'}),svg('circle',{cx:Xx(a.precio),cy:Y(yo.ingresos),r:6,class:'dot'}));return s;
    },'Ingresos anuales del corredor según el precio medio del billete');
    const draw=()=>{
      const a=act(),e=esc(a),h=esc({}),mej=curva().reduce((m,p)=>p[1]>m[1]?p:m);chart.repaint();
      kp.replaceChildren(cifras([{v:f1(e.dentro)+' M',t:'viajeros al año ('+cambio(e.dentro,h.dentro)+')',cls:'k-g0'},
        {v:fmt(e.ingresos)+' M€',t:'ingresos ('+cambio(e.ingresos,h.ingresos)+')',cls:'k-g0'},
        {v:pct(Math.min(100,e.ocupacion)),t:'de las plazas, ocupadas (hoy '+pct(h.ocupacion)+')'},
        {v:p0.format(e.cuota)+' de 100',t:'viajes, en tren (hoy '+p0.format(k.cuota)+')'}]));
      const nada=a.precio===k.precio&&a.minutos===k.minutos&&a.frecuencias===k.frecuencias;
      res.replaceChildren(
        ...(e.fuera>.005
          ?['No caben todos: se quedarían fuera ',el('strong',null,f1(e.fuera)+' M de viajeros'),
            '. Harían falta más trenes o un precio más alto. ']
          :nada?['Así está hoy el corredor. Mueve una palanca para ver qué cambia. ']
          :[]),
        'Con este tiempo y estos trenes, el precio que más ingresa es ',el('strong',null,mej[0]+' €'),'.');
      const f=(t,o)=>{const x=esc(o);return {t,v:cambio(x.dentro,h.dentro),i:cambio(x.ingresos,h.ingresos),u:pct(Math.min(100,x.ocupacion))};};
      tb.replaceChildren(el('h4','an-h4','¿Qué palanca mueve más? Cambiando solo una, desde hoy'),tabla([{label:'Cambio',key:'t'},{label:'Viajeros',key:'v',n:true},{label:'Ingresos',key:'i',n:true},{label:'Ocupación',key:'u',n:true,opt:true}],
        [f('Precio: 10 % menos',{precio:k.precio*.9}),f('Precio: 10 % más',{precio:k.precio*1.1}),
          f('Tiempo: 15 min menos',{minutos:k.minutos-15}),f('Tiempo: 15 min más',{minutos:k.minutos+15}),
          f('Trenes: 20 % más',{frecuencias:k.frecuencias*1.2}),f('Trenes: 20 % menos',{frecuencias:k.frecuencias*.8})],
          {caption:'Efecto de cada palanca por separado'}));
    };
    const monta=()=>{
      R={p:range('q-p',{label:'Precio medio del billete',min:10,max:130,step:1,value:Math.round(k.precio),unit:'€',scale:['10 €','130 €']}),
        t:range('q-t',
          {label:'Tiempo de viaje',min:Math.max(60,k.minutos-60),max:k.minutos+90,step:1,value:k.minutos,unit:dur,
            scale:[dur(Math.max(60,k.minutos-60)),dur(k.minutos+90)]}),
        f:range('q-f',{label:'Trenes al día por sentido',min:4,max:80,step:1,value:k.frecuencias,unit:'trenes',scale:['4','80']})};
      const pf0=el('div','an-ctrl');pf0.append(el('span','an-lab','Viajero'),perfil.box);pan.replaceChildren(sc.box,R.p.box,R.t.box,R.f.box,pf0,boton('Volver a hoy',()=>{vt=mod.valor_tiempo;perfil.pon(vt);monta();}));for(const r of Object.values(R))r.inp.addEventListener('input',draw);draw();};
    sc.sel.addEventListener('change',()=>{k=C[+sc.valor];monta();});monta();
    c.append(note('Hoy: viajeros, precio medio y ocupación de 2025, de todas las empresas (CNMC); tiempo habitual y trenes de un miércoles, de los horarios publicados. La cuota del tren se ha leído en un gráfico de la CNMC (2024), con ±0,5 puntos de error.'),
      dataTable(
        [{label:'Corredor',get:x=>ruta(x.ruta)},{label:'Viajeros (M)',n:true,get:x=>f1(x.viajeros)},
          {label:'Precio medio (€)',n:true,get:x=>f1(x.precio)},{label:'Ocupación %',n:true,get:x=>f1(x.ocupacion)},
          {label:'Trenes al día',n:true,key:'frecuencias',opt:true},{label:'Tiempo',n:true,get:x=>dur(x.minutos),opt:true},
          {label:'Viajes en tren, de cada 100',n:true,get:x=>f1(x.cuota)}],
        C,'Punto de partida de cada corredor'));
  }

  /* ══ 10 · Meses punta ══ */
  function meses(D){
    const S=D.demanda.meses,c=$('#c-meses');let k='av',anios=[2023,2024,2025];
    const TREN={av:[[404,'S-103 · 404 plazas'],[365,'S-112 · 365 plazas'],[581,'S-106 · 581 plazas']],media:[[237,'S-104 · 237 plazas']],resto_ld:[[299,'S-130 · 299 plazas']]};
    const ss=lista('m-s','Servicio',Object.entries(S).map(([i,x])=>[i,x.nombre]),k),st=lista('m-t','Tren',TREN[k]),sa=lista('m-a','Años de referencia',[['3','2023 a 2025'],['1','Solo 2025']],'3');
    const r1=range('m-g',{label:'Crecimiento de viajeros',min:-20,max:40,step:1,value:0,unit:'%',scale:['−20 %','+40 %']}),r2=range('m-o',{label:'Ocupación que busco',min:50,max:95,step:1,value:75,unit:'%',scale:['50 %','95 %']});
    const pan=el('div','an-panel an-fila');pan.append(ss.box,st.box,sa.box,r1.box,r2.box);
    const kp=el('div'),fig=el('div'),res=el('p','an-read'),fig2=el('div'),ley2=el('div');res.setAttribute('aria-live','polite');
    c.replaceChildren(el('h3',null,'Trenes diarios que pide cada mes'),pan,kp,fig,
      legend([['f-punta','Mes punta (10 % sobre la media o más)'],['f-llano','Mes normal'],
        ['f-valle','Mes valle (10 % bajo la media o menos)']]),
      res,el('h3','an-sep','Los datos reales, año a año'),el('p','sub','Miles de viajeros al mes (INE).'),ley2,fig2);
    let E=null,Q=[];
    const dias=m=>new Date(E.ultimo+1,m+1,0).getDate();
    const chart=responsive(fig,w=>{
      const H=250,L=40,B=24,T=22,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart','aria-hidden':'true'});if(!E)return s;
      const tope=Math.max(...Q.map(q=>q.t)),base=Math.min(...Q.map(q=>q.t)),max=tope*1.05,bw=(w-L-6)/12,Y=v=>H-B-(H-B-T)*v/max,med=Q.reduce((a,q)=>a+q.t,0)/12;
      for(const t of ticks(max,4))if(t<=max)s.append(svg('line',{x1:L,x2:w-6,y1:Y(t),y2:Y(t),class:t?'grid':'axis'}),svg('text',{x:L-6,y:Y(t)+4,'text-anchor':'end'},fmt(t)));
      s.append(svg('line',{x1:L,x2:w-6,y1:Y(med),y2:Y(med),class:'goal'}));
      Q.forEach((q,i)=>{
        const x=L+i*bw;
        s.append(svg('rect',{x:x+bw*.12,y:Y(q.t),width:bw*.76,height:Y(0)-Y(q.t),rx:2,class:'f-'+q.k}),
          svg('text',{x:x+bw/2,y:Y(q.t)-6,'text-anchor':'middle',class:'v an-halo'},w<520&&q.t!==tope&&q.t!==base?'':fmt(q.t)),
          svg('text',{x:x+bw/2,y:H-6,'text-anchor':'middle'},w<520?MES[i][0]:MES[i]));
      });
      return s;
    },'Trenes diarios necesarios en cada mes');
    const COL=['a1','a2','a3','a4'];
    const linea=responsive(fig2,w=>{
      const H=230,L=52,B=24,T=10,Rm=44,yrs=[2023,2024,2025,2026],m=S[k].meses,max=Math.max(...m.filter(x=>x[0]>='2023').map(x=>x[1]))*1.05,Xx=i=>L+(w-L-Rm)*i/11,Y=v=>H-B-(H-B-T)*v/max,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart','aria-hidden':'true'});
      for(const t of ticks(max,4))if(t<=max)s.append(svg('line',{x1:L,x2:w-Rm,y1:Y(t),y2:Y(t),class:t?'grid':'axis'}),svg('text',{x:L-6,y:Y(t)+4,'text-anchor':'end'},fmt(t)));
      MES.forEach((t,i)=>s.append(svg('text',{x:Xx(i),y:H-6,'text-anchor':'middle'},w<520?t[0]:t)));const fin=[];
      yrs.forEach((a,j)=>{
        const p=m.filter(x=>x[0].startsWith(a+'-'));
        if(!p.length)return;
        s.append(svg('path',
          {d:p.map((x,i)=>(i?'L':'M')+Xx(+x[0].slice(5)-1).toFixed(1)+','+Y(x[1]).toFixed(1)).join(''),class:'anio '+COL[j]}));
        const u=p.at(-1),i=+u[0].slice(5)-1;
        if(i<11)s.append(svg('text',{x:Xx(i),y:Y(u[1])+20,'text-anchor':'middle',class:'v an-halo'},a));else fin.push([Y(u[1])+4,a]);
      });
      let y0=-99;for(const [y,a] of fin.sort((x,z)=>x[0]-z[0])){y0=Math.max(y,y0+15);s.append(svg('text',{x:Xx(11)+6,y:y0},a));}return s;
    },'Viajeros de cada mes en los últimos años');
    const draw=()=>{
      E=MD.estacional(S[k].meses,anios);const g=1+ +r1.inp.value/100,oc=+r2.inp.value/100,pl=+st.valor,med=E.total/12*g;
      const diario=E.idx.map((x,i)=>med*x/100*1000/dias(i)),mm=diario.reduce((a,b)=>a+b)/12;
      Q=diario.map((v,i)=>({i,v,t:Math.ceil(v/(pl*oc)),k:v>=1.1*mm?'punta':v<=.9*mm?'valle':'llano'}));chart.repaint();linea.repaint();
      const p=Q.reduce((a,b)=>b.v>a.v?b:a),v=Q.reduce((a,b)=>b.v<a.v?b:a),mt=Math.round(mm/(pl*oc));
      kp.replaceChildren(cifras([{v:fmt(p.t),t:'trenes al día en '+MESL[p.i],cls:'k-g0'},{v:fmt(v.t),t:'trenes al día en '+MESL[v.i]},{v:'+'+fmt(100*(p.v/v.v-1))+' %',t:'más viajeros diarios en punta'}]));
      const op=100*p.v/(mt*pl),ov=100*v.v/(mt*pl);
      res.replaceChildren('Si pusieras todo el año los mismos trenes (',el('strong',null,fmt(mt)+' al día'),
        `, los de un mes medio), en ${MESL[p.i]} irían `,el('strong',null,op>=100?'llenos y faltarían plazas':'al '+p0.format(op)+' %'),
        ` y en ${MESL[v.i]}, al `,el('strong',null,p0.format(ov)+' %'),'.');
    };
    const cambia=()=>{k=ss.valor;st.pon(TREN[k],TREN[k][0][0]);draw();};
    ss.sel.addEventListener('change',cambia);st.sel.addEventListener('change',draw);sa.sel.addEventListener('change',()=>{anios=sa.valor==='1'?[2025]:[2023,2024,2025];draw();});for(const r of [r1,r2])r.inp.addEventListener('input',draw);draw();
    c.append(note('Viajeros de todas las empresas en España (INE). El reparto por meses sale de los años elegidos y el volumen parte '
      +'de 2025. Cuenta como si cada viajero ocupara su plaza todo el recorrido: si un asiento se vende dos veces en el mismo '
      +'viaje, hacen falta menos trenes. 2026 no se usa como referencia porque el accidente de Adamuz, el 18 de enero, cortó '
      +'servicio y bajó los viajeros.'));
  }

  /* ══ 11 · Tren o coche ══ */
  function coche(D){
    const mod=D.demanda.modelo,C=D.demanda.corredores,c=$('#c-coche');let k=C[0];
    const sc=lista('t-c','Viaje',C.map((x,i)=>[i,ruta(x.ruta)]),0),r1=range('t-v',{label:'Lo que vale una hora de tu tiempo',min:4,max:40,step:1,value:15,unit:'€',scale:['4 €','40 €']}),r2=range('t-n',{label:'Personas en el coche',min:1,max:5,step:1,value:2,unit:'',scale:['1','5']});let r3=null;
    const pre=el('div','an-seg');for(const [t,v,n] of [['Fin de semana en familia',mod.ocio,4],['En pareja, por ocio',mod.ocio,2],['Viaje de trabajo',mod.negocios,1]])pre.append(boton(t,()=>{r1.inp.value=v;r2.inp.value=n;for(const r of [r1,r2])r.inp.dispatchEvent(new Event('input'));},''));
    const pan=el('div','an-panel'),cont=el('div','an-chart cb-card an-lisa'),sim=el('div','an-sim'),kp=el('div'),bar=el('div'),res=el('p','an-read'),mat=el('div');res.setAttribute('aria-live','polite');sim.append(pan,cont);
    c.replaceChildren(el('h3',null,'Lo que cuesta de verdad cada viaje, por persona'),sim);cont.append(kp,bar,legend([['c-navy','Dinero'],['c-ctx','Tiempo, en euros']]),res,el('h4','an-h4','De cada 100 personas, cuántas elegirían el tren'),mat);
    const o=(vt,n)=>MD.trenCoche(k,mod,{vt,ocupantes:n,precio:+r3.inp.value});
    const draw=()=>{const vt=+r1.inp.value,n=+r2.inp.value,x=o(vt,n),a=x.tren[0]+x.tren[1],b=x.coche[0]+x.coche[1],M=Math.max(a,b);
      kp.replaceChildren(cifras([{v:fmt(x.cuota)+' de 100',t:'elegirían el tren',cls:'k-g0'},{v:fmt(a)+' €',t:'cuesta el tren, con su tiempo'},{v:fmt(b)+' €',t:'cuesta el coche, con su tiempo'}]));
      const fila=(t,v)=>{const d=el('div','an-corre');d.append(el('span','nm',t),AN.barra([['c-navy',v[0]],['c-ctx',v[1]]],M),el('span','v',fmt(v[0])+' € + '+fmt(v[1])+' €'));return d;};bar.replaceChildren(fila('Tren',x.tren),fila('Coche',x.coche));
      res.replaceChildren(
        ...(Math.abs(a-b)<2?['Están casi empatados.']
          :[a<b?'Gana el tren':'Gana el coche',' por ',el('strong',null,fmt(Math.abs(a-b))+' €'),' por persona. ']),
        x.tren[0]>x.coche[0]?`El coche sale ${fmt(x.tren[0]-x.coche[0])} € más barato en dinero, pero cuesta más tiempo.`
          :'El tren es más barato también en dinero.');
      const VT=[5,8,15,20,30,40],w=el('div','an-white an-calor an-matriz'),t=el('table'),h=el('tr');
      t.append(el('caption','visually-hidden',
        'Personas de cada 100 que elegirían el tren según el valor del tiempo y los ocupantes del coche'));
      h.append(el('th',null,'Personas en el coche'));
      for(const v of VT){const th=el('th','n',v+' €/h');th.scope='col';h.append(th);}
      const th=el('thead');
      th.append(h);
      const tb=el('tbody'),cer=VT.reduce((m,v)=>Math.abs(v-vt)<Math.abs(m-vt)?v:m);
      for(let q=1;q<=5;q++){const r=el('tr'),e=el('th',null,q===1?'1, solo quien conduce':q);e.scope='row';r.append(e);for(const v of VT){const u=o(v,q).cuota,td=el('td','q'+(u<20?1:u<40?2:u<60?3:u<80?4:5)+(q===n&&v===cer?' an-aqui':''),fmt(u));r.append(td);}tb.append(r);}
      t.append(th,tb);w.append(t);mat.replaceChildren(w);};
    const monta=()=>{const v=k.tren[0];r3=range('t-p',{label:'Precio del billete',min:10,max:120,step:1,value:v,unit:'€',scale:['10 €','120 €']});r3.inp.addEventListener('input',draw);pan.replaceChildren(sc.box,r1.box,r2.box,r3.box,el('span','an-lab','Ejemplos'),pre);draw();};
    for(const r of [r1,r2])r.inp.addEventListener('input',draw);sc.sel.addEventListener('change',()=>{k=C[+sc.valor];monta();});monta();
    c.append(note('Costes por persona y sentido de la CNMC (2024), leídos en un gráfico con ±1 € de error. El dinero del coche se reparte '
      +'entre quienes van dentro y no lleva peajes, porque ese año no los había en estas rutas; el tiempo del tren suma la '
      +'antelación en la estación. No cuenta aparcar, el desgaste del coche ni necesitarlo en el destino. Compara solo tren '
      +'y coche, sin avión ni autobús.'));
  }
  AN.secciones.push([palancas,'precio y demanda'],[meses,'meses punta'],[coche,'tren o coche']);
})();
