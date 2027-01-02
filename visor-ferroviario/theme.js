/* Tema común de las herramientas ferroviarias: respeta la selección del manual. */
(function(){
 'use strict';
 var root=document.documentElement,parentRoot=null,observer=null,choice=null;
 var icons={moon:'<path d="M20.2 14.1A8.4 8.4 0 0 1 9.9 3.8 8.5 8.5 0 1 0 20.2 14.1Z"/>',sun:'<circle cx="12" cy="12" r="3.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>'};
 try{choice=localStorage.getItem('ferro_theme');if(window.frameElement){var tree=window.frameElement.getRootNode();parentRoot=tree.host||window.parent.document.documentElement;}}catch(e){}
 function dark(){var t=root.getAttribute('data-theme');return t?t==='dark':matchMedia('(prefers-color-scheme:dark)').matches;}
 function icon(){
   var b=document.getElementById('atlas-theme');
   if(!b)return;
   var label=dark()?'Activar tema claro':'Activar tema oscuro';
   b.setAttribute('aria-label',label);
   b.title=label;
   b.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
     +icons[dark()?'sun':'moon']+'</svg>';
 }
 function apply(){var t=parentRoot?parentRoot.getAttribute('data-theme'):choice;if(t==='light'||t==='dark')root.setAttribute('data-theme',t);else root.removeAttribute('data-theme');icon();}
 apply();
 if(parentRoot){observer=new MutationObserver(apply);observer.observe(parentRoot,{attributes:true,attributeFilter:['data-theme']});addEventListener('pagehide',()=>observer.disconnect(),{once:true});}
 addEventListener('storage',e=>{if(e.key==='ferro_theme'){choice=e.newValue;apply();}});
 matchMedia('(prefers-color-scheme:dark)').addEventListener('change',apply);
 document.addEventListener('DOMContentLoaded',()=>{
  if(!parentRoot){
   var target=document.querySelector('.atlas-header nav');
   if(!target){var head=document.querySelector('.cb-head');if(head){target=document.createElement('div');target.className='rail-theme-actions';var ref=head.querySelector('#ref');if(ref)target.append(ref);head.append(target);}}
   if(target){
     var b=document.createElement('button');
     b.type='button';
     b.id='atlas-theme';
     b.className='rail-theme-toggle';
     b.addEventListener('click',
       ()=>{
         choice=dark()?'light':'dark';
         try{localStorage.setItem('ferro_theme',choice);localStorage.setItem('bm_me_theme',JSON.stringify(choice));}catch(e){}
         apply();
       });
     target.append(b);
   }
  }
  apply();
  var header=document.querySelector('.atlas-header'),footer=document.querySelector('body>footer'),mm=document.getElementById('mm'),bar=document.getElementById('consulta');
  if(header&&document.getElementById('map')){
   var last=-1;
   var resize=()=>{
     var h=Math.ceil((getComputedStyle(header).position==='absolute'?0:header.getBoundingClientRect().height)
       +(mm?mm.getBoundingClientRect().height:0)+(footer?footer.getBoundingClientRect().height:0)
       +(bar&&bar.parentElement===document.body?bar.getBoundingClientRect().height:0));
     if(h===last)return;
     last=h;
     root.style.setProperty('--atlas-chrome-height',h+'px');
     requestAnimationFrame(()=>dispatchEvent(new Event('resize')));
   };
   var watch=new ResizeObserver(resize);watch.observe(header);if(bar)watch.observe(bar);resize();
  }
 });
}());
