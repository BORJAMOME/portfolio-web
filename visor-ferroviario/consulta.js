/* Barra de consulta: qué dato colorea las vías, qué capas van encima y qué filtros hay, siempre a la vista.
   No guarda estado propio: lee y cambia el mismo que los paneles (AtlasCapas y los interruptores de cada capa).
   En móvil va al pie del mapa, para no quitarle altura. */
(function(root){
  'use strict';
  const $=s=>document.querySelector(s),bar=$('#consulta');
  if(!bar)return;
  const menu=$('#qb-menu'),add=$('#qb-add'),pills=$('#qb-layers'),select=$('#qb-color'),filter=$('#qb-filter'),many=$('#qb-many');
  const palettes=root.AtlasConfig.viasColor,compact=matchMedia('(max-width: 760px), (max-height: 520px)');
  // Ventanas intermedias: las capas se cuentan en el botón y, más estrecho, también los filtros.
  const medium=matchMedia('(min-width: 761px) and (max-width: 1120px) and (min-height: 521px)'),narrow=matchMedia('(max-width: 920px), (max-height: 520px)');
  const GROUPS={estaciones:'Estaciones y puntos',infraestructuras:'Otras redes',demografia:'Demografía'},SHOWN=2;
  const VIEWS={red:{color:'prestaciones'},anchos:{color:'ancho'},servicio:{color:'prestaciones',tren:true},poblacion:{color:'prestaciones',capas:['demo-density-toggle']}};
  const state=()=>root.AtlasCapas?.getCanonical?.(),commit=next=>root.AtlasCapas.setState(next);
  const ready=()=>$('#map').dataset.readyMs!==undefined&&Boolean(state());
  const turn=(input,on)=>{if(input.checked===on)return;input.checked=on;input.dispatchEvent(new Event('change',{bubbles:true}));};
  // Mismo criterio que las etiquetas de capa activa; las paradas urbanas son un ajuste de Estaciones, no una capa encima.
  const layers=Object.keys(GROUPS).flatMap(cat=>[...document.querySelectorAll('#tools .cat[data-cat="'+cat+'"] input[role=switch][id]:not(#urban-stops-toggle)')]
    .map(input=>({id:input.id,cat,input,name:input.closest('.layer')?.querySelector('.layer-name')?.textContent.trim()})).filter(l=>l.name));
  const tren={id:'tren',cat:'tren',name:'Trenes'};
  const isOn=l=>l===tren?Boolean(state()?.tren.on):l.input.checked;
  const set=(l,on)=>{if(l===tren)commit(root.AtlasEstado.setLayer(state(),'tren',on));else turn(l.input,on);sync();};

  for(const [id,palette] of Object.entries(palettes))select.append(new Option(palette.name,id));
  const rows=new Map();
  for(const [title,list] of [['Servicio',[tren]],...Object.entries(GROUPS).map(([cat,name])=>[name,layers.filter(l=>l.cat===cat)])]){
    if(!list.length)continue;
    const group=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=title;group.append(legend);
    for(const l of list){
      const label=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.dataset.qbCapa=l.id;box.onchange=()=>set(l,box.checked);
      label.append(box,document.createTextNode(l.name));group.append(label);rows.set(l,box);
    }
    menu.append(group);
  }
  const close=focus=>{if(menu.hidden)return;menu.hidden=true;add.setAttribute('aria-expanded','false');if(focus)add.focus();};
  add.onclick=()=>{if(!menu.hidden)return close();menu.hidden=false;add.setAttribute('aria-expanded','true');sync();menu.querySelector('input')?.focus();};
  menu.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();close(true);}});
  menu.addEventListener('focusout',e=>{if(e.relatedTarget&&!menu.contains(e.relatedTarget)&&e.relatedTarget!==add)close();});
  document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!add.contains(e.target))close();});
  select.onchange=()=>{commit(root.AtlasEstado.setColor(state(),select.value));sync();};
  // Con filtros puestos en pantallas estrechas, «Activas» enseña la lista completa con su botón para quitarlos.
  filter.onclick=()=>{const s=state();root.AtlasPanel?.show(narrow.matches&&filters()?'activas':s&&s.tren.on&&!s.vias.on?'tren':'vias',{focus:true});};
  const filters=()=>{const s=state();return s?['tren','vias'].filter(k=>s[k].on).reduce((n,k)=>n+Object.values(s[k].groups).filter(g=>g.mode==='sel').length,0):0;};

  /* Una vista fija el color y las capas. Los filtros que haya puestos se conservan y siguen a la vista. */
  function view(id){
    const v=VIEWS[id],E=root.AtlasEstado;if(!v||!ready())return;
    commit(E.setLayer(E.setLayer(E.setColor(state(),v.color),'vias',true),'tren',Boolean(v.tren)));
    for(const l of layers)turn(l.input,Boolean(v.capas?.includes(l.id)));
    sync();
  }
  function current(){
    const s=state();if(!s?.vias.on)return null;const on=layers.filter(isOn).map(l=>l.id).join();
    return Object.keys(VIEWS).find(id=>VIEWS[id].color===s.color&&Boolean(VIEWS[id].tren)===Boolean(s.tren.on)&&(VIEWS[id].capas||[]).join()===on)||null;
  }
  for(const b of bar.querySelectorAll('[data-view]'))b.onclick=()=>view(b.dataset.view);

  function sync(){
    const s=state();if(!s)return;
    const now=current(),on=[tren,...layers].filter(isOn),shown=on.slice(0,medium.matches?0:SHOWN),rest=on.length-shown.length,n=filters();
    for(const b of bar.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===now));
    select.value=s.color;select.disabled=!s.vias.on;
    // Solo se rehace la lista si cambia: así no se pierde el foco al actualizar el mapa.
    const key=shown.map(l=>l.id).join();
    if(pills.dataset.key!==key){
      const inside=pills.contains(document.activeElement);pills.dataset.key=key;
      pills.replaceChildren(...shown.map(l=>{
        const li=document.createElement('li'),b=document.createElement('button'),name=document.createElement('span');b.type='button';name.textContent=l.name;b.title=l.name;b.append(name);b.setAttribute('aria-label','Quitar la capa '+l.name);b.onclick=()=>set(l,false);li.append(b);return li;}));
      if(inside)(pills.querySelector('button')||add).focus();
    }
    add.textContent=!rest?'+ Capa':shown.length?'+ '+rest+' más':'Capas ('+rest+')';add.classList.toggle('is-many',on.length>SHOWN);
    add.setAttribute('aria-label',rest?add.textContent.replace('+ ','')+': abrir la lista de capas':'Añadir una capa');many.hidden=on.length<=SHOWN;
    for(const [l,box] of rows)box.checked=isOn(l);
    filter.textContent=n&&narrow.matches?'Filtros ('+n+')':'+ Filtro';
  }
  function place(){
    const main=$('main'),map=$('#map');
    if(compact.matches){if(bar.parentElement!==main)main.insertBefore(bar,map);}else if(bar.parentElement===main)main.before(bar);
    close();sync();
  }
  compact.addEventListener('change',place);medium.addEventListener('change',sync);narrow.addEventListener('change',sync);place();
  root.AtlasConsulta={sync,view,current};
})(window);
