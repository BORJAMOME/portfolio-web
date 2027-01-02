/* Piezas de los cuadros de Análisis de la oferta y de la demanda: formato, tablas, controles, lectura al pasar el ratón y gráficos base. Sin datos ni textos de capítulo.
   Las usan cabina.js (indicadores, cobertura y servicio) y cabina-red.js (viajeros, competencia, red y catálogos).
   Sin estilos en línea (CSP): CSSOM y atributos SVG. Colores en cabina-cuadro.css, que toma los de marca de taxonomia.js. */
(function(){
  'use strict';
  for(const m of window.AtlasTaxonomia.marca)document.documentElement.style.setProperty('--marca-'+m.id,m.color);
  const nf=new Intl.NumberFormat('es-ES',{useGrouping:'always'}),pf=new Intl.NumberFormat('es-ES',{maximumFractionDigits:1,useGrouping:'always'});
  const vacio=v=>v===null||v===undefined||Number.isNaN(v);
  const fmt=n=>vacio(n)?'—':nf.format(Math.round(n)),f1=n=>vacio(n)?'—':pf.format(n);
  const pc=v=>vacio(v)?'—':pf.format(v)+'\u00a0%',pc0=v=>vacio(v)?'—':nf.format(Math.round(v))+'\u00a0%';
  const eur=v=>vacio(v)?'—':new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v)+'\u00a0€';
  const signo=v=>v>0?'+':v<0?'−':'',signed=(v,u='\u00a0%')=>vacio(v)?'—':signo(+v.toFixed(1))+pf.format(Math.abs(v))+u;
  const mill=n=>pf.format(Math.round(n/1e5)/10)+'\u00a0M';
  const masmenos=v=>'un '+pf.format(Math.abs(v))+'\u00a0% '+(v<0?'menos':'más');
  const NS='http://www.w3.org/2000/svg',$=s=>document.querySelector(s),pad=n=>String(n).padStart(2,'0');
  function el(tag,cls,...hijos){const e=document.createElement(tag);if(cls)e.className=cls;for(const h of hijos)if(h!==null&&h!==undefined)e.append(h);return e;}
  function svg(name,attrs={},text){const e=document.createElementNS(NS,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;}
  const fecha=(iso,o)=>new Date(iso+'T12:00:00').toLocaleDateString('es-ES',o);
  const date=iso=>iso?fecha(iso,{day:'numeric',month:'short',year:'numeric'}).replace('.',''):'—';
  const longDate=iso=>fecha(iso,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const month=ym=>fecha(ym+'-15',{month:'long',year:'numeric'});
  const MES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  const trimestre=t=>({1:'1.er',2:'2.º',3:'3.er',4:'4.º'})[t.slice(5)]+' trimestre de '+t.slice(0,4);   // «2026T3»
  const dur=m=>{const h=Math.floor(m/60),r=m%60;return h?h+' h'+(r?' '+pad(r)+' min':''):r+' min';};
  const plural=(n,uno,varios)=>fmt(n)+' '+(n===1?uno:varios);
  // Capitales con el nombre que se usa en un titular: «Coruña, A» → «A Coruña»; con dos nombres oficiales, el más corto de leer.
  const CIUDAD={'Alacant/Alicante':'Alicante','Castelló de la Plana/Castellón de la Plana':'Castellón','Donostia/San Sebastián':'San Sebastián','Pamplona/Iruña':'Pamplona','Vitoria-Gasteiz':'Vitoria'};
  const lugar=n=>CIUDAD[n]||n.replace(/^(.+), (A|O|El|La|Las|Los|L'|Els|Les)$/,(_,a,b)=>b.endsWith("'")?b+a:b+' '+a);
  const estacion=n=>n.replace(/-Almudena Grandes$|-Clara Campoamor$|-Fernando Zóbel$|-Julio Anguita$|-Terminal$|-Daniel Castelao$|-Rosa Manzano$/,'').replace('Madrid-Puerta de Atocha','Madrid-Atocha');

  /* Ancho real de un texto, para no pintar una etiqueta donde no cabe. */
  const lienzo=document.createElement('canvas').getContext('2d');
  const mide=(t,px=14,peso=400)=>{lienzo.font=`${peso} ${px}px "Manual Inter",Inter,"Segoe UI",Arial,sans-serif`;return lienzo.measureText(t).width;};

  /* ── lectura al pasar el ratón (o al tocar). lines: título y filas [clase, texto, cifra] ── */
  const tip=el('div','cb-tip');tip.setAttribute('role','tooltip');tip.hidden=true;document.body.append(tip);
  const TIP={
    show(x,y,lines){
      tip.replaceChildren(...lines.filter(Boolean).map((l,i)=>{
        if(!Array.isArray(l))return el(i?'span':'strong',i?'tip-row':null,l);
        return el('span','tip-row',l[0]?el('i','sw '+l[0]):null,el('span',null,l[1]),l[2]===undefined?null:el('b',null,l[2]));}));
      tip.hidden=false;const r=tip.getBoundingClientRect();let L=x+16,T=y+16;
      if(L+r.width>innerWidth-8)L=x-r.width-16;if(T+r.height>innerHeight-8)T=y-r.height-16;
      tip.style.left=Math.max(8,L)+'px';tip.style.top=Math.max(8,T)+'px';
    },
    hide(){tip.hidden=true;}
  };
  function hover(node,fn,fuera){
    const ver=e=>{const l=fn(e);if(l)TIP.show(e.clientX,e.clientY,l);else TIP.hide();},sale=()=>{TIP.hide();if(fuera)fuera();};
    node.addEventListener('pointermove',ver);node.addEventListener('pointerleave',sale);
    node.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')ver(e);});
    return node;
  }
  addEventListener('scroll',()=>TIP.hide(),{passive:true});

  /* ── enlaces con el visor (estado en el hash, atlas.js · readHash) ── */
  const visor=state=>'index.html#'+encodeURIComponent(JSON.stringify(state));
  const cam=(c,zoom=12)=>visor({c:[+c[0].toFixed(5),+c[1].toFixed(5),zoom,0,0],l:{rail:true,stations:true}});
  const a=(text,href,cls)=>{const x=el('a',cls||null,text);x.href=href;return x;};
  function link(href,text){const x=a(text,href,'cb-link'),i=svg('svg',{viewBox:'0 0 16 16','aria-hidden':'true',focusable:'false'});
    i.append(svg('path',{d:'M3 8h9M8 4l4 4-4 4'}));x.append(i);return x;}

  /* ── tarjeta: título, frase de apoyo y, si hay método, el botón «i» que lo abre ── */
  let nInfo=0;
  function card(id,title,sub,metodo){
    const c=document.getElementById(id);c.replaceChildren(el('h3',null,title));if(sub)c.append(el('p','sub',sub));
    if(metodo)info(c,title,metodo);
    return c;
  }
  function info(c,title,metodo){
    c.classList.add('cq-con-i');const id='cq-info-'+(++nInfo),b=el('button','cq-i','i'),p=el('div','cq-info');
    b.type='button';b.setAttribute('aria-label','Cómo se calcula: '+title);b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls',id);
    p.id=id;p.hidden=true;p.append(el('p','cq-info-t','Cómo se calcula'),el('ul',null,...metodo.map(t=>el('li',null,t))));
    const abre=v=>{p.hidden=!v;b.setAttribute('aria-expanded',String(v));};
    b.addEventListener('click',()=>abre(p.hidden));
    c.addEventListener('keydown',e=>{if(e.key==='Escape'&&!p.hidden){abre(false);b.focus();}});
    document.addEventListener('pointerdown',e=>{if(!p.hidden&&!p.contains(e.target)&&e.target!==b)abre(false);});
    c.append(b,p);
  }
  const resultado=()=>{const p=el('p','cq-result');p.setAttribute('aria-live','polite');return p;};
  const chip=(valor,texto,cls)=>el('div','cq-chip'+(cls?' '+cls:''),el('strong',null,valor),el('span',null,texto));
  const chips=(...l)=>el('div','cq-chips n'+l.length,...l);
  const legend=entries=>el('ul','legend',...entries.map(([cls,text])=>el('li',null,el('i',cls),text)));

  /* ── tablas ── */
  function table(cols,rows,{caption,bar,cls:tcls,max:tope}={}){
    const t=el('table',tcls||null),cls=c=>[c.n?'n':'',c.opt?'opt':'',c.nw?'nw':''].join(' ').trim()||null;
    if(caption)t.append(el('caption',null,caption));
    t.append(el('thead',null,el('tr',null,...cols.map(c=>{const th=el('th',cls(c),c.label);th.scope='col';return th;}))));
    const top=bar?tope||Math.max(1,...rows.map(r=>r[bar]||0)):0,tb=el('tbody');
    for(const r of rows){const tr=el('tr',r._cls||null);
      for(const c of cols){const v=c.get?c.get(r):r[c.key],td=el('td',[cls(c),c.muted?'muted':''].join(' ').trim()||null);
        td.append(v instanceof Node?v:vacio(v)?'—':c.n&&typeof v==='number'?fmt(v):v);
        if(bar&&c.key===bar&&r[bar]){const b=el('span','db');b.style.width=(100*r[bar]/top)+'%';td.append(b);}
        tr.append(td);}
      if(r._on)r._on(tr);tb.append(tr);}
    t.append(tb);return el('div','tbl-wrap',t);
  }
  // Catálogos: las primeras filas y un botón para el resto.
  function tablaCorta(cols,rows,n=12){
    const g=el('div');let todas=false;
    (function pinta(){
      g.replaceChildren(table(cols,todas?rows:rows.slice(0,n)));if(rows.length<=n)return;
      const b=el('button','btn-ghost',todas?'Ver solo '+n:'Ver los '+fmt(rows.length));b.type='button';
      b.addEventListener('click',()=>{todas=!todas;pinta();g.querySelector('.btn-ghost').focus();});g.append(b);
    })();
    return g;
  }
  // «Ver los datos»: la tabla de cada gráfico. Se construye al abrirla: algunas pasan de 900 filas.
  function datos(cols,rows,caption,opts={}){
    const d=el('details','cb-data',el('summary',null,opts.summary||'Ver los datos'));let hecha=false;
    d.addEventListener('toggle',()=>{if(!d.open||hecha)return;hecha=true;
      const n=opts.n||60,r=typeof rows==='function'?rows():rows,box=el('div',null,table(cols,r.slice(0,n),{caption,...opts}));d.append(box);
      if(r.length>n){const b=el('button','btn-ghost','Ver las '+fmt(r.length)+' filas');b.type='button';
        b.addEventListener('click',()=>box.replaceChildren(table(cols,r,{caption,...opts})));box.append(b);}});
    return d;
  }

  /* ── controles ── */
  function segmented(options,value,onChange,label,visible=true){
    const g=el('div','cq-seg');g.setAttribute('role','group');g.setAttribute('aria-label',label);
    const bs=options.map(([v,text])=>{const b=el('button',null,text);b.type='button';b.setAttribute('aria-pressed',String(v===value));
      b.addEventListener('click',()=>{g.set(v);onChange(v);});g.append(b);return b;});
    g.set=v=>bs.forEach((b,i)=>b.setAttribute('aria-pressed',String(options[i][0]===v)));
    const w=visible?el('div','cq-campo',el('span','cq-lab',label),g):g;w.set=g.set;return w;
  }
  function select(label,options,value,onChange){
    const s=el('select'),w=el('label','cq-campo',el('span','cq-lab',label),s);
    w.fill=(opts,v)=>s.replaceChildren(...opts.map(([val,text])=>{const o=el('option',null,text);o.value=val;o.selected=val===v;return o;}));
    w.fill(options,value);s.addEventListener('change',()=>onChange(s.value));w.sel=s;return w;
  }
  function rango(label,{min,max,step=1,value,texto},onInput){
    const i=el('input'),o=el('output',null,texto(value));Object.assign(i,{type:'range',min,max,step});i.value=value;
    i.setAttribute('aria-valuetext',texto(value));
    i.addEventListener('input',()=>{const v=+i.value;o.textContent=texto(v);i.setAttribute('aria-valuetext',texto(v));onInput(v);});
    const w=el('label','cq-campo cq-rango',el('span','cq-lab',label,o),i);w.set=v=>{i.value=v;o.textContent=texto(v);};return w;
  }
  function busca(label,placeholder,onInput){
    const i=el('input'),w=el('label','cq-campo cq-busca',el('span','cq-lab',label),i);i.type='search';i.placeholder=placeholder;
    i.addEventListener('input',()=>onInput(plano(i.value)));return w;
  }
  const plano=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const mandos=(...l)=>el('div','cq-mandos',...l);
  // Pestañas de una tarjeta (patrón ARIA: flechas para moverse).
  function pestanas(label,tabs,inicial){
    const barra=el('div','cq-tabs'),panel=el('div','cq-tabpanel'),id='cq-tab-'+(++nInfo);barra.setAttribute('role','tablist');barra.setAttribute('aria-label',label);
    panel.setAttribute('role','tabpanel');panel.id=id+'-p';
    const bs=tabs.map(([k,t],i)=>{const b=el('button',null,t);b.type='button';b.id=id+'-'+i;b.setAttribute('role','tab');b.setAttribute('aria-controls',panel.id);
      b.addEventListener('click',()=>ver(i));b.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowLeft:-1}[e.key];
        if(d){e.preventDefault();const j=(i+d+tabs.length)%tabs.length;ver(j);bs[j].focus();}});barra.append(b);return b;});
    function ver(i){bs.forEach((b,j)=>{b.setAttribute('aria-selected',String(i===j));b.tabIndex=i===j?0:-1;});
      panel.setAttribute('aria-labelledby',bs[i].id);panel.replaceChildren();tabs[i][2](panel);}
    const box=el('div','cq-pest',barra,panel);box.arranca=()=>ver(inicial||0);return box;
  }

  /* ── gráficos SVG al ancho real del contenedor: el texto mide siempre lo mismo. host.repaint() redibuja ── */
  function responsive(container,draw,label){
    const host=el('div','chart-host');host.setAttribute('role','img');host.setAttribute('aria-label',label);container.append(host);
    let w=0;const paint=()=>{const nw=Math.floor(host.clientWidth);if(!nw||nw===w)return;w=nw;host.replaceChildren(draw(Math.max(260,w)));};
    new ResizeObserver(paint).observe(host);paint();
    host.repaint=()=>{w=0;paint();};host.relabel=t=>host.setAttribute('aria-label',t);return host;
  }
  const lienzoSvg=(w,h,cls='')=>svg('svg',{viewBox:`0 0 ${w} ${h}`,width:w,height:h,class:'svgchart cq-svg '+cls,'aria-hidden':'true'});
  const paso=(max,n=5)=>{const b=10**Math.floor(Math.log10(max/n));return [1,2,2.5,5,10].map(k=>k*b).find(s=>max/s<=n)||10*b;};
  // Coloca etiquetas sin que se pisen: prueba cuatro lados y, si ninguno está libre, no la pinta.
  function etiquetas(w,h,px=13,x0=2){
    const ocupadas=[];
    return {
      reserva:(x,y,an,al)=>ocupadas.push([x,y,x+an,y+al]),
      pon(s,x,y,texto,{r=4,cls='',peso=600,obliga=false}={}){
        const an=mide(texto,px,peso),al=px+2;
        for(const [ax,ay,anchor] of [[x+r+4,y-al/2,'start'],[x-r-4-an,y-al/2,'end'],[x-an/2,y-r-3-al,'middle'],[x-an/2,y+r+3,'middle']]){
          if(ax<x0||ax+an>w-2||ay<0||ay+al>h)continue;
          if(!obliga&&ocupadas.some(b=>ax<b[2]+3&&ax+an>b[0]-3&&ay<b[3]&&ay+al>b[1]))continue;
          ocupadas.push([ax,ay,ax+an,ay+al]);
          const tx=anchor==='start'?ax:anchor==='end'?ax+an:ax+an/2;
          s.append(svg('text',{x:tx.toFixed(1),y:(ay+al-3).toFixed(1),'text-anchor':anchor,class:'cq-et '+cls},texto));return true;
        }
        return false;
      }
    };
  }
  /* Líneas con guía. series: {cls, get(i) → y | null, fin: texto al final de la línea}; xs: 0…n−1. */
  function lineas({series,n,yMax,yMin=0,yFmt=fmt,xTicks,tip:lee,h=300,marcas=[],banda}){
    return w=>{
      const fines=series.filter(s=>s.fin),R=Math.max(14,...fines.map(s=>mide(s.fin,13,600)+12)),st=paso(yMax-yMin,4),T=marcas.length?18+16*Math.min(3,marcas.length):12,B=28;
      const y0=Math.floor(yMin/st)*st,y1=Math.ceil(yMax/st)*st,ticks=[];for(let v=y0;v<=y1+1e-9;v+=st)ticks.push(+v.toFixed(6));
      const L=Math.max(...ticks.map(v=>mide(yFmt(v),13)))+10,X=i=>L+(w-L-R)*i/((n-1)||1),Y=v=>T+(h-T-B)*(1-(v-y0)/(y1-y0)),s=lienzoSvg(w,h);
      for(const v of ticks)s.append(svg('line',{x1:L,x2:w-R,y1:Y(v),y2:Y(v),class:v===y0?'axis':'grid'}),svg('text',{x:L-8,y:Y(v)+4,'text-anchor':'end'},yFmt(v)));
      let ult=-99;for(const [i,t] of xTicks){const an=mide(t,13)/2,x=Math.max(L+an-6,Math.min(w-an-2,X(i)));if(x-an<ult+8)continue;ult=x+an;s.append(svg('text',{x,y:h-8,'text-anchor':'middle'},t));}
      if(banda){const p=banda.map((b,i)=>b&&[X(i),Y(b[1]),Y(b[0])]).filter(Boolean);
        s.append(svg('path',{class:'cq-banda',d:'M'+p.map(q=>q[0].toFixed(1)+' '+q[1].toFixed(1)).join('L')+'L'+[...p].reverse().map(q=>q[0].toFixed(1)+' '+q[2].toFixed(1)).join('L')+'Z'}));}
      marcas.forEach((m,k)=>{const x=X(m.i),yy=14+16*(k%3),an=mide(m.t,13),izq=x+an+6>w-R;
        s.append(svg('line',{x1:x,x2:x,y1:yy-8,y2:h-B,class:'cq-hito'}),svg('text',{x:x+(izq?-5:5),y:yy,'text-anchor':izq?'end':'start',class:'cq-hito-t'},m.t));});
      const finY=[];
      for(const r of series){let d='',abre=true,uy=null,ux=0;
        for(let i=0;i<n;i++){const v=r.get(i);if(vacio(v)){abre=true;continue;}ux=X(i);uy=Y(v);d+=(abre?'M':'L')+ux.toFixed(1)+' '+uy.toFixed(1);abre=false;}
        s.append(svg('path',{d,class:'cq-ln '+r.cls}));
        if(uy!==null&&r.punto)s.append(svg('circle',{cx:ux,cy:uy,r:4.5,class:'cq-pt '+r.cls}));
        if(uy!==null&&r.fin)finY.push({y:uy,x:ux,r});}
      finY.sort((p,q)=>p.y-q.y).forEach((f,i)=>{if(i&&f.y<finY[i-1].y+16)f.y=finY[i-1].y+16;s.append(svg('text',{x:f.x+9,y:f.y+4,class:'cq-fin '+f.r.cls},f.r.fin));});
      const guia=svg('line',{y1:T,y2:h-B,class:'guide',visibility:'hidden'}),puntos=svg('g'),hit=svg('rect',{x:L,y:T,width:Math.max(1,w-L-R),height:h-T-B,class:'hit'});s.append(guia,puntos,hit);
      hover(hit,e=>{const b=s.getBoundingClientRect(),i=Math.max(0,Math.min(n-1,Math.round(((e.clientX-b.left)*w/b.width-L)/((w-L-R)/((n-1)||1)))));
        guia.setAttribute('x1',X(i));guia.setAttribute('x2',X(i));guia.setAttribute('visibility','visible');
        puntos.replaceChildren(...series.map(r=>{const v=r.get(i);return vacio(v)?null:svg('circle',{cx:X(i),cy:Y(v),r:4,class:'cq-pt '+r.cls});}).filter(Boolean));
        return lee(i);},()=>{guia.setAttribute('visibility','hidden');puntos.replaceChildren();});
      return s;
    };
  }
  /* Filas de barras apiladas con la cifra dentro del tramo si cabe. rows: {label, sub, href, partes:[[cls, valor, texto, nombre]], total, val} */
  function apiladas(host,rows,{max,alto=30,lee,leyenda}={}){
    const box=el('div','cq-api'),top=max||Math.max(1,...rows.map(r=>r.partes.reduce((s,p)=>s+(p[1]||0),0)));
    if(leyenda)host.append(legend(leyenda));
    const pinta=[];
    for(const r of rows){
      const lab=el('div','cq-api-l',r.href?a(r.label,r.href):r.onClick?boton(r.label,r.onClick,r.sel):el('span',null,r.label),r.sub?el('small',null,r.sub):null);
      const pista=el('div','cq-api-p');pista.style.height=alto+'px';pista.setAttribute('role','img');
      pista.setAttribute('aria-label',r.label+': '+r.partes.filter(p=>p[1]).map(p=>p[3]+' '+p[2]).join(', '));
      for(const [cls,v,texto,nombre] of r.partes){if(!v)continue;const s=el('span','cq-tr '+cls,el('b',null,texto));s.style.width=(100*v/top)+'%';pista.append(s);
        hover(s,()=>lee?lee(r,nombre):[r.label,[cls,nombre,texto]]);pinta.push([s,texto]);}
      box.append(el('div','cq-api-f'+(r.sel?' sel':'')+(r._cls?' '+r._cls:''),lab,pista,r.val===undefined?null:el('div','cq-api-v',r.val)));
    }
    host.append(box);
    const cabe=()=>{for(const [s,t] of pinta)s.classList.toggle('sin',mide(t,13,600)+8>s.clientWidth);};
    new ResizeObserver(cabe).observe(box);cabe();return box;
  }
  const boton=(t,fn,sel)=>{const b=el('button','cq-txt',t);b.type='button';b.setAttribute('aria-pressed',String(!!sel));b.addEventListener('click',fn);return b;};
  /* Matriz: una fila por corredor, una columna por operador y una barra con su cifra en cada celda. Nada se pisa. */
  function matriz(host,{cols,rows,max,f,caption,esquina,mejor}){
    const t=el('table','cq-mat'),tb=el('tbody');t.append(el('caption','visually-hidden',caption));
    t.append(el('thead',null,el('tr',null,...[esquina,...cols.map(c=>c[1])].map((x,i)=>{const th=el('th',null,i?el('i','sw '+cols[i-1][2]):null,x);th.scope='col';return th;}))));
    for(const r of rows){const th=el('th',null,r.label);th.scope='row';const tr=el('tr',r._cls||null,th);
      const vs=cols.map(c=>r[c[0]]).filter(v=>!vacio(v)),top=mejor==='min'?Math.min(...vs):Math.max(...vs);
      for(const [k,nombre,cls] of cols){const v=r[k],td=el('td');td.dataset.op=nombre;
        if(vacio(v))td.append(el('span','cq-no','Sin dato'));
        else{const b=el('span','cq-mb '+cls);b.style.width=(100*v/max)+'%';td.append(el('span',v===top?'cq-mv top':'cq-mv',f(v)),el('span','cq-mt',b));
          if(r.nota)hover(td,()=>r.nota(k,nombre,cls));}
        tr.append(td);}
      tb.append(tr);}
    t.append(tb);host.append(el('div','cq-mat-w',t));
  }

  /* ── mapa de la península: contorno (INE) y círculos; proyección plana con el coseno de 40° ── */
  function mapa(contorno,{puntos,lee,elige,alto=.86,rotulos=()=>[]}){
    return w=>{
      const xs=contorno.flat().map(p=>p[0]),ys=contorno.flat().map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
      const k=Math.cos(40*Math.PI/180),esc=Math.min((w-24)/((x1-x0)*k),(w*alto-16)/(y1-y0)),h=Math.round((y1-y0)*esc+16),mx=(w-(x1-x0)*k*esc)/2;
      const X=c=>mx+(c[0]-x0)*k*esc,Y=c=>8+(y1-c[1])*esc,s=lienzoSvg(w,h,'cq-mapa');
      s.append(svg('path',{class:'cq-tierra',d:contorno.map(r=>'M'+r.map(p=>X(p).toFixed(1)+' '+Y(p).toFixed(1)).join('L')+'Z').join('')}));
      const L=puntos(w/620),capa=svg('g');s.append(capa);
      for(const p of L){const c=svg('circle',{cx:X(p.c).toFixed(1),cy:Y(p.c).toFixed(1),r:p.r.toFixed(1),class:'cq-c '+p.cls});c.dataset.k=p.k;
        hover(c,()=>lee(p));if(elige)c.addEventListener('click',()=>elige(p.k));capa.append(c);}
      const et=etiquetas(w,h);for(const p of rotulos(L))et.pon(s,X(p.c),Y(p.c),p.t,{r:p.r,cls:p.lc||''});
      return s;
    };
  }
  // Resalta a la vez el círculo del mapa y la fila de la lista que comparten clave.
  function enlaza(root){
    const marca=k=>{for(const n of root.querySelectorAll('[data-k]'))n.classList.toggle('on',k!==null&&n.dataset.k===k);
      const c=k!==null&&root.querySelector('circle[data-k="'+CSS.escape(k)+'"]');if(c)c.parentNode.append(c);};
    root.addEventListener('pointerover',e=>{const n=e.target.closest('[data-k]');if(n)marca(n.dataset.k);});
    root.addEventListener('pointerleave',()=>marca(null));
    root.addEventListener('focusin',e=>{const n=e.target.closest('[data-k]');marca(n?n.dataset.k:null);});
  }

  window.CB={tablaCorta,$,el,svg,fmt,f1,pc,pc0,eur,signed,masmenos,mill,date,longDate,month,fecha,trimestre,MES,dur,plural,lugar,estacion,mide,hover,visor,cam,a,link,card,info,resultado,chip,chips,legend,
    table,datos,segmented,select,rango,busca,plano,mandos,pestanas,responsive,lienzoSvg,paso,etiquetas,lineas,apiladas,boton,matriz,mapa,enlaza,pad,vacio,capitulos:[]};
})();
