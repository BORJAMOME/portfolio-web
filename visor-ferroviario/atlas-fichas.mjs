/* Fichas de estaciones y tramos. */
import {estado, $, CFG, fecha, number, writeHash} from "./atlas-estado.mjs?v=b9f8663f";

/* ── ficha (hoja inferior en móvil) ── */
export function clearSelection(){
  if(estado.selectedId!==null&&estado.map?.getSource("rail"))estado.map.setFeatureState({source:"rail",id:estado.selectedId},{selected:false});
  estado.selectedId=null;
}
function closeInfo(){
  estado.infoRevision++;markStation(null);
  $("#info").hidden=true;
  clearSelection();
  window.AtlasCapas?.clearSelection();
  window.AtlasPopulation?.clearSelection();
  window.AtlasRoute?.clearMap();
  estado.infoOpener?.focus?.();estado.infoOpener=null;
  writeHash();
}
/* En móvil la ficha es una hoja con tres alturas (asa: toque, flechas o arrastre) y, mientras está abierta, el buscador
   se pliega a un botón; se despliega al entrar en él y se vuelve a plegar al salir. En escritorio no cambia nada. */
const ALTURAS=["baja","media","alta"],info=$("#info"),grip=$("#info-grip"),searchBar=$("#route-bar");
function setAltura(value){
  info.dataset.alto=value;if(value==="baja")info.scrollTop=0;
  grip.setAttribute("aria-label","Altura de la ficha: "+value+". Púlsala o usa las flechas arriba y abajo para cambiarla");
}
setAltura("media");
{
  let drag=null,moved=false;
  grip.addEventListener("click",()=>{if(moved){moved=false;return;}setAltura(info.dataset.alto==="media"?"alta":"media");});
  grip.addEventListener("keydown",event=>{
    const step={ArrowUp:1,ArrowDown:-1}[event.key];if(!step)return;
    event.preventDefault();setAltura(ALTURAS[Math.max(0,Math.min(2,ALTURAS.indexOf(info.dataset.alto)+step))]);
  });
  grip.addEventListener("pointerdown",event=>{moved=false;drag={y:event.clientY,height:info.getBoundingClientRect().height};grip.setPointerCapture(event.pointerId);});
  grip.addEventListener("pointermove",event=>{
    if(!drag)return;const up=drag.y-event.clientY;if(!moved&&Math.abs(up)<6)return;
    moved=true;info.style.maxHeight=Math.max(80,Math.min(info.parentElement.clientHeight-8,drag.height+up))+"px";
  });
  const drop=()=>{
    if(!drag)return;drag=null;if(!moved)return;
    const height=info.getBoundingClientRect().height,before=info.dataset.alto;info.style.maxHeight="";
    const distance=value=>{info.dataset.alto=value;return Math.abs(info.getBoundingClientRect().height-height);};
    const near=ALTURAS.map(value=>[distance(value),value]).sort((a,b)=>a[0]-b[0]);info.dataset.alto=before;setAltura(near[0][1]);
  };
  // El clic que sigue a un arrastre con ratón no cuenta; con el dedo no lo hay, así que la marca se borra enseguida.
  grip.addEventListener("pointerup",()=>{drop();setTimeout(()=>{moved=false;});});
  grip.addEventListener("pointercancel",()=>{drop();moved=false;});
}
const foldSearch=on=>searchBar.classList.toggle("is-folded",on);
searchBar.addEventListener("focusin",()=>foldSearch(false));
searchBar.addEventListener("focusout",event=>{if(event.relatedTarget&&!searchBar.contains(event.relatedTarget))foldSearch(true);});
document.addEventListener("pointerdown",event=>{if(!searchBar.contains(event.target))foldSearch(true);});
$("#close").onclick=closeInfo;
document.addEventListener("keydown",event=>{
  if(event.key!=="Escape")return;
  if(window.AtlasTerrainScene?.isOpen())return;
  if(!$("#info").hidden){closeInfo();event.preventDefault();}
  else if(CFG.compact()&&!$("#tools").hidden){$("#toggle-panel").click();$("#toggle-panel").focus();}
});
/* Ficha: antetítulo, título, subtítulo, etiquetas (líneas o marcas), cifras clave y atributos.
   La procedencia de cada dato queda en la atribución del mapa y en CAPAS.md, no en la ficha. */
