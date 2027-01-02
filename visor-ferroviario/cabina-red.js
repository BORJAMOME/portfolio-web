/* Cuadros de Oferta (trenes por marca, red, catálogos) y de Demanda (viajeros del INE, competencia de la CNMC), y el método de cada página.
   Los datos salen de capas/cabina.json; las piezas, de cabina-piezas.js. cabina.js pinta estos capítulos en orden. */
(function(){
  'use strict';
  const C=window.CB,{$,el,svg,fmt,f1,pc,pc0,eur,signed,masmenos,MES,plural,lugar,estacion,hover,visor,cam,a,link,card,resultado,chip,chips,datos,trimestre,vacio}=C;
  const fam=['sv-av','sv-avant','sv-ic','sv-reg'];

  /* ════════ 3 · Viajeros ════════ */
  const mM=v=>f1(Math.round(v/100)/10)+' M';   // la fuente viene en miles
  function renderUso(J){
    const V=J.mercado?.viajeros;if(!V){$('#uso').hidden=true;$('.cb-toc a[href="#uso"]')?.remove();return;}
    const S=V.series,meses=S.av.meses.map(([m])=>m),val={av:S.av,media:S.media,resto:S.resto_ld};
    const D=Object.fromEntries(Object.entries(val).map(([k,s])=>[k,s.meses.map(([,v])=>v)]));D.total=meses.map((_,i)=>D.av[i]+D.media[i]+D.resto[i]);
    const NOM={total:'Larga y media distancia',av:'Alta velocidad',media:'Media distancia',resto:'Resto de larga distancia'},CL={total:'sv-tot',av:'sv-tot',media:'sv-tot',resto:'sv-tot'};
    const n=meses.length,sum=(k,p,q)=>D[k].slice(p,q).reduce((x,y)=>x+y,0),i19=meses.indexOf('2019-01'),st={k:'total',ver:'mes'};
    const c=card('c-viajeros','Viajeros por servicio',null,['Encuesta mensual de transporte de viajeros del INE. Los tres servicios suman el total; Cercanías no entra.',
      'Los 12 meses llegan hasta '+C.month(V.ultimo)+' y se comparan con los 12 anteriores y con el año 2019 completo.','Acumulado de 12 meses: cada punto suma ese mes y los 11 previos. Así no se nota la temporada.',
      'Las líneas verticales señalan fechas. Ni el INE ni la CNMC atribuyen los cambios a una causa.']);
    const fichas=el('div','cq-fichas'),g=el('div'),res=resultado();fichas.setAttribute('role','group');fichas.setAttribute('aria-label','Servicio');
    for(const k of ['total','av','media','resto']){const m=sum(k,-12),d=100*(m/sum(k,-24,-12)-1),r=100*(m/sum(k,i19,i19+12)-1),b=el('button',CL[k],el('span','t',NOM[k]),el('strong',null,mM(m)),
      el('span','d',el('b',d<0?'baja':'sube',signed(+d.toFixed(1))),' en un año'),el('span','d',el('b',r<0?'baja':'sube',signed(+r.toFixed(1))),' frente a 2019'));
      b.type='button';b.dataset.k2=k;b.addEventListener('click',()=>{st.k=k;pinta();});fichas.append(b);}
    c.append(fichas,C.mandos(C.segmented([['mes','Mes a mes'],['movil','Acumulado de 12 meses']],st.ver,v=>{st.ver=v;pinta();},'Qué comparar')),g,res);
    const ly=+V.ultimo.slice(0,4),lm=+V.ultimo.slice(5),en=(k,y,m)=>{const i=meses.indexOf(y+'-'+C.pad(m+1));return i<0?null:D[k][i];};
    function pinta(){
      const k=st.k;fichas.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k2===k)));g.replaceChildren();
      if(st.ver==='mes'){
        const otros=[2022,2023,2024].filter(y=>y<ly-1),banda=MES.map((_,m)=>{const v=otros.map(y=>en(k,y,m)).filter(x=>x!==null);return v.length?[Math.min(...v),Math.max(...v)]:null;});
        g.append(C.legend([['ln '+CL[k],String(ly)],['ln prev',String(ly-1)],['ln ref','2019'],['sw-banda','Entre '+otros[0]+' y '+otros.at(-1)]]));
        const top=Math.max(...[2019,...otros,ly-1,ly].flatMap(y=>MES.map((_,m)=>en(k,y,m)||0)));
        C.responsive(g,C.lineas({n:12,h:320,yMax:top,yFmt:v=>f1(v/1000)+' M',xTicks:MES.map((m,i)=>[i,m]),banda,series:[{cls:'ref',get:m=>en(k,2019,m)},{cls:'prev',get:m=>en(k,ly-1,m)},{cls:CL[k]+' gorda',get:m=>en(k,ly,m),punto:1}],
          tip:m=>[NOM[k]+' · '+MES[m],...[ly,ly-1,2019].map((y,i)=>{const v=en(k,y,m);return v===null?null:['ln '+[CL[k],'prev','ref'][i],String(y),f1(v/1000)+' M'];}),
            en(k,ly,m)===null?null:signed(+(100*(en(k,ly,m)/en(k,ly-1,m)-1)).toFixed(1))+' frente a '+(ly-1)]}),NOM[k]+' mes a mes en '+ly+', '+(ly-1)+' y 2019');
        // Cuánto cambia cada mes frente al mismo mes del año anterior.
        const L=meses.slice(-12).map((m,i)=>({m,v:100*(D[k][n-12+i]/D[k][n-24+i]-1)}));g.append(el('p','cq-lista-t','Cambio de cada mes frente al mismo mes del año anterior'));
        C.responsive(g,w=>{const h=170,T=20,B=58,mx=Math.max(4,...L.map(x=>x.v)),mn=Math.min(-4,...L.map(x=>x.v)),Y=v=>T+(h-T-B)*(mx-v)/(mx-mn),bw=w/12,s=C.lienzoSvg(w,h);
          L.forEach((x,i)=>{const y0=Y(0),y=Y(x.v),r=svg('rect',{x:i*bw+bw*.16,y:Math.min(y,y0),width:bw*.68,height:Math.max(1,Math.abs(y-y0)),class:x.v<0?'cq-neg':'cq-posi'}),cx=i*bw+bw/2;
            s.append(r,svg('text',{x:cx,y:x.v<0?y+14:y-5,'text-anchor':'middle',class:'cq-et'},signed(Math.round(x.v),'')),svg('text',{x:cx,y:h-20,'text-anchor':'middle'},MES[+x.m.slice(5)-1]));
            if(!i||x.m.endsWith('-01'))s.append(svg('text',{x:Math.max(cx,16),y:h-4,'text-anchor':'middle'},x.m.slice(0,4)));
            hover(r,()=>[C.month(x.m),signed(+x.v.toFixed(1))+' en un año',f1(D[k][n-12+i]/1000)+' M de viajeros']);});
          s.append(svg('line',{x1:0,x2:w,y1:Y(0),y2:Y(0),class:'axis'}));return s;},'Cambio interanual en % de los últimos 12 meses: '+L.map(x=>C.month(x.m)+' '+signed(Math.round(x.v))).join(', '));
        const ytd=y=>MES.slice(0,lm).reduce((s,_,m)=>s+en(k,y,m),0),peor=[...L].sort((x,y)=>x.v-y.v)[0],baja=L.filter(x=>x.v<0).length;
        res.textContent=`De enero a ${C.month(V.ultimo).split(' ')[0]} de ${ly} hubo ${mM(ytd(ly))} de viajeros, ${masmenos(+(100*(ytd(ly)/ytd(ly-1)-1)).toFixed(1))} que en ${ly-1}. Bajó en ${baja} de los últimos 12 meses; el peor, ${C.month(peor.m)} (${signed(Math.round(peor.v))}).`;
      }else{
        const M=meses.map((_,i)=>i<11?null:sum(k,i-11,i+1)),ini=11,N=n-ini,ev=[['2020-03','Pandemia'],['2021-05','Llega OUIGO'],['2022-11','Llega iryo'],[V.evento?.fecha.slice(0,7),'Accidente de Adamuz']];
        C.responsive(g,C.lineas({n:N,h:360,yMax:Math.max(...M.filter(x=>x)),yFmt:v=>f1(v/1000)+' M',xTicks:meses.slice(ini).map((m,i)=>[i,m]).filter(x=>x[1].endsWith('-01')).map(([i,m])=>[i,m.slice(0,4)]),
          marcas:ev.filter(e=>e[0]).map(([m,t])=>({i:meses.indexOf(m)-ini,t})).filter(m=>m.i>=0),series:[{cls:CL[k]+' gorda',get:i=>M[i+ini],punto:1,fin:mM(M.at(-1))}],
          tip:i=>['12 meses hasta '+C.month(meses[i+ini]),['ln '+CL[k],NOM[k],mM(M[i+ini])],i>11?signed(+(100*(M[i+ini]/M[i+ini-12]-1)).toFixed(1))+' en un año':null]}),NOM[k]+': viajeros acumulados en 12 meses');
        const mx=M.reduce((b,v,i)=>v>M[b]||vacio(M[b])?i:b,11);
        res.textContent=mx===n-1?`${NOM[k]} está en su máximo: ${mM(M[mx])} de viajeros en 12 meses.`:`El máximo fue ${mM(M[mx])} de viajeros en los 12 meses hasta ${C.month(meses[mx])}. Ahora son ${mM(M.at(-1))}, ${masmenos(+(100*(M.at(-1)/M[mx]-1)).toFixed(1))}.`;
      }
    }
    pinta();
    const cor=V.corredores_1t,pie=el('p','cb-note');
    if(cor&&V.evento){pie.append('El 18 de enero de 2026 se interrumpió la línea Madrid–Andalucía tras el ',a(V.evento.nombre,V.evento.url),'. En el primer trimestre, los viajeros cambiaron así en un año (CNMC): '+cor.map(x=>x.corredor+' '+signed(x.var)).join(', ')+'.');c.append(pie);}
    c.append(datos([{label:'Mes',get:r=>C.month(r.m),nw:1},...['total','av','media','resto'].map(k=>({label:NOM[k],get:r=>r[k],n:1,opt:k==='resto'}))],()=>meses.map((m,i)=>({m,total:D.total[i],av:D.av[i],media:D.media[i],resto:D.resto[i]})).reverse(),'Miles de viajeros al mes'),
      link('#meses','Ver los meses de más viajeros'));
  }

  /* ════════ 4 · Competencia ════════ */
  const OP=[['Renfe','op-renfe'],['OUIGO','op-ouigo'],['iryo','op-iryo']],corr=x=>x.replace('Madrid-','Madrid–').replace('/','/\u200b');
  const FTE='Datos de la CNMC (CNMC Data), que se actualizan cada trimestre.';
  function renderCompetencia(J){
    const N=J.cnmc,ids=['c-cuota','c-cuota-t','c-ocupacion','c-precio'];if(!N){for(const id of ids)document.getElementById(id).remove();return;}
    const per=[['a2025','Año 2025'],['ult4','Últimos 12 meses']],q4='del '+trimestre(N.ultimos_4[0])+' al '+trimestre(N.ultimos_4[1]);
    {
      const c=card('c-cuota','Reparto de viajeros por corredor',null,[FTE,'Viajeros de los trenes de alta velocidad del corredor, también los de trayectos intermedios: Madrid–Zaragoza cuenta en Madrid–Barcelona.','Los últimos 12 meses van '+q4+'.']);
      const st={p:'ult4',m:'c'},g=el('div'),res=resultado();c.append(C.mandos(C.segmented([per[1],per[0]],st.p,v=>{st.p=v;pinta();},'Periodo'),C.segmented([['c','Cuota'],['v','Viajeros']],st.m,v=>{st.m=v;pinta();},'Medida')),g,res);
      const pinta=()=>{g.replaceChildren();const L=[...N.corredores].map(x=>({n:corr(x.corredor),...x[st.p]})).sort((x,y)=>y.viajeros-x.viajeros),o=x=>x.operadores;
        C.apiladas(g,L.map(x=>({label:x.n,sub:f1(Math.round(x.viajeros*10)/10)+' M de viajeros',x,partes:OP.filter(([k])=>o(x)[k]).map(([k,cls])=>st.m==='c'?[cls,o(x)[k].cuota,pc0(o(x)[k].cuota),k]:[cls,o(x)[k].viajeros,f1(Math.round(o(x)[k].viajeros*10)/10)+' M',k])})),
          {max:st.m==='c'?100:undefined,leyenda:OP.map(([k,cl])=>[cl,k]),lee:(r,k)=>[r.label,...OP.filter(([z])=>o(r.x)[z]).map(([z,cl])=>[cl,z+(z===k?' ◂':''),pc(o(r.x)[z].cuota)+' · '+f1(o(r.x)[z].viajeros)+' M'])]});
        const s=[...L].sort((x,y)=>o(x).Renfe.cuota-o(y).Renfe.cuota);
        res.textContent=`Renfe es la primera en los cinco. Su cuota va del ${pc0(o(s[0]).Renfe.cuota)} en ${s[0].n} al ${pc0(o(s.at(-1)).Renfe.cuota)} en ${s.at(-1).n}.`;
        if(L.some(x=>OP.some(([k])=>k!=='Renfe'&&o(x)[k]?.cuota>o(x).Renfe.cuota)))res.textContent=`La cuota de Renfe va del ${pc0(o(s[0]).Renfe.cuota)} en ${s[0].n} al ${pc0(o(s.at(-1)).Renfe.cuota)} en ${s.at(-1).n}.`;};
      pinta();
      c.append(datos([{label:'Corredor',key:'c',nw:1},{label:'Periodo',key:'p',muted:1,opt:1},...OP.map(([k])=>({label:k+' (M)',get:r=>f1(r.o[k]?.viajeros),n:1})),...OP.map(([k])=>({label:k+' (%)',get:r=>f1(r.o[k]?.cuota),n:1}))],
        N.corredores.flatMap(x=>per.map(([k,t])=>({c:corr(x.corredor),p:t,o:x[k].operadores}))),'Viajeros (millones) y cuota por operador'));
    }
    {
      const S=N.serie,tot=s=>s[1]+s[2]+s[3],cu=s=>100*s[1]/tot(s),u=S.at(-1),ini=S.findIndex(s=>s[0]==='2019T1');
      const c=card('c-cuota-t','Viajeros por trimestre y operador',null,[FTE,'Suma de los cinco corredores. OUIGO empezó en mayo de 2021 e iryo, en noviembre de 2022.','La línea de abajo es la parte de Renfe sobre el total.']);
      const E=S.slice(ini);c.append(C.legend(OP.map(([k,cl])=>[cl,k])));
      C.responsive(c,w=>{const h=340,l=44,R=44,T=10,H=210,mx=Math.ceil(Math.max(...E.map(tot))/2)*2,bw=(w-l-R)/E.length,Y=v=>T+H*(1-v/mx),Y2=v=>252+50*(1-(v-40)/60),s=C.lienzoSvg(w,h);
        for(let v=0;v<=mx;v+=2)s.append(svg('line',{x1:l,x2:w-R,y1:Y(v),y2:Y(v),class:v?'grid':'axis'}),svg('text',{x:l-8,y:Y(v)+4,'text-anchor':'end'},v+' M'));
        let d='';E.forEach((x,i)=>{let b=0;const g=svg('g');OP.forEach(([k,cl],j)=>{const v=x[j+1];if(!v)return;g.append(svg('rect',{x:l+i*bw+bw*.12,y:Y(b+v),width:bw*.76,height:Math.max(.5,Y(b)-Y(b+v)-1),class:cl}));b+=v;});
          const hit=svg('rect',{x:l+i*bw,y:T,width:bw,height:h-T-24,class:'hit'});hover(hit,()=>[trimestre(x[0]),...OP.map(([k,cl],j)=>x[j+1]?[cl,k,f1(x[j+1])+' M']:null),'Renfe: '+pc0(cu(x))]);
          s.append(g,hit);d+=(i?'L':'M')+(l+i*bw+bw/2).toFixed(1)+' '+Y2(cu(x)).toFixed(1);
          if(x[0].endsWith('T1')&&(w>420||(+x[0].slice(0,4)-2019)%2===0))s.append(svg('text',{x:l+i*bw,y:h-6},x[0].slice(0,4)));});
        s.append(svg('text',{x:l,y:244},'Cuota de Renfe'),svg('path',{d,class:'cq-ln op-renfe'}),svg('circle',{cx:l+(E.length-.5)*bw,cy:Y2(cu(u)),r:4,class:'cq-pt op-renfe'}),svg('text',{x:l+E.length*bw+3,y:Y2(cu(u))+4,class:'cq-et'},pc0(cu(u))));
        return s;},'Viajeros trimestrales por operador desde 2019 y cuota de Renfe, '+pc0(cu(u))+' en el '+trimestre(u[0]));
      const p=S.at(-5),q=S.find(s=>s[0]==='2019'+u[0].slice(4)),res=resultado();
      res.textContent=`En el ${trimestre(u[0])} hubo ${f1(tot(u))} millones de viajeros, ${masmenos(Math.round(100*(tot(u)/tot(p)-1)))} que un año antes y ${masmenos(Math.round(100*(tot(u)/tot(q)-1)))} que en 2019. Renfe llevó al ${pc0(cu(u))}.`;
      c.append(res,datos([{label:'Trimestre',get:s=>trimestre(s[0]),nw:1},...OP.map(([k],j)=>({label:k+' (M)',get:s=>f1(s[j+1]),n:1})),{label:'Cuota de Renfe',get:s=>pc(+cu(s).toFixed(1)),n:1}],[...S].reverse(),'Millones de viajeros por trimestre'));
    }
    {
      const c=card('c-ocupacion','¿Quién llena más sus trenes?',null,[FTE,'Ocupación: viajeros-kilómetro entre plazas-kilómetro. Dividir viajeros entre plazas daría cifras falsas, porque un asiento se vende por trayectos.',
        'La media de los cinco corredores es de 2025. Los últimos 12 meses van '+q4+'.']);
      const st={p:'ult4'},g=el('div'),res=resultado(),O=N.ocupacion_5;c.append(C.mandos(C.segmented([per[1],per[0]],st.p,v=>{st.p=v;pinta();},'Periodo')),g,res);
      const pinta=()=>{g.replaceChildren();const L=N.corredores.map(x=>({label:corr(x.corredor),x:x[st.p],...Object.fromEntries(OP.map(([k])=>[k,x[st.p].operadores[k]?.ocupacion]))})).sort((x,y)=>y.x.viajeros-x.x.viajeros);
        C.matriz(g,{esquina:'Corredor',caption:'Ocupación por corredor y operador',max:100,f:pc0,cols:OP.map(([k,cl])=>[k,k,cl]),
          rows:[...L.map(r=>({...r,nota:(k,nom,cl)=>[r.label,[cl,nom,pc(r[k])+' de las plazas'],'Lleva al '+pc(r.x.operadores[k].cuota)+' de los viajeros']})),...(st.p==='a2025'?[{label:'Los cinco',...O,_cls:'tot'}]:[])]});
        const gana=OP.map(([k])=>[k,L.filter(r=>r[k]===Math.max(...OP.map(([z])=>r[z]||0))).length]).sort((x,y)=>y[1]-x[1])[0],mb=L.find(r=>r.label==='Madrid–Barcelona');
        res.textContent=`${gana[0]} es quien más llena en ${gana[1]===5?'los cinco corredores':fmt(gana[1])+' de los cinco corredores'}. En Madrid–Barcelona ocupa el ${pc0(mb[gana[0]])} de sus plazas.`;};
      pinta();
    }
    {
      const P=[['Renfe-AVE','AVE','op-ave'],['Renfe-AVLO','Avlo','op-avlo'],['Iryo','iryo','op-iryo'],['OUIGO','OUIGO','op-ouigo']],L=N.precio_2025.map(r=>({label:corr(r.trayecto),...r})).sort((x,y)=>y.Total-x.Total);
      const c=card('c-precio','¿Cuánto cuesta el billete medio?',null,[FTE,'Precio medio por viaje de cada mes de 2025, promediado en el año. La ficha de la CNMC no aclara si incluye IVA.',
        'Se queda en 2025 a propósito: la CNMC cambió el cálculo en 2026 y los precios no se pueden comparar.','Avlo no aparece en Madrid–Barcelona: la CNMC no da su precio en todos los meses del año.']);
      const g=el('div'),res=resultado(),mx=Math.max(...L.flatMap(r=>P.map(p=>r[p[0]]||0))),bar=r=>Math.min(...P.map(p=>r[p[0]]).filter(v=>!vacio(v)));
      C.matriz(g,{esquina:'Trayecto, 2025',caption:'Precio medio por viaje en 2025',max:mx,f:v=>fmt(v)+'\u00a0€',mejor:'min',cols:P,rows:L.map(r=>({...r,nota:(k,nom,cl)=>[r.label,[cl,nom,eur(r[k])],
        r[k]===bar(r)?'El más barato del trayecto':'Cuesta '+f1(Math.round(10*r[k]/bar(r))/10)+' veces el más barato']}))});
      const x=L.map(r=>r['Renfe-AVE']/bar(r)),lo=f1(Math.round(10*Math.min(...x))/10),hi=f1(Math.round(10*Math.max(...x))/10),siempre=L.every(r=>r.OUIGO===bar(r));
      res.textContent=`El AVE cuesta ${lo===hi?lo:'entre '+lo+' y '+hi} veces el billete más barato${siempre?', que siempre es el de OUIGO':''}.`;
      c.append(g,res);
      c.append(datos([{label:'Trayecto',key:'label',nw:1},...P.map(([k,n])=>({label:n,get:r=>eur(r[k]),n:1})),{label:'Media',get:r=>eur(r.Total),n:1}],L,'Precio medio por viaje, 2025'));
    }
  }
  function renderTrenesAV(J){
    const L=J.oferta.competencia,K=[['ave','op-ave','AVE'],['avlo','op-avlo','Avlo'],['ouigo','op-ouigo','OUIGO'],['iryo','op-iryo','iryo']],tot=x=>K.reduce((s,[k])=>s+x[k],0),st={m:'n',n:8};
    const c=card('c-competencia','Trenes de alta velocidad por estación y marca',null,['Trenes con parada un día laborable, en las estaciones donde para OUIGO o iryo. Avant no se cuenta.',
      'Es oferta programada, no viajeros. Los horarios de iryo salen de un archivo comunitario, no oficial, hecho con los de iryo.eu.','AVE incluye AVE Euromed.']);
    const g=el('div'),res=resultado();c.append(C.mandos(C.segmented([['n','Trenes'],['p','Reparto']],st.m,v=>{st.m=v;pinta();},'Medida')),g,res);
    const riv=x=>100*(x.ouigo+x.iryo)/tot(x),orden=()=>[...L].sort((x,y)=>st.m==='n'?tot(y)-tot(x):riv(y)-riv(x));
    function pinta(){g.replaceChildren();
      C.apiladas(g,orden().slice(0,st.n).map(x=>({label:estacion(x.n),href:cam(x.c,13.5),x,val:st.m==='n'?fmt(tot(x)):pc0(riv(x)),partes:K.map(([k,cl,n])=>[cl,st.m==='n'?x[k]:100*x[k]/tot(x),st.m==='n'?fmt(x[k]):pc0(100*x[k]/tot(x)),n])})),
        {max:st.m==='p'?100:undefined,leyenda:K.map(([,cl,n])=>[cl,n]),lee:r=>[r.label,...K.map(([k,cl,n])=>r.x[k]?[cl,n,fmt(r.x[k])+' · '+pc0(100*r.x[k]/tot(r.x))]:null),'Total: '+fmt(tot(r.x))]});
      g.append(el('p','cq-lista-t',st.m==='n'?'A la derecha, el total de trenes.':'A la derecha, la parte de OUIGO e iryo. Ordenadas por ella.'));
      if(L.length>8){const b=el('button','btn-ghost',st.n>8?'Ver solo 8':'Ver las '+fmt(L.length));b.type='button';b.addEventListener('click',()=>{st.n=st.n>8?8:L.length;pinta();});g.append(b);}}
    pinta();const m=[...L].filter(x=>tot(x)>=20).sort((x,y)=>riv(y)-riv(x))[0],los4=L.filter(x=>K.every(([k])=>x[k])).length;
    res.textContent=`Las cuatro marcas coinciden en ${fmt(los4)} estaciones. Entre las que tienen 20 trenes o más, ${estacion(m.n)} es donde más pesan OUIGO e iryo: ${pc0(riv(m))}.`;
    c.append(datos([{label:'Estación',get:x=>x.n},...K.map(([k,,n])=>({label:n,key:k,n:1})),{label:'Total',get:tot,n:1}],L,'Trenes con parada por marca'));
  }

  /* ════════ 5 · Red: cuánta vía hay de cada clase y cuántos trenes pasan por ella ════════ */
  const RED_I=['Red de Adif, Adif Alta Velocidad y el enlace con Francia. Sin metro ni ferrocarriles autonómicos.','Tráfico: kilómetros que recorren en un día laborable todos los trenes de larga y media distancia por esa clase de vía.',
    'Con trenes: parte de esos kilómetros por la que pasa alguno. Trenes por km: los que pasan de media al día.','El recorrido de cada tren se deduce de sus paradas sobre el trazado del IGN: es una estimación.'];
  function redUso(host,R,filas){
    const tk=filas.reduce((s,f)=>s+f.tkm,0),km=filas.reduce((s,f)=>s+f.km,0),L=filas.filter(f=>100*f.km/km>=.05);
    C.apiladas(host,[['Vía',f=>100*f.km/km,fmt(km)+' km'],['Tráfico',f=>100*f.tkm/tk,'de un laborable']].map(([label,v,sub])=>({label,sub,partes:L.map(f=>[f.cls,v(f),pc0(v(f)),f.n])})),
      {max:100,alto:36,leyenda:L.map(f=>[f.cls,f.n]),lee:(r,n)=>{const f=L.find(x=>x.n===n);return [n,fmt(f.km)+' km · '+pc(+(100*f.km/km).toFixed(1))+' de la vía',pc(+(100*f.tkm/tk).toFixed(1))+' del tráfico'];}});
    host.append(C.table([{label:'Clase',key:'n',nw:1},{label:'Km',key:'km',n:1},{label:'Con trenes',get:f=>pc0(100*f.con/f.km),n:1},{label:'Trenes por km',get:f=>f1(+(f.tkm/f.km).toFixed(1)),n:1}],L));
  }
  const de=(R,k,M)=>M.map(([id,n,cls])=>({...(R[k].find(x=>x.id===id)||{km:0,con:0,tkm:0}),n,cls}));
  function renderRed(J){
    const R=J.red.ld,p=(k,id,z='km')=>{const l=R[k],t=l.reduce((s,x)=>s+x[z],0);return 100*(l.find(x=>x.id===id)?.[z]||0)/t;};
    {
      const c=card('c-ancho','Ancho de vía',null,['Ancho: separación entre los dos carriles. El ibérico es el histórico de España y el estándar, el de Europa y la alta velocidad.',...RED_I,'Ancho según el IGN, completado con Adif.']),g=el('div'),res=resultado();c.append(g,res);
      redUso(g,R,de(R,'ancho',[['1668','Ibérico (1.668 mm)','g-iberico'],['1435','Estándar (1.435 mm)','g-std'],['1000','Métrico (1.000 mm)','g-met'],['mixed','Mixto','g-mix'],['unknown','Sin dato','g-nada']]));
      res.textContent=`El ancho estándar es el ${pc0(p('ancho','1435'))} de la vía y lleva el ${pc0(p('ancho','1435','tkm'))} del tráfico. El ibérico, al revés: ${pc0(p('ancho','1668'))} de la vía y ${pc0(p('ancho','1668','tkm'))} del tráfico.`;
      if(p('ancho','1435','tkm')<=p('ancho','1435'))res.textContent=`El ancho estándar es el ${pc0(p('ancho','1435'))} de la vía y lleva el ${pc0(p('ancho','1435','tkm'))} del tráfico.`;
      c.append(link(visor({v:2,vi:{on:1},col:'ancho'}),'Ver los anchos en el mapa'));
    }
    {
      const c=card('c-electrica','Electrificación y tipo de línea',null,['Electrificada: con catenaria. Electrificación del IGN, completada con Adif y revisada con el registro europeo RINF y OpenStreetMap.',...RED_I]),g=el('div'),res=resultado();c.append(g,res);
      const T=id=>R.tipo_electrica.find(x=>x.id===id)||{km:0,con:0,tkm:0},x=l=>l.reduce((s,y)=>({km:s.km+y.km,con:s.con+y.con,tkm:s.tkm+y.tkm}),{km:0,con:0,tkm:0});
      redUso(g,R,[{n:'Alta velocidad',cls:'t-av',...x([T('hs|yes'),T('hs|no'),T('hs|unknown')])},{n:'Convencional con catenaria',cls:'t-cv',...x([T('conv|yes')])},{n:'Convencional sin catenaria',cls:'t-no',...x([T('conv|no')])},{n:'Sin dato',cls:'g-nada',...x([T('conv|unknown')])}]);
      res.textContent=`El ${pc0(p('electrica','no'))} de la vía no tiene catenaria, pero por ella pasa solo el ${pc0(p('electrica','no','tkm'))} del tráfico.`;
      c.append(link(visor({v:2,vi:{on:1},col:'prestaciones'}),'Ver los tipos de línea en el mapa'));
    }
    renderCorredores(J);renderDetalle(J,R,p);
  }
  // Nombres de Hermes, que mezcla idiomas y siglas, escritos como se leen en español.
  const tramo=t=>t.replace(/\s*\(high speed\)/i,'').replace(/\s+HS\b/,'').replace('Pulpi –','Pulpí –').replace(/– Almeria$/,'– Almería').replace('Border ES/FR Irun/Hendaye','frontera francesa (Irun)').replace(/^Bif\. /,'Bifurcación ')
    .replace('– Bif.','– bifurcación').replace('Castellon','Castellón').replace(/Mondragon/,'Mondragón').replace('LLers','Llers').replace(' TP Ferro','').replace('Vitoria Gasteiz','Vitoria-Gasteiz');
  const EST={construction:'En obras',project:'En proyecto'},CORTO={levante:'Madrid–Levante',litoral:'Litoral mediterráneo'};
  function renderCorredores(J){
    const K=J.corredores,VF=K.verificado,L=K.por_corredor.map(x=>({...x,n:CORTO[x.id]||x.nombre,t:x.service+x.construction+x.project})).sort((x,y)=>y.t-x.t),st={id:L.find(x=>x.construction)?.id||L[0].id};
    const c=card('c-corredores','Corredores de alta velocidad: qué funciona y qué falta',null,['Red Hermes del Ministerio de Transportes, de '+C.month(K.fecha.slice(0,7))+'. Estado revisado el '+C.date(VF.fecha)+' con anuncios oficiales.',
      'Kilómetros de los ejes de cada corredor. No coinciden con los de vía de alta velocidad del resto de la página: Hermes incluye tramos de línea convencional por los que pasan estos trenes.','Las obras que no figuran en Hermes van aparte, con su anuncio en el BOE.']);
    const T=K.total,S=T.service+T.construction+T.project,dos=el('div','cq-dos ancho'),izq=el('div'),der=el('div','cq-lado'),res=resultado();
    c.append(chips(chip(fmt(T.service)+' km','en servicio','k1'),chip(fmt(T.construction)+' km','en obras','k2'),chip(fmt(T.project)+' km','en proyecto')),dos,res);dos.append(izq,der);
    function pinta(){
      izq.replaceChildren();C.apiladas(izq,L.map(x=>({label:x.n,sub:fmt(x.t)+' km',sel:x.id===st.id,onClick:()=>{st.id=x.id;pinta();izq.querySelector('.sel button')?.focus();},x,val:pc0(100*x.service/x.t),
        partes:[['e-serv',x.service,fmt(x.service)+' km','En servicio'],['e-obra',x.construction,fmt(x.construction)+' km','En obras'],['e-proy',x.project,fmt(x.project)+' km','En proyecto']]})),{leyenda:[['e-serv','En servicio'],['e-obra','En obras'],['e-proy','En proyecto']]});
      izq.append(el('p','cq-lista-t','A la derecha, la parte en servicio. Pulsa un corredor para ver lo que le falta.'));
      const x=L.find(y=>y.id===st.id),P=K.pendientes.filter(y=>y.corredor===st.id),ul=el('ul','cq-lista tramos');
      for(const y of P)ul.append(el('li',null,el('span','n',tramo(y.nombre)),el('span','v',f1(y.km)+' km'),el('span','d',EST[y.estado])));
      der.replaceChildren(el('p','cq-lado-t',x.n+': '+(P.length?'lo que falta':'completo')),P.length?ul:el('p','cq-lista-t','Hermes no tiene tramos en obras ni en proyecto en este corredor.'));
    }
    pinta();const ob=[...L].sort((x,y)=>(y.construction+y.project)-(x.construction+x.project))[0];
    res.textContent=`Funciona el ${pc0(100*T.service/S)} de los ${fmt(S)} km. Al que más le falta es ${ob.n}: ${fmt(ob.construction+ob.project)} km.`;
    if(K.otras_obras?.length){const p=el('p','cb-note','También en obras, fuera de esa cuenta del Ministerio: ');K.otras_obras.forEach((o,i)=>p.append(i?'; ':'',a(o.nombre,o.url),' ('+f1(o.km)+' km)'));p.append('.');c.append(p);}
    c.append(link(visor({v:2,vi:{on:1,g:{corredor:L.map(x=>x.id)}},col:'corredor'}),'Ver los corredores en el mapa'));
  }
  function renderDetalle(J,R,p){
    const c=card('c-red-mas','Más detalle de la red',null,[...RED_I,'La red transeuropea (TEN-T) es la que la Unión Europea considera prioritaria. Incluye línea convencional y de mercancías.',
      'Sin trenes de alta velocidad: ningún AVE, Avlo, OUIGO, iryo ni Avant de los horarios pasa a menos de 150 m.']);
    const conRes=(h,t)=>{const r=resultado();r.textContent=t;h.append(r);};
    const tabs=C.pestanas('Detalle de la red',[
      ['vias','Número de vías',h=>{redUso(h,R,de(R,'vias',[['1','Vía única','v-1'],['2','Vía doble','v-2'],['4','Cuatro vías','v-4'],['unknown','Sin dato','g-nada']]));
        conRes(h,`El ${pc0(p('vias','1'))} de la red es de vía única: los trenes de ida y los de vuelta comparten vía. Por ella pasa el ${pc0(p('vias','1','tkm'))} del tráfico.`);}],
      ['tit','Titularidad',h=>{redUso(h,R,de(R,'titular',[['adif','Adif','v-1'],['adifav','Adif Alta Velocidad','v-2'],['lfp','LFP Perthus (enlace con Francia)','v-4']]));
        conRes(h,`Adif Alta Velocidad gestiona el ${pc0(p('titular','adifav'))} de la vía y el ${pc0(p('titular','adifav','tkm'))} del tráfico. No toda es de alta velocidad: ${fmt(J.glosario.km_av.adifav_conv)} km son de línea convencional.`);}],
      ['tent','Red transeuropea',h=>{const T=J.tenT,k=[['e-serv','En servicio'],['e-obra','En construcción'],['e-proy','Planificado']],t=x=>k.reduce((s,[,z])=>s+x[z],0),L=[...T.por_corredor,{nombre:'Total sin repetir',...T.total}];
        C.apiladas(h,L.map(x=>({label:x.nombre,sub:fmt(t(x))+' km',val:pc0(100*x['En servicio']/t(x)),partes:k.map(([cl,z])=>[cl,x[z],fmt(x[z])+' km',z])})),{alto:36,leyenda:k});
        h.append(el('p','cq-lista-t','A la derecha, la parte en servicio. Hay tramos que están en los dos corredores.'));
        conRes(h,`Falta por construir el ${pc0(100*(1-T.total['En servicio']/t(T.total)))} de los ${fmt(t(T.total))} km de la red transeuropea en España, según los datos de ${C.month(T.fecha.slice(0,7))}.`);}],
      ['sin','Sin trenes de alta velocidad',h=>{const M=new Map();for(const x of J.corredores.servicio_sin_trenes){const n=tramo(x.nombre),y=M.get(n)||{n,c:x.corredor,km:0};y.km+=x.km;M.set(n,y);}
        const L=[...M.values()].sort((x,y)=>y.km-x.km),K=Object.fromEntries(J.corredores.por_corredor.map(x=>[x.id,CORTO[x.id]||x.nombre])),t=L.reduce((s,x)=>s+x.km,0);
        h.append(C.table([{label:'Tramo',key:'n'},{label:'Corredor',get:x=>K[x.c],muted:1},{label:'Km',get:x=>f1(+x.km.toFixed(1)),n:1}],L));
        conRes(h,`Son ${f1(+t.toFixed(1))} km que constan en servicio. ${L[0].n} suma ${f1(+L[0].km.toFixed(1))}. No quiere decir vía sin uso: puede haber mercancías o trenes a Francia fuera de estos horarios.`);}]]);
    c.append(tabs);tabs.arranca();
  }
  function renderSeguridad(J){
    const S=J.mercado?.seguridad;if(!S){$('#c-seguridad').hidden=true;return;}
    const A=S.anual,u=A.at(-1),f2=v=>new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v),mx=Math.max(...A.map(x=>x.tasa));
    const c=card('c-seguridad','Accidentes por millón de kilómetros de tren',null,['Accidentes significativos: con muertos o heridos graves, daños importantes o cortes largos de la vía. INE.',
      'Es el único dato de la página con todos los trenes de España, también Cercanías y mercancías: el INE no lo separa por servicio.','Hay pocos casos al año, así que un año suelto no marca tendencia.']);
    C.responsive(c,w=>{const h=210,T=22,B=26,bw=w/A.length,Y=v=>T+(h-T-B)*(1-v/mx),s=C.lienzoSvg(w,h),r=S.ref_2014_2019;
      A.forEach((x,i)=>{const b=svg('rect',{x:i*bw+bw*.14,y:Y(x.tasa),width:bw*.72,height:h-B-Y(x.tasa),class:'col'+(x===u?' hi':'')});s.append(b,svg('text',{x:i*bw+bw/2,y:h-8,'text-anchor':'middle'},w<620?'’'+String(x.anio).slice(2):x.anio));
        if(x===u||w>=620)s.append(svg('text',{x:Math.min(i*bw+bw/2,w-16),y:Y(x.tasa)-6,'text-anchor':'middle',class:x===u?'cq-et':''},f2(x.tasa)));
        hover(b,()=>[String(x.anio),plural(x.accidentes,'accidente','accidentes'),f1(x.trenkm_mill)+' millones de km de tren','Tasa: '+f2(x.tasa)]);});
      s.append(svg('line',{x1:0,x2:w,y1:h-B,y2:h-B,class:'axis'}));return s;},'Accidentes por millón de kilómetros de tren, de '+f2(A[0].tasa)+' en '+A[0].anio+' a '+f2(u.tasa)+' en '+u.anio);
    const res=resultado();res.textContent=`En ${u.anio} hubo ${fmt(u.accidentes)} accidentes, ${f2(u.tasa)} por millón de kilómetros. De 2014 a 2019 la media fue ${f2(S.ref_2014_2019)}. ${fmt(u.tipos.arrollamientos)} fueron arrollamientos y ${fmt(u.tipos.pasos_a_nivel)}, en pasos a nivel.`;
    c.append(res);if(u.anio<2026)c.append(el('p','cb-note','El accidente de Adamuz, de enero de 2026, entrará en el dato de 2026.'));
    c.append(datos([{label:'Año',get:x=>String(x.anio)},{label:'Accidentes',key:'accidentes',n:1},{label:'Millones de km de tren',get:x=>f1(x.trenkm_mill),n:1},{label:'Por millón de km',get:x=>f2(x.tasa),n:1}],A,'Accidentes ferroviarios significativos'));
  }

  /* ════════ 6 · Método ════════ */
  const cuerpo=id=>document.querySelector('#'+id+' .cb-more-body'),dl=l=>el('dl','src',...l.flatMap(([k,v])=>[el('dt',null,k),el('dd',null,v)])),lista=l=>el('ul','plain',...l.map(t=>el('li',null,t)));
  function metodoDemanda(J){
    const F=J.mercado?.fuentes;
    cuerpo('c-glosario').replaceChildren(dl([
      ['Demanda','Lo que hace el viajero: cuántos viajan, cuándo, con quién, cuánto pagan y qué otro medio eligen. Cuántos trenes hay y por dónde pasan está en Análisis de la oferta.'],
      ['Larga y media distancia','Alta velocidad (AVE, Avlo, OUIGO e iryo), Avant, Intercity y Regional. Cercanías queda fuera, salvo en los viajeros por hora, que solo se publican para ese servicio.'],
      ['Cuota','Parte de los viajeros de los cinco corredores con competencia que lleva cada operador. Se mide en viajeros, no en trenes.'],
      ['Ocupación','Viajeros-kilómetro entre plazas-kilómetro. Dividir viajeros entre plazas daría cifras falsas, porque un asiento se vende por trayectos.'],
      ['Coste generalizado','Lo que paga el viajero más lo que vale su tiempo. La CNMC valora la hora en 15 € de media.']]));
    cuerpo('c-no').replaceChildren(lista(['Viajeros por estación, línea o tren: el INE da totales nacionales y la CNMC, cinco corredores.','Ingresos de cada operador: la CNMC no los publica.','Viajeros de trenes autonómicos (FGC, Euskotren, FGV).',
      'Por qué cambian los viajeros: ni el INE ni la CNMC atribuyen los cambios a una causa.']));
    cuerpo('c-fuentes').replaceChildren(dl([...(F?[['Viajeros',F.ine.label+', hasta '+C.month(F.ine.hasta)]]:[]),...(J.cnmc?[['Competencia',el('span',null,J.cnmc.fuentes.join('; ')+'. '+J.cnmc.licencia)]]:[]),
      ['Modelo de demanda',a('CNMC, INF/DTSP/269/25','https://www.cnmc.es/expedientes/infdtsp26925')],['Horarios','Los de Análisis de la oferta, del '+C.longDate(J.oferta.referencia.laborable)+'.']]));
  }
  function renderMetodo(J){
    if(document.body.dataset.pagina==='demanda')return metodoDemanda(J);
    const O=J.oferta,G=J.glosario;
    cuerpo('c-glosario').replaceChildren(dl([
      ['Oferta','Lo que se pone a disposición del viajero: trenes, paradas, horarios, velocidad y vía. Cuánta gente lo usa está en Análisis de la demanda.'],
      ['Larga y media distancia','Alta velocidad (AVE, Avlo, OUIGO e iryo), Avant, Intercity y Regional. Cercanías solo entra en la comparación de comunidades y en el dato de accidentes, que el INE no separa.'],
      ['Tren','Una circulación programada de un día. Cuenta una vez en cada estación donde para. Si Renfe parte un tren en dos números o lo repite, cuenta como uno.'],
      ['Día de referencia','El miércoles de la primera semana completa que cubren todos los horarios: '+C.longDate(O.referencia.laborable)+'. Se renueva cada lunes.'],
      ['Estación','Donde para algún tren de larga o media distancia ese día: '+fmt(O.estaciones_con_tren)+'. El municipio sale del límite municipal del INE.'],
      ['Tres cifras de alta velocidad',fmt(G.km_av.prestaciones)+' km son la vía de alta velocidad; '+fmt(G.km_av.adifav)+', los que gestiona Adif Alta Velocidad, con línea convencional incluida; '+fmt(G.km_av.corredores)+', los corredores en servicio del Ministerio.']]));
    cuerpo('c-no').replaceChildren(lista(['Cuánta gente viaja: está en Análisis de la demanda.','Puntualidad: los horarios son lo programado, no lo que pasó.',
      'Trenes autonómicos (FGC, Euskotren, FGV) y mercancías.','Lo que se tarda en llegar a la estación: las distancias son en línea recta.']));
    const F=J.mercado?.fuentes,U=J.urbano,lic=u=>{const d=el('span',null,u.licencia?a(u.licencia,u.licencia_url):u.nota);if(u.licencia&&u.nota)d.append('. '+u.nota);return d;};
    cuerpo('c-fuentes').replaceChildren(dl([...Object.values(O.fuentes).map(s=>[s.label,'Horarios del '+C.date(s.from)+' al '+C.date(s.to)+(s.official===false?'. No oficial.':'.')]),
      ['Licencia de los horarios','Origen de los datos: Renfe Operadora (CC BY 4.0). iryo: Clément Desouche (CC BY 4.0).'],['Red',J.fuentes.red],['Población',J.fuentes.poblacion],['Corredores y red transeuropea','Hermes, Ministerio de Transportes, '+C.date(J.corredores.fecha)],
      ...(F?[['Accidentes',F.ine_seguridad.label+', hasta '+F.ine_seguridad.hasta]]:[])]),
      el('p','cq-lista-t','Redes urbanas y autonómicas que dibuja el mapa ('+fmt(U.fuentes.length)+')'),
      C.table([{label:'Red',key:'nombre'},{label:'Atribución',get:u=>a(u.atribucion,u.atribucion_url)},{label:'Licencia',get:lic},{label:'Descargado',get:u=>C.date(u.descargado),muted:1,opt:1},{label:'Horario hasta',get:u=>C.date(u.hasta),muted:1,opt:1}],U.fuentes,{cls:'wrap'}),
      el('p','cb-note','Licencias consultadas el '+C.date(U.licencias_consultadas)+'.'));
  }

  /* ════════ Catálogos ════════ */
  const kmDe=m=>m<1000?fmt(Math.round(m/10)*10)+' m':f1(Math.round(m/100)/10)+' km';
  function renderCatalogos(J){
    const c=$('#a-catalogos'),I=J.intermodal,TU=J.turismo;
    function nodos(h){
      const st={t:'aeropuertos',q:''},g=el('div'),cif=el('div'),host=el('div');
      h.append(C.mandos(C.segmented([['aeropuertos','Aeropuertos'],['puertos','Puertos']],st.t,v=>{st.t=v;pinta();},'Qué buscar'),C.busca('Buscar','Nombre o estación',v=>{st.q=v;pinta();})),cif,host,g);
      function pinta(){
        const T=I[st.t].filter(x=>x.cerca).sort((x,y)=>x.cerca.m-y.cerca.m),L=T.filter(x=>C.plano(x.nombre+' '+(x.iata||'')+' '+x.cerca.n).includes(st.q)),n=(p,q)=>T.filter(x=>x.cerca.m>=p&&x.cerca.m<q).length,mx=Math.max(...T.map(x=>x.cerca.m));
        cif.replaceChildren(chips(chip(fmt(n(0,2000)),'a menos de 2 km de una estación','k1'),chip(fmt(n(2000,5000)),'de 2 a 5 km'),chip(fmt(n(5000,10000)),'de 5 a 10 km'),chip(fmt(n(10000,1e9)),'a 10 km o más','k2')));
        g.replaceChildren(L.length?C.tablaCorta([{label:st.t==='aeropuertos'?'Aeropuerto':'Puerto',get:x=>a(x.nombre+(x.iata?' ('+x.iata+')':''),visor({c:[...x.coord.map(v=>+v.toFixed(5)),11.5,0,0],l:{rail:true,stations:true},tp:x.iata?'a':'p'}))},
          {label:'Distancia',get:x=>{const b=el('span','cq-pista'),i=el('span','cq-barra');i.style.width=(100*x.cerca.m/mx)+'%';b.append(i);return el('span','cq-dist',el('b',null,kmDe(x.cerca.m)),b);},nw:1},
          {label:'Estación más cercana',get:x=>estacion(x.cerca.n)},{label:'Trenes al día',get:x=>x.cerca.lab,n:1}],L):el('p','cb-empty','Nada coincide con esa búsqueda.'),
          el('p','cb-note','Distancia en línea recta a la estación con trenes de larga o media distancia más cercana. Solo la península. Puede haber Cercanías o metro más cerca.'));
      }
      pinta();
    }
    function provincias(h){
      const M=new Map();for(const s of J.oferta.estaciones){if(!s[3])continue;const x=M.get(s[3])||{p:s[3],ca:s[2],n:0,v:0,f:[0,0,0,0],top:s};x.n++;x.v+=s[5];s[6].forEach((v,i)=>{x.f[i]+=v;});if(s[5]>x.top[5])x.top=s;M.set(s[3],x);}
      const T=[...M.values()],st={q:'',o:'v'},g=el('div');
      h.append(C.mandos(C.segmented([['v','Paradas'],['n','Estaciones'],['p','Nombre']],st.o,v=>{st.o=v;pinta();},'Ordenar por'),C.busca('Buscar','Provincia o comunidad',v=>{st.q=v;pinta();})),g);
      function pinta(){const L=T.filter(x=>C.plano(x.p+' '+x.ca).includes(st.q)).sort((x,y)=>st.o==='p'?x.p.localeCompare(y.p,'es'):y[st.o]-x[st.o]),mx=Math.max(...T.map(x=>x.v));
        g.replaceChildren(L.length?C.tablaCorta([{label:'Provincia',key:'p'},{label:'Estaciones',key:'n',n:1},{label:'Paradas al día',get:x=>{const b=el('span','cq-pista');x.f.forEach((v,i)=>{if(!v)return;const s=el('span','cq-tr '+fam[i]);s.style.width=(100*v/mx)+'%';b.append(s);});
          return el('span','cq-dist',el('b',null,fmt(x.v)),b);}},
          {label:'Estación principal',get:x=>a(estacion(x.top[0]),cam(x.top[1],13.5))},{label:'Trenes en ella',get:x=>x.top[5],n:1,opt:1}],L):el('p','cb-empty','Nada coincide con esa búsqueda.'),C.legend(['Alta velocidad','Avant','Intercity','Regional'].map((f,i)=>[fam[i],f])),
          el('p','cb-note','Estaciones con trenes de larga o media distancia un día laborable. Una parada es un tren que se detiene en una estación.'),link('cabina-rutas.html','Ver todas las rutas'));}
      pinta();
    }
    function turismo(h){
      const st={t:'todos',e:'current',q:''},g=el('div'),ES={current:'Vigente',unconfirmed:'Sin confirmar',historical:'Ya no circula'};
      h.append(C.mandos(C.segmented([['todos','Todos'],['multi','De varios días'],['day','De un día']],st.t,v=>{st.t=v;pinta();},'Duración'),C.segmented([['current','Vigentes'],['otros','Sin confirmar o retirados']],st.e,v=>{st.e=v;pinta();},'Estado'),C.busca('Buscar','Tren u organizador',
        v=>{st.q=v;pinta();})),g);
      function pinta(){const L=TU.lista.filter(x=>(st.t==='todos'||x.tipo===st.t)&&(st.e==='current')===(x.estado==='current')&&C.plano(x.nombre+' '+x.organizador).includes(st.q)).sort((x,y)=>(x.tipo==='multi'?0:1)-(y.tipo==='multi'?0:1)||x.nombre.localeCompare(y.nombre,'es'));
        g.replaceChildren(L.length?el('ul','cq-tur',...L.map(x=>el('li',x.tipo,el('span','d',(x.dias||(x.tipo==='multi'?'Varios días':'1 día')).replace(' / ',' y ')),a(x.nombre,visor({v:2,tr:{on:1,g:{familia:['turistico'],turismo:[x.tipo]}},vi:{on:0},sel:{x:x.id}}),'n'),el('span','o',
          x.organizador),st.e==='current'?null:el('span','e',ES[x.estado])))):el('p','cb-empty','Ningún tren con esos filtros.'),
          el('p','cb-note',plural(L.length,'tren','trenes')+'. Páginas oficiales consultadas el '+C.date(TU.fecha)+'.'));}
      pinta();
    }
    function marcas(h){
      const D=J.oferta.marcas_av.concat(J.oferta.familias),n=x=>D.find(y=>y.nombre===x)?.lab;
      const L=[['AVE','op-ave',['AVE','Euromed'],'Alta velocidad'],['Avlo','op-avlo',['Avlo'],'Alta velocidad de bajo coste'],['Avant','sv-avant',['Avant'],'Media distancia por vía de alta velocidad'],
        ['Intercity','sv-ic',['Alvia','Intercity'],'Larga distancia que usa vía convencional'],['Regional','sv-reg',['Media Distancia','Regional','Regional Exprés','Proximidad'],'Media distancia por vía convencional']];
      h.append(el('div','cq-mar',el('div','f cab',el('span',null,'Antes'),el('span'),el('span',null,'Ahora'),el('span','q','Qué es'),el('span','v','Trenes al día')),
        ...L.map(([m,cl,antes,q])=>el('div','f',el('span','antes',...antes.map(x=>el('i',null,x))),el('span','fl','→'),el('b','ahora '+cl,m),el('span','q',q),el('span','v',fmt(n(m)))))),
        el('p','cb-note','Renfe pasó de diez nombres a cinco en larga y media distancia. Se aplica desde el 13 de noviembre de 2026; trenes.renfe.com, consultado el 20 de noviembre.'.replace('de diez nombres a cinco','de '+['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho',
          'nueve','diez'][L.reduce((s,x)=>s+x[2].length,0)]+' nombres a cinco')));
    }
    const t=C.pestanas('Catálogos',[['nodos','Aeropuertos y puertos',nodos],['prov','Provincias',provincias],['tur','Trenes turísticos',turismo],['mar','Marcas de Renfe',marcas]]);
    c.replaceChildren(t);t.arranca();
  }

  C.capitulos.push(['viajeros',renderUso,'c-viajeros'],['competencia',renderCompetencia,'c-cuota'],['trenes de alta velocidad',renderTrenesAV,'c-competencia'],
    ['red',renderRed,'c-ancho'],['seguridad',renderSeguridad,'c-seguridad'],['método',renderMetodo,'c-glosario'],['catálogos',renderCatalogos,'a-catalogos']);
})();
