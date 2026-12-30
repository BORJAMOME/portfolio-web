/* Cabina · Rutas: tabla filtrable de todas las rutas ferroviarias de viajeros de España.
   Datos ya agregados en capas/rutas.json (tools/build-rutas.mjs); aquí solo se filtra, ordena y pinta.
   Sin estilos en línea (CSP): las barras de datos se dimensionan con CSSOM. Estado de los filtros en el hash de la URL. */
(function(){
  'use strict';
  const $=s=>document.querySelector(s);
  const nf=new Intl.NumberFormat('es-ES'),fmt=n=>n===null||n===undefined?'—':nf.format(Math.round(n));
  const pad=n=>String(n).padStart(2,'0'),hm=m=>m===null||m===undefined?'—':pad(Math.floor(m/60)%24)+':'+pad(m%60);
  const dur=m=>{if(m===null||m===undefined)return '—';const h=Math.floor(m/60),r=m%60;return h?h+' h'+(r?' '+pad(r):''):r+' min';};
  const date=iso=>iso?new Date(iso+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'short',year:'numeric'}).replace('.',''):'—';
  const longDate=iso=>new Date(iso+'T12:00:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined&&text!==null)e.textContent=text;return e;}
  const visor=state=>'index.html#'+encodeURIComponent(JSON.stringify(state));
  const PAGE=25,FAM_ORDER=['Alta velocidad','Avant','Intercity','Regional','Cercanías'];
  const FAM_CLS={'Alta velocidad':'rt-fam-av','Avant':'rt-fam-avant','Intercity':'rt-fam-ic','Regional':'rt-fam-reg','Cercanías':'rt-fam-cer'};
  // Logo y color de fila por operador. Avlo es una marca de Renfe, pero lleva su propio logo y color.
  const OP_KEY={Renfe:'renfe',iryo:'iryo',OUIGO:'ouigo'},OP_ALT={renfe:'Renfe',avlo:'Renfe · Avlo',iryo:'iryo',ouigo:'OUIGO'};
  const opKey=r=>r.marca==='Avlo'?'avlo':OP_KEY[r.op]||null;

  let R,ST,rows=[],view=[],shown=PAGE,sort={key:'sem',dir:-1};
  const open=new Set(),cmp=new Set();

  /* ── columnas: clave, cabecera, valor, número, clase para ocultar en móvil ── */
  const RET15=r=>retPct(r,'ret15'),CANC=r=>retPct(r,'canc');
  const COLS=[
    {key:'ruta',label:'Ruta',val:r=>r._title,cls:'rt-c-ruta'},
    {key:'lab',label:'Trenes un laborable',n:1,val:r=>r.lab,cls:'rt-c-lab',title:'Trenes el miércoles de referencia'},
    {key:'horas',label:'Salidas a lo largo del día',val:r=>span(r)?.[0]??null,cls:'rt-c-horas',title:'Cada marca es una salida del miércoles de referencia. Ordena por la primera'},
    {key:'dias',label:'De lunes a domingo',val:r=>finde(r),n:1,cls:'rt-c-dias',title:'Trenes de cada día de la semana. Ordena por la oferta del fin de semana frente a la de un laborable'},
    {key:'sem',label:'Semana',n:1,val:r=>r.sem,cls:'rt-c-sem',title:'Trenes de lunes a domingo de la semana de referencia'},
    {key:'anio',label:'Año (estimado)',n:1,val:r=>r.anio,cls:'rt-c-anio',title:'Estimación: semana × 52'},
    {key:'dur',label:'Duración',n:1,val:r=>r.dur,cls:'rt-c-dur',title:'Mediana de los trenes del día'},
    {key:'vel',label:'Velocidad media',n:1,val:r=>r.via?.vel??null,cls:'rt-c-vel',title:'Km del trazado ÷ duración mediana, paradas incluidas'},
    {key:'km',label:'Km',n:1,val:r=>r.via?.km??null,cls:'rt-c-km',title:'Km del trazado (red IGN; en Cercanías, dibujo del GTFS)'},
    {key:'par',label:'Paradas',n:1,val:r=>r.par,cls:'rt-c-par',title:'Mediana de los trenes del día, origen y destino incluidos'},
    {key:'via',label:'Vía',val:r=>viaTipo(r),cls:'rt-c-via'},
    {key:'ret',label:'Retraso de 15 min o más',n:1,val:RET15,cls:'rt-c-ret',title:'Porcentaje de trenes con dato, últimos 30 días (tiempo real de Renfe). Hace falta un mínimo de 10 trenes'},
    {key:'canc',label:'Cancelados',n:1,val:CANC,cls:'rt-c-canc',title:'Porcentaje de trenes con dato, últimos 30 días (tiempo real de Renfe)'},
    {key:'ocu',label:'Ocupación del corredor',n:1,val:r=>r._cnmc?.ocupacion??null,cls:'rt-c-ocu',title:'Del operador en todo su corredor, no de la ruta (CNMC, últimos 4 trimestres)'},
    {key:'pre',label:'Precio medio',n:1,val:r=>r._cnmc?.precio??null,cls:'rt-c-pre',title:'Precio medio del producto en 2025 en el trayecto de referencia del corredor (CNMC)'},
    {key:'cmp',label:'Comparar',cls:'rt-c-cmp',nosort:1}
  ];
  // Tres lecturas de la misma tabla: cada una cabe entera, sin desplazamiento horizontal.
  const semanaTipo=()=>!(R.referencia.festivos||[]).length;   // con un festivo nacional no se estiman el mes ni el año
  const VIEWS={oferta:['ruta','lab','horas','dias','sem','anio','cmp'],viaje:['ruta','lab','dur','vel','km','par','via','cmp'],fiabilidad:['ruta','lab','ret','canc','ocu','pre','cmp']};
  // Un tren de las 0:10 es el último de la noche, no el primero de la mañana: el día de servicio empieza a las 4:00.
  const D0=240,D1=1560,svc=m=>m<D0?m+1440:m,span=r=>{const t=r.sal.map(x=>svc(x[0]));return t.length?[Math.min(...t),Math.max(...t)]:null;};
  let tab='oferta';const cols=()=>VIEWS[tab].filter(k=>k!=='anio'||semanaTipo()).map(k=>COLS.find(c=>c.key===k));
  const finde=r=>{const l=(r.dias[0]+r.dias[1]+r.dias[2]+r.dias[3]+r.dias[4])/5;return l?(r.dias[5]+r.dias[6])/2/l:null;};

  /* ── filtros ── */
  const F={q:$('#f-q'),op:$('#f-op'),emp:$('#f-emp'),fam:$('#f-fam'),marca:$('#f-marca'),nuc:$('#f-nuc'),ca:$('#f-ca'),pr:$('#f-pr'),via:$('#f-via'),ancho:$('#f-ancho'),elec:$('#f-elec'),cor:$('#f-cor'),min:$('#f-min'),activas:$('#f-activas')};
  // Categorías de vía de cada ruta (de r.via, calculado en tools/build-rutas.mjs).
  const ANCHO={'1668':'Ibérico','1435':'Estándar','1000':'Métrico','mixed':'Mixto','varios':'Varios anchos','unknown':'Sin determinar'};
  const viaTipo=r=>r.via?.tipo||(r.via?.km?'Sin dato (Cercanías)':'Sin trazado');
  const viaAncho=r=>r.via?.ancho?ANCHO[r.via.ancho]||r.via.ancho:'Sin trazado';
  const viaElec=r=>{const v=r.via;if(!v?.km)return 'Sin trazado';if(v.el===null||v.el===undefined)return 'Sin dato';
    if(v.elSin>=50)return 'Sin dato';if(v.el>=95)return 'Electrificada';if(v.el<=5)return 'Sin electrificar';return 'Parcialmente';};
  function fillSelect(sel,values,keep){const cur=keep??sel.value;sel.length=1;for(const v of values){const o=el('option',null,v);o.value=v;sel.append(o);}sel.value=values.includes(cur)?cur:'';}
  const uniq=a=>[...new Set(a.filter(Boolean))].sort((x,y)=>x.localeCompare(y,'es'));
  function state(){return {q:F.q.value.trim(),op:F.op.value,emp:F.emp.value,fam:F.fam.value,marca:F.marca.value,nuc:F.nuc.value,ca:F.ca.value,pr:F.pr.value,via:F.via.value,ancho:F.ancho.value,elec:F.elec.value,cor:F.cor.value,min:F.min.value,activas:F.activas.checked?'':'0',
    s:sort.key+(sort.dir<0?'-':'+'),t:tab};}
  function writeHash(){const s=state(),p=new URLSearchParams();for(const [k,v] of Object.entries(s))if(v&&!(k==='s'&&v==='sem-')&&!(k==='t'&&v==='oferta'))p.set(k,v);
    const h=p.toString();history.replaceState(null,'',h?'#'+h:location.pathname+location.search);}
  function readHash(){const p=new URLSearchParams(location.hash.slice(1));return Object.fromEntries(p);}
  function dependentOptions(){
    // Marca según servicio; provincia según comunidad.
    const fam=F.fam.value;fillSelect(F.marca,uniq(rows.filter(r=>!fam||r.fam===fam).map(r=>r.marca)));
    const ca=F.ca.value;fillSelect(F.pr,uniq(ST.filter(s=>!ca||s.ca===ca).map(s=>s.pr)));
  }

  function apply(){
    const s=state(),terms=norm(s.q).split(/[\s,;→>–-]+/).filter(Boolean),min=+s.min||0,caSet=s.ca?new Set(ST.map((x,i)=>x.ca===s.ca?i:-1).filter(i=>i>=0)):null,prSet=s.pr?new Set(ST.map((x,i)=>x.pr===s.pr?i:-1).filter(i=>i>=0)):null;
    view=rows.filter(r=>(!s.op||r.op===s.op)&&(!s.emp||r.emp===s.emp)&&(!s.fam||r.fam===s.fam)&&(!s.marca||r.marca===s.marca)&&(!s.nuc||r.nuc===s.nuc)
      &&(!s.cor||r._cnmc?.corredor===s.cor)&&(!s.via||viaTipo(r)===s.via)&&(!s.ancho||viaAncho(r)===s.ancho)&&(!s.elec||viaElec(r)===s.elec)
      &&(s.activas==='0'||r.sem>0)&&r.lab>=min&&(!caSet||r.est.some(i=>caSet.has(i)))&&(!prSet||r.est.some(i=>prSet.has(i)))&&terms.every(t=>r._search.includes(t)));   // cada palabra por separado: «atocha sants» encuentra Atocha → Sants
    const c=COLS.find(x=>x.key===sort.key)||COLS.find(x=>x.key==='sem'),dir=sort.dir;
    view.sort((a,b)=>{const x=c.val(a),y=c.val(b);if(x===y)return b.sem-a.sem;if(x===null||x===undefined)return 1;if(y===null||y===undefined)return -1;
      return (typeof x==='string'?x.localeCompare(y,'es'):x-y)*dir;});
    markFilters();shown=PAGE;writeHash();renderKpis();renderTable();
    window.RutasHeatmapSelection={rows:view,stations:ST,reference:R.referencia,filters:s};
    window.dispatchEvent(new Event('rutas-selection'));
  }

  // Filtros en uso: se resaltan y se cuentan en el botón de pantallas estrechas.
  function markFilters(){let n=0;for(const [k,i] of Object.entries(F)){if(k==='activas')continue;const on=!!i.value;i.classList.toggle('is-on',on);if(on&&k!=='q')n++;}
    $('#f-toggle').textContent='Filtros'+(n?' ('+n+')':'');}
  /* Barra fija: el centinela dice si está anclada y su altura fija el tope de la cabecera de la tabla. */
  function stickyBar(){
    const bar=$('#filtros'),root=document.body,size=()=>{document.documentElement.style.setProperty('--bar-h',bar.offsetHeight+'px');root.style.setProperty('--bar-h',bar.offsetHeight+'px');};
    new ResizeObserver(size).observe(bar);
    addEventListener('resize',()=>document.querySelectorAll('.rt-table>tbody>tr>td[colspan]').forEach(td=>{td.colSpan=visibleCols();}));
    new IntersectionObserver(([e])=>bar.classList.toggle('is-stuck',!e.isIntersecting&&e.boundingClientRect.top<0)).observe($('#rt-stick'));
    $('#f-toggle').onclick=e=>{const o=$('#filters').classList.toggle('is-open');e.currentTarget.setAttribute('aria-expanded',String(o));};
  }

  /* ── resumen de la selección ── */
  function kpi(label,value,ref){const k=el('div','kpi');k.append(el('span','kpi-label',label),el('span','kpi-value',value),el('span','kpi-ref',ref));return k;}
  // KPI con barra a la derecha: qué parte del total representa la selección.
  function kpiShare(label,n,total,ref){
    const k=el('div','kpi rt-kpi-share'),p=total?100*n/total:0,row=el('div','rt-share'),bar=el('div','rt-share-bar'),fill=el('span');
    fill.style.width=p+'%';bar.append(fill);bar.setAttribute('aria-hidden','true');
    const pc=el('span','rt-share-pc',(p>0&&p<1?'< 1':fmt(p))+' %');
    const side=el('div','rt-share-side');side.append(pc,bar);row.append(el('span','kpi-value',fmt(n)),side);
    k.append(el('span','kpi-label',label),row,el('span','kpi-ref',ref));return k;
  }
  const shortDate=iso=>new Date(iso+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:'long'});
  function renderKpis(){
    const lab=view.reduce((a,r)=>a+r.lab,0),sem=view.reduce((a,r)=>a+r.sem,0),st=new Set();for(const r of view)for(const i of r.est)st.add(i);
    const ref=R.referencia,wd=new Date(ref.laborable+'T12:00:00').toLocaleDateString('es-ES',{weekday:'long'});
    $('#kpis').replaceChildren(
      kpiShare('Rutas',view.length,rows.length,'de '+fmt(rows.length)+' en total'),
      kpi('Trenes en un día laborable',fmt(lab),'El '+wd+' '+shortDate(ref.laborable)+', día tipo'),
      kpi('Trenes en una semana',fmt(sem),semanaTipo()?'De lunes a domingo; al año, unos '+fmt(sem*52):'De lunes a domingo, con festivos nacionales: no es una semana tipo'),
      kpi('Estaciones servidas',fmt(st.size),'con al menos una parada de estas rutas'));
    $('#count').textContent=view.length===rows.length?fmt(view.length)+' rutas':fmt(view.length)+' de '+fmt(rows.length)+' rutas con estos filtros';
  }

  /* ── tabla ── */
  function renderHead(){
    const tr=$('#thead');tr.replaceChildren();
    for(const c of cols()){const th=el('th',(c.n?'n ':'')+c.cls);th.scope='col';
      if(c.nosort)th.append(el('span',null,c.label));
      else{const b=el('button',null,c.label);b.type='button';if(c.title)b.title=c.title;
        b.onclick=()=>{sort=sort.key===c.key?{key:c.key,dir:-sort.dir}:{key:c.key,dir:c.n&&c.key!=='dur'?-1:1};apply();$('#thead').querySelector('[aria-sort] button')?.focus();};th.append(b);
        if(sort.key===c.key)th.setAttribute('aria-sort',sort.dir<0?'descending':'ascending');
        if(c.key==='horas'){const ax=el('div','rt-axis');ax.setAttribute('aria-hidden','true');for(const h of [6,12,18,24]){const t=el('i',null,h+' h');t.style.left=dayX(h*60)+'%';ax.append(t);}th.append(ax);}
        if(c.key==='dias'){const ax=el('div','rt-axis7');ax.setAttribute('aria-hidden','true');for(const d of 'LMXJVSD')ax.append(el('i',null,d));th.append(ax);}}
      tr.append(th);}
  }
  const NS='http://www.w3.org/2000/svg',svgEl=(t,a)=>{const n=document.createElementNS(NS,t);for(const k in a)n.setAttribute(k,a[k]);return n;};
  const dayX=m=>100*(m-D0)/(D1-D0);
  function dayStrip(r){
    const s=svgEl('svg',{class:'rt-day',viewBox:'0 0 1000 26',preserveAspectRatio:'none',role:'img'});
    for(const h of [6,12,18,24])s.append(svgEl('line',{class:'g',x1:dayX(h*60)*10,x2:dayX(h*60)*10,y1:0,y2:26}));
    if(r.sal.length){let d='';for(const [m] of r.sal){const x=(dayX(Math.min(D1,svc(m)))*10).toFixed(1);d+='M'+x+' 3V23';}s.append(svgEl('path',{d,class:r.sal.length>150?'t d3':r.sal.length>60?'t d2':'t'}));}
    s.setAttribute('aria-label',r.sal.length?r.sal.length+' salidas, de '+hm(span(r)[0])+' a '+hm(span(r)[1]):'Sin salidas ese día');return s;
  }
  function weekBars(r){
    const s=svgEl('svg',{class:'rt-wk',viewBox:'0 0 112 26',role:'img'}),max=Math.max(1,...r.dias);
    r.dias.forEach((v,i)=>{const h=v?Math.max(2,24*v/max):1;s.append(svgEl('rect',{x:i*16+1.5,y:26-h,width:13,height:h,rx:1.5,class:!v?'z':r.partido?.includes(i)?'cut':i>4?'we':''}));});
    s.setAttribute('aria-label','L a D: '+r.dias.join(', '));return s;
  }
  function meter(v,max,cls){const b=el('span','rt-bar '+(cls||'')),i=el('i');i.style.width=Math.max(v?1.5:0,100*v/max)+'%';b.append(i);b.setAttribute('aria-hidden','true');return b;}
  function toggleRow(id){open.has(id)?open.delete(id):open.add(id);renderTable();document.querySelector('[data-exp="'+CSS.escape(id)+'"]')?.focus({preventScroll:true});}
  function cell(r,c,max){
    const td=el(c.key==='ruta'?'th':'td',(c.n?'n ':'')+c.cls),v=c.key==='cmp'?null:c.val(r),put=(main,sub)=>{td.append(el('b',null,main));if(sub)td.append(el('small',null,sub));};
    if(c.key==='ruta'){td.scope='row';
      const w=el('div','rt-route'),b=el('button','rt-exp');b.type='button';b.dataset.exp=r.id;b.setAttribute('aria-expanded',String(open.has(r.id)));b.setAttribute('aria-label',(open.has(r.id)?'Ocultar':'Ver')+' el detalle de '+r._name);
      b.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m6 3 5 5-5 5"/></svg>';
      const n=el('div','rt-name'),t=el('span','rt-ends');
      if(r.o!==null&&r.d!==null)t.append(el('b',null,ST[r.o].n),el('i',null,r.fam==='Cercanías'?'↔':'→'),el('b',null,ST[r.d].n));else t.append(el('b',null,r._title));
      const m=el('span','rt-meta'),k=opKey(r),line=r.fam==='Cercanías',badge=el('span','rt-badge '+(line?'is-line':FAM_CLS[r.fam]||''),r.marca);
      if(!k||k==='renfe')m.append(badge);   // en Avlo, iryo y OUIGO la marca ya es el logo
      if(k){const img=el('img','rt-logo rt-logo-'+k);img.src='img/operadores/'+k+'.svg';img.alt=OP_ALT[k];img.title=OP_ALT[k];img.decoding='async';m.append(img);}else m.append(el('span',null,r.op));
      if(line&&r.nuc)m.append(el('span',null,r.nuc));else if(r.marca!==r.fam)m.append(el('span',null,r.fam));
      if(r.src==='iryo')m.append(el('span','rt-tag','horario no oficial'));if(!r.sem)m.append(el('span','rt-tag','sin trenes esa semana'));
      n.append(t,m);w.append(b,n);td.append(w);
    }else if(c.key==='lab'){td.append(el('b',null,fmt(v)),meter(v,max.lab));}
    else if(c.key==='horas'){const w=el('div','rt-hours');w.append(dayStrip(r));const f=span(r);if(f){const l=el('div','rt-fl');l.append(el('span',null,'Primera '+hm(f[0])),el('span',null,'Última '+hm(f[1])));w.append(l);}td.append(w);}
    else if(c.key==='dias'){
      td.append(weekBars(r));
      td.title='L '+r.dias[0]+' · M '+r.dias[1]+' · X '+r.dias[2]+' · J '+r.dias[3]+' · V '+r.dias[4]+' · S '+r.dias[5]+' · D '+r.dias[6]
        +(r.partido?.length?'. Días con borde discontinuo: línea partida en tramos por obras, más viajes pero no más trenes':'');
    }
    else if(c.key==='dur')put(dur(v),r.durMin&&r.durMin<v?(r.fam==='Cercanías'?'más corto, ':'más rápido, ')+dur(r.durMin):'');
    else if(c.key==='vel'){if(v===null)put('—');else{td.append(el('b',null,fmt(v)+' km/h'),meter(v,300));}}
    else if(c.key==='km')put(v===null?'—':fmt(v));
    else if(c.key==='via'){put(v);const e=viaElec(r);if(r.via?.km)td.append(el('small',null,'Ancho '+viaAncho(r).toLowerCase()+(e!=='Sin dato'?' · '+e.toLowerCase():'')));}
    else if(c.key==='ret'||c.key==='canc'){
      if(v===null)
        put('—',r.src==='iryo'||r.src==='ouigo'?'no publica tiempo real':'sin datos suficientes');
      else{
        const a=retOf(r).v;
        td.append(el('b',null,pct1(v)),meter(v,c.key==='ret'?max.ret:max.canc,'is-warn'),
          el('small',null,'de '+fmt(c.key==='ret'?a[8]:a[1]+a[2])+' trenes'));
      }
      }
    else if(c.key==='ocu')put(v===null?'—':fmt(v)+' %',v===null?'':r._cnmc.corredor);
    else if(c.key==='pre')put(v===null?'—':eur(v));
    else if(c.key==='cmp'){const l=el('label','rt-cmp'),i=el('input');i.type='checkbox';i.checked=cmp.has(r.id);i.disabled=!cmp.has(r.id)&&cmp.size>=3;
      i.setAttribute('aria-label','Comparar '+r._name);i.onchange=()=>{i.checked?cmp.add(r.id):cmp.delete(r.id);renderTable();renderCompare();};l.append(i);td.append(l);}
    else put(fmt(v));
    if(v===0||v===null&&c.key!=='cmp')td.classList.add('rt-zero');
    return td;
  }
  // Columnas que se ven ahora: en pantallas estrechas el CSS oculta varias, y un colspan mayor crearía columnas vacías.
  const visibleCols=()=>[...document.querySelectorAll('#thead th')].filter(th=>getComputedStyle(th).display!=='none').length||cols().length;
  function detail(r){
    const tr=el('tr','rt-detail'),td=el('td');td.colSpan=visibleCols();const g=el('div','rt-dgrid');
    const left=el('div');left.append(el('h3',null,'Salidas el '+longDate(R.referencia.laborable)));
    if(!r.sal.length)left.append(el('p','cb-note','Ningún tren ese miércoles.'+(r.sem?' Circula otros días de la semana.':'')));
    const byOrigin=new Map();for(const [m,o] of r.sal){if(!byOrigin.has(o))byOrigin.set(o,[]);byOrigin.get(o).push(m);}
    for(const [o,ms] of byOrigin){if(byOrigin.size>1||r.fam==='Cercanías')left.append(el('p','rt-from','Desde '+(ST[o]?.n||'—')+' · '+ms.length+(ms.length===1?' tren':' trenes')));
      const ul=el('ul','rt-times');for(const m of ms)ul.append(el('li',null,hm(m)));left.append(ul);}
    left.append(el('h3',null,'Trenes por día, semana de referencia'));
    const cut=new Set(r.partido||[]),wk=el('div','rt-week');['L','M','X','J','V','S','D'].forEach((d,i)=>{const c=el('div',cut.has(i)?'is-cut':null);c.append(el('b',null,d),el('span',null,fmt(r.dias[i])+(cut.has(i)?'*':'')));wk.append(c);});left.append(wk);
    if(cut.size)left.append(el('p','rt-note','* Línea partida en tramos ese día (obras): cada viaje recorre solo un trozo, así que hay más viajes pero no más trenes de punta a punta.'));
    const right=el('div'),dl=el('dl','rt-dl'),row=(k,v)=>{if(v===null||v===undefined||v==='')return;dl.append(el('dt',null,k));const dd=el('dd');v instanceof Node?dd.append(v):dd.textContent=v;dl.append(dd);};
    row('Servicio',r.fam+' · '+r.marca+(r.nuc?' · núcleo de '+r.nuc:''));
    row('Operador',r.op+' · empresa '+(r.emp.startsWith('Pública')?'pública':'privada'));
    if(r.linea)row('Nombre oficial de la línea',r.linea);
    // En Cercanías hay trenes que solo hacen un tramo de la línea: el mínimo es el trayecto más corto, no el tren más rápido.
    row('Duración',r.dur===null?null:dur(r.dur)+' (mediana de los trenes) · '+(r.fam==='Cercanías'?'trayecto más corto, ':'el más rápido, ')+dur(r.durMin));
    row('Paradas',r.par===null?null:fmt(r.par)+' (mediana, origen y destino incluidos)');
    if(r.via?.km){const v=r.via,parts=[fmt(v.km)+' km'];
      if(v.fuente==='ign'){parts.push(fmt(v.av)+' % de alta velocidad',fmt(v.el)+' % electrificado'+(v.elSin?' ('+fmt(v.elSin)+' % sin dato)':''));
        const an=Object.entries(v.anchos||{}).filter(([,p])=>p>=1).map(([k,p])=>(ANCHO[k]||k).toLowerCase()+' '+fmt(p)+' %').join(', ');if(an)parts.push('ancho: '+an);}
      else parts.push('ancho '+(ANCHO[v.ancho]||'').toLowerCase());
      row('Vía',parts.join(' · ')+(v.fuente==='gtfs'?'. Km sobre el dibujo de la línea del GTFS, entre las paradas extremas.':'. Trazado inferido sobre la red IGN.'));
      if(v.vel)row('Velocidad media',fmt(v.vel)+' km/h'+(v.velMax?' · el tren más rápido, '+fmt(v.velMax)+' km/h':'')+' (paradas incluidas)');}
    else if(r.via?.incompleto)row('Vía','Trazado inferido incompleto: sin km ni velocidad para no dar una cifra falsa.');
    if(r._cnmc){const c=r._cnmc;
      row('Corredor según la CNMC',c.corredor+' · '+r.op+': '+fmt2(c.viajeros)+' M de viajeros en los últimos 4 trimestres ('+CN.ultimos_4.join('–')+'), '+fmt(c.cuota)+' % del corredor; ocupación '+fmt(c.ocupacion)+' %'+(c.precio?'; precio medio de '+c.producto+' en 2025, '+eur(c.precio):'')+'.');
      row('Ojo','Cifras del operador en todo el corredor (incluye los trayectos intermedios), no de esta ruta. Datos derivados de CNMC Data, CC BY-SA 4.0.');}
    row('Horarios publicados',date(r.desde)+' – '+date(r.hasta));
    if(r.num.length)row('Números de tren',r.num.slice(0,24).join(', ')+(r.num.length>24?' y '+(r.num.length-24)+' más':''));
    row('Estaciones ('+r.est.length+')',el('span','rt-stops',r.est.map(i=>ST[i].n).join(' · ')));
    row('Fuente',R.fuentes[r.src]?.label);
    const a=el('a','cb-link','Ver en el visor');a.href=visorLink(r);row('Mapa',a);
    right.append(dl);g.append(left,right);td.append(g);
    const rw=el('div','rt-ret-wrap');rw.append(el('h3',null,'Cancelaciones y retrasos en tiempo real'),retBlock(r));left.append(rw);tr.append(td);return tr;
  }
  function visorLink(r){
    if(r.fam==='Cercanías'){const [n,l]=r.id.split('|').slice(1);return visor({t:'transit',ls:['renfe-'+n+'-'+l.toLowerCase()]});}
    const o=ST[r.o],d=ST[r.d];return o&&d?visor({t:'services',r:'c:'+o.k+'>c:'+d.k}):visor({});
  }
  function renderTable(){
    renderHead();const tb=$('#tbody'),frag=document.createDocumentFragment(),C=cols(),top=f=>Math.max(1,...view.map(r=>f(r)||0));
    const max={lab:top(r=>r.lab),ret:top(RET15),canc:top(CANC)};
    for(const r of view.slice(0,shown)){const tr=el('tr','rt-row'+(open.has(r.id)?' is-open':''));tr.dataset.id=r.id;for(const c of C)tr.append(cell(r,c,max));
      // Toda la fila despliega el detalle; el botón es la vía para teclado y lector de pantalla.
      tr.onclick=e=>{if(!e.target.closest('label,a,input')&&!getSelection().toString())toggleRow(r.id);};
      frag.append(tr);if(open.has(r.id))frag.append(detail(r));}
    if(!view.length){const tr=el('tr'),td=el('td');td.colSpan=visibleCols();td.append(el('p','cb-empty','Ninguna ruta cumple estos filtros. Prueba a quitar alguno o a buscar otra estación.'));tr.append(td);frag.append(tr);}
    tb.replaceChildren(frag);$('.rt-table').dataset.tab=tab;
    const more=$('#more');more.hidden=view.length<=shown;more.textContent='Mostrar '+fmt(Math.min(PAGE,view.length-shown))+' rutas más';
  }
  document.querySelectorAll('[name=rt-tab]').forEach(i=>i.addEventListener('change',()=>{tab=i.value;
    if(!VIEWS[tab].includes(sort.key))sort={key:{oferta:'sem',viaje:'vel',fiabilidad:'ret'}[tab],dir:-1};apply();}));
  // Desde el mapa: abre la ruta en la tabla, aunque esté más abajo de lo ya mostrado.
  window.RutasTabla={show(id){const at=view.findIndex(r=>r.id===id);if(at<0)return;open.add(id);shown=Math.max(shown,Math.ceil((at+1)/PAGE)*PAGE);renderTable();
    const row=document.querySelector('tr[data-id="'+CSS.escape(id)+'"]');row.scrollIntoView({block:'center'});row.querySelector('.rt-exp').focus({preventScroll:true});}};

  /* ── comparar (hasta 3) ── */
  function renderCompare(){
    const box=$('#compare'),body=$('#compare-body'),list=rows.filter(r=>cmp.has(r.id));
    box.hidden=!list.length;if(!list.length)return;
    $('#compare-t').textContent='Comparar rutas ('+list.length+' de 3)';
    const t=el('table'),head=el('tr');head.append(el('th',null,'Indicador'));for(const r of list){const th=el('th',null,r._name);th.scope='col';head.append(th);}
    const thead=el('thead');thead.append(head);t.append(thead);const tb=el('tbody');
    const lines=[['Servicio',r=>r.fam+' · '+r.marca],['Operador',r=>r.op],['Laborable',r=>fmt(r.lab)],['Sábado',r=>fmt(r.sab)],['Domingo',r=>fmt(r.dom)],['Semana',r=>fmt(r.sem)],
      ...(semanaTipo()?[['Mes (estimado)',r=>fmt(r.mes)],['Año (estimado)',r=>fmt(r.anio)]]:[]),['Primero – último',r=>r.pri===null?'—':hm(r.pri)+' – '+hm(r.ult)],['Duración (mediana)',r=>dur(r.dur)],
      ['Más rápido o más corto',r=>dur(r.durMin)],['Paradas (mediana)',r=>fmt(r.par)],['Km del trazado',r=>fmt(r.via?.km)],
        ['Velocidad media',r=>r.via?.vel?fmt(r.via.vel)+' km/h':'—'],['Tipo de vía',viaTipo],
        ['Cancelados, 30 días (tiempo real)',r=>pct1(retPct(r,'canc'))],
        ['Retraso ≥ 15 min, 30 días (tiempo real)',r=>pct1(retPct(r,'ret15'))],
        ['Ocupación en el corredor (CNMC)',r=>r._cnmc?fmt(r._cnmc.ocupacion)+' %':'—'],
        ['Precio medio 2025 (CNMC)',r=>r._cnmc?.precio?eur(r._cnmc.precio):'—'],['Estaciones servidas',r=>fmt(r.est.length)]];
    for(const [k,f] of lines){const tr=el('tr'),th=el('th',null,k);th.scope='row';tr.append(th);for(const r of list)tr.append(el('td',null,f(r)));tb.append(tr);}
    t.append(tb);const w=el('div','tbl-wrap');w.append(t);body.replaceChildren(w);
  }
  $('#compare-toggle').onclick=e=>{const b=e.currentTarget,o=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',String(o));b.textContent=o?'Ocultar comparación':'Ver comparación';$('#compare-body').hidden=!o;};
  $('#compare-clear').onclick=()=>{cmp.clear();renderTable();renderCompare();};

  /* ── CSV de la selección (UTF-8 con BOM y «;», para Excel en español) ── */
  $('#csv').onclick=()=>{
    const esc=v=>{let s=String(v??'');if(typeof v==='string'&&/^[=+\-@\t\r]/.test(s))s="'"+s;/* Excel no lo toma por una fórmula */return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
    const head=['Origen','Destino','Línea','Núcleo','Servicio','Marca','Operador','Tipo de empresa','Trenes laborable','Trenes sábado',
      'Trenes domingo','Trenes semana','Trenes mes (estimado)','Trenes año (estimado)','Primera salida','Última salida',
      'Duración mediana (min)','Duración mínima (min)','Paradas (mediana)','Estaciones','Horarios desde','Horarios hasta','Km',
      'Velocidad media (km/h)','Tipo de vía','Ancho','Electrificación','Corredor CNMC','Cuota del operador en el corredor (%)',
      'Ocupación del operador en el corredor (%)','Precio medio 2025 del producto (€)','Programados 30 días (tiempo real)',
      'Con dato 30 días','Cancelados 30 días','Retraso ≥ 15 min 30 días','Con retraso informado 30 días','Fuente'];
    const lines=[head.join(';')];
    for(const r of view)lines.push([r.o!==null?ST[r.o].n:'',r.d!==null?ST[r.d].n:'',r.fam==='Cercanías'?r.marca:'',r.nuc||'',r.fam,r.marca,r.op,r.emp,r.lab,r.sab,r.dom,r.sem,r.mes??'',r.anio??'',
      r.pri===null?'':hm(r.pri),r.ult===null?'':hm(r.ult),r.dur??'',r.durMin??'',r.par??'',r.est.length,r.desde,r.hasta,r.via?.km??'',
        r.via?.vel??'',viaTipo(r),viaAncho(r),viaElec(r),r._cnmc?.corredor??'',r._cnmc?.cuota??'',r._cnmc?.ocupacion??'',
        r._cnmc?.precio??'',...(a=>a?[a.v[0],a.v[1]+a.v[2],a.v[2],a.v[5],a.v[8]]:['','','','',''])(retOf(r)),
        R.fuentes[r.src]?.label].map(esc).join(';'));
    lines.push('');
    if(CN)
      lines.push(esc('Columnas CNMC: datos derivados de CNMC Data (catalogodatos.cnmc.es), licencia CC BY-SA 4.0; se comparten con la misma licencia.'));
    lines.push(esc('Semana de referencia '+R.referencia.semana+' (laborable '+R.referencia.laborable+'). '
      +(semanaTipo()?'Mes y año: estimaciones con semana tipo (× 4,35 y × 52).'
        :'Tiene festivos nacionales ('+R.referencia.festivos.join(', ')+'): no es una semana tipo y no se estiman el mes ni el año.')
      +' Fuentes y licencias en la página.'));
    const blob=new Blob(['﻿'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='rutas-ferroviarias-'+R.referencia.semana+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  $('#more').onclick=()=>{shown+=PAGE;renderTable();};

  /* ── CNMC: cada ruta de alta velocidad comercial con Madrid en un extremo, a su corredor (capas/cnmc.json) ── */
  let CN=null;
  /* ── cancelaciones y retrasos (capas/retrasos.json, tools/rutas/retrasos.mjs) ──
     Vector por ruta y periodo: [programados, vistos, cancelados, contradictorios, retraso ≥ 5, retraso ≥ 15, suprimidos por
     corte aplicado, programados que cruzan un corte documentado sin aplicar, vistos con retraso informado (denominador del retraso)]. No confundir con incidencias.json (Cabina). */
  let RET=null;
  const RET_MIN=10,retOf=(r,k='d30')=>RET?.rutas?.[r.id]?.[k]||null;
  function retPct(r,what,k='d30'){const a=retOf(r,k);if(!a)return null;const [,vis,canc,,ret5,ret15,,,cr]=a.v;
    if(what==='canc')return vis+canc>=RET_MIN?100*canc/(vis+canc):null;
    return cr>=RET_MIN?100*(what==='ret5'?ret5:ret15)/cr:null;}
  const pct1=x=>x===null||x===undefined?'—':new Intl.NumberFormat('es-ES',{maximumFractionDigits:1}).format(x)+' %';
  function retBlock(r){
    const box=el('div','rt-ret');
    if(r.src==='iryo'||r.src==='ouigo'){box.append(el('p','cb-note',(r.src==='iryo'?'iryo':'OUIGO')+' no publica tiempo real: no hay datos de cancelaciones ni retrasos.'));return box;}
    if(!RET){box.append(el('p','cb-note','No se han podido cargar los datos de cancelaciones y retrasos. Recarga la página.'));return box;}
    if(!RET.ultimo){box.append(el('p','cb-note','El tiempo real de Renfe se archiva cada 5 minutos; aún no hay ningún día cerrado. Los datos aparecen aquí al día siguiente del primer día completo.'));return box;}
    const t=el('table','rt-ret-t'),hd=el('tr');for(const h of ['Periodo','Programados','Con dato','Cancelados','Retraso ≥ 15 min','Sin dato']){const th=el('th',null,h);th.scope='col';hd.append(th);}
    const th_=el('thead');th_.append(hd);t.append(th_);const tb=el('tbody');let doc=0,sup=0;
    for(const [k,lab] of [['d1','Último día ('+date(RET.ultimo)+')'],['d7','7 días'],['d30','30 días'],['d365','365 días']]){
      const a=retOf(r,k),tr=el('tr'),th=el('th',null,lab);th.scope='row';tr.append(th);
      if(!a){for(let i=0;i<5;i++)tr.append(el('td',null,'—'));tb.append(tr);continue;}
      const [prog,vis,canc,,,ret15,s,d,cr]=a.v,dato=vis+canc,dias=RET.cobertura?.[r.src==='cercanias'?'cer':'ld']?.[k];if(k==='d30'){doc=d||0;sup=s||0;}
      th.append(el('small',null,' · '+fmt(a.dias)+(a.dias===1?' día válido':' días válidos')+(dias&&dias.dias>dias.validos?' de '+fmt(dias.dias):'')));
      tr.append(el('td','n',fmt(prog)),el('td','n',fmt(dato)+(prog?' ('+pct1(100*dato/prog)+')':'')),
        el('td','n',fmt(canc)+(dato>=RET_MIN?' ('+pct1(100*canc/dato)+')':'')),el('td','n',cr>=RET_MIN?fmt(ret15)+' ('+pct1(100*ret15/cr)+')':cr?fmt(ret15):'—'),el('td','n',fmt(prog-dato)));tb.append(tr);}
    t.append(tb);const w=el('div','tbl-wrap');w.append(t);box.append(w);
    if(sup)box.append(el('p','cb-note','En 30 días, '+fmt(sup)+' trenes programados no se cuentan porque cruzan un corte de la vía confirmado (capas/cortes.json).'));
    if(doc)box.append(el('p','cb-note','En 30 días, '+fmt(doc)+' de los programados cruzan un corte de la vía documentado pero sin confirmar (capas/cortes.json): se cuentan, y si no circulan salen como «sin dato».'));
    box.append(el('p','cb-note',
      'Tiempo real de Renfe (GTFS-RT, CC BY 4.0). «Sin dato»: trenes programados que el feed nunca informa; no son cancelaciones '
        +'(el feed solo cubre una parte de los trenes). Los porcentajes de cancelados y de retraso se calculan sobre los trenes '
        +'con dato, y solo con 10 o más. Retraso: el último que informa el feed mientras se ve el tren, sobre los trenes con '
        +'retraso informado. Renfe no publica el retraso de Cercanías desde el 18-12-2026: esos días salen como «—», no como '
        +'puntuales.'));
    return box;
  }
  const fmt2=n=>n===null||n===undefined?'—':new Intl.NumberFormat('es-ES',{maximumFractionDigits:2}).format(n);
  const eur=n=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(n);
  const PRODUCTO={'AVE':'Renfe-AVE','AVE Euromed':'Renfe-AVE','Avlo':'Renfe-AVLO','iryo':'Iryo','OUIGO':'OUIGO'};
  // Orden: Málaga/Granada antes que Sevilla (Córdoba está en los dos; manda el otro extremo de la ruta).
  const COR_ORDER=['Madrid-Málaga/Granada','Madrid-Alicante','Madrid-Valencia','Madrid-Barcelona','Madrid-Sevilla'];
  function cnmcOf(r){
    if(!CN||r.fam!=='Alta velocidad'||r.o===null||r.d===null)return null;
    const o=ST[r.o].n,d=ST[r.d].n,mad=/^Madrid/.test(o)?d:/^Madrid/.test(d)?o:null;if(!mad||/^Madrid/.test(mad))return null;
    const cor=COR_ORDER.find(k=>CN.corredor_regex[k]&&new RegExp(CN.corredor_regex[k],'i').test(mad));if(!cor)return null;
    const c=CN.corredores.find(x=>x.corredor===cor),opd=c?.ult4.operadores[r.op];if(!opd)return null;
    const prod=PRODUCTO[r.marca],tr=CN.trayecto_de[cor],pr=CN.precio_2025.find(x=>x.trayecto===tr);
    return {corredor:cor,viajeros:opd.viajeros,cuota:opd.cuota,ocupacion:opd.ocupacion,producto:prod?.replace('Renfe-',''),precio:prod&&pr?pr[prod]:null};
  }

  /* ── arranque ── */
  async function start(){
    try{const r=await fetch('capas/rutas.json',{cache:'no-cache'});if(!r.ok)throw new Error(r.status);R=await r.json();}
    catch{$('#ref').textContent='No se han podido cargar las rutas.';$('#tbody').replaceChildren();const p=el('p','cb-empty','No se han podido cargar los datos de las rutas. Recarga la página.');$('#tabla').append(p);return;}
    ST=R.estaciones;
    const faltan=[];
    try{const c=await fetch('capas/cnmc.json',{cache:'no-cache'});if(!c.ok)throw new Error(c.status);CN=await c.json();}catch{CN=null;faltan.push('los de la CNMC (viajeros, ocupación y precio)');}
    try{const c=await fetch('capas/retrasos.json',{cache:'no-cache'});if(!c.ok)throw new Error(c.status);RET=await c.json();}catch{RET=null;faltan.push('los de cancelaciones y retrasos');}
    // Aviso si la semana de referencia cae en un periodo de servicio reducido (capas/cortes.json · servicio_reducido).
    try{const c=await fetch('capas/cortes.json',{cache:'no-cache'});if(!c.ok)throw new Error(c.status);
      const av=(await c.json()).cortes.map(x=>x.servicio_reducido).filter(a=>a&&a.desde<=R.referencia.domingo&&a.hasta>=R.referencia.semana);
      $('#avisos').replaceChildren(...av.map(a=>{const p=el('p','rt-aviso');p.append(el('strong',null,a.titulo),' '+a.texto);return p;}));$('#avisos').hidden=!av.length;
    }catch{faltan.push('los avisos de servicio reducido');}
    // En Cercanías la línea (C1, R2…) ya está en la columna Servicio: el título solo lleva los extremos, para que quepa en una línea.
    rows=R.rutas.map(r=>{const o=ST[r.o]?.n,d=ST[r.d]?.n;const title=r.fam==='Cercanías'?(o&&d?o+' – '+d:r.linea):o+' → '+d;
      return {...r,_title:title,_name:r.fam==='Cercanías'?r.marca+' '+r.nuc:o+' → '+d+' ('+r.marca+')',_sub:r.fam==='Cercanías'?r.marca+' · Cercanías '+r.nuc:r.marca+' · '+r.op,
        _search:norm([title,r.marca,r.nuc,r.linea,r.op,...r.num,...r.est.map(i=>ST[i].n)].join(' ')),_cnmc:cnmcOf(r)};});
    fillSelect(F.cor,CN?CN.corredores.map(c=>c.corredor):[]);
    $('#ref').replaceChildren('Semana de referencia: ',el('strong',null,date(R.referencia.semana)+' – '+date(R.referencia.domingo)),
      semanaTipo()?'':' (con festivos nacionales: no es una semana tipo)',
      '. Laborable: '+longDate(R.referencia.laborable)+'. Datos generados el '+date(R.generado)+'.',
      faltan.length?el('strong',null,' No se han podido cargar algunos datos: '+faltan.join(' y ')+'. Recarga la página.'):'');
    fillSelect(F.op,uniq(rows.map(r=>r.op)));fillSelect(F.emp,uniq(rows.map(r=>r.emp)));
    fillSelect(F.fam,FAM_ORDER.filter(f=>rows.some(r=>r.fam===f)));fillSelect(F.nuc,uniq(rows.map(r=>r.nuc)));
    fillSelect(F.via,['Alta velocidad','Mixta','Convencional','Sin dato (Cercanías)','Sin trazado'].filter(v=>rows.some(r=>viaTipo(r)===v)));
    fillSelect(F.ancho,['Ibérico','Estándar','Métrico','Mixto','Varios anchos','Sin determinar','Sin trazado'].filter(v=>rows.some(r=>viaAncho(r)===v)));
    fillSelect(F.elec,['Electrificada','Parcialmente','Sin electrificar','Sin dato','Sin trazado'].filter(v=>rows.some(r=>viaElec(r)===v)));fillSelect(F.ca,uniq(ST.map(s=>s.ca)));
    // Estado desde el hash (enlace compartido).
    const h=readHash();
    for(const k of ['op','emp','fam','nuc','ca','via','ancho','elec','cor'])if(h[k])F[k].value=h[k];
    dependentOptions();if(h.marca)F.marca.value=h.marca;if(h.pr)F.pr.value=h.pr;
    if(h.q)F.q.value=h.q;if(h.min)F.min.value=h.min;if(h.activas==='0')F.activas.checked=false;
    if(VIEWS[h.t]){tab=h.t;document.querySelector('[name=rt-tab][value='+tab+']').checked=true;}
    if(h.s){const m=/^(\w+)([+-])$/.exec(h.s);if(m&&COLS.some(c=>c.key===m[1]&&!c.nosort))sort={key:m[1],dir:m[2]==='-'?-1:1};}
    let t;F.q.addEventListener('input',()=>{clearTimeout(t);t=setTimeout(apply,150);});
    for(const k of ['op','emp','marca','nuc','pr','via','ancho','elec','cor','min','activas'])F[k].addEventListener('change',apply);
    F.fam.addEventListener('change',()=>{dependentOptions();apply();});F.ca.addEventListener('change',()=>{dependentOptions();apply();});
    $('#filters').addEventListener('submit',e=>e.preventDefault());
    $('#filters').addEventListener('reset',()=>setTimeout(()=>{F.activas.checked=true;sort={key:'sem',dir:-1};dependentOptions();apply();}));
    stickyBar();apply();
    // «#t=viaje» a secas (menú principal): además de elegir la pestaña, lleva a la tabla. Con filtros es un enlace compartido y se queda arriba.
    const aTabla=()=>{const v=/^#t=(\w+)$/.exec(location.hash)?.[1],i=VIEWS[v]&&document.querySelector('[name=rt-tab][value='+v+']');if(!i)return;
      if(!i.checked){i.checked=true;i.dispatchEvent(new Event('change'));}$('.rt-table-sec').scrollIntoView({behavior:'instant'});};
    // Otro enlace compartido (o «Atrás») en esta misma pestaña: se vuelve a leer entero.
    addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(/^t=\w+$/.test(h))aTabla();else if(!h||h.includes('='))location.reload();});
    if(performance.getEntriesByType('navigation')[0]?.type==='navigate')aTabla();
  }
  start();
})();