function fillList(list,fields){
  for(const [key,value] of Object.entries(fields||{})) {
    if(value===undefined||value===null||value==="")continue;
    const dt=document.createElement("dt"),dd=document.createElement("dd");
    dt.textContent=key;
    if(value instanceof Node)dd.append(value);else dd.textContent=value?.title??value;
    list.append(dt,dd);
  }
}
function sourcesBlock(sources){
  const box=document.createElement("details"),summary=document.createElement("summary"),dl=document.createElement("dl");
  box.className="info-how";summary.textContent="De dónde sale cada dato";dl.className="info-dl";fillList(dl,sources);box.append(summary,dl);return box;
}
export function showInfo(kind,title,fields,opts={},actions,media) {
  if(opts?.url!==undefined)opts={};                       // llamadas antiguas: (…, fuente, acciones, imagen)
  opts={actions,media,...opts};
  estado.infoRevision++;
  if(info.hidden||(info.dataset.alto==="baja"&&!opts.keepFocus))setAltura("media");
  if(!opts.keepFocus||!searchBar.contains(document.activeElement))foldSearch(true);
  if($("#info").hidden)estado.infoOpener=document.activeElement!==document.body?document.activeElement:null;
  if($("#name").textContent!==title)info.scrollTop=0;   // otra ficha: se lee desde el principio
  $("#kind").textContent=kind;
  $("#name").textContent=title;
  const subtitle=$("#info-subtitle");subtitle.hidden=!opts.subtitle;subtitle.textContent=opts.subtitle||"";
  const chips=$("#info-chips");chips.replaceChildren();chips.hidden=!opts.chips?.length;
  for(const chip of opts.chips||[]){const li=document.createElement("li");li.textContent=chip.label;if(chip.color){CFG.muestra(li,chip.color);li.classList.add("coloured");}if(chip.title)li.title=chip.title;chips.append(li);}
  const open=$("#info-open");open.hidden=!opts.open;open.textContent=opts.open?.label||"";open.onclick=opts.open?.action||null;
  const facts=$("#info-facts");facts.replaceChildren();facts.hidden=!opts.facts?.length;
  for(const fact of opts.facts||[]){const div=document.createElement("div"),strong=document.createElement("strong"),span=document.createElement("span");strong.textContent=fact.value;span.textContent=fact.label;div.append(strong,span);facts.append(div);}
  const extra=$("#info-extra");
  for(const profile of extra.querySelectorAll('.profile'))profile.dispatchEvent(new Event('profile-dispose'));
  extra.replaceChildren();extra.hidden=!opts.extra;if(opts.extra)extra.append(opts.extra);
  // Una ficha que no es de ruta retira el trazo de la ruta anterior.
  $("#info").dataset.route=opts.route?"1":"";if(!opts.route)window.AtlasRoute?.clearMap();
  const figure=$("#info-media");figure.hidden=!opts.media;
  if(opts.media){const img=figure.querySelector("img");img.src=opts.media.src;img.alt=opts.media.alt;figure.querySelector("figcaption").textContent=opts.media.caption;}
  const list=$("#attributes");
  list.replaceChildren();fillList(list,fields);
  // Fichas de tramo: lo del tramo y lo de su línea, en bloques; la procedencia de cada dato, plegada.
  const own=$("#info-own"),more=$("#info-more");own.hidden=!opts.own;own.textContent=opts.own||"";
  more.replaceChildren();more.hidden=!opts.sources&&!opts.line;
  if(opts.sources)more.append(sourcesBlock(opts.sources));
  if(opts.line){
    const h=document.createElement("h3"),dl=document.createElement("dl");h.textContent=opts.line.title;dl.className="info-dl";fillList(dl,opts.line.fields);
    more.append(h,dl,sourcesBlock(opts.line.sources));
  }
  if(opts.actions?.length){
    const dt=document.createElement("dt"),dd=document.createElement("dd"),ul=document.createElement("ul");
    dt.textContent=opts.actionsLabel||"Rutas";ul.className="info-actions";
    for(const action of opts.actions){const li=document.createElement("li"),b=document.createElement("button");b.type="button";b.textContent=action.label;b.onclick=action.action;li.append(b);ul.append(li);}
    dd.append(ul);list.append(dt,dd);
  }
  $("#info").hidden=false;
  // En móvil la ficha ocupa la hoja inferior: se pliega el panel para que no se superpongan.
  if(CFG.compact()&&!$("#tools").hidden){$("#tools").hidden=true;$("#toggle-panel").setAttribute("aria-expanded","false");}
  if(!opts.keepFocus)$("#name").focus({preventScroll:true});
  writeHash();
}
/* Conexiones de una estación con otros modos: metro o metro ligero a pie (≤ 400 m) y aeropuertos o puertos cercanos (≤ 3 km). */
export function connections(coordinates){
  const out=[];
  const near=window.AtlasThemes?.nearbyStations?.(coordinates,400)||[];
  for(const s of near)out.push(s.network+": "+s.name+" ("+s.lines.join(", ")+") a "+number.format(Math.round(s.metres/10)*10)+" m");
  for(const x of window.AtlasTransport?.near?.(coordinates,3000)||[])out.push(x.kind+": "+x.name+" a "+(x.metres<1000?number.format(Math.round(x.metres/10)*10)+" m":number.format(Math.round(x.metres/100)/10)+" km"));
  return out.length?out.join("\n"):undefined;
}
const stationLines=(code,c)=>{const l=window.AtlasThemes?.nearLines?.(c,150)||[];return l.length?l.map(x=>(x.network||'')+' '+x.code).join(' · ')+' (trazado a ≤ 150 m)':undefined;};
// Nombres del catálogo en mayúsculas → forma de rótulo («MADRID-PRÍNCIPE PÍO» → «Madrid-Príncipe Pío»).
export function stationLabel(name){
  name=String(name||"");if(name!==name.toLocaleUpperCase("es"))return name;
  return name.toLocaleLowerCase("es").replace(/(^|[\s\-/(.])\p{L}/gu,w=>w.toLocaleUpperCase("es"))
    .replace(/\s(De|Del|La|Las|Los|El|Y|En)\s/g,w=>w.toLocaleLowerCase("es"));
}
export function markStation(feature){
  estado.selectedStation=feature||null;
  estado.stationLabels?.select(feature);
  estado.map?.getSource("station-selected")?.setData({type:"FeatureCollection",features:feature?[{type:"Feature",geometry:feature.geometry,properties:{}}]:[]});
}
export async function stationInfo(feature) {
  markStation(feature);
  // Parada de otra red (metro, tranvía, FGC, SFM, Tenerife…): su ficha la da el catálogo de líneas.
  if(feature?.properties?.urbanSid){await AtlasThemes.prepareConnections();AtlasThemes.stationInfo(feature.properties.urbanSid);return;}
  const revision=++estado.infoRevision;
  const p=feature.properties;
  // La ficha de estación muestra los servicios con parada acreditada, sea cual sea el tema activo.
  try{await Promise.all([AtlasCapas.loadServices(),AtlasCapas.loadCuts(),AtlasThemes.prepareConnections(),AtlasTransport.load()]);}catch{}
  if(revision!==estado.infoRevision)return;
  if(AtlasCapas.hasStation(p.CODIGO)){AtlasCapas.stationInfo(AtlasCapas.hasStation(p.CODIGO));return;}
  // Estación sin rutas trazadas en el atlas (sobre todo Cercanías de ancho ibérico): sus trenes salen de
  // capas/estaciones-oferta.json (oferta.js), que incluye todos los operadores y núcleos.
  const cut=AtlasCapas.cutAtStation(p.CODIGO),road=cut&&AtlasCapas.cutNotice(cut),mark=road?AtlasCapas.bySchedule:f=>f;
  const fields={
    "Dirección":p.DIRECION,
    "Ubicación corregida":p.place_fix,
    "Código":String(p.CODIGO),
    "Líneas que paran aquí":stationLines(String(p.CODIGO),feature.geometry.coordinates)||undefined,
    "Ubicación":p.gtfs?"Coordenadas de los horarios publicados (GTFS): la estación no figura en el catálogo de estaciones de Renfe.":undefined,
    "Conexiones con otros transportes":connections(feature.geometry.coordinates)
  },opts={subtitle:[p.POBLACION,p.PROVINCIA||(p.PAIS!=="ESPAÑA"&&p.PAIS)].filter(Boolean).join(" · "),chips:road?[road.chip]:[],extra:road?.block()};
  showInfo("Estación Renfe",p.DESCRIPCION,fields,opts);
  const shown=estado.infoRevision;
  window.AtlasOffer?.forStationCode(p.CODIGO).then(o=>{
    if(estado.infoRevision!==shown)return;
    if(o)showInfo("Estación Renfe",p.DESCRIPCION,fields,{...opts,facts:mark(o.facts),extra:road?road.block(o.block):o.block,keepFocus:true});
    else showInfo("Estación Renfe",p.DESCRIPCION,{...fields,"Servicios con parada":"Ningún tren de viajeros con horario público para aquí en la semana de referencia."},{...opts,keepFocus:true});
  }).catch(e=>{console.warn(e);if(estado.infoRevision===shown)showInfo("Estación Renfe",p.DESCRIPCION,{...fields,"Servicios con parada":"No se han podido cargar los horarios de esta estación. Vuelve a abrir la ficha para reintentarlo."},{...opts,keepFocus:true});});
}
export function loadLineCatalog() {
  estado.lineCatalog ??= fetch("line-catalog.geojson").then(response => {
    if(!response.ok) throw new Error("Catálogo de líneas no disponible");
    return response.json();
  }).then(AtlasLineIdentity.build).catch(error => { estado.lineCatalog = undefined; console.warn(error); return null; });
  return estado.lineCatalog;
}
function classOf(dim,p){
  const d=CFG.classifications[dim];
  return d.items.find(i=>(i.values||[i.id]).includes(String(p[d.prop])))||d.items.find(i=>i.id==="none"||i.id==="unknown");
}
export async function sectionInfo(rendered, location) {
  const requestRevision=++estado.infoRevision;
  const original = estado.dataset.rail.features[rendered.id];
  const feature = original?.properties.id === rendered.properties.id ? original : rendered;
  const p = feature.properties;
  clearSelection();
  estado.selectedId=rendered.id;
  estado.map.setFeatureState({source:"rail",id:estado.selectedId},{selected:true});
  const coordinates = [location.lng, location.lat];
  const station = AtlasLineIdentity.nearestStation(coordinates, estado.dataset.stations.features);
  const pick=(dim,id)=>CFG.viasColor[dim].items.find(i=>i.id===id)||CFG.viasColor[dim].items.at(-1);
  const net = pick("entidad",p.f_e), perf = pick("prestaciones",p.f_p);
  const rfig = ["adif","adifav","port","lfp","other"].includes(net.id);
  const tracks = p.f_v, electric = p.f_el;
  const facts = [
    // Ancho: clase confirmada; la inferencia por topología o por la línea se dice aparte y no confirma la clase.
    (()=>{const g=p.f_g,src=p.f_inf?"inferido "+(GAUGE_SOURCE[p.gauge_src]||"")+": "+(p.f_inf==="narrow"?"estrecho":p.f_inf+" mm"):p.gauge_fix?GAUGE_SOURCE[p.gauge_src]||"":p.fill_g?"de la línea":"";
      return {value:pick("ancho",g).name.replace(" · "," "),label:"ancho de vía"+(src?" · "+src:"")};})(),
    ...(tracks!=="unknown"?[{value:tracks==="1"?"Única":tracks==="2"?"Doble":tracks+" vías",label:"vía"}]:[]),
    ...(electric!=="unknown"?[{value:electric==="yes"?"Sí":"No",label:"electrificada"+(p.fill_e?" · de la línea":"")}]:[])
  ];
  try{await Promise.all([AtlasCapas.loadServices(),AtlasCapas.loadCuts()]);}catch{}
  if(requestRevision!==estado.infoRevision)return;
  const cut=AtlasCapas.cutOnEdge(rendered.id),road=cut&&AtlasCapas.cutNotice(cut);
  const services = AtlasCapas.servicesOnEdge?.(rendered.id) || [];
  const eje=p.f_ej&&p.f_ej!=="unknown"?AtlasEstado.GRUPOS_VIAS.eje.items.find(e=>e.id===p.f_ej)?.name:null,red=fecha(estado.dataset.meta?.retrieved),rinf=p.vmax_src==="rinf";
  const base = {
    "Titularidad y gestión":net.id==="none"?"Sin dato: no coincide con el catálogo de Adif ni con los trazados oficiales de FGC, FGV, ETS, Metro Bilbao, SFM, Metropolitano de Tenerife o el CRTM. No se considera privada.":net.name,
    "Tipo de red":pick("tipo",p.f_t).name,
    "Tipo de línea":perf.id==="unknown"?"Sin dato: no figura en el catálogo de Adif":perf.name,
    "Velocidad máxima de la vía":p.vmax?number.format(p.vmax)+" km/h"+(rinf?"":" · dato comunitario, no oficial"):"Sin dato en las fuentes consultadas",
    "Electrificación":(electric==="unknown"?"Sin dato"
      :(electric==="yes"?"Sí":"No")+(p.el_src?", según el registro europeo RINF":p.fill_e?", como toda la línea de Adif":""))
      +(p.el_rinf
        ?". El registro europeo RINF la declara "+(p.el_rinf==="yes"?"con catenaria":"sin electrificar")+", y OpenStreetMap no lo confirma"
        :""),
    "Estado de la vía":pick("estado",p.f_s).name+(road?". Ahora no circulan trenes de viajeros":""),
    "Corredor":p.f_c?p.f_c.split(",").filter(Boolean).map(id=>AtlasEstado.CORREDOR.find(c=>c.id===id)?.name).join(" · ")+(p.line?"":" · deducido"):undefined,
    "Eje de Adif":eje?eje+(p.f_ejd?" · deducido":""):undefined,
    "Red Ferroviaria de Interés General":rfig?"Sí · deducido de su titular":undefined,
    // Solo hay horarios integrados de Renfe, OUIGO y las Cercanías métricas: en otras redes no se afirma la ausencia.
    "Servicios que circulan":services.length?services.join(" · "):(["adif","adifav","lfp"].includes(net.id)?"Ningún servicio de viajeros de los horarios integrados usa este tramo.":undefined),
    "Estación más próxima":station?station.name+" · a "+(station.metres<1000?number.format(Math.round(station.metres/10)*10)+" m":number.format(Math.round(station.metres/100)/10)+" km"):undefined,
    "Longitud del tramo seleccionado":number.format(Math.round(p.length_m))+" m"
  };
  // Procedencia y método de cada dato del tramo, con su fecha.
  const sources = {
    "Trazado, ancho, vías y electrificación":"Red de transporte del IGN"+(red?", descargada el "+red:"")+". Lo que el IGN no publica se completa con el dato de la línea entera («de la línea»), que el Atlas Estratégico de España transcribe de Adif, o se infiere, y entonces se indica.",
    "Electrificación":p.el_src?(p.el_ign===null?"El IGN no la da.":"El IGN la da "+(p.el_ign?"electrificada":"sin electrificar")+".")+" Se usa el registro europeo RINF, consultado el "+fecha(estado.electricMeta.rinf.consultado)+", porque OpenStreetMap coincide con él.":undefined,
    "Titularidad y tipo de línea":net.id==="none"?undefined:"Por coincidencia del trazado (≤ 35 m) con el catálogo de Adif o con el trazado oficial de cada red. Alta velocidad o convencional: catálogo de Adif.",
    "Velocidad máxima de la vía":p.vmax?(rinf?"Registro europeo RINF"+(AtlasCapas.velocidadFecha()?", consultado el "+fecha(AtlasCapas.velocidadFecha()):"")
      +": la que declara Adif para la sección entre estaciones.":"OpenStreetMap, dato comunitario.")+" No incluye limitaciones temporales.":undefined,
    "Estado de la vía":"Describe la infraestructura, no si hoy pasan trenes. Vía existente: figura en el catálogo de Adif o en una red con horario vigente.",
    "Corredor":p.f_c?(p.line?"Línea "+p.line+" del catálogo de Adif.":"Deducido por la continuidad de la vía: el tramo no figura con línea en el catálogo de Adif."):undefined,
    "Eje de Adif":eje?(p.f_ejd?"Deducido: es el de la línea de Adif más próxima siguiendo la vía.":p.net==="lfp"?"Asignado a la concesión LFP Perthus, que no tiene código de línea de Adif.":"El de la línea de Adif del tramo.")+" Agrupa las líneas por su código.":undefined,
    "Red Ferroviaria de Interés General":rfig?"Deducido de su titular o gestor; ninguna fuente del visor lo indica tramo a tramo.":undefined,
    "Trenes y servicios":"Horarios publicados por los operadores, asignados a la vía por el recorrido entre paradas."
  };
  const opts = {own:"Este tramo",sources,subtitle:station?"Cerca de "+station.name:undefined,chips:[...(road?[road.chip]:[]),...(perf.id!=="unknown"?[{label:perf.name,color:perf.color}]:[]),...(net.id!=="none"?[{label:net.name,color:net.color}]:[])],facts,extra:road?.block()};
  showInfo("Tramo ferroviario", "Tramo ferroviario", {...base,"Línea":"Buscando en el catálogo de Adif…"}, opts);
  const revision = estado.infoRevision;
  const match = await loadLineCatalog();
  if(revision !== estado.infoRevision || $("#info").hidden) return;
  const identity = feature === original ? match?.(feature.geometry.coordinates) : null;
  // Trenes al día por el tramo: la misma cifra que el grosor «por trenes al día» (trafico-tramos.json), una sola para mapa y ficha.
  const finish = (kind,title,fields,o) => {
    showInfo(kind,title,fields,o);
    const rev = estado.infoRevision;
    AtlasCapas.trafficFor?.(rendered.id).then(x => {
      if(!x || rev !== estado.infoRevision || $("#info").hidden) return;
      // «Ningún servicio…» sale de los recorridos integrados (sin iryo ni Cercanías de ancho ibérico): con trenes contados, sobra.
      const {["Servicios que circulan"]:svc,...rest}=fields;
      showInfo(kind,title,{...rest,...(svc&&!svc.startsWith("Ningún")&&{"Servicios que circulan":svc}),[road?"Trenes un día laborable según el horario publicado (ahora, por carretera)":"Trenes un día laborable"]:x.by.map(([n,c])=>n+" "+number.format(c)).join(" · ")+" ("+x.scope+")"},
        {...o,keepFocus:true,facts:[{value:number.format(x.trains),label:"trenes el "+x.short+(road?" · según el horario":"")},...o.facts].slice(0,3)});
    }).catch(e=>console.warn(e));
  };
  if(!identity) {
    finish("Tramo ferroviario", "Tramo ferroviario", match?base:{...base,"Línea":"No se ha podido cargar el catálogo de Adif. Vuelve a abrir la ficha para reintentarlo."}, opts);
    return;
  }
  const section = identity.sections[0];
  const endpoints = section.origin && section.destination ? section.origin+" – "+section.destination : null;
  const sharedValue = key => { const value = section[key]; return value && identity.sections.every(item => item[key] === value) ? value : null; };
  const axis = sharedValue("axis"), status = sharedValue("status");
  const corridors = AtlasCapas.corridorsForLine?.(identity.code) || [];
  const lineTitle = section.line_name || (identity.sections.length === 1 && endpoints) || "Línea "+identity.code;
  finish("Tramo ferroviario · línea "+identity.code, lineTitle, base, {...opts,open:{label:"Línea "+identity.code+": ver entera",action:()=>window.AtlasLine.open(identity.code)},line:{title:"Su línea: "+identity.code,fields:{
    ...(identity.sections.length === 1 && endpoints && {"Origen y destino":endpoints}),
    ...(corridors.length && {"Corredor de alta velocidad":corridors.join(" · ")}),
    ...(axis && {"Eje en el catálogo":axis}),
    ...(status && {"Estado en el catálogo de Adif":status}),
    ...adifLineFields(estado.adifLines?.[identity.code],p.vmax)
  },sources:{
    "Línea, origen y destino, eje y estado":"Catálogo de líneas y tramos de Adif. El tramo se identifica por coincidencia del trazado.",
    ...(estado.adifLines?.[identity.code]&&{"Velocidad de diseño, uso, electrificación y longitud":"Atlas Estratégico de España"
      +(estado.adifMeta?.release?", edición "+estado.adifMeta.release.replace("datos-",""):"")+", que transcribe datos de Adif (CC BY 4.0). Son de la línea entera, no de este tramo."})
  }}, subtitle:endpoints && endpoints!==lineTitle ? endpoints : opts.subtitle,
      chips:[...opts.chips,...corridors.map(name=>({label:"Corredor "+name}))]});
}
/* Atributos de la línea entera según Adif (vía la capa del Atlas Estratégico de España). Son de la línea,
   no del tramo seleccionado: la velocidad es la de DISEÑO, no la comercial, y el 0 que declara Adif no se muestra. */
export function adifLineFields(l,vmax){
  if(!l)return {};
  const electrification={total:"Toda la línea",ninguna:"Ninguna",parcial:l.tramos_electrificados&&l.n_tramos?"Parcial · "+l.tramos_electrificados+" de "+l.n_tramos+" tramos de Adif":"Parcial"}[l.electrificacion];
  return {
    "Velocidad de diseño de la línea":l.velocidad_diseno_kmh>0
      ?number.format(l.velocidad_diseno_kmh)+" km/h"
        +(vmax>l.velocidad_diseno_kmh
          ?". Es un único valor para toda la línea y en este tramo se queda corto: vale la velocidad máxima de la vía, "+number.format(vmax)
            +" km/h"
          :" · no es la velocidad comercial")
      :undefined,
    "Uso de la línea":l.uso?{viajeros:"Viajeros",mercancías:"Mercancías",mixto:"Mixto: viajeros y mercancías"}[l.uso]||l.uso:undefined,
    "Electrificación de la línea":electrification,
    "Longitud de la línea":l.longitud_medida_km?number.format(l.longitud_medida_km)+" km · medida sobre el trazado":undefined
  };
}
const GAUGE_SOURCE={adif:"según Adif",ign:"IGN (mixto)",net:"inferido: red métrica",topo:"inferido por la red",none:""};
