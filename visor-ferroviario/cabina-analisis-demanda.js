/* Análisis de la demanda: precio y demanda, trenes del mes punta y tren o coche. Datos: capas/cnmc.json, analisis-mercado.json y
   carburante.json, y la clave «demanda» de analisis.json (INE). Modelo de la CNMC (INF/DTSP/269/25), en cabina-analisis-modelo.js. */
(function(){
  'use strict';
  const {$,el,svg,fmt,f1,p0,dur,pct,plural,ciudad,signar,note,legend,dataTable,responsive,ticks,range,tip,conTip,lista,segmentos,boton,barra,cifras,info,tabla}=window.AN,MD=window.AN_MODELO;
  const MES=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'],MESL=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const signado=(d,u='%')=>Math.abs(d)<.05?'0 '+u:(d>0?'+':'−')+(Math.abs(d)<10?f1(Math.abs(d)):p0.format(Math.abs(d)))+'\u00a0'+u,ruta=r=>r.replace('-',' – ').replace('Valencia','València');
  const parrafos=a=>{const u=el('ul','plain');for(const t of a)u.append(el('li',null,t));return u;},eu=v=>(Math.abs(v)<10?f1(v):fmt(v))+' €';
  const linea=(pts,cls)=>svg('path',{d:pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+','+p[1].toFixed(1)).join(''),class:cls});
  const LUGAR={Valencia:'València',Alicante:'Alacant/Alicante',Pamplona:'Pamplona/Iruña'};

  const kmCorredor=(D,k)=>{const b=k.split('-')[1].split('/')[0],n=LUGAR[b]||b;
    return MD.med(D.velocidad.rutas.filter(r=>r.c&&r.c.includes('Madrid')&&r.c.includes(n)&&r.fam==='Alta velocidad').map(r=>r.km));};

  /* ══ 9 · Precio, tiempo y frecuencia ══ */
  function palancas({D,mercado,cnmc}){
    const mod=D.demanda.modelo,P=mercado.p2p,IVA=1+P.iva/100,c=$('#c-palancas');
    // De punta a punta: los viajeros del trayecto entero, no los del corredor, que incluyen a quien baja antes y paga menos.
    // Los trenes también son los de 2025: el horario de la semana de referencia puede llevar un corte o un servicio reducido.
    const trenes25=r=>{const k=Object.keys(cnmc.trimestral).find(x=>x===r||x.startsWith(r+'/')),q=MD.porMeses(cnmc.trimestral[k],D.demanda.meses.av.meses,kmCorredor(D,k),2025);
      return Math.round(q.reduce((a,m)=>a+m.reales*m.dias,0)/365);};
    // Un corte de vía puede dejar un corredor sin trenes esa semana: sin su distancia no hay cuenta, y no sale.
    const C=D.demanda.corredores.filter(x=>kmCorredor(D,x.ruta)).map(x=>{const p=P.rutas[x.ruta],m=mercado.cuotas.rutas[x.ruta];return {...x,frecuencias:trenes25(x.ruta),viajeros:p.viajeros/1e6,precio:p.ingreso*IVA,neto:p.ingreso,dv:p.dv,di:p.di,cuota:m[0],modos:m};});
    let k=C[0],vt=mod.valor_tiempo,R={};
    const sc=lista('q-c','Ruta',C.map((x,i)=>[i,ruta(x.ruta)]),0),pan=el('div','an-panel'),perfil=segmentos('Cuánto valora el tiempo el viajero',[[mod.ocio,'Ocio'],[mod.valor_tiempo,'Media'],[mod.negocios,'Negocios']],vt,v=>{vt=+v;draw();});
    const cont=el('div','an-chart cb-card an-lisa'),kp=el('div'),mo=conTip(el('div')),moB=el('div'),fig=conTip(el('div')),res=el('p','an-result'),tor=conTip(el('div')),atras=conTip(el('div')),sim=el('div','an-sim');res.setAttribute('aria-live','polite');mo.append(moB);sim.append(pan,cont);
    c.replaceChildren(el('h3',null,'Mueve las palancas de una ruta'),sim);
    cont.append(kp,res,el('h4','an-h4','De cada 100 viajes de la ruta, en qué van'),mo,legend([['c-navy','Tren'],['c-av','Avión'],['c-mx','Autobús'],['c-ctx','Coche']]),el('h4','an-h4','Ingresos del tren al año (millones de euros, sin IVA) según el precio del billete'),fig,
      legend([['lg-fit','Ingresos'],['lg-ring','2025'],['lg-dot','Tu escenario'],['lg-goal','Precio que más ingresa']]));
    c.append(el('h3','an-sep','¿Qué palanca pesa más?'),el('p','sub','Cambiando solo una cada vez, un 10 %. Verde si suben los viajeros o los ingresos; rojo si bajan.'),tor,
      el('h3','an-sep','¿Acierta el modelo? Lo que predice y lo que pasó en 2025'),el('p','sub','Cambio de viajeros entre 2024 y 2025. El modelo solo sabe cuánto cambió el precio.'),atras);
    info(c,'Cómo lo hacen los profesionales',[parrafos([
      'Suman lo que paga el viajero y lo que vale su tiempo. A eso lo llaman coste generalizado. La CNMC valora la hora en 15 € de media: 8 € en ocio y 30 € en trabajo.',
      'Reparten los viajes entre tren, avión, autobús y coche con un modelo logit: cuanto más barato sale un medio frente a los demás, más viajeros se lleva. Aquí se parte del reparto real y se mueve desde ahí (logit incremental).',
      'La sensibilidad (λ = 0,0345 por euro) es la que calculó la CNMC para la alta velocidad española.',
      'Resumen el resultado en elasticidades: cuánto cambian los viajeros, en %, si el precio cambia un 1 %. Por debajo de 1, subir el precio aumenta los ingresos.',
      'Después comprueban el modelo con algo que ya pasó, como se hace abajo.']),
      note('Método: CNMC, INF/DTSP/269/25. Manual de referencia: Ortúzar y Willumsen, «Modelling Transport».')]);
    const esc=(o,x=k)=>{const y={precio:x.precio,minutos:x.minutos,frecuencias:x.frecuencias,vt,...o},e=MD.escenario(x,mod,y),cap=x.viajeros/x.ocupacion*100*y.frecuencias/x.frecuencias,v=Math.min(e.viajeros,cap);
      return {...e,dentro:v,ingresos:v*y.precio/IVA,fuera:Math.max(0,e.viajeros-cap),ocupacion:Math.min(100,e.ocupacion)};};
    const act=()=>({precio:+R.p.inp.value===Math.round(k.precio)?k.precio:+R.p.inp.value,minutos:+R.t.inp.value,frecuencias:+R.f.inp.value});
    const curva=()=>{const a=act(),out=[];for(let p=10;p<=130;p++){const e=esc({...a,precio:p});out.push([p,e.ingresos,e.dentro]);}return out;};
    const chart=responsive(fig,w=>{
      const H=240,L=46,B=30,T=16,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart','aria-hidden':'true'});if(!R.p)return s;
      const pts=curva(),hoy=esc({}),a=act(),yo=esc(a),max=Math.max(...pts.map(p=>p[1]),hoy.ingresos)*1.1,X=p=>L+(w-L-12)*(p-10)/120,Y=v=>H-B-(H-B-T)*v/max,mej=pts.reduce((m,p)=>p[1]>m[1]?p:m);
      for(const t of ticks(max,4))if(t<=max)s.append(svg('line',{x1:L,x2:w-12,y1:Y(t),y2:Y(t),class:t?'grid':'axis'}),svg('text',{x:L-6,y:Y(t)+4,'text-anchor':'end'},fmt(t)));
      for(let p=10;p<=130;p+=w<460?40:20)s.append(svg('text',{x:X(p),y:H-8,'text-anchor':p===130?'end':'middle'},p+' €'));
      s.append(linea(pts.map(p=>[X(p[0]),Y(p[1])]),'fit'),svg('line',{x1:X(mej[0]),x2:X(mej[0]),y1:T,y2:H-B,class:'goal'}),svg('text',{x:X(mej[0])+(mej[0]>100?-6:6),y:T+10,'text-anchor':mej[0]>100?'end':'start',class:'v an-halo'},mej[0]+' €'),
        svg('circle',{cx:X(k.precio),cy:Y(hoy.ingresos),r:7,class:'d-valle'}),svg('circle',{cx:X(a.precio),cy:Y(yo.ingresos),r:6,class:'dot'}));
      const an=X(11)-X(10);for(const p of pts)s.append(tip(svg('rect',{x:X(p[0])-an/2,y:T,width:an+.5,height:H-B-T,class:'an-toca'}),[`Billete a ${p[0]} €`,`Ingresos: ${fmt(p[1])} M€`,`Viajeros: ${f1(p[2])} M`]));return s;
    },'Ingresos anuales del tren según el precio medio del billete');
    /* Barras a los dos lados del cero: rojo lo que baja, verde lo que sube. */
    let F=[];
    const torn=responsive(tor,w=>{
      const m=w<640,L=m?0:200,A=m?w:(w-L-30)/2,f=m?66:40,H=(m?2*F.length*f+60:F.length*f+34),s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart','aria-hidden':'true'}),max=Math.max(1,...F.flatMap(x=>[Math.abs(x.v),Math.abs(x.i)]));
      [['v','Viajeros'],['i','Ingresos']].forEach(([q,t],j)=>{const x0=m?0:L+j*(A+30),y0=m?j*(F.length*f+30):0,cx=x0+A/2,E=v=>v/max*(A/2-58);
        s.append(svg('text',{x:cx,y:y0+14,'text-anchor':'middle',class:'v'},t),svg('line',{x1:cx,x2:cx,y1:y0+22,y2:y0+F.length*f+26,class:'axis'}));
        F.forEach((x,i)=>{const y=y0+30+i*f+(m?20:0),v=x[q],b=E(v);if(!j||m)s.append(svg('text',{x:0,y:m?y-5:y+16,class:'lab'},x.t));
          s.append(tip(svg('rect',{x:b<0?cx+b:cx,y,width:Math.max(1.5,Math.abs(b)),height:24,rx:2,class:Math.abs(v)<.05?'libres':v>0?'an-sube':'an-baja'}),[x.t,`${t}: ${signado(v)}`,x.d]),svg('text',{x:cx+b+(b<0?-6:6),y:y+17,'text-anchor':b<0?'end':'start',
            class:'v '+(Math.abs(v)<.05?'':v>0?'an-mas':'an-menos')},signado(v)));});});
      return s;
    },'Efecto de cambiar un 10 % el precio, el tiempo o los trenes');
    const draw=()=>{
      const a=act(),e=esc(a),h=esc({}),mej=curva().reduce((m,p)=>p[1]>m[1]?p:m);chart.repaint();
      const card=(v,t,d,u)=>({v,t,d,u}),ks=[card(f1(e.dentro)+' M','viajeros al año',100*(e.dentro/h.dentro-1),'%'),card(fmt(e.ingresos)+' M€','de ingresos',100*(e.ingresos/h.ingresos-1),'%'),card(pct(e.ocupacion),'de las plazas, ocupadas',e.ocupacion-h.ocupacion,'puntos'),
        card(pct(e.cuota),'de los viajes, en tren',e.cuota-k.cuota,'puntos')],kc=cifras(ks);
      kc.querySelectorAll('.an-kpi').forEach((n,i)=>{if(Math.abs(ks[i].d)>=.05)n.append(signar(el('b','an-delta',signado(ks[i].d,ks[i].u))));});kp.replaceChildren(kc);
      const nada=a.precio===k.precio&&a.minutos===k.minutos&&a.frecuencias===k.frecuencias;
      res.textContent=e.fuera>.005?`No caben todos: se quedan fuera ${f1(e.fuera)} M de viajeros. Harían falta más trenes o un precio más alto.`:
        (nada?'Así fue 2025. Mueve una palanca para ver qué cambia. ':'')+`Con ${dur(a.minutos)} de viaje y ${a.frecuencias} trenes por sentido, el precio que más ingresa es ${mej[0]} €.`;
      const otros=q=>{const r=(100-q)/(100-k.modos[0]);return [q,...k.modos.slice(1).map(x=>x*r)];},N=['Tren','Avión','Autobús','Coche'],K=['c-navy','c-av','c-mx','c-ctx'],fila=(t,v)=>{const d=el('div','an-corre'),b=barra(v.map((x,i)=>[K[i],x]),100);[...b.children].forEach((n,
        i)=>tip(n,[`${N[i]}: ${f1(v[i])} de cada 100 viajes`,t]));d.append(el('span','nm',t),b,el('span','v',p0.format(v[0])+' en tren'));return d;};
      moB.replaceChildren(fila('Antes',otros(k.cuota)),fila('Ahora',otros(e.cuota)));
      const f=(t,o,d)=>{const x=esc(o);return {t,v:100*(x.dentro/h.dentro-1),i:100*(x.ingresos/h.ingresos-1),d};};
      F=[f('Precio, 10 % menos',{precio:k.precio*.9},`De ${eu(k.precio)} a ${eu(k.precio*.9)}`),f('Precio, 10 % más',{precio:k.precio*1.1},`De ${eu(k.precio)} a ${eu(k.precio*1.1)}`),f('Tiempo, 10 % menos',{minutos:k.minutos*.9},`De ${dur(k.minutos)} a ${dur(k.minutos*.9)}`),
        f('Tiempo, 10 % más',{minutos:k.minutos*1.1},`De ${dur(k.minutos)} a ${dur(k.minutos*1.1)}`),
        f('Trenes, 10 % más',{frecuencias:k.frecuencias*1.1},`De ${k.frecuencias} a ${f1(k.frecuencias*1.1)} por sentido`),f('Trenes, 10 % menos',{frecuencias:k.frecuencias*.9},`De ${k.frecuencias} a ${f1(k.frecuencias*.9)} por sentido`)];torn.repaint();
      const el0=mod.lambda*k.precio*(1-k.cuota/100);
        elas.textContent=`En ${ruta(k.ruta)}, la elasticidad al precio es −${f1(el0)}: si el billete sube un 1 %, los viajeros bajan un ${f1(el0)} %. ${el0<1?'Como es menor que 1, subirlo un poco ingresa más.':'Como es mayor que 1, subirlo ingresa menos.'}`;
    };
    const elas=el('p','an-read');tor.after(elas);
    const monta=()=>{
      R={p:range('q-p',{label:'Precio medio del billete, con IVA',min:10,max:130,step:1,value:Math.round(k.precio),unit:'€',scale:['10 €','130 €']}),t:range('q-t',{label:'Tiempo de viaje',min:Math.max(60,k.minutos-60),max:k.minutos+90,step:1,value:k.minutos,unit:dur,
        scale:[dur(Math.max(60,k.minutos-60)),dur(k.minutos+90)]}),f:range('q-f',{label:'Trenes al día por sentido',min:4,max:80,step:1,value:k.frecuencias,unit:'trenes',scale:['4','80']})};
      const g=el('div','an-ctrl');g.append(el('span','an-lab','Viajero'),perfil.box);pan.replaceChildren(sc.box,R.p.box,R.t.box,R.f.box,g,boton('Volver al inicio',()=>{vt=mod.valor_tiempo;perfil.pon(vt);monta();}));for(const r of Object.values(R))r.inp.addEventListener('input',draw);
        draw();};
    sc.sel.addEventListener('change',()=>{k=C[+sc.valor];monta();});monta();
    /* Prueba con el pasado */
    const B=C.map(x=>{const antes=x.precio/(1+x.di/100),pre=100*(100*MD.cuotaNueva(x.cuota/100,x.precio-antes,mod.lambda)/x.cuota-1);return {ruta:x.ruta,antes,ahora:x.precio,di:x.di,pre,real:x.dv,dif:x.dv-pre};}),medio=MD.med(B.map(b=>b.dif));
    responsive(atras,w=>{
      const L=w<560?8:170,f=w<560?52:38,H=B.length*f+34,lo=Math.min(-15,...B.map(b=>Math.min(b.pre,b.real)))-2,hi=Math.max(...B.map(b=>Math.max(b.pre,b.real)))+3,X=v=>L+(w-L-20)*(v-lo)/(hi-lo),s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart','aria-hidden':'true'});
      for(let t=-10;t<=20;t+=10)s.append(svg('line',{x1:X(t),x2:X(t),y1:4,y2:H-24,class:t?'grid':'axis'}),svg('text',{x:X(t),y:H-6,'text-anchor':'middle'},t?signado(t):'0 %'));
      B.forEach((b,i)=>{const y=i*f+(w<560?36:22);s.append(svg('text',{x:w<560?L:L-12,y:w<560?y-16:y+5,'text-anchor':w<560?'start':'end',class:'lab'},ruta(b.ruta)),svg('line',{x1:X(b.pre),x2:X(b.real),y1:y,y2:y,class:'an-une'}),svg('circle',{cx:X(b.pre),cy:y,r:7,class:'d-valle'}),
        svg('circle',{cx:X(b.real),cy:y,r:7,class:'dot'}),
        tip(svg('rect',{x:L,y:y-15,width:w-L,height:30,class:'an-toca'}),[ruta(b.ruta),`Precio: de ${eu(b.antes)} a ${eu(b.ahora)} (${signado(b.di)})`,`El modelo decía ${signado(b.pre)}`,`Pasó ${signado(b.real)}`]));});
      return s;
    },'Cambio de viajeros previsto y real en 2025: '+B.map(b=>`${ruta(b.ruta)}, previsto ${signado(b.pre)} y real ${signado(b.real)}`).join('; '));
    c.append(legend([['lg-ring','Lo que dice el modelo'],['lg-dot','Lo que pasó']]),
      el('p','an-result',`El modelo acierta el orden, pero se queda corto en todas: ${f1(medio)} puntos de mediana. Reparte los viajes que ya hay y no cuenta los nuevos.`),
      note('Viajeros, ingreso por viajero y su cambio frente a 2024: CNMC, informe anual de 2025, trayectos de punta a punta. Al precio se le suma el 10 % de IVA. Reparto entre medios: es teórico, del modelo de la CNMC para 2024; no hay datos reales del coche. '
        +'Trenes por sentido: media de 2025, con los tren-km de la CNMC. Tiempo: horario de un miércoles. '
        +'Los ingresos suponen que quien sube a mitad de camino cambia igual que quien hace el viaje entero. Usar el reparto de 2024 y esta λ con el cambio de 2025 es una prueba sencilla, no una validación completa.'),
      dataTable([{label:'Ruta',get:x=>ruta(x.ruta)},{label:'Viajeros (M)',n:true,get:x=>f1(x.viajeros)},{label:'Ingreso por viajero, sin IVA',n:true,opt:true,get:x=>f1(x.neto)+' €'},{label:'Ingresos (M€)',n:true,get:x=>fmt(x.viajeros*x.neto)},{label:'Ocupación',n:true,opt:true,
        get:x=>f1(x.ocupacion)+' %'},{label:'Trenes por sentido',n:true,key:'frecuencias',opt:true},{label:'Tiempo',n:true,get:x=>dur(x.minutos),opt:true},{label:'En tren, de cada 100',n:true,get:x=>f1(x.cuota)}],C,'Punto de partida de cada ruta'));
    if(!B.every(b=>b.dif>0))c.querySelector('.legend~.an-result').textContent=`Diferencia mediana entre lo previsto y lo que pasó: ${signado(medio,'puntos')}. El modelo reparte los viajes que ya hay y no cuenta los nuevos.`;
  }

  /* ══ 10 · Mes punta ══ */
  function meses({D,cnmc}){
    const c=$('#c-meses'),ANIO=2025,INE=D.demanda.meses.av.meses,CO=Object.keys(cnmc.trimestral).filter(k=>/^Madrid/.test(k)&&kmCorredor(D,k));
    const kmDe=k=>kmCorredor(D,k);
    let k=CO.find(x=>/Barcelona/.test(x))||CO[0],Q=[],fijo=null;
    const sc=lista('m-s','Corredor',CO.map(x=>[x,ruta(x)]),k),r1=range('m-o',{label:'Ocupación que busco',min:50,max:100,step:1,value:85,unit:'%',scale:['50 %','100 %']}),r2=range('m-g',{label:'Si viajara más o menos gente',min:-20,max:40,step:1,value:0,
      unit:v=>v?signado(v):'Como en 2025',scale:['−20 %','+40 %']}),pan=el('div','an-panel an-fila');pan.append(sc.box,r1.box,r2.box);
    const pasos=el('ol','an-pasos'),fig=conTip(el('div')),res=el('p','an-result'),fig2=conTip(el('div')),res2=el('p','an-result'),r3=range('m-f',{label:'Trenes al día por sentido, iguales todo el año',min:1,max:60,step:1,value:30,unit:'trenes',scale:['1','60']}),pan2=el('div',
      'an-panel an-fila');pan2.append(r3.box,boton('Los del mes punta',()=>pon(Math.max(...Q.map(q=>q.t)))),boton('Los de un mes medio',()=>pon(Math.round(Q.reduce((a,q)=>a+q.t,0)/12))));for(const x of [res,res2])x.setAttribute('aria-live','polite');
    const pon=v=>{r3.inp.value=v;r3.inp.dispatchEvent(new Event('input'));};
    c.replaceChildren(el('h3',null,'Los trenes que pide cada mes'),pan,pasos,fig,legend([['c-navy','Trenes que hacen falta todo el año'],['c-extra','Refuerzo de ese mes'],['lg-goal','Los que circularon']]),res,
      el('h3','an-sep','¿Y si pones los mismos trenes todo el año?'),el('p','sub','Mueve los trenes y mira cómo de llenos irían cada mes.'),pan2,fig2,legend([['c-navy','Plazas ocupadas'],['c-extra','Lleno: gente que no cabe'],['lg-goal','Ocupación que buscas']]),res2);
    info(c,'Para qué sirve en el trabajo',[parrafos(['Es la cuenta con la que se dimensiona la flota: cuántos trenes hay que tener listos en el peor mes.',
      'La base circula todo el año. El refuerzo se cubre con trenes dobles, moviendo trenes de otras rutas o dejando las revisiones largas para los meses flojos.','Poner todo el año los trenes del mes punta garantiza plazas, pero el resto del año mueves asientos vacíos.'])]);
    const chart=responsive(fig,w=>{
      const H=270,L=34,B=26,T=24,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart','aria-hidden':'true'});if(!Q.length)return s;
      const base=Math.min(...Q.map(q=>q.t)),max=Math.max(...Q.map(q=>Math.max(q.t,q.reales)))*1.08,bw=(w-L-6)/12,Y=v=>H-B-(H-B-T)*v/max;
      for(const t of ticks(max,4))if(t<=max&&Number.isInteger(t))s.append(svg('line',{x1:L,x2:w-6,y1:Y(t),y2:Y(t),class:t?'grid':'axis'}),svg('text',{x:L-6,y:Y(t)+4,'text-anchor':'end'},fmt(t)));
      Q.forEach((q,i)=>{const x=L+i*bw;s.append(svg('rect',{x:x+bw*.12,y:Y(base),width:bw*.76,height:Y(0)-Y(base),class:'marcha'}));if(q.t>base)s.append(svg('rect',{x:x+bw*.12,y:Y(q.t),width:bw*.76,height:Y(base)-Y(q.t),class:'parada'}));
        s.append(svg('line',{x1:x+bw*.04,x2:x+bw*.96,y1:Y(q.reales),y2:Y(q.reales),class:'goal'}),svg('text',{x:x+bw/2,y:Y(Math.max(q.t,q.reales))-7,'text-anchor':'middle',class:'v an-halo'},fmt(q.t)),svg('text',{x:x+bw/2,y:H-7,'text-anchor':'middle'},w<520?MES[i][0]:MES[i]),
          tip(svg('rect',{x,y:T-20,width:bw,height:H-B-T+20,class:'an-toca'}),[`${MESL[i][0].toUpperCase()+MESL[i].slice(1)}: ${plural(q.t,'tren','trenes')} por sentido`,`${fmt(q.v)} viajeros al día en cada sentido`,`${fmt(q.plazas)} plazas por tren`,
            `En ${ANIO} circularon ${f1(q.reales)}, al ${p0.format(q.ocup)} %`]));});
      return s;
    },'Trenes diarios por sentido que pide cada mes');
    const chart2=responsive(fig2,w=>{
      const H=220,L=50,B=26,T=20,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart','aria-hidden':'true'});if(!Q.length)return s;
      const n=+r3.inp.value,o=Q.map(q=>100*q.v/(n*q.plazas)),max=Math.max(110,Math.min(180,Math.max(...o)*1.08)),bw=(w-L-6)/12,Y=v=>H-B-(H-B-T)*Math.min(v,max)/max;
      for(const t of [0,50,100])s.append(svg('line',{x1:L,x2:w-6,y1:Y(t),y2:Y(t),class:t?'grid':'axis'}),svg('text',{x:L-6,y:Y(t)+4,'text-anchor':'end'},t+' %'));
      const nums=[];Q.forEach((q,i)=>{const x=L+i*bw,a=Math.min(100,o[i]);s.append(svg('rect',{x:x+bw*.12,y:Y(a),width:bw*.76,height:Y(0)-Y(a),class:'marcha'}));if(o[i]>100)s.append(svg('rect',{x:x+bw*.12,y:Y(o[i]),width:bw*.76,height:Y(100)-Y(o[i]),class:'parada'}));
        nums.push(svg('text',{x:x+bw/2,y:Y(o[i])-6,'text-anchor':'middle',class:'v an-halo'},p0.format(o[i])));s.append(svg('text',{x:x+bw/2,y:H-7,'text-anchor':'middle'},w<520?MES[i][0]:MES[i]),
          tip(svg('rect',{x,y:0,width:bw,height:H-B,class:'an-toca'}),[`${MES[i]}: al ${p0.format(o[i])} %`,o[i]>100?`${fmt(q.v-n*q.plazas)} viajeros al día sin plaza por sentido`:`${fmt(n*q.plazas-q.v)} asientos vacíos al día por sentido`]));});
      s.append(svg('line',{x1:L,x2:w-6,y1:Y(+r1.inp.value),y2:Y(+r1.inp.value),class:'goal'}),...nums);return s;
    },'Ocupación de cada mes con los mismos trenes todo el año');
    const fijos=()=>{const n=+r3.inp.value,o=Q.map(q=>q.v/(n*q.plazas)),sin=Q.reduce((a,q,i)=>a+Math.max(0,q.v-n*q.plazas)*2*q.dias,0),ll=o.filter(x=>x>1).length,t=n*Q.reduce((a,q)=>a+q.dias*2,0),m=Q.reduce((a,q)=>a+Math.min(q.v,n*q.plazas)*2*q.dias,0)/Q.reduce((a,
      q)=>a+n*q.plazas*2*q.dias,0);chart2.repaint();
      const sobra=t-Q.reduce((a,q)=>a+q.t*2*q.dias,0);
      res2.textContent=`Con ${plural(n,'tren','trenes')} por sentido todo el año harías ${fmt(t)} trenes, al ${p0.format(100*m)} % de media. `+
        (ll?`En ${plural(ll,'mes','meses')} no cabrían todos: ${fmt(sin)} viajeros sin plaza al año.`:sobra>=0?`Caben todos. Ajustando cada mes harían falta ${fmt(sobra)} trenes menos.`:
          `Caben todos, pero más llenos de lo que buscas: para no pasar del ${r1.inp.value} % harían falta ${fmt(-sobra)} trenes más al año.`);};
    const draw=()=>{
      const g=1+ +r2.inp.value/100,oc=+r1.inp.value/100;Q=MD.porMeses(cnmc.trimestral[k],INE,kmDe(k),ANIO).map(q=>{const v=q.v*g;return {...q,v,t:Math.ceil(v/(q.plazas*oc))};});
      const p=Q.reduce((a,b)=>b.t>a.t||b.t===a.t&&b.v>a.v?b:a),v=Q.reduce((a,b)=>b.v/b.plazas<a.v/a.plazas?b:a),paso=(t,x)=>{const li=el('li');li.append(el('strong',null,t),el('span',null,x));return li;};
      pasos.replaceChildren(paso(fmt(p.v)+' viajeros al día',`En ${MESL[p.i]}, el mes que más trenes pide, y en cada sentido.`),paso(fmt(p.plazas*oc)+' viajeros por tren',`Un tren medio lleva ${fmt(p.plazas)} plazas; buscas llenar el ${p0.format(100*oc)} %.`),paso(plural(p.t,'tren',
        'trenes')+' al día',`${fmt(p.v)} ÷ ${fmt(p.plazas*oc)}, redondeado hacia arriba.`));
      res.textContent=`${p.t===v.t?'Todos los meses piden casi lo mismo.':`De ${MESL[v.i]} a ${MESL[p.i]} se pasa de ${v.t} a ${p.t} trenes por sentido: ${p.t-v.t} de refuerzo, un ${p0.format(100*(p.t/v.t-1))} % más.`}`;chart.repaint();if(fijo!==k){fijo=k;pon(p.t);}else fijos();};
    sc.sel.addEventListener('change',()=>{k=sc.valor;draw();});for(const r of [r1,r2])r.inp.addEventListener('input',draw);r3.inp.addEventListener('input',fijos);draw();
    c.append(note(`Viajeros-km, plazas-km y tren-km de cada trimestre de ${ANIO}, de todas las empresas (CNMC). `
      +`Cada trimestre se reparte entre sus meses con los viajeros de alta velocidad de toda España (INE). «Viajeros» son viajes completos: dos personas que hacen medio trayecto cuentan como una. `
      +'Es la media de los días del mes: un viernes o un puente piden más trenes que un martes.'),
      dataTable([{label:'Mes',get:q=>MESL[q.i]},{label:'Viajeros al día',n:true,get:q=>fmt(q.v)},{label:'Plazas por tren',n:true,opt:true,get:q=>fmt(q.plazas)},{label:'Trenes al día',n:true,get:q=>f1(q.reales)},{label:'Ocupado',n:true,
        get:q=>p0.format(q.ocup)+' %'}],MD.porMeses(cnmc.trimestral[k],INE,kmDe(k),ANIO),ruta(k)+', '+ANIO+', en cada sentido'));
  }

  /* ══ 11 · Tren o coche ══ */
  function coche({D,cnmc,mercado,carb,T,trenes}){
    const c=$('#c-coche'),mod=D.demanda.modelo,P=mercado.p2p,IVA=1+P.iva/100,HAC=.26,lug=n=>T.lugares.findIndex(l=>l[1]&&l[0]===(LUGAR[n]||n));
    const ld=cnmc.trimestral['LD Convencional'].slice(-4),porKm=ld.reduce((a,x)=>a+x[5],0)/ld.reduce((a,x)=>a+x[2],0);   // € por viajero-km, sin IVA
    const R=Object.entries(P.rutas).map(([n,p])=>{const [a,b]=n.split('-'),A=LUGAR[a]||a,B=LUGAR[b]||b,q=[...D.velocidad.rutas.filter(r=>r.c&&r.c.includes(A)&&r.c.includes(B)&&r.par&&mercado.carretera.pares[r.par]&&(!p.conv||r.fam!=='Avant'))].sort((x,y)=>x.min-y.min)[0];
      if(!q)return null;   // esa semana no hay tren directo
      const ro=mercado.carretera.pares[q.par];
      const via=[...MD.directos(T,trenes,lug(a),lug(b)),...MD.directos(T,trenes,lug(b),lug(a))].filter(v=>!v.t.sinLlegada||!p.conv),min=Math.min(...via.filter(v=>!p.conv||v.t.fam!=='Avant').map(v=>v.min));
      return {n,a,b,...p,km:q.km,min,ro,recta:MD.metros([0,...T.estaciones.find(e=>e[3]===lug(a)).slice(1,3)],[0,...T.estaciones.find(e=>e[3]===lug(b)).slice(1,3)])/1000,precio:p.ingreso?p.ingreso*IVA:porKm*q.km*IVA,est:!p.ingreso,
        bus:mercado.bus.tarifa_km*ro[0]*(1+mercado.bus.iva/100),vuela:!!mercado.vuelos.pares[[A,B].sort().join('|')]};}).filter(x=>x&&Number.isFinite(x.min));
    let k=R[0],comb=0,modo='comb',n=1;const COM=['Gasolina 95','Gasóleo'],hoyC=carb.diario.at(-1)||carb.semanal.at(-1);
    const sc=lista('t-c','Viaje',R.map((x,i)=>[i,ruta(x.n)]),0),sn=segmentos('Personas en el coche',[1,2,3,4,5].map(x=>[x,String(x)]),1,v=>{n=+v;draw();}),sg=segmentos('Combustible',COM.map((t,i)=>[i,t]),0,v=>{comb=+v;draw();}),sm=segmentos('Qué cuento del coche',[['comb',
      'Solo combustible'],['todo','Coste completo']],'comb',v=>{modo=v;draw();}),
      rl=range('t-l',{label:'Consumo del coche',min:4,max:12,step:.5,value:6,unit:'l/100 km',scale:['4','12']}),grupo=(t,b)=>{const d=el('div','an-filtro');d.append(el('span',null,t),b.box);return d;};
    const pan=el('div','an-panel an-fila');pan.append(sc.box,grupo('Personas en el coche',sn),grupo('Combustible',sg),rl.box,grupo('Qué cuento del coche',sm));
    const kp=el('div'),h=el('h4','an-h4'),fig=conTip(el('div')),lf=el('div'),res=el('p','an-result'),pan2=el('div','an-panel an-fila'),bar=conTip(el('div')),barB=el('div'),res2=el('p','an-result'),tb=el('div');bar.append(barB);for(const x of [res,res2])x.setAttribute('aria-live','polite');
    c.replaceChildren(el('h3',null,'Lo que cuesta el tren frente al coche, por persona'),pan,kp,res,h,fig,lf,el('h3','an-sep','Los cuatro medios, contando el tiempo'),el('p','sub',
      'La barra suma el dinero y lo que vale tu tiempo, con la antelación. No cuenta llegar a la estación o al aeropuerto.'),pan2,bar,legend([['c-navy',
      'Dinero'],['c-ctx','Tiempo, en euros']]),res2,el('h3','an-sep','Las rutas con más viajeros'),el('p','sub','Pulsa una para verla arriba.'),tb);
    const eurL=i=>hoyC[1+i],porPers=(l,q=n,r=k)=>modo==='todo'?r.ro[0]*HAC/q:r.ro[0]*+rl.inp.value/100*l/q;
    const mensual=i=>{const m=new Map(),fin=carb.semanal.at(-1)[0].slice(0,7);   // desde que acaba el boletín semanal, los precios de cada día
      for(const f of [...carb.semanal,...carb.diario.filter(x=>x[0].slice(0,7)>fin)]){const x=f[0].slice(0,7);(m.get(x)||m.set(x,[]).get(x)).push(f[1+i]);}return new Map([...m].map(([x,v])=>[x,v.reduce((a,b)=>a+b)/v.length]));};
    const serie=()=>{const p=cnmc.precio_mensual[k.n];if(!p)return null;const m=mensual(comb);return p.Total.filter(x=>m.has(x[0])).map(([mes,t])=>({mes,t,l:m.get(mes),c:porPers(m.get(mes))}));};
    const chart=responsive(fig,w=>{
      const S=serie(),H=300,L=44,B=30,T=26,Rm=w<560?10:96,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:S?H:0,class:'svgchart','aria-hidden':'true'});if(!S)return s;
      const max=Math.max(...S.flatMap(x=>[x.t,x.c]))*1.08,X=i=>L+(w-L-Rm)*i/(S.length-1),Y=v=>H-B-(H-B-T)*v/max,cor=S.findIndex(x=>x.mes>='2026-01');
      for(const t of ticks(max,5))if(t<=max)s.append(svg('line',{x1:L,x2:w-Rm,y1:Y(t),y2:Y(t),class:t?'grid':'axis'}),svg('text',{x:L-6,y:Y(t)+4,'text-anchor':'end'},t+' €'));
      for(let i=1;i<S.length;i++){if(i===cor)continue;const a=S[i-1],b=S[i];s.append(svg('path',{d:`M${X(i-1)},${Y(a.t)}L${X(i)},${Y(b.t)}L${X(i)},${Y(b.c)}L${X(i-1)},${Y(a.c)}Z`,class:a.t+b.t<a.c+b.c?'an-gana-t':'an-gana-c'}));}
      S.forEach((x,i)=>{if(x.mes.endsWith('-01'))s.append(svg('text',{x:X(i),y:H-9,'text-anchor':'middle'},x.mes.slice(0,4)),svg('line',{x1:X(i),x2:X(i),y1:H-B,y2:H-B+5,class:'axis'}));});
      const tr=S.map((x,i)=>[X(i),Y(x.t)]);s.append(linea(S.map((x,i)=>[X(i),Y(x.c)]),'an-l-coche'));if(cor>0)s.append(linea(tr.slice(0,cor),'fit'),linea(tr.slice(cor),'fit'),svg('line',{x1:X(cor-.5),x2:X(cor-.5),y1:T-8,y2:H-B,class:'mark'}),svg('text',{x:X(cor-.5)-5,y:T-10,
        'text-anchor':'end',class:'lab'},'La CNMC cambia el método'));else s.append(linea(tr,'fit'));
      const u=S.at(-1);if(Rm>20){let a=Y(u.t),b=Y(u.c);if(Math.abs(a-b)<18){const m=(a+b)/2,g=a<b?-9:9;a=m+g;b=m-g;}s.append(svg('text',{x:w-Rm+8,y:a+5,class:'v'},'Tren '+fmt(u.t)+' €'),svg('text',{x:w-Rm+8,y:b+5,class:'v an-t-coche'},'Coche '+fmt(u.c)+' €'));}
      const an=X(1)-X(0);S.forEach((x,i)=>s.append(tip(svg('rect',{x:X(i)-an/2,y:T,width:an,height:H-B-T,class:'an-toca'}),[MESL[+x.mes.slice(5)-1]+' de '+x.mes.slice(0,4),`Tren: ${eu(x.t)}`,
        `Coche: ${eu(x.c)} por persona`+(modo==='comb'?` (litro a ${x.l.toFixed(2).replace('.',',')} €)`:''),x.t<x.c?`El tren cuesta ${eu(x.c-x.t)} menos`:`El coche cuesta ${eu(x.t-x.c)} menos`])));
      return s;
    },'Precio medio del billete de tren y coste del coche por persona, mes a mes');
    const rp=range('t-p',{label:'Precio del billete de tren',min:5,max:150,step:1,value:Math.round(k.precio),unit:'€',scale:['5 €','150 €']}),ra=range('t-a',{label:'Precio del avión (ponlo tú)',min:10,max:250,step:5,value:60,unit:'€',scale:['10 €','250 €']}),rv=range('t-v',
      {label:'Lo que vale una hora de tu tiempo',min:0,max:40,step:1,value:mod.valor_tiempo,unit:'€',scale:['0 €','40 €']});pan2.append(rp.box,ra.box,rv.box);
    const desde=(p,r)=>{const solo=porPers(eurL(comb),1,r);return p>=solo?1:Math.ceil(solo/p+1e-9);};
    const barras=()=>{
      const vt=+rv.inp.value,l=eurL(comb),M=MD.medios({fam:'Alta velocidad',n:k.a,min:k.min,km:k.km},k.recta,k.ro,k.vuela).map(m=>({...m,din:m.k==='tren'?+rp.inp.value:m.k==='coche'?porPers(l):m.k==='bus'?k.bus:+ra.inp.value,tpo:(m.min+m.ant)*vt/60})).map(m=>({...m,
        tot:m.din+m.tpo})).sort((a,b)=>a.tot-b.tot),mx=Math.max(...M.map(m=>m.tot));
      ra.box.hidden=!k.vuela;const ul=el('ul','an-rank');for(const m of M){const li=el('li',m.k==='tren'?'hi':null),b=barra([['c-navy',m.din],['c-ctx',m.tpo]],mx);tip(b,[m.t,`${m.k==='avion'?'Billete, el que has puesto':m.k==='coche'?'Coche, tu parte':'Billete medio'}: ${eu(m.din)}`,
        `Tiempo: ${dur(m.min+m.ant)}${m.ant?`, con ${m.ant} min de antelación`:''}`,`En total, ${eu(m.tot)}`]);li.append(el('span','nm',m.t),b,el('span','v',`${eu(m.din)} · ${dur(m.min+m.ant)}`));ul.append(li);}
      const w=el('div','an-medios');w.append(ul);barB.replaceChildren(w);const b=[...M].sort((x,y)=>x.din-y.din)[0],r=[...M].sort((x,y)=>x.min+x.ant-y.min-y.ant)[0];
      res2.textContent=`El más barato es el ${b.t.toLowerCase()} (${eu(b.din)}) y el más rápido, el ${r.t.toLowerCase()} (${dur(r.min+r.ant)}). ${vt?`Contando tu tiempo a ${vt} € la hora, gana el ${M[0].t.toLowerCase()}.`:''}`
        +(k.vuela?` El avión va a los ${eu(+ra.inp.value)} que marca la barra: no es un dato.`:'');};
    const draw=()=>{
      const l=eurL(comb),t=k.precio,co=porPers(l),S=serie(),d=desde(t,k),dif=co-t;
      kp.replaceChildren(cifras([{v:(k.est?'≈ ':'')+eu(t),t:'el tren, de media',cls:'k-g0'},{v:eu(co),t:`el coche, ${n===1?'yendo solo':'cada uno de los '+n}`},{v:eu(Math.abs(dif)),t:dif>0?'ahorras en tren':'ahorras en coche'},{v:d>5?'Nunca':d===1?'Ya con 1':'Desde '+d,
        t:d>5?'sale más barato el coche, con 5 o menos':d===1?'persona sale más barato el coche':'personas sale más barato el coche'}]));
      res.textContent=`${ruta(k.n)}: ${Math.abs(dif)<1?'tren y coche cuestan casi lo mismo':dif>0?`el tren te cuesta ${eu(dif)} menos que el coche`:`el tren te cuesta ${eu(-dif)} más que el coche`}`
        +`${n>1?`, siendo ${n}`:', si vas solo'}. `
        +`${modo==='comb'?`Con ${COM[comb].toLowerCase()} a ${l.toFixed(3).replace('.',',')} € el litro (${hoyC[0].split('-').reverse().join('/')}).`:'Contando combustible, desgaste, seguro y revisiones.'}`;
      h.textContent=S?'Precio medio de cada mes, por persona y trayecto':'';h.hidden=!S;fig.hidden=!S;chart.repaint();
      const gana=S&&S.filter(x=>x.t<x.c).length;lf.replaceChildren(...(S?[legend([['lg-fit','Tren'],['lg-coche','Coche, por persona'],['lg-gana-t','Tren más barato'],['lg-gana-c','Coche más barato']]),el('p','an-read',
        `El tren salió más barato en ${gana} de ${S.length} meses.`)]:[note('La CNMC no publica el precio de esta ruta mes a mes. '
          +(k.est?'El precio del tren es una estimación: el ingreso medio por km de la larga distancia convencional por los km de la ruta, más IVA.':'El precio es la media de 2025.'))]));
      tb.replaceChildren(tabla([{label:'Ruta',nodo:r=>boton(ruta(r.n),()=>elige(r),'an-link')},{label:'Viajeros en tren al año',cls:'an-c-barra',opt:true,nodo:r=>{const x=el('div','an-celda');x.append(barra([['c-navy',r.viajeros]],R[0].viajeros),el('strong',null,
        r.viajeros>=1e6?f1(r.viajeros/1e6)+' M':fmt(r.viajeros/1000)+' mil'));return x;}},{label:'Tren',n:true,get:r=>(r.est?'≈ ':'')+fmt(r.precio)+' €'},{label:'Coche, solo',n:true,get:r=>fmt(porPers(l,1,r))+' €'},{label:'Coche, '+(n>1?n:2)+' personas',n:true,opt:true,get:r=>fmt(porPers(l,
          n>1?n:2,r))+' €'},{label:'Autobús',n:true,opt:true,get:r=>'≈ '+fmt(r.bus)+' €'},
        {label:'Coche más barato con',n:true,get:r=>{const x=desde(r.precio,r);return x>5?'Nunca':x+' o más';}}],R.map(r=>({...r,_cls:r===k?'an-sel':''})),{caption:'Coste por persona en las rutas con más viajeros'}));
      barras();};
    const elige=r=>{k=R.find(x=>x.n===r.n);sc.sel.value=String(R.indexOf(k));rp.inp.value=Math.round(k.precio);ra.inp.value=Math.round(k.precio/5)*5;for(const x of [rp,ra])x.inp.dispatchEvent(new Event('input'));draw();};
    sc.sel.addEventListener('change',()=>elige(R[+sc.valor]));rl.inp.addEventListener('input',draw);for(const r of [rp,ra,rv])r.inp.addEventListener('input',barras);elige(k);
    info(c,'De dónde sale cada precio',[parrafos([
      'Tren: ingreso medio por viajero de 2025, más IVA (CNMC). La línea usa otra serie de la CNMC, el precio medio de cada mes, que no coincide del todo con la anual. No hay ninguna fuente pública y gratuita con el precio diario de los billetes.',
      `Combustible: precio medio nacional, que se actualiza solo cada día (Ministerio, ${hoyC[0].split('-').reverse().join('/')}). Los meses pasados, del boletín semanal de la Comisión Europea.`,
      'Coste completo: 0,26 € por km, lo que Hacienda admite sin tributar por usar tu coche en el trabajo.',
      'Autobús: tarifa media por km de las líneas del Estado (Ministerio de Transportes, 2024) por los km de carretera. Tu billete puede costar bastante más o menos.',
      'Avión: no se publica el precio medio por ruta. El número inicial es el del tren y no significa nada: pon el que encuentres.'])]);
    c.append(note('No incluye peajes, que en algunas rutas se pagan, ni aparcar, ni llegar a la estación o al aeropuerto. Rutas: las que publica la CNMC en su informe anual de 2025, con los viajeros que hacen el trayecto entero. '
      +'En Madrid–Valladolid y en las demás de larga distancia convencional no cuenta a quien va en Avant o en regional. ≈ marca las estimaciones. La antelación en la estación y el aeropuerto es la que supone la CNMC; los tiempos de avión y autobús son estimados.'));
  }

  AN.secciones.push([D=>Promise.all([AN.capa('analisis-mercado'),AN.capa('cnmc')]).then(([mercado,cnmc])=>palancas({D,mercado,cnmc})),'precio y demanda','c-palancas'],[D=>AN.capa('cnmc').then(cnmc=>meses({D,cnmc})),'mes punta','c-meses'],
    [D=>Promise.all([AN.trenes(),AN.capa('cnmc'),AN.capa('analisis-mercado'),AN.capa('carburante')]).then(([X,cnmc,mercado,carb])=>coche({...X,D,cnmc,mercado,carb})),'tren o coche','c-coche']);
})();
