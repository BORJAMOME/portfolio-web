/* Navegación del panel «Capas y filtros»: barra lateral por categorías, contadores de capas
   activas y acción de grupo. Solo interfaz: las capas siguen gobernadas por atlas.js, poblacion.js
   y transporte.js a través de los mismos controles (se les envía el evento change). */
(function(root){
  'use strict';
  const $=s=>document.querySelector(s),$$=(s,el=document)=>[...el.querySelectorAll(s)];
  const tools=$('#tools'),rail=$('#rail'),head=$('.tools-head'),title=$('#tools-title');
  if(!tools||!rail)return;
  // Orden exacto de la especificación v3: Activas > Tren > Vías > Estaciones > Otras redes > Demografía > Territorio > Relieve > Exportar.
  // Cambiar de sección solo cambia el panel consultado: capas y filtros se conservan.
  const CATS={
    activas:{title:'Capas activas'},
    tren:{title:'Tren',canon:'tren'},
    vias:{title:'Vías',canon:'vias'},
    estaciones:{title:'Estaciones',group:true},
    infraestructuras:{title:'Otras redes',group:true},
    demografia:{title:'Demografía',group:true},
    territorio:{title:'Territorio'},
    relieve:{title:'Perspectiva y relieve'},
    exportar:{title:'Consultas y exportación'}
  };
  const compact=matchMedia('(max-width: 760px), (max-height: 520px)');
  let current=tools.dataset.cat||'vias',opener=null,pending=false;

  const section=cat=>tools.querySelector('.cat[data-cat="'+cat+'"]');
  const switches=cat=>$$('input[role=switch]',section(cat));
  const nameOf=input=>input.closest('.layer').querySelector('.layer-name').textContent.trim();
  const button=cat=>rail.querySelector('button[data-cat="'+cat+'"]');

  function show(cat,{focus,open=true}={}){
    const tab=cat==='relieve'?'relief':cat==='territorio'?'style':null;
    if(cat==='relieve')cat='territorio';
    if(!CATS[cat])cat='vias';
    current=cat;tools.dataset.cat=cat;
    for(const s of $$('.cat',tools))s.hidden=s.dataset.cat!==cat;
    title.textContent=CATS[cat].title;
    if(tab)territoryTab(tab);
    const expandButton=$('#tools-expand');if(expandButton)expandButton.hidden=cat!=='territorio'||!compact.matches;
    if(open&&tools.hidden){tools.hidden=false;$('#toggle-panel')?.setAttribute('aria-expanded','true');}
    tools.querySelector('.tools-body').scrollTop=0;
    sync();
    if(focus)title.focus({preventScroll:true});
  }
  function close(){
    tools.hidden=true;$('#toggle-panel')?.setAttribute('aria-expanded','false');sync();
    const back=compact.matches?$('#toggle-panel'):(opener&&rail.contains(opener)?opener:button(current));
    back?.focus();opener=null;
  }
  function turnOff(input){input.checked=false;input.dispatchEvent(new Event('change',{bubbles:true}));}

  const canon=()=>root.AtlasCapas?.getCanonical?.();
  const canonOn=layer=>Boolean(canon()?.[layer]?.on);
  /* Grupos restringidos de una capa, con su selección legible (el estado canónico es la única fuente). */
  function restricted(layer){
    const E=root.AtlasEstado,s=canon();if(!E||!s)return [];
    const names=layer==='vias'?Object.fromEntries(Object.entries(E.GRUPOS_VIAS).map(([k,v])=>[k,v.name])):{familia:'Familias',marca:'Marcas',nucleo:'Núcleos',red:'Redes',turismo:'Turísticos'};
    const label=(group,id)=>{
      const pools=layer==='vias'?E.GRUPOS_VIAS[group]?.items:group==='familia'?E.TREN.familias:group==='marca'?E.TREN.marca:null;
      return pools?.find(x=>x.id===id)?.name||id;
    };
    return Object.entries(s[layer].groups).filter(([,g])=>g.mode==='sel').map(([group,g])=>({group,name:names[group]||group,
      text:g.values.length?g.values.map(v=>label(group,v)).join(', '):'Selección vacía (cero resultados)'}));
  }
  /* «Activas»: Tren y Vías (capas independientes) con sus grupos, y las demás capas encendidas. */
  function renderActive(){
    const list=$('#active-list');list.replaceChildren();
    const E=root.AtlasEstado,C=root.AtlasCapas;
    const result=C?.result?.();
    let n=0;
    for(const layer of ['tren','vias']){
      if(!E||!C||!result)break;
      const on=canonOn(layer);if(on)n++;
      const li=document.createElement('li');li.className='layer active-canon'+(on?' is-on':'');li.dataset.capa=layer;
      const label=document.createElement('label'),sw=document.createElement('input'),text=document.createElement('span'),nm=document.createElement('span'),sm=document.createElement('small');
      label.className='layer-main';sw.type='checkbox';sw.setAttribute('role','switch');sw.checked=on;
      sw.onchange=()=>{C.setState(E.setLayer(canon(),layer,sw.checked));};
      text.className='layer-text';nm.className='layer-name';nm.textContent=layer==='tren'?'Tren':'Vías';
      const r=result[layer];
      const errs=Object.entries(result.loads||{}).filter(([,v])=>v==='error').map(([k])=>k);
      sm.textContent=!on?'Apagada · conserva sus filtros':layer==='tren'?
        (errs.length?'Error de carga: '+errs.join(', ')+' · reintenta en Tren':(r.ids.length?r.relations.toLocaleString('es-ES')+' relaciones o líneas':'Cero rutas')+(r.reason==='empty-group'?' · un grupo vacío':'')):
        (r.reason==='loading'?'sin datos todavía':r.ids.length?r.tramos.toLocaleString('es-ES')+' tramos':'Cero tramos')+(r.reason==='empty-group'?' · un grupo vacío':r.reason==='no-match'?' · combinación sin resultados':'');
      text.append(nm,sm);label.append(sw,text);li.append(label);
      const groups=restricted(layer);
      if(groups.length){
        const ul=document.createElement('ul');ul.className='active-groups';
        for(const g of groups){
          const gi=document.createElement('li'),t=document.createElement('span'),b=document.createElement('button');
          t.textContent=g.name+': '+g.text;b.type='button';b.className='link';b.textContent='Limpiar';b.setAttribute('aria-label','Limpiar '+g.name+' de '+nm.textContent);
          b.onclick=()=>C.setState(E.clearGroup(canon(),layer,g.group));
          gi.append(t,b);ul.append(gi);
        }
        li.append(ul);
      }else{const p=document.createElement('p');p.className='muted';p.textContent='Sin filtros: '+(layer==='tren'?'todas las familias.':'todos los tramos.');li.append(p);}
      const open=document.createElement('button');open.type='button';open.className='ghost';open.textContent='Abrir '+nm.textContent;open.onclick=()=>show(layer,{focus:true});li.append(open);
      list.append(li);
    }
    for(const cat of Object.keys(CATS).filter(c=>CATS[c].group))for(const input of switches(cat).filter(i=>i.checked)){
      n++;
      const li=document.createElement('li'),label=document.createElement('label'),sw=document.createElement('input'),text=document.createElement('span'),nm=document.createElement('span'),sm=document.createElement('small');
      label.className='layer-main';sw.type='checkbox';sw.setAttribute('role','switch');sw.checked=true;
      sw.onchange=()=>{if(!sw.checked)turnOff(input);};
      text.className='layer-text';nm.className='layer-name';nm.textContent=nameOf(input);sm.textContent=CATS[cat].title;
      text.append(nm,sm);label.append(sw,text);li.className='layer is-on';li.append(label);list.append(li);
    }
    if(!n){const li=document.createElement('li');li.className='active-empty';li.textContent='No hay capas activas.';list.append(li);}
  }

  function sync(){
    pending=false;
    const open=!tools.hidden;
    let total=0;
    for(const cat of Object.keys(CATS).filter(c=>CATS[c].group)){
      const on=switches(cat).filter(i=>i.checked).length;total+=on;
      const badge=rail.querySelector('[data-count="'+cat+'"]');if(badge){badge.hidden=!on;badge.textContent=on;}
    }
    for(const layer of ['tren','vias']){const on=canonOn(layer);total+=on?1:0;const b=rail.querySelector('[data-count="'+layer+'"]');if(b){b.hidden=!on;b.textContent=on?'1':'';}}
    const all=rail.querySelector('[data-count="activas"]');all.hidden=!total;all.textContent=total;
    for(const b of $$('button[data-cat]',rail)){
      const sel=open&&(b.dataset.cat==='relieve'?current==='territorio'&&tools.dataset.territoryTab==='relief':b.dataset.cat===current&&(current!=='territorio'||tools.dataset.territoryTab!=='relief'));
      b.setAttribute('aria-expanded',String(sel));b.classList.toggle('is-selected',sel);
      const count=rail.querySelector('[data-count="'+b.dataset.cat+'"]');
      // Nombre accesible desde el contenido (sin aria-label, para que coincida con el texto visible · WCAG 2.5.3):
      // el número de la insignia se oculta a los lectores y se lee completo en un texto oculto tras la etiqueta.
      b.removeAttribute('aria-label');
      if(count)count.setAttribute('aria-hidden','true');
      let sr=b.querySelector('.rail-sr');if(!sr){sr=document.createElement('span');sr.className='rail-sr visually-hidden';b.querySelector('.rail-label').after(sr);}
      sr.textContent=count&&!count.hidden?', '+count.textContent+(count.textContent==='1'?' capa activa':' capas activas'):'';
    }
    // Resumen y acción de grupo (solo capas conmutables; las facetas y el tema no cuentan).
    const summary=$('#tools-summary'),text=$('#tools-count'),off=$('#tools-off');
    if(CATS[current].group){
      const list=switches(current),on=list.filter(i=>i.checked).length;
      text.textContent=on+' de '+list.length+(list.length===1?' capa activa':' capas activas');off.hidden=!on;summary.hidden=false;
    }else if(current==='activas'){
      text.textContent=total?(total===1?'1 capa activa':total+' capas activas'):'Ninguna capa activa';off.hidden=!total;summary.hidden=false;
    }else if(CATS[current].canon){
      const r=root.AtlasCapas?.result?.()?.[current],on=canonOn(current);
      text.textContent=!on?'Capa apagada · conserva sus filtros'
        :r?.reason==='loading'?'Sin datos todavía'
        :current==='tren'?(r?.ids.length?r.relations.toLocaleString('es-ES')+' relaciones o líneas':'Cero rutas con esta selección')
        :(r?.ids.length?r.tramos.toLocaleString('es-ES')+' tramos':'Cero tramos con estos filtros');
      off.hidden=true;summary.hidden=false;
    }else summary.hidden=true;
    for(const l of $$('.layer',tools))l.classList.toggle('is-on',!!l.querySelector('input[role=switch]')?.checked);
    // Chevrón de Población: solo con la capa encendida.
    const more=$('.layer-more'),pop=$('#population-toggle');
    if(more){more.hidden=!pop.checked;$('#population-more').hidden=pop.checked&&more.getAttribute('aria-expanded')==='false';}
    if(current==='activas')renderActive();
  }
  const later=()=>{if(!pending){pending=true;setTimeout(sync,0);}};
  function territoryTab(tab){
    if(!['style','relief','context'].includes(tab))tab='style';
    tools.dataset.territoryTab=tab;
    for(const b of $$('[data-territory-tab]',tools))b.setAttribute('aria-pressed',String(b.dataset.territoryTab===tab));
    for(const page of $$('.territory-page',tools))page.hidden=page.id!=='territory-'+tab;
    later();
  }
  for(const b of $$('[data-territory-tab]',tools))b.onclick=()=>territoryTab(b.dataset.territoryTab);
  const expand=$('#tools-expand');
  if(expand)expand.onclick=()=>{const on=tools.classList.toggle('is-expanded');expand.setAttribute('aria-expanded',String(on));expand.textContent=on?'Reducir':'Ampliar';};

  $('#tools-off').onclick=()=>{
    const cats=current==='activas'?Object.keys(CATS).filter(c=>CATS[c].group):[current];
    for(const cat of cats)for(const i of switches(cat).filter(i=>i.checked))turnOff(i);
    if(current==='activas'&&root.AtlasCapas){let st=canon();for(const l of ['tren','vias'])st=root.AtlasEstado.setLayer(st,l,false);root.AtlasCapas.setState(st);}
    sync();
  };
  $('.layer-more')?.addEventListener('click',e=>{
    const b=e.currentTarget,open=b.getAttribute('aria-expanded')!=='true';
    b.setAttribute('aria-expanded',String(open));$('#population-more').hidden=!open;
  });
  rail.addEventListener('click',e=>{
    const b=e.target.closest('button[data-cat]');if(!b)return;
    if(!tools.hidden&&b.getAttribute('aria-expanded')==='true'&&!compact.matches){opener=b;close();return;}
    opener=b;show(b.dataset.cat,{focus:!compact.matches});
  });
  $('#tools-close').onclick=close;
  tools.addEventListener('change',later);
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.defaultPrevented||compact.matches||tools.hidden||!$('#info').hidden)return;
    if(tools.contains(document.activeElement)||rail.contains(document.activeElement)){e.preventDefault();close();}
  });
  // Cualquier código que pliegue o despliegue el panel (ficha en móvil, botón «Capas») actualiza la barra.
  new MutationObserver(()=>{later();root.AtlasVisor?.renderLegend();}).observe(tools,{attributes:true,attributeFilter:['hidden']});

  // En móvil la barra pasa a ser una banda horizontal dentro del panel.
  function place(){
    if(expand)expand.hidden=current!=='territorio'||!compact.matches;
    if(compact.matches){if(rail.parentElement!==tools)head.after(rail);}
    else if(rail.parentElement===tools)tools.before(rail);
  }
  compact.addEventListener?.('change',place);place();
  show(current,{open:false});

  root.AtlasPanel={sync:later,show};
})(window);
