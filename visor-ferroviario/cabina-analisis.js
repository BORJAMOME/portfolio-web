/* Análisis de la oferta (cabina-analisis.html): piezas comunes, simulador de capitales y arranque.
   El resto de la página: cabina-analisis-modelo.js (cálculos sin DOM), -geo.js (mapa gris, trazados y altitudes), -carrera.js, -rutas.js (los rodeos), -trenes.js (paradas, hora
   punta, ida y vuelta), -mapa.js (tramos y comunidades) y -demanda.js, que añaden sus secciones a AN.secciones. Datos: capas/analisis*.json (tools/build-cabina-analisis.mjs).
   Sin estilos en línea (CSP): anchos con CSSOM y SVG con atributos. */
(function(){
  'use strict';
  const nf=new Intl.NumberFormat('es-ES'),pf=new Intl.NumberFormat('es-ES',{maximumFractionDigits:1}),p0=new Intl.NumberFormat('es-ES',{maximumFractionDigits:0});
  const fmt=n=>n===null||n===undefined||!Number.isFinite(n)?'—':nf.format(Math.round(n)),f1=n=>n===null||n===undefined?'—':pf.format(n);
  const $=s=>document.querySelector(s),SVGNS='http://www.w3.org/2000/svg';
  function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined&&text!==null)e.textContent=text;return e;}
  function svg(name,attrs={},text){const e=document.createElementNS(SVGNS,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;}
  const pad=n=>String(n).padStart(2,'0'),hm=m=>m===null||m===undefined?'—':pad(Math.floor(m/60)%24)+':'+pad(Math.round(m)%60);
  const dur=m=>{if(m===null||m===undefined)return '—';m=Math.round(m);const h=Math.floor(m/60),r=m%60;return h?h+' h'+(r?' '+pad(r):''):r+' min';};
  const mill=n=>n>=1e5?pf.format(Math.round(n/1e5)/10)+' M':fmt(n);
  const longDate=iso=>new Date(iso+'T12:00:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const plural=(n,a,b)=>fmt(n)+' '+(Math.round(n)===1?a:b);
  const TIPO={'Alta velocidad':'av','Mixta':'mx','Convencional':'cv'};

  const visorHash=/^#(%7B|\{)/i.test(location.hash)?location.hash:'';   // solo el estado del mapa; «#red» es una sección de esta página
  for(const a of [$('#back'),$('#back-foot')])a.href='index.html'+visorHash;

  /* ── piezas (las mismas de la Cabina) ── */
  const note=t=>el('p','cb-note',t);
  function hbars(items,{format=fmt,classes=[],max}={}){
    const M=max||Math.max(1,...items.map(i=>i.values.reduce((a,b)=>a+b,0))),ul=el('ul','hb');
    for(const it of items){
      const li=el('li',it.hi?'hi':it.cls||null),lab=el('span','lab',it.label);lab.title=it.label;
      const track=el('span','track');track.setAttribute('aria-hidden','true');
      it.values.forEach((v,i)=>{if(!v)return;const s=el('span','seg s'+i+(classes[i]?' '+classes[i]:'')+(it.segCls?' '+it.segCls:''));s.style.width=(100*v/M)+'%';track.append(s);});
      const val=el('span','val',format(it.shown??it.values.reduce((a,b)=>a+b,0)));if(it.extra)val.append(el('small',null,it.extra));
      li.append(lab,track,val);ul.append(li);
    }
    return ul;
  }
  function legend(entries){const ul=el('ul','legend');for(const [cls,text] of entries){const li=el('li');li.append(el('i',cls),text);ul.append(li);}return ul;}
  function table(cols,rows,{caption}={}){
    const wrap=el('div','tbl-wrap'),t=el('table');if(caption)t.append(el('caption',null,caption));
    const cls=c=>[c.n?'n':'',c.opt?'opt':''].join(' ').trim()||null;
    const tr=el('tr');for(const c of cols){const th=el('th',cls(c),c.label);th.scope='col';tr.append(th);}
    const thead=el('thead');thead.append(tr);t.append(thead);const tb=el('tbody');
    for(const r of rows){const row=el('tr');for(const c of cols){const td=el('td',cls(c)),v=c.get?c.get(r):r[c.key];td.textContent=v===null||v===undefined?'—':(c.n&&typeof v==='number'?fmt(v):v);row.append(td);}tb.append(row);}
    t.append(tb);wrap.append(t);return wrap;
  }
  function dataTable(cols,rows,caption){
    const d=el('details','cb-data');
    const box=el('div',rows.length>15?'an-scroll':null);
    if(rows.length>15){box.tabIndex=0;box.setAttribute('role','region');box.setAttribute('aria-label',caption||'Datos del gráfico');}
    box.append(table(cols,rows,{caption}));
    d.append(el('summary',null,'Ver los datos'),box);
    return d;
  }
  function responsive(container,draw,label){
    const host=el('div');host.setAttribute('role','img');host.setAttribute('aria-label',label);container.append(host);
    let w=0;const paint=(force)=>{const nw=Math.max(280,Math.floor(host.clientWidth||container.clientWidth||600));if(nw===w&&!force)return;w=nw;host.replaceChildren(draw(w));};
    new ResizeObserver(()=>paint()).observe(host);paint();
    return {repaint:()=>paint(true),setLabel:t=>host.setAttribute('aria-label',t)};
  }
  const niceMax=v=>{const p=10**Math.floor(Math.log10(v||1)),s=v/p;return (s<=1?1:s<=2?2:s<=2.5?2.5:s<=5?5:10)*p;};
  const ticks=(max,n=5)=>{const st=niceMax(max/n);const out=[];for(let v=0;v<=max+1e-9;v+=st)out.push(Math.round(v*1000)/1000);return out;};
  function range(id,{label,min,max,step,value,unit,scale}){
    const box=el('div','an-ctrl'),lab=el('label'),out=el('output');lab.htmlFor=id;out.htmlFor=id;out.id=id+'-o';
    lab.append(el('span',null,label),out);const inp=el('input');Object.assign(inp,{type:'range',id,min,max,step,value});
    inp.setAttribute('aria-describedby',id+'-o');const sc=el('div','an-scale');sc.append(el('span',null,scale[0]),el('span',null,scale[1]));
    const show=()=>{out.textContent=typeof unit==='function'?unit(+inp.value):nf.format(+inp.value)+' '+unit;inp.setAttribute('aria-valuetext',out.textContent);};show();inp.addEventListener('input',show);
    box.append(lab,inp,sc);return {box,inp};
  }

  /* ── Piezas nuevas ── */
  const CORTO={'Coruña, A':'A Coruña','Alacant/Alicante':'Alicante','Castelló de la Plana/Castellón de la Plana':'Castellón','Pamplona/Iruña':'Pamplona','Donostia/San Sebastián':'San Sebastián'};
  const ciudad=n=>CORTO[n]||n;
  const estacion=n=>n.replace('-Puerta de Atocha-Almudena Grandes','-Atocha').replace('-Clara Campoamor','').replace(' Delicias','').replace('-Pirineus','').replace('/Alacant-Terminal','');
  const rutaCorta=n=>n.split(' → ').map(estacion).join(' → ');
  const pct=v=>p0.format(v)+'\u00a0%',signo=v=>(v>0?'+':v<0?'−':'')+fmt(Math.abs(v));
  /* + en verde y − en rojo: la misma regla de todo el manual (manual-estudio/menu.js). */
  const signar=(e,t=e.textContent)=>{const c=window.MEMenu&&MEMenu.signo?MEMenu.signo(t):'';if(c)e.classList.add(c);return e;};
  /* Aviso junto al ratón: se coloca dentro de su caja (position:relative) y no se sale por los lados. */
  function aviso(caja){
    const t=el('div','an-tip');t.hidden=true;caja.append(t);
    return {pon(x,y,lineas){t.replaceChildren(...lineas.map((l,i)=>el(i?'span':'strong',null,l)));t.hidden=false;
        const w=t.offsetWidth,h=t.offsetHeight,W=caja.clientWidth;t.style.left=Math.max(4,Math.min(W-w-4,x-w/2))+'px';t.style.top=(y-h-14<0?y+18:y-h-14)+'px';},
      quita(){t.hidden=true;},el:t};
  }
  /* Valores al pasar el ratón (o tocar): tip(nodo, líneas) los apunta y conTip(caja) los enseña en todo lo que haya dentro, también lo que se repinte. */
  const TIPS=new WeakMap(),tip=(n,lineas)=>{TIPS.set(n,lineas);n.setAttribute('data-tip','');return n;};
  function conTip(caja){
    caja.classList.add('an-rel');const a=aviso(caja);let ult=null;
    const ve=e=>{const n=e.target.closest&&e.target.closest('[data-tip]'),l=n&&TIPS.get(n);if(ult)ult.classList.remove('an-hot');ult=l?n:null;if(!l)return a.quita();n.classList.add('an-hot');
      const r=caja.getBoundingClientRect();if(!a.el.isConnected)caja.append(a.el);a.pon(e.clientX-r.left,e.clientY-r.top,l);};
    caja.addEventListener('pointermove',ve);caja.addEventListener('pointerdown',ve);caja.addEventListener('pointerleave',()=>{if(ult)ult.classList.remove('an-hot');ult=null;a.quita();});
    return caja;
  }
  function lista(id,label,opciones,valor){
    const box=el('div','an-field'),lab=el('label',null,label),s=el('select');s.id=id;lab.htmlFor=id;
    const pon=(ops,v)=>{s.replaceChildren(...ops.map(o=>{if(o.grupo){const g=el('optgroup');g.label=o.grupo;for(const x of o.ops)g.append(opt(x));return g;}return opt(o);}));if(v!==undefined)s.value=String(v);if(s.selectedIndex<0)s.selectedIndex=0;};
    const opt=([v,t])=>{const o=el('option',null,t);o.value=String(v);return o;};
    pon(opciones,valor);box.append(lab,s);return {box,sel:s,pon,get valor(){return s.value;}};
  }
  function buscador(id,label,ph){const box=el('div','an-field'),lab=el('label',null,label),inp=el('input');inp.type='search';inp.id=id;inp.placeholder=ph;lab.htmlFor=id;box.append(lab,inp);return {box,inp};}
  function segmentos(label,ops,valor,cb){
    const g=el('div','an-seg');g.setAttribute('role','group');g.setAttribute('aria-label',label);
    const pon=v=>g.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===String(v))));
    for(const [v,t] of ops){const b=el('button',null,t);b.type='button';b.dataset.v=v;b.onclick=()=>{pon(v);cb(v);};g.append(b);}
    pon(valor);return {box:g,pon};
  }
  function boton(t,cb,cls='an-reset'){const b=el('button',cls,t);b.type='button';b.onclick=cb;return b;}
  /* Tarjetas de cifra en una línea: número y, al lado, lo que cuenta. */
  function cifras(items){const d=el('div','an-kpis n'+items.length);for(const k of items){const b=el('div','an-kpi'+(k.cls?' '+k.cls:''));b.append(el('strong',null,k.v),el('span',null,k.t));d.append(b);}return d;}
  /* Botón «i»: enseña la explicación sin ocupar sitio. */
  function info(card,titulo,cuerpo){
    const id=card.id+'-info',b=el('button','an-i','i'),p=el('div','an-info');b.type='button';b.setAttribute('aria-label',titulo);b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls',id);
    p.id=id;p.hidden=true;p.append(el('h4',null,titulo),...cuerpo);
    const pon=v=>{p.hidden=!v;b.setAttribute('aria-expanded',String(v));};
    b.onclick=()=>pon(p.hidden);card.addEventListener('keydown',e=>{if(e.key==='Escape'&&!p.hidden){pon(false);b.focus();}});
    document.addEventListener('click',e=>{if(!p.hidden&&!p.contains(e.target)&&e.target!==b)pon(false);});
    card.classList.add('an-con-i');card.append(b,p);
  }
  /* Tabla blanca con celdas que pueden llevar elementos: col.nodo(fila) devuelve un nodo.
     Con orden={col,baja,alCambiar}, las columnas que tienen ord(fila) se ordenan al pulsar su título. */
  const ordena=(cols,rows,orden)=>{const c=cols.find(x=>x.label===orden.col),s=orden.baja?-1:1,nulo=v=>v===null||v===undefined;
    return !c?rows:[...rows].sort((a,b)=>{const x=c.ord(a),y=c.ord(b);return nulo(x)||nulo(y)?nulo(x)-nulo(y):s*(typeof x==='string'?x.localeCompare(y,'es'):x-y);});};
  function tabla(cols,rows,{caption,alto=false,vacio='Nada cumple los filtros.',orden}={}){
    if(orden)rows=ordena(cols,rows,orden);
    const w=el('div','an-white'+(alto?' an-alta':'')),t=el('table');if(caption)t.append(el('caption','visually-hidden',caption));
    if(alto){w.tabIndex=0;w.setAttribute('role','region');w.setAttribute('aria-label',caption||'Tabla');}
    const cls=c=>[c.n?'n':'',c.opt?'opt':'',c.cls||''].join(' ').trim()||null,tr=el('tr');
    for(const c of cols){const th=el('th',cls(c),orden&&c.ord?null:c.label);th.scope='col';tr.append(th);if(!orden||!c.ord)continue;
      const mia=orden.col===c.label,b=boton(c.label,()=>{const texto=typeof c.ord(rows[0]||{n:''})==='string';orden.baja=mia?!orden.baja:!texto;orden.col=c.label;orden.alCambiar();},'an-ord');
      b.append(el('span','fl',mia?orden.baja?'▼':'▲':'↕'));b.lastChild.setAttribute('aria-hidden','true');th.setAttribute('aria-sort',mia?orden.baja?'descending':'ascending':'none');th.append(b);}
    const h=el('thead');h.append(tr);const b=el('tbody');
    for(const r of rows){const row=el('tr',r._cls||null);for(const c of cols){const td=el('td',cls(c));if(c.nodo)td.append(c.nodo(r));else{const v=c.get?c.get(r):r[c.key];td.textContent=v===null||v===undefined?'—':(c.n&&typeof v==='number'?fmt(v):v);if(c.n)signar(td);}row.append(td);
      }b.append(row);}
    if(!rows.length){const td=el('td',null,vacio);td.colSpan=cols.length;const row=el('tr');row.append(td);b.append(row);}
    t.append(h,b);w.append(t);return w;
  }
  const barra=(partes,max)=>{const t=el('span','an-barra');t.setAttribute('aria-hidden','true');for(const [cls,v] of partes){const s=el('span',cls);s.style.width=(100*v/max)+'%';t.append(s);}return t;};
  const SERV=['Alta velocidad','Avant','Intercity','Regional'];

  /* ══ 1 · Capitales ══ */
  function s1(D){
    const P=D.pares,DEF={n:10,v:120},nom=P.capitales.map(c=>ciudad(c[0])),orden=nom.map((_,i)=>i).sort((a,b)=>nom[a].localeCompare(nom[b],'es')),MAD=P.capitales.findIndex(c=>c[0]==='Madrid');
    const con0=new Set(P.od.map(r=>r[0])),ida=new Map(P.od.map(r=>[r[0]+'>'+r[1],r]));let o=MAD;
    const so=lista('s1-o','Ciudad de origen',orden.filter(i=>con0.has(i)).map(i=>[i,nom[i]]),MAD);
    const r1=range('s1-n',{label:'Trenes al día, como mínimo',min:1,max:50,step:1,value:DEF.n,unit:'trenes',scale:['1','50']});
    const r2=range('s1-v',{label:'Velocidad, como mínimo',min:50,max:200,step:5,value:DEF.v,unit:'km/h',scale:['50 km/h','200 km/h']});
    $('#s1-panel').replaceChildren(so.box,r1.box,r2.box,boton('Volver al inicio',()=>{o=MAD;so.sel.value=String(MAD);r1.inp.value=DEF.n;r2.inp.value=DEF.v;for(const r of [r1,r2])r.inp.dispatchEvent(new Event('input'));}));
    const G=[['g0','Frecuentes y rápidas'],['g1','Frecuentes, pero lentas'],['g2','Rápidas, pero con pocos trenes'],['g3','Ni frecuentes ni rápidas']];
    const c=$('#s1-chart'),out=el('div'),pie=el('div'),res=el('p','visually-hidden');res.setAttribute('aria-live','polite');
    c.replaceChildren(out,res,pie);let abierto=false;
    const draw=()=>{
      const n=+r1.inp.value,v=+r2.inp.value,g=x=>(x.trenes>=n?0:2)+(x.kmh>=v?0:1);
      const todas=P.capitales.map(([x,pob],i)=>{const r=ida.get(o+'>'+i);return {i,n:nom[i],pob,trenes:r?r[2]:0,vuelta:ida.get(i+'>'+o)?.[2]||0,min:r?r[3]:null,recta:r?r[4]:null,kmh:r&&r[3]?Math.round(r[4]/r[3]*60):null};}).filter(x=>x.i!==o),
        con=todas.filter(x=>x.trenes&&x.kmh!==null),sin=todas.filter(x=>!con.includes(x));
      const by=G.map(([cls,t],i)=>{const x=con.filter(q=>g(q)===i).sort((a,b)=>b.trenes-a.trenes||b.kmh-a.kmh);return {cls,t,x,pob:x.reduce((a,q)=>a+q.pob,0),_cls:'an-fila-'+cls};});
      const crit=[`${n} trenes o más · ${v} km/h o más`,`${n} trenes o más · menos de ${v} km/h`,`menos de ${n} trenes · ${v} km/h o más`,`menos de ${n} trenes · menos de ${v} km/h`];
      out.replaceChildren(cifras(by.map(b=>({v:fmt(b.x.length),t:b.t,cls:'k-'+b.cls}))),
        tabla([{label:'Grupo',cls:'an-grupo',nodo:b=>{const d=el('div');d.append(el('strong',null,b.t),el('small',null,crit[by.indexOf(b)]));return d;}},
          {label:'Capitales (trenes al día · km/h)',nodo:b=>{if(!b.x.length)return el('span','an-nada','Ninguna');const u=el('ul','an-chips');for(const q of b.x){const li=el('li');li.append(el('b',null,q.n),' '+q.trenes+' · '+q.kmh);u.append(li);}return u;}},
          {label:'Habitantes',n:true,opt:true,get:b=>mill(b.pob)}],by,{caption:'Capitales de cada grupo desde '+nom[o]}));
      const d=dataTable([{label:'Capital',get:r=>r.n},{label:'Trenes de ida',key:'trenes',n:true},{label:'De vuelta',key:'vuelta',n:true,opt:true},{label:'El más rápido',n:true,get:r=>dur(r.min)},
        {label:'Km en recta',key:'recta',n:true,opt:true},{label:'Km/h en recta',key:'kmh',n:true},{label:'Habitantes',key:'pob',n:true,opt:true}],[...con].sort((a,b)=>b.trenes-a.trenes||b.kmh-a.kmh),'Trenes directos del miércoles desde '+nom[o]);
      d.open=abierto;d.addEventListener('toggle',()=>{if(d.isConnected)abierto=d.open;});
      pie.replaceChildren(note(`Cuentan los trenes directos de un miércoles que salen de ${nom[o]}. La velocidad se mide en línea recta: los km que separan las dos ciudades entre lo que tarda el tren más rápido.`
        +(sin.length?sin.length>14?` Con las otras ${sin.length} capitales de la península no hay tren directo.`:' Sin tren directo: '+sin.map(x=>x.n).sort((a,b)=>a.localeCompare(b,'es')).join(', ')+'.':'')),d);
      res.textContent=`${by[0].x.length} de ${con.length} capitales tienen trenes frecuentes y rápidos desde ${nom[o]}.`;
    };
    so.sel.addEventListener('change',()=>{o=+so.valor;draw();});for(const r of [r1,r2])r.inp.addEventListener('input',draw);
    draw();
  }

  /* Lo que comparten los otros archivos de la página */
  let trenesP=null;const capas=new Map();
  // Una capa se descarga una sola vez, cuando la pide la primera sección que la usa; si falla, se puede volver a pedir.
  const capa=n=>{if(!capas.has(n)){const p=fetch(`capas/${n}.json`,{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error(n);return r.json();});p.catch(()=>capas.delete(n));capas.set(n,p);}return capas.get(n);};
  window.AN={$,el,svg,fmt,f1,p0,pf,nf,dur,hm,mill,plural,pct,signo,signar,ciudad,estacion,rutaCorta,TIPO,note,legend,hbars,dataTable,responsive,niceMax,ticks,range,aviso,tip,conTip,lista,buscador,segmentos,boton,cifras,info,tabla,barra,SERV,
    capa,recorridos:()=>capa('analisis-recorridos'),
    trenes(){return trenesP||(trenesP=capa('analisis-trenes').then(T=>{const t=AN_MODELO.abrir(T);return {T,trenes:t,coste:AN_MODELO.aprende(t)};}));},
    secciones:[[s1,'capitales']],fail};

  /* Un enlace directo a una sección llega antes que los gráficos, que la empujan hacia abajo: se recoloca al pintarlos, salvo que ya se esté leyendo. */
  let tocado=false;for(const e of ['wheel','touchmove','keydown','pointerdown'])addEventListener(e,()=>{tocado=true;},{once:true,passive:true});
  function aSeccion(){const s=!visorHash&&!tocado&&location.hash.length>1&&document.getElementById(location.hash.slice(1));if(s)s.scrollIntoView({behavior:'instant'});}
  function fail(msg){const a=$('#alert');a.hidden=false;a.textContent=msg;}
  document.addEventListener('DOMContentLoaded',()=>{   // los demás archivos (defer) ya han añadido sus secciones
    fetch('capas/analisis.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(async D=>{
      $('#ref').textContent='Un día laborable: '+longDate(D.referencia.laborable)+'. Trenes de viajeros con horario público.';
      // La semana de referencia puede caer en un periodo con menos trenes (capas/cortes.json · servicio_reducido).
      AN.capa('cortes').then(c=>{const S=D.referencia.semana,F=D.referencia.domingo;for(const x of c.cortes){const r=x.servicio_reducido;if(r&&r.desde<=F&&r.hasta>=S)
        $('main').prepend(el('p','an-corte',r.titulo+' '+r.texto.replace(/ En esas rutas.*$/,'')+' Aquí, esas rutas salen con menos trenes de lo habitual.'));}}).catch(()=>{});
      const tareas=[],caidas=[];
      for(const [f,n] of AN.secciones){const mal=e=>{console.error(n,e);caidas.push(n);fail('No se ha podido pintar «'+caidas.join('», «')+'». El resto de la página funciona.');};
        try{const p=f(D);if(p&&p.catch)tareas.push(p.catch(mal));}catch(e){mal(e);}}
      aSeccion();await Promise.all(tareas);aSeccion();
    }).catch(()=>fail('No se han podido cargar los datos del análisis. Recarga la página para reintentar.'));
  });
})();
