/* Exporta el fotograma del mapa abierto, dentro de render, antes de que WebGL descarte su búfer.
   No crea un segundo mapa. PNG, JPG y PDF comparten composición, cartelas y fuentes. */
(function(root){
 'use strict';
 const $=id=>document.getElementById(id);
 const abortError=()=>new DOMException('Exportación cancelada.','AbortError');
 const checkAbort=signal=>{if(signal?.aborted)throw abortError();};
 let currentJob=null,pdfPromise=null,files=[];
 const fonts={title:4.7,subtitle:2.6,body:2.7,credit:2.2};
 const PAPER='#fbfbfb',INK='#1d2638';
 function northArrow(bearing){const a=-bearing*Math.PI/180,c=Math.cos(a),s=Math.sin(a),point=(x,y)=>[x*c-y*s,x*s+y*c];return {lines:[[[0,5],[0,-3]],[[0,-3],[-1.5,0]],[[0,-3],[1.5,0]]].map(line=>line.map(([x,y])=>point(x,y))),label:point(-1,-5)};}
 const uniformScale=(terrain,pitch)=>!terrain&&Math.abs(pitch)<0.01;
 function dimensions(paper,orientation,requested,mobile=false){
   const long=paper==='A3'?420:297,short=paper==='A3'?297:210;
   const mmW=orientation==='portrait'?short:long,mmH=orientation==='portrait'?long:short;
   const pixels=mobile?12e6:24e6,side=mobile?4096:8192;
   const dpi=Math.min(requested,Math.floor(25.4*Math.sqrt(pixels/(mmW*mmH))),Math.floor(side*25.4/Math.max(mmW,mmH)));
   return {mmW,mmH,dpi,W:Math.round(mmW*dpi/25.4),H:Math.round(mmH*dpi/25.4)};
 }
 function filename(title){return title.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,75)||'mapa-ferroviario';}
 const sleep=(ms,signal)=>new Promise((resolve,reject)=>{
   checkAbort(signal);const done=()=>{signal?.removeEventListener('abort',cancel);resolve();};
   const timer=setTimeout(done,ms),cancel=()=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);reject(abortError());};signal?.addEventListener('abort',cancel,{once:true});
 });
 function abortable(promise,signal){return new Promise((resolve,reject)=>{
   checkAbort(signal);const cancel=()=>reject(abortError());signal.addEventListener('abort',cancel,{once:true});
   promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancel));
 });}
 function activeSources(map){
   const style=map.getStyle(),zoom=map.getZoom?.()??0,visible=new Set((style?.layers||[]).filter(l=>l.layout?.visibility!=='none'&&(l.minzoom===undefined||zoom>=l.minzoom)&&(l.maxzoom===undefined||zoom<l.maxzoom)).map(l=>l.source));
   if(map.getTerrain?.()?.source)visible.add(map.getTerrain().source);
   return Object.entries(style?.sources||{}).filter(([id])=>visible.has(id));
 }
 const requiredSources=map=>activeSources(map).filter(([,s])=>s.type==='geojson').map(([id])=>id);
 async function waitMap(map,{signal,ready=()=>true,timeout=45000,backgroundWait=5000}={}){
   const start=Date.now();let stable=0;
   while(true){
     checkAbort(signal);const pending=requiredSources(map).filter(id=>!map.isSourceLoaded(id));
     const backgroundPending=activeSources(map).some(([id,s])=>s.type!=='geojson'&&!map.isSourceLoaded(id));
     if(ready()&&!pending.length&&(!backgroundPending||Date.now()-start>=Math.min(backgroundWait,timeout/5))){if(++stable>=2)return;}else stable=0;
     if(Date.now()-start>timeout)throw new Error('Las capas siguen cargando'+(pending.length?' ('+pending.join(', ')+')':'')+'. Reintenta al terminar la carga o desactiva la capa que da error.');
     await sleep(120,signal);
   }
 }
 // Copia 2D dentro del mismo render: funciona con preserveDrawingBuffer=false y con relieve.
 function readFrame(map,{signal,ready,timeout=45000}={}){
   return new Promise((resolve,reject)=>{
     checkAbort(signal);let settled=false;
     const finish=(error,frame)=>{if(settled)return;settled=true;clearTimeout(timer);map.off('render',render);signal?.removeEventListener('abort',cancel);map.getCanvas().removeEventListener('webglcontextlost',lost);error?reject(error):resolve(frame);};
     const cancel=()=>finish(abortError()),lost=()=>finish(new Error('Se ha interrumpido la imagen del mapa. Recarga el visor y vuelve a exportar.'));
     const render=()=>{try{
       if(!ready()||requiredSources(map).some(id=>!map.isSourceLoaded(id)))return;
       const source=map.getCanvas(),canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;
       const ctx=canvas.getContext('2d');if(!ctx||!canvas.width||!canvas.height)throw new Error('No hay memoria para preparar la imagen. Utiliza calidad estándar.');
       ctx.drawImage(source,0,0);
       // MapLibre puede limitar el tamaño; las cartelas usan la proporción real, no la solicitada.
       const ratio=source.width/map.getContainer().clientWidth;
       root.AtlasStationCartelas?.draw(ctx,ratio,root.AtlasStationCartelas.snapshot());
       finish(null,{canvas,ratio});
     }catch(error){finish(error);}};
     const timer=setTimeout(()=>finish(new Error('El mapa no ha podido dibujar la imagen. Reintenta con calidad estándar.')),timeout);
     signal?.addEventListener('abort',cancel,{once:true});map.getCanvas().addEventListener('webglcontextlost',lost);map.on('render',render);map.triggerRepaint();
   });
 }
 function encode(canvas,mime,signal){return new Promise((resolve,reject)=>{
   checkAbort(signal);const timer=setTimeout(()=>reject(new Error('La imagen es demasiado grande para este navegador. Utiliza calidad estándar.')),20000);
   try{canvas.toBlob(blob=>{clearTimeout(timer);if(signal?.aborted)reject(abortError());else blob?resolve(blob):reject(new Error('No se ha podido crear la imagen. Utiliza calidad estándar.'));},mime,.95);}catch(error){clearTimeout(timer);reject(error);}
 });}
 function loadPdf(){
   if(root.jspdf?.jsPDF)return Promise.resolve(root.jspdf.jsPDF);
   return pdfPromise??=new Promise((resolve,reject)=>{
     const script=document.createElement('script');
     const failed=()=>{clearTimeout(timer);script.remove();pdfPromise=null;reject(new Error('No se ha podido cargar el generador de PDF. Reintenta o descarga PNG.'));};
     const timer=setTimeout(failed,15000);script.src='vendor/jspdf.umd.min.js';script.onerror=failed;
     script.onload=()=>{if(!root.jspdf?.jsPDF){failed();return;}clearTimeout(timer);resolve(root.jspdf.jsPDF);};document.head.append(script);
   });
 }
 function releaseFiles(){for(const f of files)URL.revokeObjectURL(f.url);files=[];}
 function deliver(blobs){
   const previous=files;files=blobs.map(f=>({...f,url:URL.createObjectURL(f.blob)}));
   // Enlaces duraderos para navegadores que bloquean descargas automáticas después de una operación asíncrona.
   const host=$('export-files');host.replaceChildren();host.hidden=false;
   for(const f of files){
     const a=document.createElement('a'),mb=f.blob.size>=1024*1024;
     a.href=f.url;
     a.download=f.name;
     a.className='export-file';
     a.textContent='Descargar '+f.name+' · '
       +new Intl.NumberFormat('es-ES',{maximumFractionDigits:mb?1:0}).format(f.blob.size/(mb?1024*1024:1024))+(mb?' MB':' KB');
     host.append(a);
   }
   if(files.length)host.querySelector('a').click();
   setTimeout(()=>previous.forEach(f=>URL.revokeObjectURL(f.url)),60000);
 }
 function setBusy(busy){
   $('export-options').disabled=busy;$('export-cancel').hidden=!busy;$('export-map').textContent=busy?'Preparando archivo…':'Descargar mapa';
   $('export-options').setAttribute('aria-busy',String(busy));
 }
 function setFont(ctx,size,bold=false){ctx.font=(bold?'600 ':'')+size+'px system-ui, sans-serif';}
 function lines(ctx,text,width,size=fonts.body,bold=false){
   setFont(ctx,size,bold);const out=[];let line='';
   for(const word of String(text||'').split(/\s+/)){
     if(!word)continue;
     if(ctx.measureText(line+(line?' ':'')+word).width<=width){line+=(line?' ':'')+word;continue;}
     if(line){out.push(line);line='';}
     // También se parten URLs y códigos largos.
     for(const char of word){if(line&&ctx.measureText(line+char).width>width){out.push(line);line='';}line+=char;}
   }
   if(line)out.push(line);return out;
 }
 function activeCredits(map){
   const style=map.getStyle(),active=new Set(style.layers.filter(l=>l.layout?.visibility!=='none').map(l=>l.source));if(map.getTerrain()?.source)active.add(map.getTerrain().source);
   return [...new Set(Object.entries(style.sources).filter(([id])=>active.has(id)).map(([,s])=>s.attribution).filter(Boolean))].map(t=>{const el=document.createElement('span');el.innerHTML=t;return el.textContent;}).join(' · ');
 }
 function legendRows(ctx,items,width){
   const columns=width>230?3:2,gap=5,colW=(width-gap*(columns-1))/columns,rows=[];
   for(let i=0;i<items.length;i+=columns){
     const cells=items.slice(i,i+columns).map(item=>({...item,markW:item.bubble?2*item.r+4:10,lines:lines(ctx,item.name,colW-(item.bubble?2*item.r+7:13))}));
     rows.push({cells,colW,gap,height:Math.max(...cells.map(c=>Math.max(4.5,c.lines.length*3.8+1,c.bubble?2*c.r+4:0)))});
   }return rows;
 }
 function splitRows(rows,height){
   const pages=[];let page=[],used=0;for(const row of rows){if(page.length&&used+row.height>height){pages.push(page);page=[];used=0;}page.push(row);used+=row.height;}if(page.length)pages.push(page);return pages;
 }
 function legendMark(ctx,item,x,y){
   const color=item.color||'#586278';ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=item.thick?1.4:.8;
   if(item.fill){ctx.globalAlpha=item.opacity??1;ctx.fillRect(x,y-2.2,7,3);}
   else if(item.point){ctx.beginPath();ctx.arc(x+3,y-1,1.3,0,2*Math.PI);ctx.fill();}
   else{
     if(item.outline){ctx.strokeStyle='#657365';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(x,y-1);ctx.lineTo(x+7,y-1);ctx.stroke();ctx.strokeStyle=color;ctx.lineWidth=.8;}
     ctx.setLineDash(item.pattern==='project'?[.4,1.1]:item.dash?[2,1.2]:[]);
     for(const d of item.double?[-1.5,-.4]:[-1]){ctx.beginPath();ctx.moveTo(x,y+d);ctx.lineTo(x+7,y+d);ctx.stroke();}
   }ctx.restore();
 }
 function paintText(ctx,rows,x,y,size=fonts.body,bold=false){setFont(ctx,size,bold);ctx.fillStyle=INK;for(const row of rows){ctx.fillText(row,x,y);y+=size*1.4;}return y;}
 function paintRow(ctx,row,y){row.cells.forEach((cell,i)=>{const x=12+i*(row.colW+row.gap);
   if(cell.bubble){const cy=y+row.height/2-2;ctx.save();ctx.fillStyle='#dbcfD8';ctx.strokeStyle='#99768f';ctx.lineWidth=.25;ctx.beginPath();ctx.arc(x+cell.markW/2-2,cy,cell.r,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();paintText(ctx,cell.lines,x+cell.markW,cy+1);}
   else{legendMark(ctx,cell,x,y);paintText(ctx,cell.lines,x+10,y);}
 });return y+row.height;}
 function sheet(dim){
   const canvas=document.createElement('canvas');
   canvas.width=dim.W;
   canvas.height=dim.H;
   const ctx=canvas.getContext('2d');
   if(!ctx)throw new Error('No hay memoria para crear la hoja. Utiliza calidad estándar.');
   ctx.scale(dim.dpi/25.4,dim.dpi/25.4);
   ctx.fillStyle=PAPER;
   ctx.fillRect(0,0,dim.mmW,dim.mmH);
   return {canvas,ctx};
 }
 function composition(dim,snapshot,options,ratio){
   const measure=document.createElement('canvas').getContext('2d'),width=dim.mmW-24;
   const title=lines(measure,options.title,width,fonts.title,true),titleBottom=12+title.length*fonts.title*1.4;
   const mapY=titleBottom+8,credits=lines(measure,snapshot.credits,width,fonts.credit);
   const footer=options.metrics?[snapshot.query,snapshot.metrics,...snapshot.warnings].filter(Boolean).flatMap(t=>lines(measure,t,width)):snapshot.warnings.flatMap(t=>lines(measure,t,width));
   const minMapH=Math.min(80,(dim.mmH-mapY-30)*.6),available=dim.mmH-mapY-16,creditHeight=credits.length*fonts.credit*1.4+5;
   const textHeight=footer.length*fonts.body*1.4+creditHeight+5,footerOnMap=textHeight<available-minMapH;
   const maxBubble=Math.max(0,...snapshot.legend.filter(i=>i.bubble).map(i=>i.radius*width/snapshot.cssWidth));
   const bubbleScale=[1,.5,.25,.1,.05,.01,.001].find(k=>maxBubble*k<=6)||.001;
   const reserved=footerOnMap?textHeight:creditHeight+5,rows=legendRows(measure,options.legend?snapshot.legend.map(item=>item.bubble?{...item,name:item.name+(bubbleScale<1?' · clave al '+(bubbleScale*100)+' % del mapa':''),r:item.radius*width/snapshot.cssWidth*bubbleScale}:item):[],width);
   const legendBudget=Math.max(0,Math.min(24,available-minMapH-reserved));
   let used=0,count=0;while(count<rows.length&&used+rows[count].height<=legendBudget){used+=rows[count++].height;}
   const extra=rows.slice(count),hasAnnex=extra.length>0||!footerOnMap;
   const mapH=available-used-reserved-(hasAnnex?6:0),mapW=Math.min(width,mapH*ratio);
   if(mapH<25)throw new Error('Las fuentes ocupan demasiado espacio. Selecciona A3 para esta consulta.');
   // Se reservó la cota superior; los círculos se dibujan a la misma escala física que en el mapa final.
   for(const row of rows)for(const cell of row.cells)if(cell.bubble)cell.r=cell.radius*mapW/snapshot.cssWidth*bubbleScale;
   return {title,mapY,mapW,mapH:mapW/ratio,mapX:(dim.mmW-mapW)/2,rows:rows.slice(0,count),extra,credits,footer,footerOnMap,hasAnnex};
 }
 function drawMap(dim,layout,frame,snapshot){
   const {canvas,ctx}=sheet(dim);let y=paintText(ctx,layout.title,12,16,fonts.title,true);
   paintText(ctx,[snapshot.subtitle],12,y+1,fonts.subtitle);ctx.drawImage(frame.canvas,layout.mapX,layout.mapY,layout.mapW,layout.mapH);
   const arrow=northArrow(snapshot.camera.bearing),ax=layout.mapX+layout.mapW-8,ay=layout.mapY+10;
   ctx.save();ctx.translate(ax,ay);ctx.strokeStyle=INK;ctx.lineWidth=.45;ctx.beginPath();for(const [[a,b],[c,d]]of arrow.lines){ctx.moveTo(a,b);ctx.lineTo(c,d);}ctx.stroke();paintText(ctx,['N'],arrow.label[0],arrow.label[1],2.6);ctx.restore();
   if(uniformScale(snapshot.terrain,snapshot.camera.pitch)){
     const mpp=40075016.686*Math.cos(snapshot.camera.center.lat*Math.PI/180)/(512*2**snapshot.camera.zoom),target=mpp*snapshot.cssWidth*.15,power=10**Math.floor(Math.log10(target));
     const distance=[5,2,1].map(n=>n*power).find(n=>n<=target)||power/2,length=distance/mpp*layout.mapW/snapshot.cssWidth,x=layout.mapX+5,base=layout.mapY+layout.mapH-5;
     ctx.fillStyle=PAPER;ctx.fillRect(x-1,base-5,length+4,7);ctx.strokeStyle=INK;ctx.lineWidth=.45;ctx.beginPath();ctx.moveTo(x,base);ctx.lineTo(x+length,base);ctx.stroke();paintText(ctx,[distance>=1000?distance/1000+' km':distance+' m'],x,base-2,2.4);
   }else paintText(ctx,['Perspectiva: escala variable'],layout.mapX+5,layout.mapY+layout.mapH-5,2.5);
   y=layout.mapY+layout.mapH+7;for(const row of layout.rows)y=paintRow(ctx,row,y);
   if(layout.hasAnnex)y=paintText(ctx,['La leyenda y el detalle continúan en las hojas siguientes.'],12,y+1,fonts.subtitle)+2;
   if(layout.footerOnMap)y=paintText(ctx,layout.footer,12,y+2)+1;
   paintText(ctx,layout.credits,12,y,fonts.credit);
   paintText(ctx,['Visor del Manual de Ferrocarriles · salida '+dim.dpi+' ppp'+(dim.mapDpi<dim.dpi-1?' · detalle del mapa '+dim.mapDpi+' ppp':'')],12,dim.mmH-6,2.2);
   return canvas;
 }
 function annexes(dim,layout){
   const width=dim.mmW-24,measure=document.createElement('canvas').getContext('2d');
   const notes=layout.footerOnMap?[]:layout.footer.map(name=>({lines:lines(measure,name,width),height:Math.max(4.5,lines(measure,name,width).length*3.8+1)}));
   return splitRows([...layout.extra,...notes],dim.mmH-48);
 }
 function drawAnnex(dim,rows,page,total){
   const {canvas,ctx}=sheet(dim);paintText(ctx,['Leyenda y detalle de la consulta'],12,17,fonts.title,true);let y=29;
   for(const row of rows){if(row.cells)y=paintRow(ctx,row,y);else{paintText(ctx,row.lines,12,y);y+=row.height;}}
   paintText(ctx,['Hoja '+page+' de '+total],12,dim.mmH-7,fonts.credit);return canvas;
 }
 async function run({map,dataset,snapshot,ready=()=>true}){
   if(currentJob)return;const controller=new AbortController(),signal=controller.signal;currentJob=controller;
   const message=$('action-message'),
     options={format:$('export-format').value,paper:$('export-paper').value,orientation:$('export-orientation').value,
       dpi:Number($('export-quality').value),title:$('export-title').value.trim()||'Red ferroviaria de España',
       legend:$('export-legend').checked,metrics:$('export-metrics').checked};
   setBusy(true);let originalRatio,frame;
   try{
     if(!map?.getStyle()?.layers?.length)throw new Error('Espera a que se abra el mapa.');
     // El papel es claro: se exporta siempre el mapa de día, también desde el tema oscuro.
     root.AtlasNight?.pause(true);
     map.stop();const initial=JSON.stringify(snapshot().view);message.textContent='Esperando a que terminen las capas del mapa…';
     await waitMap(map,{signal,ready});checkAbort(signal);
     if(initial!==JSON.stringify(snapshot().view))throw new Error('La vista ha cambiado durante la preparación. Vuelve a descargar el mapa con la nueva selección.');
     const shot=snapshot();shot.camera={center:map.getCenter(),zoom:map.getZoom(),bearing:map.getBearing(),pitch:map.getPitch()};shot.cssWidth=map.getContainer().clientWidth;shot.credits=activeCredits(map);shot.warnings??=[];
     const dim=dimensions(options.paper,options.orientation,options.dpi,map.getContainer().clientWidth<760),ratio=shot.cssWidth/map.getContainer().clientHeight;
     const layout=composition(dim,shot,options,ratio),pages=annexes(dim,layout),total=1+pages.length;
     const states=new Map();for(const f of dataset.rail.features){const s=map.getFeatureState({source:'rail',id:f.id});if(s&&(s.selected||s.trains!==undefined))states.set(f.id,{...s});}
     message.textContent='Capturando tu mapa y sus etiquetas…';originalRatio=map.getPixelRatio();map.setPixelRatio(Math.max(originalRatio,layout.mapW*dim.dpi/25.4/shot.cssWidth));
     await waitMap(map,{signal,ready});frame=await readFrame(map,{signal,ready});
     if(activeSources(map).some(([id,s])=>s.type!=='geojson'&&!map.isSourceLoaded(id)))shot.warnings.push('El fondo o el relieve tiene teselas pendientes; se guarda la representación disponible.');
     if(initial!==JSON.stringify(snapshot().view))throw new Error('La vista ha cambiado durante la captura. Vuelve a descargar el mapa con la nueva selección.');
     map.setPixelRatio(originalRatio);originalRatio=undefined;
     dim.mapDpi=Math.min(dim.dpi,Math.round(frame.canvas.width/layout.mapW*25.4));
     let mismatches=0;for(const [id,s]of states){const after=map.getFeatureState({source:'rail',id});if(after.trains!==s.trains||Boolean(after.selected)!==Boolean(s.selected))mismatches++;}
     root.AtlasExport.lastCheck={method:'current-map',copied:0,mismatches,withTrains:[...states.values()].filter(s=>s.trains!==undefined).length,pages:total,dpi:dim.dpi,mapDpi:dim.mapDpi,canvas:[frame.canvas.width,frame.canvas.height]};
     if(mismatches)throw new Error('La selección ferroviaria ha cambiado durante la captura. Reintenta la descarga.');
     message.textContent='Creando '+options.format+' · '+total+' '+(total===1?'hoja':'hojas')+'…';checkAbort(signal);
     const name=filename(options.title),blobs=[];let pdf;
     if(options.format==='PDF'){
       const Pdf=await abortable(loadPdf(),signal);
       checkAbort(signal);
       pdf=new Pdf({orientation:options.orientation,unit:'mm',format:options.paper.toLowerCase(),compress:true});
       pdf.setProperties({title:options.title,subject:shot.query,creator:'Visor del Manual de Ferrocarriles'});
     }
     for(let i=0;i<total;i++){
       checkAbort(signal);const canvas=i===0?drawMap(dim,layout,frame,shot):drawAnnex(dim,pages[i-1],i+1,total);
       if(pdf){if(i)pdf.addPage();pdf.addImage(canvas,'PNG',0,0,dim.mmW,dim.mmH,undefined,'FAST');}
       else blobs.push({blob:await abortable(encode(canvas,options.format==='JPG'?'image/jpeg':'image/png',signal),signal),name:name+(i?'-leyenda-'+(i+1):'')+'.'+options.format.toLowerCase()});
       canvas.width=canvas.height=1;
       await sleep(0,signal);
     }
     if(pdf)blobs.push({blob:pdf.output('blob'),name:name+'.pdf'});checkAbort(signal);deliver(blobs);
     message.textContent=options.format+' preparado · '+dim.W+' × '+dim.H+' px · '+dim.dpi+' ppp'+(total>1?' · '+total+' hojas':'')+'. Si la descarga no comienza, utiliza '+(blobs.length>1?'los enlaces de los archivos.':'el enlace del archivo.')+(shot.warnings.length?' '+shot.warnings.join(' '):'');
   }catch(error){message.textContent=error.name==='AbortError'?'Exportación cancelada.':'No se ha exportado: '+error.message;root.AtlasExport.lastError=error.message;}
   finally{try{if(originalRatio!==undefined)map.setPixelRatio(originalRatio);}finally{root.AtlasNight?.pause(false);if(frame)frame.canvas.width=frame.canvas.height=1;currentJob=null;setBusy(false);}}
 }
 root.AtlasExport={run,deliver,cancel:()=>currentJob?.abort(),busy:()=>Boolean(currentJob)};
 root.addEventListener?.('pagehide',e=>{currentJob?.abort();if(!e.persisted)releaseFiles();});
 if(typeof module!=='undefined')module.exports={northArrow,uniformScale,dimensions,filename,splitRows,waitMap};
})(typeof window==='undefined'?globalThis:window);
