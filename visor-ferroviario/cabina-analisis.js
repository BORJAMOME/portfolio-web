/* Análisis de la oferta (cabina-analisis.html): piezas comunes, simuladores de capitales, velocidad, rodeos y densidad, y arranque.
   El resto de la página: cabina-analisis-modelo.js (cálculos sin DOM), -trenes.js (paradas, hora punta, ida y vuelta), -mapa.js y
   -demanda.js, que añaden sus secciones a AN.secciones. Datos: capas/analisis*.json (tools/build-cabina-analisis.mjs).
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
  /* Aviso junto al ratón: se coloca dentro de su caja (position:relative) y no se sale por los lados. */
  function aviso(caja){
    const t=el('div','an-tip');t.hidden=true;caja.append(t);
    return {pon(x,y,lineas){t.replaceChildren(...lineas.map((l,i)=>el(i?'span':'strong',null,l)));t.hidden=false;
        const w=t.offsetWidth,h=t.offsetHeight,W=caja.clientWidth;t.style.left=Math.max(4,Math.min(W-w-4,x-w/2))+'px';t.style.top=(y-h-14<0?y+18:y-h-14)+'px';},
      quita(){t.hidden=true;},el:t};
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
  /* Tabla blanca con celdas que pueden llevar elementos: col.nodo(fila) devuelve un nodo. */
  function tabla(cols,rows,{caption,alto=false,vacio='Nada cumple los filtros.'}={}){
    const w=el('div','an-white'+(alto?' an-alta':'')),t=el('table');if(caption)t.append(el('caption','visually-hidden',caption));
    if(alto){w.tabIndex=0;w.setAttribute('role','region');w.setAttribute('aria-label',caption||'Tabla');}
    const cls=c=>[c.n?'n':'',c.opt?'opt':'',c.cls||''].join(' ').trim()||null,tr=el('tr');
    for(const c of cols){const th=el('th',cls(c),c.label);th.scope='col';tr.append(th);}
    const h=el('thead');h.append(tr);const b=el('tbody');
    for(const r of rows){const row=el('tr',r._cls||null);for(const c of cols){const td=el('td',cls(c));if(c.nodo)td.append(c.nodo(r));else{const v=c.get?c.get(r):r[c.key];td.textContent=v===null||v===undefined?'—':(c.n&&typeof v==='number'?fmt(v):v);}row.append(td);}b.append(row);}
    if(!rows.length){const td=el('td',null,vacio);td.colSpan=cols.length;const row=el('tr');row.append(td);b.append(row);}
    t.append(h,b);w.append(t);return w;
  }
  const barra=(partes,max)=>{const t=el('span','an-barra');t.setAttribute('aria-hidden','true');for(const [cls,v] of partes){const s=el('span',cls);s.style.width=(100*v/max)+'%';t.append(s);}return t;};
  const SERV=['Alta velocidad','Avant','Intercity','Regional'];

  /* ══ 1 · Capitales ══ */
  function s1(D){
    const C=D.capitales,DEF={n:10,v:120},con=C.filter(x=>x.trenes&&x.kmh_recta!==null);
    const r1=range('s1-n',{label:'Trenes al día, como mínimo',min:1,max:50,step:1,value:DEF.n,unit:'trenes',scale:['1','50']});
    const r2=range('s1-v',{label:'Velocidad, como mínimo',min:50,max:200,step:5,value:DEF.v,unit:'km/h',scale:['50 km/h','200 km/h']});
    $('#s1-panel').replaceChildren(r1.box,r2.box,boton('Volver al inicio',()=>{r1.inp.value=DEF.n;r2.inp.value=DEF.v;for(const r of [r1,r2])r.inp.dispatchEvent(new Event('input'));}));
    const G=[['g0','Frecuentes y rápidas'],['g1','Frecuentes, pero lentas'],['g2','Rápidas, pero con pocos trenes'],['g3','Ni frecuentes ni rápidas']];
    const c=$('#s1-chart'),out=el('div'),res=el('p','visually-hidden');res.setAttribute('aria-live','polite');
    const sin=C.filter(x=>!con.includes(x));
    c.replaceChildren(out,res,note('Cuentan los trenes directos de un miércoles. La velocidad se mide en línea recta: los km que separan las dos ciudades entre lo que tarda el tren más rápido.'+(sin.length?' Sin tren directo: '+sin.map(x=>ciudad(x.n)).join(', ')+'.':'')),
      dataTable(
        [{label:'Capital',get:r=>ciudad(r.n)},{label:'Trenes desde Madrid',key:'trenes',n:true},{label:'El más rápido',get:r=>dur(r.min)},
          {label:'Km en recta',key:'recta',n:true,opt:true},{label:'Km/h en recta',key:'kmh_recta',n:true},
          {label:'Población',key:'pob',n:true,opt:true}],
        C,'Trenes directos del miércoles entre Madrid y cada capital'));
    const draw=()=>{
      const n=+r1.inp.value,v=+r2.inp.value,g=x=>(x.trenes>=n?0:2)+(x.kmh_recta>=v?0:1);
      const by=G.map(([cls,t],i)=>{const x=con.filter(q=>g(q)===i).sort((a,b)=>b.trenes-a.trenes||b.kmh_recta-a.kmh_recta);return {cls,t,x,pob:x.reduce((a,q)=>a+q.pob,0),_cls:'an-fila-'+cls};});
      const crit=[`${n} trenes o más · ${v} km/h o más`,`${n} trenes o más · menos de ${v} km/h`,`menos de ${n} trenes · ${v} km/h o más`,`menos de ${n} trenes · menos de ${v} km/h`];
      out.replaceChildren(cifras(by.map(b=>({v:fmt(b.x.length),t:b.t,cls:'k-'+b.cls}))),
        tabla([{label:'Grupo',cls:'an-grupo',nodo:b=>{const d=el('div');d.append(el('strong',null,b.t),el('small',null,crit[by.indexOf(b)]));return d;}},
          {label:'Capitales (trenes al día · km/h)',nodo:b=>{if(!b.x.length)return el('span','an-nada','Ninguna');const u=el('ul','an-chips');for(const q of b.x){const li=el('li');li.append(el('b',null,ciudad(q.n)),' '+q.trenes+' · '+q.kmh_recta);u.append(li);}return u;}},
          {label:'Habitantes',n:true,opt:true,get:b=>mill(b.pob)}],by,{caption:'Capitales de cada grupo'}));
      res.textContent=`${by[0].x.length} de ${con.length} capitales tienen trenes frecuentes y rápidos.`;
    };
    for(const r of [r1,r2])r.inp.addEventListener('input',draw);
    draw();
  }

  /* ══ 2 · Velocidad ══ */
  function s2(D){
    const V=D.velocidad,TODAS=V.rutas,DEF=120,vmax=Math.ceil(Math.max(...TODAS.map(r=>r.kmh))/10)*10+5,vmin=Math.floor(Math.min(...TODAS.map(r=>r.kmh))/10)*10;
    let goal=DEF,fam='',R=TODAS,sel=TODAS.find(r=>/^Madrid.*A Coruña$/.test(r.n))||TODAS.find(r=>/^Madrid.*Barcelona-Sants$/.test(r.n))||TODAS[0],puntos=[];
    const r=range('s2-v',{label:'Tu tren va a',min:Math.max(40,vmin),max:210,step:5,value:DEF,unit:'km/h',scale:[Math.max(40,vmin)+' km/h','210 km/h']});
    const fs=lista('s2-f','Servicio',[['','Todos'],...SERV.map(f=>[f,f])],''),
      ops=()=>
        SERV.filter(f=>!fam||f===fam).map(f=>
          ({grupo:f,
            ops:TODAS.map((x,i)=>[i,x]).filter(([,x])=>x.fam===f).sort((a,b)=>a[1].n.localeCompare(b[1].n,'es')).map(([i,x])=>
              [i,rutaCorta(x.n)+' · '+x.marca])})).filter(g=>
          g.ops.length);
    const rs=lista('s2-r','Ruta para la carrera',ops(),TODAS.indexOf(sel));
    $('#s2-panel').replaceChildren(r.box,fs.box,rs.box);
    const c=$('#s2-chart'),carrera=el('div','an-carrera'),caja=el('div','an-rel'),res=el('p','an-read');res.setAttribute('aria-live','polite');
    c.replaceChildren(el('h3',null,'La carrera: tu tren contra uno de verdad'),carrera,
      el('h3','an-sep','Todas las rutas, de la más lenta a la más rápida'),
      el('p','sub',
        'Cada punto es una ruta. A la derecha de la raya, las que ganan a tu tren. Pasa el ratón para ver cuál es y pulsa para ponerla en la carrera.'),
      caja,res);
    const TT=[['Alta velocidad','Vía de alta velocidad'],['Mixta','Vía mixta: un trozo de cada una'],['Convencional','Vía convencional']];
    const chart=responsive(caja,w=>{
      const L=8,Rm=10,rad=w<520?3:4,X=v=>L+(w-L-Rm)*(v-vmin)/(vmax-vmin),paso=2*rad+1,filas=[];puntos=[];let y=22;
      for(const [t,nom] of TT){const rows=R.filter(x=>x.tipo===t);if(!rows.length)continue;const col=new Map();
        for(const p of [...rows].sort((a,b)=>a.kmh-b.kmh)){const k=Math.round(X(p.kmh)/paso);if(!col.has(k))col.set(k,[]);col.get(k).push(p);}
        const alto=Math.max(3,...[...col.values()].map(a=>a.length))*paso+46;filas.push({t,nom,rows,y,alto});
        for(const [k,ps] of col)ps.forEach((p,i)=>puntos.push({p,x:k*paso,y:y+alto-10-i*paso}));y+=alto+8;}
      const H=y+20,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart an-pts','aria-hidden':'true'});
      s.append(svg('rect',{x:X(goal),y:14,width:Math.max(0,w-Rm-X(goal)),height:H-36,class:'gana'}));
      for(let t=Math.ceil(vmin/20)*20;t<=vmax;t+=w<520?40:20)s.append(svg('text',{x:X(t),y:H-4,'text-anchor':'middle'},t+(t+20>vmax||w>=520&&t+20>vmax?' km/h':'')));
      for(const f of filas){
        const g=f.rows.filter(x=>x.kmh>goal).length;
        s.append(svg('text',{x:L,y:f.y+12,class:'lab an-halo'},f.nom),
          svg('text',{x:L,y:f.y+28,class:'an-halo'},
            `Ganan ${g} de ${f.rows.length} · la típica va a ${fmt(AN_MODELO.med(f.rows.map(x=>x.kmh)))} km/h`),
          svg('line',{x1:L,x2:w-Rm,y1:f.y+f.alto-10+rad+2,y2:f.y+f.alto-10+rad+2,class:'axis'}));
      }
      for(const q of puntos)s.append(svg('circle',{cx:q.x.toFixed(1),cy:q.y.toFixed(1),r:q.p===sel?rad+2.5:rad,class:'pt-'+TIPO[q.p.tipo]+(q.p.kmh>goal?'':' out')+(q.p===sel?' sel':'')}));
      s.append(svg('line',{x1:X(goal),x2:X(goal),y1:14,y2:H-20,class:'goal'}),svg('text',{x:Math.min(w-58,Math.max(58,X(goal))),y:10,'text-anchor':'middle',class:'v'},'Tu tren: '+goal+' km/h'));
      return s;
    },'Rutas repartidas por su velocidad, en tres filas según el tipo de vía');
    const tip=aviso(caja),cerca=e=>{const b=caja.querySelector('svg').getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;let m=null,md=18*18;for(const q of puntos){const d=(q.x-x)**2+(q.y-y)**2;if(d<md){md=d;m=q;}}return m;};
    caja.addEventListener('pointermove',e=>{const m=cerca(e);caja.classList.toggle('an-mano',!!m);if(!m)return tip.quita();tip.pon(m.x,m.y,[rutaCorta(m.p.n),`${m.p.marca} · ${m.p.kmh} km/h de media`,`${fmt(m.p.km)} km en ${dur(m.p.min)} · ${plural(m.p.trenes,'tren','trenes')} al día`]);});
    caja.addEventListener('pointerleave',()=>tip.quita());
    caja.addEventListener('click',e=>{const m=cerca(e);if(m){sel=m.p;rs.sel.value=String(TODAS.indexOf(sel));draw();}});
    const draw=()=>{
      goal=+r.inp.value;chart.repaint();
      const tuyo=sel.km/goal*60,M=Math.max(tuyo,sel.min),dif=Math.round(sel.min)-Math.round(tuyo),fila=(t,min,v,cls)=>{const d=el('div','an-corre');d.append(el('span','nm',t),barra([[cls,min]],M),el('span','v',dur(min)+' · '+fmt(v)+' km/h'));return d;};
      carrera.replaceChildren(el('p','an-ruta',rutaCorta(sel.n)+' · '+fmt(sel.km)+' km de vía'),fila('Hoy ('+sel.marca+')',sel.min,sel.kmh,'c-'+TIPO[sel.tipo]),fila('Tu tren',tuyo,goal,'c-ctx'),
        el('p','an-result',Math.abs(dif)<1?'Empate: hoy ya va a esa velocidad.':dif>0?`Gana tu tren: llegaría ${dur(dif)} antes que el de hoy.`:`Gana el de hoy: llega ${dur(-dif)} antes que tu tren.`));
      const ok=R.filter(x=>x.kmh>goal).length;res.replaceChildren('A ',el('strong',null,goal+' km/h'),', tu tren pierde contra ',el('strong',null,`${ok} de ${R.length}`),' rutas y gana al resto.');
    };
    r.inp.addEventListener('input',draw);rs.sel.addEventListener('change',()=>{sel=TODAS[+rs.valor];draw();});
    fs.sel.addEventListener('change',()=>{fam=fs.valor;R=TODAS.filter(x=>!fam||x.fam===fam);if(!R.includes(sel))sel=[...R].sort((a,b)=>b.trenes-a.trenes)[0];rs.pon(ops(),TODAS.indexOf(sel));draw();});
    draw();
    c.append(note('Es la velocidad media de una estación a otra, con las paradas incluidas: km de vía entre lo que tarda el tren. Es de alta velocidad la ruta que hace por esa vía el 80 % de sus km o más; convencional, menos del 20 %.'),
      dataTable(
        [{label:'Ruta',key:'n'},{label:'Marca',key:'marca',opt:true},{label:'Vía',key:'tipo'},{label:'Km',key:'km',n:true},
          {label:'Duración',get:x=>dur(x.min),opt:true},{label:'Km/h',key:'kmh',n:true},
          {label:'Trenes al día',key:'trenes',n:true,opt:true}],
        TODAS,'Velocidad media de cada ruta (un sentido)'));
  }

  /* ══ 3 · Rodeos ══ */
  function rodeo(D){
    const L=D.rodeo.lista.map(x=>({...x,mas:x.kmh?(x.km-x.recta)/x.kmh*60:null})),F={fam:'',tipo:'',dist:'',min:3,orden:'mas',q:''};
    let sel=null;
    const sin=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
    const dib=$('#c-rodeo'),c=$('#c-rodeo-tabla'),fig=el('div'),txt=el('p','an-read'),tb=el('div'),cab=el('p','an-read');cab.setAttribute('aria-live','polite');txt.setAttribute('aria-live','polite');
    dib.replaceChildren(el('h3',null,'El mismo viaje, por el aire y por la vía'),txt,fig);
    /* Curva cuya longitud es la de la vía si la recta mide «ancho»: onda y = A·sen(2πnx/ancho), con A buscada por bisección. */
    const onda=(ancho,razon,n)=>{const largo=A=>{let s=0,px=0,py=0;for(let i=1;i<=240;i++){const x=ancho*i/240,y=A*Math.sin(2*Math.PI*n*i/240);s+=Math.hypot(x-px,y-py);px=x;py=y;}return s;};let a=0,b=ancho;for(let i=0;i<40;i++){const m=(a+b)/2;largo(m)<ancho*razon?a=m:b=m;}return a;};
    const ch=responsive(fig,w=>{
      const x0=14,W=w-28,[n,A]=(()=>{if(!sel)return [1,0];for(let k=w<520?1.5:2.5;;k+=1){const a=onda(W,sel.km/sel.recta,k);if(a<=62||k>12)return [k,a];}})(),yc=A+38,H=2*A+76,s=svg('svg',{viewBox:`0 0 ${w} ${H}`,width:w,height:H,class:'svgchart an-rodeo','aria-hidden':'true'});if(!sel)return s;
      let d='';for(let i=0;i<=240;i++)d+=(i?'L':'M')+(x0+W*i/240).toFixed(1)+','+(yc-A*Math.sin(2*Math.PI*n*i/240)).toFixed(1);
      const [o,f]=sel.n.split(' → ').map(estacion);
      s.append(svg('path',{d,class:'via'}),svg('line',{x1:x0,x2:x0+W,y1:yc,y2:yc,class:'recta'}),svg('circle',{cx:x0,cy:yc,r:6,class:'dot'}),svg('circle',{cx:x0+W,cy:yc,r:6,class:'dot'}),
        svg('text',{x:2,y:14,class:'lab'},o),svg('text',{x:w-2,y:14,'text-anchor':'end',class:'lab'},f));return s;
    },'La línea recta y la vía entre las dos estaciones: la curva mide, a escala, lo que recorre el tren');
    dib.append(legend([['lg-recta','En línea recta'],['lg-via','Por la vía (a escala: si estiras la curva, mide sus km)']]));
    const f1s=lista('r-f','Servicio',[['','Todos'],...SERV.map(f=>[f,f])],''),f2=lista('r-t','Vía',[['','Todas'],['Alta velocidad','Alta velocidad'],['Mixta','Mixta'],['Convencional','Convencional']],''),
      f3=lista('r-d','Distancia en recta',[['','Todas'],['50-150','50–150 km'],['150-300','150–300 km'],['300-9999','Más de 300 km']],''),f4=lista('r-m','Trenes al día',[[1,'Todas'],[3,'3 o más'],[5,'5 o más'],[10,'10 o más']],3),
      f5=lista('r-o','Ordenar por',[['mas','Más rodeo'],['menos','Más directas'],['min','Más minutos de más'],['trenes','Más trenes']],'mas'),f6=buscador('r-q','Buscar','Estación o marca');
    const tools=el('div','an-tools');tools.append(...[f1s,f2,f3,f4,f5,f6].map(x=>x.box));
    c.replaceChildren(tools,cab,tb);
    const elige=x=>{sel=x;ch.repaint();const extra=x.km-x.recta;
      txt.replaceChildren('Entre ',el('strong',null,rutaCorta(x.n).replace(' → ',' y ')),' hay ',el('strong',null,fmt(x.recta)+' km'),
        ' en línea recta. El tren hace ',el('strong',null,fmt(x.km)+' km'),`: por cada 100 km de pájaro, ${fmt(100*x.km/x.recta)} de tren.`,
        ...(x.mas&&extra>0?[' Ese rodeo le cuesta unos ',el('strong',null,dur(x.mas)),'.']:[]));
      tb.querySelectorAll('tr').forEach(t=>t.classList.toggle('an-sel',t.dataset&&t.dataset.i===String(L.indexOf(x))));};
    const draw=()=>{
      const [a,b]=F.dist?F.dist.split('-').map(Number):[0,1e9],q=sin(F.q.trim());
      const rows=L.filter(x=>(!F.fam||x.fam===F.fam)&&(!F.tipo||x.tipo===F.tipo)&&x.recta>=a&&x.recta<b&&x.trenes>=F.min&&(!q||sin(x.n+' '+x.marca).includes(q)))
        .sort({mas:(x,y)=>y.exceso-x.exceso,menos:(x,y)=>x.exceso-y.exceso,min:(x,y)=>(y.mas||0)-(x.mas||0),trenes:(x,y)=>y.trenes-x.trenes}[F.orden]);
      const M=100+Math.max(20,...rows.map(x=>x.exceso)),med=AN_MODELO.med(rows.map(x=>x.exceso));
      cab.replaceChildren(...(rows.length?[el('strong',null,plural(rows.length,'ruta','rutas')),'. La típica hace ',el('strong',null,fmt(100+med)+' km'),' por cada 100 en línea recta.']:['Ninguna ruta cumple los filtros.']));
      const t=tabla([{label:'Ruta',nodo:x=>boton(rutaCorta(x.n),()=>elige(x),'an-link')},{label:'Servicio',get:x=>x.marca,opt:true},
        {label:'Por cada 100 km en recta',cls:'an-c-barra',nodo:x=>{const d=el('div','an-celda');d.append(barra([['c-ctx',100],['c-extra',x.exceso]],M),el('strong',null,'+'+x.exceso+' %'));return d;}},
        {label:'Km en recta',key:'recta',n:true,opt:true},{label:'Km de vía',key:'km',n:true,opt:true},{label:'Minutos de más',n:true,get:x=>x.mas===null?null:Math.round(x.mas)},{label:'Trenes al día',key:'trenes',n:true,opt:true}],rows,{caption:'Rodeo de cada ruta',alto:true});
      t.querySelectorAll('tbody tr').forEach((tr,i)=>{if(rows[i])tr.dataset.i=L.indexOf(rows[i]);});
      const y=tb.firstChild?.scrollTop||0;tb.replaceChildren(t);if(y&&F.q==='')t.scrollTop=0;
      if(rows.length&&!rows.includes(sel))elige(rows[0]);else if(sel)elige(sel);
    };
    for(const [ctl,k,num] of [[f1s,'fam'],[f2,'tipo'],[f3,'dist'],[f4,'min',1],[f5,'orden']])ctl.sel.addEventListener('change',()=>{F[k]=num?+ctl.valor:ctl.valor;draw();});
    f6.inp.addEventListener('input',()=>{F.q=f6.inp.value;draw();});
    draw();
    c.append(legend([['c-ctx','Los 100 km en línea recta'],['c-extra','Los km de más']]),note('Rutas de 50 km en recta o más. Los minutos de más son los km del rodeo a la velocidad media de esa ruta. Un rodeo grande suele ser un tren que pasa antes por otra ciudad.'));
  }

  /* ══ 8 · Densidad ══ */
  function densidad(D){
    const Dn=D.densidad,R=Dn.comunidades,c=$('#c-densidad');
    const lim=(k,p)=>[Math.floor(Math.min(...R.map(r=>r[k]))/p)*p,Math.ceil(Math.max(...R.map(r=>r[k]))/p)*p],A=lim('area',1000),P=lim('pob',1e5);
    const doble=(id,label,[a,b],paso,f)=>{ // dos deslizadores: mínimo y máximo
      const box=el('fieldset','an-doble'),lg=el('legend',null,label),out=el('output'),i1=el('input'),i2=el('input');
      for(const [i,v,t] of [[i1,a,'mínimo'],[i2,b,'máximo']]){Object.assign(i,{type:'range',min:a,max:b,step:paso,value:v});i.id=id+'-'+t;i.setAttribute('aria-label',label+': '+t);}
      const show=()=>{out.textContent=f(+i1.value)+' – '+f(+i2.value);i1.setAttribute('aria-valuetext',f(+i1.value));i2.setAttribute('aria-valuetext',f(+i2.value));};show();
      i1.addEventListener('input',()=>{if(+i1.value>+i2.value)i1.value=i2.value;show();draw();});i2.addEventListener('input',()=>{if(+i2.value<+i1.value)i2.value=i1.value;show();draw();});
      const caja=el('div','an-doble-c');caja.append(i1,i2);box.append(lg,out,caja);return {box,get v(){return [+i1.value,+i2.value];},reset(){i1.value=a;i2.value=b;show();}};};
    const fa=doble('d-a','Superficie',A,1000,v=>fmt(v)+' km²'),fp=doble('d-p','Habitantes',P,1e5,v=>pf.format(v/1e6)+' M');
    const tools=el('div','an-panel an-fila');tools.append(fa.box,fp.box,boton('Quitar filtros',()=>{fa.reset();fp.reset();draw();}));
    const read=el('p','an-read'),two=el('div','an-two');read.setAttribute('aria-live','polite');
    c.replaceChildren(tools,read,two);
    const barras=(titulo,k,media,f,rows)=>{const box=el('div','an-white an-dens'),M=Math.max(media,...rows.map(r=>r[k]))*1.02||1,u=el('ul','an-rank');
      const cab=el('li','an-media'),tr0=el('span','an-barra'),m0=el('span','an-raya');
      m0.style.left=(100*media/M)+'%';
      const et=el('span','an-raya-t','Media: '+f(media));
      et.style.left=(100*media/M)+'%';
      if(media/M>.6)et.classList.add('izq');
      tr0.append(m0,et);
      cab.append(el('span'),tr0,el('span'));
      u.append(cab);
      for(const r of [...rows].sort((a,b)=>b[k]-a[k])){
        const li=el('li'),t=barra([[r[k]>=media?'c-navy':'c-ctx',r[k]]],M),m=el('span','an-raya');
        m.style.left=(100*media/M)+'%';
        t.append(m);
        li.append(
          el('span','nm',
            r.n.replace('Comunidad de Madrid','Madrid').replace('Principado de ','').replace('/Euskadi','').replace('/Catalunya','')
              .replace('Región de ','')
              .replace('Comunidad Foral de ','')
              .replace('Comunitat Valenciana','C. Valenciana')),
          t,el('span','v',f(r[k])));
        u.append(li);
      }
      box.append(el('h3',null,titulo),u);return box;};
    const draw=()=>{const [a1,a2]=fa.v,[p1,p2]=fp.v,rows=R.filter(r=>r.area>=a1&&r.area<=a2&&r.pob>=p1&&r.pob<=p2);
      const km=rows.reduce((s,r)=>s+r.km,0),ar=rows.reduce((s,r)=>s+r.area,0),po=rows.reduce((s,r)=>s+r.pob,0);
      if(!rows.length){read.textContent='Ninguna comunidad cumple los dos filtros. Amplía alguno de los rangos.';two.replaceChildren();return;}
      const m1=1000*km/ar,m2=1e5*km/po,todas=rows.length===R.length;
      read.replaceChildren(el('strong',null,plural(rows.length,'comunidad','comunidades')),`: ${fmt(km)} km de vía. La media ${todas?'peninsular':'de las que ves'} es de `,el('strong',null,fmt(m1)+' m por km²'),' y de ',el('strong',null,f1(m2)+' km por cada 100.000 habitantes'),'.');
      two.replaceChildren(barras('Metros de vía por km²','m_km2',m1,v=>fmt(v)+' m',rows),barras('Km de vía por cada 100.000 habitantes','km_100k',m2,v=>f1(v)+' km',rows));};
    draw();
    c.append(dataTable(
      [{label:'Comunidad',key:'n'},{label:'Km de vía',key:'km',n:true},{label:'Km²',key:'area',n:true,opt:true},
        {label:'Habitantes',key:'pob',n:true,opt:true},{label:'M por km²',key:'m_km2',n:true},
        {label:'Km por 100.000 hab.',get:r=>f1(r.km_100k)}],
      R,'Densidad de red por comunidad (península)'));
  }

  /* Lo que comparten los otros archivos de la página */
  let trenesP=null;
  window.AN={$,el,svg,fmt,f1,p0,pf,nf,dur,hm,mill,plural,pct,signo,ciudad,estacion,rutaCorta,note,legend,hbars,dataTable,responsive,niceMax,ticks,range,aviso,lista,buscador,segmentos,boton,cifras,info,tabla,barra,SERV,
    trenes(){return trenesP||(trenesP=fetch('capas/analisis-trenes.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(T=>{const t=AN_MODELO.abrir(T);return {T,trenes:t,coste:AN_MODELO.aprende(t)};}));},
    secciones:[[s1,'capitales'],[s2,'velocidad'],[rodeo,'rodeos'],[densidad,'densidad']],fail};

  /* Un enlace directo a una sección llega antes que los gráficos, que la empujan hacia abajo: se recoloca al pintarlos, salvo que ya se esté leyendo. */
  let tocado=false;for(const e of ['wheel','touchmove','keydown','pointerdown'])addEventListener(e,()=>{tocado=true;},{once:true,passive:true});
  function aSeccion(){const s=!visorHash&&!tocado&&location.hash.length>1&&document.getElementById(location.hash.slice(1));if(s)s.scrollIntoView({behavior:'instant'});}
  function fail(msg){const a=$('#alert');a.hidden=false;a.textContent=msg;}
  document.addEventListener('DOMContentLoaded',()=>{   // los demás archivos (defer) ya han añadido sus secciones
    fetch('capas/analisis.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(async D=>{
      $('#ref').textContent='Un día laborable: '+longDate(D.referencia.laborable)+'. Trenes de viajeros con horario público.';
      const tareas=[];
      for(const [f,n] of AN.secciones){const mal=e=>{console.error(n,e);fail('No se ha podido pintar «'+n+'». El resto de la página funciona.');};
        try{const p=f(D);if(p&&p.catch)tareas.push(p.catch(mal));}catch(e){mal(e);}}
      aSeccion();await Promise.all(tareas);aSeccion();
    }).catch(()=>fail('No se han podido cargar los datos del análisis. Recarga la página para reintentar.'));
  });
})();
