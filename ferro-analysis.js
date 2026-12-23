/* Tarjetas del inicio: estadísticas fechadas, oferta programada, puntualidad e histórico de retrasos.
   Reglas: cada cifra lleva su fuente y su periodo; una ausencia no es un cero; no se mezclan denominadores. */
(function (global) {
  'use strict';
  var nf = new Intl.NumberFormat('es-ES', {maximumFractionDigits:0,useGrouping:'always'});
  var dec = new Intl.NumberFormat('es-ES', {maximumFractionDigits:1,useGrouping:'always'});
  var dec2 = new Intl.NumberFormat('es-ES', {maximumFractionDigits:2,useGrouping:'always'});
  var precise = new Intl.NumberFormat('es-ES', {maximumFractionDigits:4,useGrouping:'always'});
  var pct1 = new Intl.NumberFormat('es-ES', {minimumFractionDigits:1,maximumFractionDigits:1});
  var signed = new Intl.NumberFormat('es-ES', {maximumFractionDigits:1,signDisplay:'exceptZero',useGrouping:'always'});
  var countries = new Intl.DisplayNames(['es'], {type:'region'});
  function esc(value) { return String(value == null ? '' : value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function norm(value) { return String(value || '').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim(); }
  function numeric(value) { return typeof value === 'number' && Number.isFinite(value); }
  function pct(value) { return numeric(value) ? pct1.format(value)+' %' : '—'; }
  function fmt(value, fraction) { return numeric(value) ? (fraction ? dec : nf).format(value) : '—'; }
  function change(now, before) { return numeric(now) && numeric(before) && before !== 0 ? (now - before) / Math.abs(before) * 100 : null; }
  // «Hospitalet de Llobregat, L'» → «L'Hospitalet de Llobregat», como se escribe el nombre.
  function placeName(value) { var m=/^(.*), (L'|El|La|Los|Las|O|A|Os|As|Es|Sa|Ses|Els|Les)$/.exec(value || '');return m ? m[2]+(m[2].endsWith("'")?'':' ')+m[1] : value; }
  var MONTHS = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  var MONTH_NAMES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  var EU27 = ['BE','BG','CZ','DK','DE','EE','IE','EL','ES','FR','HR','IT','CY','LV','LT','LU','HU','MT','NL','AT','PL','PT','RO','SI','SK','FI','SE'];
  // Presidentes del Gobierno (toma de posesión). Fuente: La Moncloa y BOE. Solo contextualizan: una línea se decide,
  // financia y construye a lo largo de varias legislaturas, así que la banda no atribuye las aperturas a un Gobierno.
  var GOVERNMENTS = [['González','1982-12-02','1996-05-05','PSOE'],['Aznar','1996-05-05','2004-04-17','PP'],['Zapatero','2004-04-17','2011-12-21','PSOE'],['Rajoy','2011-12-21','2018-06-02','PP'],['Sánchez','2018-06-02',null,'PSOE']];
  // Nombre en castellano y corto para rotular mapa y matriz; el nombre oficial completo queda en tablas y selector.
  var SHORT_NAMES={'Coruña, A':'A Coruña','Alacant/Alicante':'Alicante','Castelló de la Plana/Castellón de la Plana':'Castellón','Donostia/San Sebastián':'San Sebastián','Pamplona/Iruña':'Pamplona','Vitoria-Gasteiz':'Vitoria','València':'Valencia'};
  function shortName(name) { return SHORT_NAMES[name] || name; }
  // Zonas geográficas por código de provincia (INE): solo ordenan la matriz, para ver juntas las capitales de un mismo corredor.
  var ZONES=[['Noroeste','15 27 36 32 33'],['Norte','39 48 20 01 31 26'],['Castilla y León','24 34 09 49 47 42 37 05 40'],['Centro y Extremadura','28 19 45 16 02 13 10 06'],['Nordeste','22 50 44 25 43 08 17'],['Levante','12 46 03 30'],['Sur','14 23 41 21 11 29 18 04']].map(function(z){return [z[0],z[1].split(' ')];});
  function shortPeriod(value) { return /^\d{4}-\d{2}$/.test(value) ? MONTHS[Number(value.slice(5))-1]+value.slice(2,4) : /^\d{4}-T\d$/.test(value) ? value.slice(5)+' '+value.slice(2,4) : value; }
  function niceScale(max) { var rough=(max || 1)/4,mag=Math.pow(10,Math.floor(Math.log10(rough))),n=rough/mag,step=(n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10)*mag;return {step:step,top:Math.ceil(max/step-1e-9)*step || step}; }
  function periodTicks(points, plotWidth) {
    var monthly=points[0][0].length===7,room=Math.max(2,Math.floor(plotWidth/(monthly?42:38))),steps=monthly?[1,2,3,6,12,24,36,60,120]:[1,2,5,10,20,50];
    var index=function(p){return monthly?Number(p[0].slice(0,4))*12+Number(p[0].slice(5))-1:Number(p[0]);};
    for(var s=0;s<steps.length;s++){var picked=[];points.forEach(function(p,i){if(index(p)%steps[s]===0)picked.push(i);});if(picked.length<=room&&picked.length)return picked;}
    return [0,points.length-1];
  }
  var PLOT_INSET = 34; // relleno (2 × 16 px) y borde (2 × 1 px) de .fa-plot
  function month(value) { return /^\d{4}-\d{2}$/.test(value) ? new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(value+'-01T12:00:00Z')) : value; }
  function day(value) { return new Intl.DateTimeFormat('es-ES',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')); }
  function shortDay(value) { return new Intl.DateTimeFormat('es-ES',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')); }
  function periodLabel(value) { return /^\d{4}-\d{2}$/.test(value) ? month(value) : /^\d{4}-T\d$/.test(value) ? value.slice(6)+'.º trimestre de '+value.slice(0,4) : /^\d{4}-\d{2}-\d{2}$/.test(value) ? day(value) : /^\d{4}-S\d{2}$/.test(value) ? 'semana '+Number(value.slice(6))+' de '+value.slice(0,4) : value; }
  function duration(minutes) { return numeric(minutes) ? (minutes < 60 ? minutes+' min' : Math.floor(minutes/60)+' h '+String(minutes%60).padStart(2,'0')+' min') : 'Sin tren directo'; }
  function options(values, selected) { return values.map(function (row) { var v=Array.isArray(row)?row[0]:row,t=Array.isArray(row)?row[1]:row; return '<option value="'+esc(v)+'"'+(String(v)===String(selected)?' selected':'')+'>'+esc(t)+'</option>'; }).join(''); }
  function field(label, key, values, selected) { return '<label class="fa-field">'+esc(label)+'<select data-fa-control="'+key+'">'+options(values,selected)+'</select></label>'; }
  function table(headers, rows, caption, extraClass) { return '<div class="fa-table-wrap'+(rows.length>12?' fa-table-wrap--scroll':'')+'" tabindex="0" role="region" aria-label="'+esc(caption)+'"><table class="fa-table'+(extraClass?' '+extraClass:'')+'"><caption class="fa-sr-only">'+esc(caption)+'</caption><thead><tr>'+headers.map(function (h) {return '<th scope="col">'+(h && h.html ? h.html : esc(h))+'</th>';}).join('')+'</tr></thead><tbody>'+ (rows.length?rows.join(''):'<tr><td colspan="'+headers.length+'">No hay datos con esta selección.</td></tr>')+'</tbody></table></div>'; }
  function cell(value, extra, cls) { return '<td'+(cls?' class="'+cls+'"':'')+'>'+value+(extra?'<small>'+extra+'</small>':'')+'</td>'; }
  function nameCell(value, extra) { return '<th scope="row">'+esc(value)+(extra?'<small>'+esc(extra)+'</small>':'')+'</th>'; }
  function stat(value, label, cls) { return '<div><dt>'+esc(label)+'</dt><dd'+(cls||'')+'>'+esc(value)+'</dd></div>'; }
  function card(id, title, lead, content, wide) { return '<article class="fa-card'+(wide?' fa-card--wide':'')+'" aria-labelledby="fa-title-'+id+'"><div class="fa-card__head"><h4 id="fa-title-'+id+'">'+esc(title)+'</h4>'+(lead?'<p>'+esc(lead)+'</p>':'')+'</div>'+content+'</article>'; }
  // Procedencia: cursiva, menor y secundaria. Admite enlaces ya escapados.
  function source(html) { return '<p class="fa-source">'+html+'</p>'; }
  function link(text, url) { return '<a href="'+esc(url)+'" target="_blank" rel="noopener">'+esc(text)+'</a>'; }
  var META_KIND={annual:'Anual',monthly:'Mensual',plan:'Horario programado',own:'Histórico propio',live:'En directo',survey:'Encuesta',mixed:'Cruce de fuentes'};
  var DECOMP_KINDS=[['av','AVE y Larga Distancia'],['avant','Avant'],['regional','Regional'],['cercanias','Cercanías']];
  function cap1(x) { return x.charAt(0).toUpperCase()+x.slice(1); }
  var EXPORT_LABELS={habitante:'viajes por habitante',highspeed:'kilómetros de alta velocidad',passengers:'viajeros en tren',services:'alta velocidad, larga y media distancia',air:'alta velocidad frente al avión',airtypes:'pasajeros de avión por tipo de vuelo','air-share':'reparto entre alta velocidad y avión',connmap:'capitales del mapa de conectividad','puntualidad-cascada':'descomposición de los minutos de retraso',operadores:'operadores por capital','operadores-estaciones':'estaciones con más de un operador','air-corridors':'tren y avión por corredor',viajeros:'análisis de viajeros',estaciones:'estaciones con más trenes',conexiones:'conexiones con más trenes',matriz:'matriz origen-destino',madrid:'viajes desde el origen',horas:'circulaciones por hora','puntualidad-mensual':'puntualidad mensual',punctuality:'evolución de la puntualidad','puntualidad-diaria':'retrasos por día','historico':'histórico de retrasos','top-producto':'productos con más retrasos','top-linea':'líneas con más retrasos','actual-product':'retrasos actuales por producto','actual-line':'retrasos actuales por línea','ciudades-public':'transporte público','ciudades-walking':'desplazamientos andando','ciudades-long':'tiempo de desplazamiento','ciudades-car':'uso del coche','ciudades-indice':'índices frente a la mediana'};
  function exportButton(id) { return '<button class="ferro-home__button fa-export" type="button" data-fa-export="'+id+'" aria-label="Descargar CSV: '+esc(EXPORT_LABELS[id] || 'datos del gráfico')+'">Descargar CSV</button>'; }
  // Acceso secundario a los datos: dos cajas horizontales al pie de la tarjeta.
  function access(id, headers, rows, caption) { return '<div class="fa-access"><details class="fa-data"><summary>Ver tabla de datos</summary>'+table(headers,rows,caption)+'</details>'+exportButton(id)+'</div>'; }
  // Bandera mínima (12 × 8) para identificar series: España (rojo-amarillo-rojo) y UE (azul con anillo de estrellas).
  function flag(code, x, y) {
    if(code==='ES')return '<g class="fa-flag" transform="translate('+x.toFixed(1)+','+y.toFixed(1)+')" aria-hidden="true"><rect width="12" height="8" fill="#AA151B"></rect><rect y="2" width="12" height="4" fill="#F1BF00"></rect></g>';
    var stars='';for(var i=0;i<12;i++){var a=i/12*Math.PI*2;stars+='<circle cx="'+(6+2.6*Math.cos(a)).toFixed(2)+'" cy="'+(4+2.6*Math.sin(a)).toFixed(2)+'" r=".45" fill="#FFCC00"></circle>';}
    return '<g class="fa-flag" transform="translate('+x.toFixed(1)+','+y.toFixed(1)+')" aria-hidden="true"><rect width="12" height="8" fill="#003399"></rect>'+stars+'</g>';
  }
  function yearly(points) {
    var groups={}; points.forEach(function (p) { var y=p[0].slice(0,4);(groups[y] || (groups[y]=[])).push(p); });
    return Object.keys(groups).sort().map(function (year) {var p=groups[year],complete=p.length===12&&new Set(p.map(function (r) {return r[0];})).size===12&&p.every(function (r) {return numeric(r[1]);});return [year,complete?p.reduce(function (a,r) {return a+r[1];},0):null];});
  }
  // Trimestres solo con sus tres meses publicados; un trimestre incompleto queda sin dato.
  function quarterly(points) {
    var groups={}; points.forEach(function (p) { var k=p[0].slice(0,4)+'-T'+(Math.floor((Number(p[0].slice(5))-1)/3)+1);(groups[k] || (groups[k]=[])).push(p); });
    return Object.keys(groups).sort().map(function (k) {var p=groups[k];return [k,p.length===3&&p.every(function (r) {return numeric(r[1]);})?p.reduce(function (a,r) {return a+r[1];},0):null];});
  }
  function currentRows(snapshot, index) {
    var rows=[],unmatched=0,buses=0,available=0,active=0,stamps=[];
    ['national','commuter'].forEach(function (src) {
      var feed=snapshot && snapshot.sources && snapshot.sources[src];
      if (!feed || feed.status!=='ok' || !Array.isArray(feed.observations)) return;
      available++;active+=numeric(feed.active)?feed.active:feed.observations.length;if(numeric(feed.stamp))stamps.push(feed.stamp);
      var seen=new Set();
      feed.observations.forEach(function (o) {
        if(!o || typeof o.trip!=='string' || seen.has(o.trip))return;seen.add(o.trip);
        var prefix=o.trip.split(/\d{4}-\d{2}-\d{2}/)[0];
        var match=src==='commuter'?index.commuter[o.trip]:(index.nationalExact[o.trip] || index.national[prefix]);
        var meta=match && index.routes[match[0]];
        if(!meta){unmatched++;return;}if(meta.family==='Autobús sustitutivo'){buses++;return;}
        rows.push({id:src+':'+o.trip,number:match[1] || o.number || 'Sin número publicado',family:meta.family,
          product:meta.family==='Cercanías'?'Cercanías':src==='commuter'&&meta.family==='Regional'?'Regional':meta.product,
          line:meta.line,seconds:numeric(o.seconds)?Math.max(0,o.seconds):null,stop:index.stops[o.stop] || null,stopCode:o.stop,at:o.at,source:src});
      });
    });
    var reconciled=[];
    rows.forEach(function(row){var found=reconciled.findIndex(function(old){return old.source!==row.source&&/^\d{4,5}$/.test(String(row.number))&&old.number===row.number&&row.stopCode&&old.stopCode===row.stopCode&&numeric(row.at)&&numeric(old.at)&&Math.abs(row.at-old.at)<=120;});if(found<0){reconciled.push(row);return;}var old=reconciled[found],preferred=row.source==='national'?row:old,delay=numeric(row.seconds)&&(!numeric(old.seconds)||row.at>=old.at)?row.seconds:old.seconds;reconciled[found]=Object.assign({},preferred,{seconds:delay});});
    return {rows:reconciled,unmatched:unmatched,buses:buses,available:available,active:active,stamps:stamps};
  }
  function aggregate(rows, key, threshold) {
    var groups=new Map();rows.forEach(function (row) {var name=row[key],g=groups.get(name);if(!g){g={name:name,total:0,known:0,late:0,sum:0};groups.set(name,g);}g.total++;if(numeric(row.seconds)){g.known++;g.sum+=row.seconds;if(row.seconds>=threshold*60)g.late++;}});
    return Array.from(groups.values()).map(function (g) {g.mean=g.known?g.sum/g.known/60:null;g.percent=g.known?g.late*100/g.known:null;return g;}).sort(function (a,b) {return b.late-a.late || (b.percent || 0)-(a.percent || 0) || a.name.localeCompare(b.name,'es');});
  }

  /* ── Histórico de retrasos (capas/retrasos/AAAA-MM.json, tools/rutas/retrasos.mjs) ──
     Unidad: tren y día de circulación. Un tren que sale en muchas capturas cuenta UNA vez con su último retraso, así que
     las capturas (observaciones) nunca se confunden con retrasos. Solo cuentan los días válidos de su feed. */
  var HV = {prog:0,vistos:1,canc:2,contra:3,ret5:4,ret15:5,sup:6,doc:7,conret:8};
  // «conret» = vistos con retraso informado, el denominador de los % de retraso (un tren sin retraso informado no es un tren puntual).
  // Renfe dejó de publicar el retraso de Cercanías el 18-12-2026; los cierres antiguos (8 campos) no traen «conret»: en Cercanías desde esa fecha
  // no hay dato de retraso (se descarta el día) y en el resto se toman los vistos. Misma regla que tools/rutas/retrasos.mjs.
  var CER_SIN_RETRASO_DESDE = '2026-12-18';
  function conRetraso(v, dayText, feed) {
    if (v.length > 8) return v;
    var w = v.slice(0, 8), sin = feed === 'cer' && dayText >= CER_SIN_RETRASO_DESDE;
    if (sin) { w[HV.ret5] = 0; w[HV.ret15] = 0; }
    w[HV.conret] = sin ? 0 : v[HV.vistos];
    return w;
  }
  function isoWeek(dayText) { var d=new Date(dayText+'T12:00:00Z'),n=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-n+3);var y=d.getUTCFullYear(),first=new Date(Date.UTC(y,0,4));return y+'-S'+String(1+Math.round(((d-first)/864e5-3+((first.getUTCDay()+6)%7))/7)).padStart(2,'0'); }
  function historyKey(dayText, by) { return by==='day'?dayText:by==='week'?isoWeek(dayText):by==='month'?dayText.slice(0,7):dayText.slice(0,4); }
  function historyRows(days, routes, filter) {
    // days: {AAAA-MM-DD: {validez:{ld,cer}, rutas:{id:[8]}}}; routes: Map id → {fam, marca, linea}
    var out=[];
    Object.keys(days).sort().forEach(function (d) {
      var D=days[d];Object.keys(D.rutas || {}).forEach(function (id) {
        var feed=id.indexOf('cer|')===0?'cer':'ld';if(!(D.validez && D.validez[feed] && D.validez[feed].valido))return;
        var meta=routes.get(id) || {fam:feed==='cer'?'Cercanías':'Sin clasificar',marca:'Sin clasificar',linea:id};
        if(filter && meta.fam!==filter)return;
        out.push({day:d,id:id,fam:meta.fam,product:meta.marca,line:meta.linea,v:conRetraso(D.rutas[id],d,feed)});
      });
    });
    return out;
  }
  function historyTotals(rows, by) {
    var groups=new Map();
    rows.forEach(function (r) {var k=historyKey(r.day,by),g=groups.get(k);if(!g){g={key:k,prog:0,vistos:0,conret:0,canc:0,ret5:0,ret15:0,days:new Set()};groups.set(k,g);}g.prog+=r.v[HV.prog];g.vistos+=r.v[HV.vistos];g.conret+=r.v[HV.conret];g.canc+=r.v[HV.canc];g.ret5+=r.v[HV.ret5];g.ret15+=r.v[HV.ret15];g.days.add(r.day);});
    return Array.from(groups.values()).sort(function (a,b) {return a.key.localeCompare(b.key);}).map(function (g) {g.days=g.days.size;g.rate5=g.conret?g.ret5*100/g.conret:null;g.rate15=g.conret?g.ret15*100/g.conret:null;g.seen=g.prog?g.vistos*100/g.prog:null;return g;});
  }
  function historyRanking(rows, key, minSeen) {
    var groups=new Map();
    rows.forEach(function (r) {var name=r[key] || 'Sin dato',g=groups.get(name);if(!g){g={name:name,fam:r.fam,vistos:0,conret:0,ret5:0,ret15:0,prog:0};groups.set(name,g);}g.vistos+=r.v[HV.vistos];g.conret+=r.v[HV.conret];g.ret5+=r.v[HV.ret5];g.ret15+=r.v[HV.ret15];g.prog+=r.v[HV.prog];});
    return Array.from(groups.values()).filter(function (g) {return g.conret>=(minSeen || 1);}).map(function (g) {g.rate5=g.ret5*100/g.conret;return g;}).sort(function (a,b) {return b.rate5-a.rate5 || b.ret5-a.ret5 || a.name.localeCompare(b.name,'es');});
  }

  function mount(container, data, opts) {
    if(!data || data.version!==1)throw new Error('Datos de análisis no compatibles');
    if(container.__ferroAnalysis)return container.__ferroAnalysis;
    opts=opts || {};
    var alive=true,timer=0,observer=null,resizeObserver=null,resizeFrame=0,lastWidth=0,liveVisible=false,inFlight=false,snapshot=null,liveError='',urls=new Set(),charts={},exports={};
    var routesData=null,routesState='idle',history=null,historyState='idle',tip=null;
    var monthsList=Array.from(new Set(data.monthly.rows.map(function (r) {return r.month;}))).sort();
    var europe=data.europe || null;
    var state={countryYear:data.eurostat.comparisonYear,offerPeriod:'mean',offerQuery:'',offerAll:false,origin:'',matrixSort:'zone',matrixMode:'trains',hourFamily:'',
      monthlyMonth:monthsList.at(-1),monthlyDecomp:'av',monthlyThreshold:'5',monthlyScope:'service',monthlySort:'rate5',
      citySex:'Ambos Sexos',cityAge:'Total',cityQuery:'',cityAll:false,cityIndex:'public',cityRail:'per10k',liveThreshold:'5',liveFamily:'',liveQuery:'',liveAll:false,
      ranges:{highspeed:'all',passengers:'all',services:'10',air:'10',airtypes:'10'},modes:{services:'monthly',air:'monthly',airtypes:'monthly'},airShow:'all',airSeries:'air_peninsula',airView:'national',airCorridor:'all',
      hsMeasure:europe?'dedicated':'total',passMode:'trips',
      pxSeries:'total',pxGrain:'monthly',pxFrom:'2015',
      histBy:'day',histFamily:'',histYear:'',histDay:'',heatMonth:'',heatFamily:''};
    var capitals=Array.from(new Set(Object.values(data.offer.days).flatMap(function (d) {return d.connections.flatMap(function (c) {return [c.from,c.to];});}))).sort(function (a,b) {return a.localeCompare(b,'es');});
    if(capitals.indexOf('Madrid')>=0)state.origin='Madrid';
    function chartControls(id, monthly, air, extra) {
      return '<div class="fa-controls fa-controls--compact">'+(extra || '')+field('Periodo','range:'+id,[['all','Toda la serie'],['10','Últimos 10 años'],['5','Últimos 5 años']],state.ranges[id])+
        (monthly?field('Frecuencia','mode:'+id,[['monthly','Mensual'],['annual','Anual · años completos']],state.modes[id]):'')+
        (air?field('Avión','airSeries',[['air_peninsula','Dentro de la Península'],['air_domestic','Todo el tráfico interior']],state.airSeries):'')+'</div>';
    }
    var corridorsData=data.corridors&&data.corridors.rows&&data.corridors.rows.length?data.corridors:null;
    // Controles de la tarjeta del avión: cambian con la vista (nacional mensual del INE o anual por corredor).
    function airControls() {
      var view=corridorsData?field('Vista','airView',[['national','España · INE mensual'],['corridor','Por corredor · CNMC y Eurostat']],state.airView):'';
      if(state.airView==='corridor')return '<div class="fa-controls fa-controls--compact">'+view+field('Corredor','airCorridor',[['all','Los cinco corredores']].concat(corridorsData.rows.map(function(r){return [r.key,r.name];})),state.airCorridor)+field('Periodo','range:air',[['all','Toda la serie'],['10','Últimos 10 años'],['5','Últimos 5 años']],state.ranges.air)+'</div>';
      return chartControls('air',true,true,view);
    }
    function corridorPoints(key) {
      if(key!=='all'){var row=corridorsData.rows.find(function(r){return r.key===key;});return row?row.points:[];}
      var years=Array.from(new Set(corridorsData.rows.flatMap(function(r){return r.points.map(function(p){return p[0];});}))).sort();
      return years.map(function(y){var sum=[0,0],ok=[true,true];corridorsData.rows.forEach(function(r){var p=r.points.find(function(q){return q[0]===y;});[1,2].forEach(function(j){if(!p||!numeric(p[j]))ok[j-1]=false;else sum[j-1]+=p[j];});});return [y,ok[0]?Math.round(sum[0]*100)/100:null,ok[1]?Math.round(sum[1]*1000)/1000:null];});
    }
    function chartBlock(id, controls) { return '<div data-fa-big="'+id+'"></div>'+controls+'<div data-fa-chart-slot="'+id+'"></div>'; }
    var countryYears=data.eurostat.countries.find(function (c) {return c.code==='ES';}).points.filter(function (p) {return numeric(p[1]);}).map(function (p) {return p[0];}).reverse();
    var hsExtra=europe?field('Medida','hsMeasure',[['dedicated','Solo líneas dedicadas · comparable con la UE'],['total','Dedicadas + adaptadas · solo España']],state.hsMeasure):'';
    var passExtra=europe?field('Mostrar','passMode',[['trips','Viajes en España'],['modal','Cuota del tren · España y UE-27']],state.passMode):'';
    var pxSeries=[['total','Total ferrocarril interurbano'],['av','Alta velocidad'],['rest_ld','Resto de larga distancia'],['md','Media distancia'],['cer','Cercanías (derivada)']];
    container.innerHTML='<div class="ferro-analysis"><div class="fa-tip" data-fa-tip role="tooltip" hidden></div>'+
      '<section class="fa-summary" aria-labelledby="fa-summary-title"><div class="fa-group-head"><h3 id="fa-summary-title">Resumen</h3><p>Cuatro cifras para empezar, cada una con su periodo y su fuente. Salen del mismo cálculo que la tarjeta a la que llevan.</p></div><div class="fa-summary__grid" data-fa-summary></div></section>'+
      '<div class="fa-group-head" data-fa-act="1"><p class="fa-act__kicker">Evolución y uso</p><h3>¿Cuánto se viaja en tren?</h3><p class="fa-act__conclusion" data-fa-conclusion="1"></p></div><div class="fa-grid">'+
      card('inhabitant','Viajes en tren por habitante','Viajes registrados en un año, divididos por la población a 1 de enero. Una persona puede viajar muchas veces.',
        '<div data-fa-big="inhabitant"></div><div class="fa-controls fa-controls--compact">'+field('Año','countryYear',countryYears,state.countryYear)+'</div><div data-fa-country></div>')+
      card('highspeed','Kilómetros de alta velocidad en España','Longitud de líneas de alta velocidad. No son kilómetros de vías físicas.',chartBlock('highspeed',chartControls('highspeed',false,false,hsExtra)))+
      card('passengers','Viajeros en tren en España','Viajes anuales registrados por Eurostat y peso del tren en el transporte terrestre frente a la media de la UE-27.',chartBlock('passengers',chartControls('passengers',false,false,passExtra)))+
      card('services','Alta velocidad, larga y media distancia','Series mensuales del INE. La alta velocidad se separa del resto de larga distancia para evitar duplicidades.',chartBlock('services',chartControls('services',true)))+
      card('air','Alta velocidad frente al avión','Viajes en alta velocidad y en avión: en toda España con la serie mensual del INE o en cada uno de los cinco grandes corredores desde Madrid, con la cuota del tren.',chartBlock('air','<div data-fa-air-ctl>'+airControls()+'</div>')+'<div data-fa-air-extra></div><div class="fa-airtypes"><h5 class="fa-subhead">El avión en España · nacional, peninsular, insular e internacional</h5><div data-fa-airstrip></div>'+(data.aena&&data.ine.air_islands?chartBlock('airtypes',chartControls('airtypes',true,false,field('Mostrar','airShow',[['all','Todos los vuelos'],['domestic','Solo vuelos nacionales']],state.airShow))):'')+'</div>',true)+
      card('viajeros','Análisis de viajeros','Evolución, estacionalidad, crecimiento y reparto por tipo de servicio con la serie mensual del INE.',
        '<div data-fa-px-kpis></div><div class="fa-controls fa-controls--compact">'+field('Serie','pxSeries',pxSeries,state.pxSeries)+field('Agregación','pxGrain',[['monthly','Mensual'],['quarterly','Trimestral'],['annual','Anual']],state.pxGrain)+field('Desde','pxFrom',['2000','2005','2010','2015','2019','2022'],state.pxFrom)+'</div><div data-fa-px></div>',true)+'</div>'+
      '<div class="fa-group-head" id="fa-oferta" data-fa-act="2"><p class="fa-act__kicker">Oferta y conectividad</p><h3>¿Qué oferta hay y dónde se concentra?</h3><p class="fa-act__conclusion" data-fa-conclusion="2"></p><p>Horario programado de Renfe, OUIGO e iryo, sin Cercanías (sí incluye los regionales). Son trenes previstos, no circulaciones comprobadas. Cada edición semanal se archiva desde la semana del '+esc(shortDay(data.offer.dates[0]))+': la media diaria y el total salen de la semana actual, y las medias mensual y anual, de las semanas archivadas ('+((data.offerWeeks||[]).length||1)+' por ahora).</p></div><div class="fa-filterbar" data-fa-filterbar role="group" aria-label="Filtros de oferta y conectividad">'+
      field('Origen','origin',[['','Todas las capitales']].concat(capitals),state.origin)+field('Periodo','offerPeriod',periodOptions(),state.offerPeriod)+'<label class="fa-field fa-field--grow"><span>Buscar</span><input type="search" data-fa-control="offerQuery" placeholder="Estación o ciudad"></label><button type="button" class="ferro-home__button" data-fa-toggle="offerAll">Mostrar todas</button><button type="button" class="fa-filterbar__clear" data-fa-clear hidden><span>Quitar filtros</span><b aria-hidden="true">×</b></button></div><div class="fa-grid">'+
      card('matrix','Matriz origen–destino entre capitales','Cada fila es una capital de salida y cada columna, una de llegada. El color dice cuántos trenes directos hay en ese sentido. Pasa por una celda para ver el dato y pulsa una fila para fijarla como origen.','<div class="fa-controls fa-controls--compact">'+field('Ordenar','matrixSort',[['zone','Por zonas'],['total','Por trenes'],['name','Alfabético']],state.matrixSort)+field('Color','matrixMode',[['trains','Número de trenes'],['link','Solo si hay tren directo']],state.matrixMode)+'<button type="button" class="ferro-home__button fa-od__open" data-fa-matrix-open>Ver matriz completa</button></div><div data-fa-offer="matrix"></div>',true)+
      card('connmap','Mapa de conectividad entre capitales','Cada arco une dos capitales con trenes directos: cuanto más grueso, más trenes, sumando los dos sentidos. Pulsa una capital para verla como origen en todo el bloque.','<div data-fa-offer="map"></div>',true)+
      card('stations','Estaciones con más trenes','Trenes que paran en cada estación en el periodo elegido, con su perfil de lunes a domingo y cuánto cambia el fin de semana. Debajo, qué operadores paran en cada capital. Muestra toda España: no cambia con el origen elegido.','<div data-fa-offer="stations"></div><div data-fa-operators></div>')+
      card('connections','Conexiones con más trenes','Trenes directos entre dos capitales, sumando los dos sentidos, con su perfil semanal. Con un origen elegido, solo sus conexiones.','<div data-fa-offer="connections"></div>')+
      card('madrid','Desde el origen elegido','Cuántas capitales alcanza sin transbordo y con cuántos trenes. El viaje más rápido solo se calcula desde Madrid.','<div data-fa-offer="madrid"></div>',true)+
      card('hours','Circulaciones por hora','Salidas programadas en origen por hora y día de la semana, por tipo de servicio: horas punta y valle y diferencia entre laborables y fin de semana. Muestra toda España: no cambia con el origen elegido.','<div class="fa-controls fa-controls--compact">'+field('Servicio','hourFamily',[['','Todos los servicios'],'Alta velocidad','Avant','Intercity','Regional','Cercanías'],state.hourFamily)+'</div><div data-fa-hours><p class="fa-note">Cargando la tabla de rutas…</p></div>',true)+'</div>'+
      '<div class="fa-group-head" data-fa-act="3"><p class="fa-act__kicker">Puntualidad</p><h3>¿Llegan los trenes a su hora?</h3><p class="fa-act__conclusion" data-fa-conclusion="3"></p><p>El resultado mensual oficial de Renfe, el histórico propio del tiempo real y la estimación actual se calculan con métodos distintos y se consultan por separado.</p></div><div class="fa-grid">'+
      card('monthly','Puntualidad mensual por servicio','De cada 100 trenes, cuántos llegaron tarde a su destino final y cuánto. Informe oficial de Renfe.',
        '<div class="fa-controls fa-controls--compact">'+field('Mes del informe','monthlyMonth',monthsList.slice().reverse().map(function (m) {return [m,month(m)];}),state.monthlyMonth)+
        field('Comparar','monthlyScope',[['service','Ámbitos de servicio'],['nucleus','Núcleos de Cercanías']],state.monthlyScope)+'</div><div data-fa-monthly></div>'+
        '<h5>Por qué cambian los minutos de retraso</h5><div class="fa-controls fa-controls--compact">'+field('Servicio','monthlyDecomp',DECOMP_KINDS,state.monthlyDecomp)+'</div><div data-fa-decomp></div>'+
        '<h5>Evolución de la puntualidad</h5><div class="fa-controls fa-controls--compact">'+field('Umbral de retraso','monthlyThreshold',[[5,'5 minutos o más'],[15,'15 minutos o más'],[30,'30 minutos o más'],[60,'60 minutos o más']],state.monthlyThreshold)+'</div><div data-fa-punct-strip></div><div data-fa-chart-slot="punctuality"></div>'+
        '<h5>Qué días hubo más retrasos</h5><div data-fa-dayheat><p class="fa-note">Cargando el histórico del tiempo real…</p></div>',true)+
      card('history','Histórico de retrasos','Acumulado propio del tiempo real de Renfe (GTFS-RT), capturado cada 5 minutos por una tarea programada que no depende de esta página. Cada tren cuenta una vez por día con su último retraso informado.',
        '<div data-fa-history><p class="fa-note">Cargando el histórico…</p></div>',true)+
      card('current','Retrasos estimados ahora','Últimos retrasos comunicados por Renfe para los servicios de hoy de AV, larga y media distancia, y para Cercanías con posición reciente. Las estimaciones pueden cambiar.',
        '<div class="fa-controls fa-controls--compact">'+field('Umbral','liveThreshold',[[5,'5 minutos o más'],[15,'15 minutos o más'],[30,'30 minutos o más'],[60,'60 minutos o más']],state.liveThreshold)+
        field('Tipo de tren','liveFamily',[['','Todos los tipos'],'Alta velocidad','Avant','Intercity','Regional','Cercanías'],state.liveFamily)+'<label class="fa-field fa-field--grow">Buscar línea o producto<input type="search" data-fa-control="liveQuery" placeholder="Madrid, C1, AVE…"></label><button type="button" class="ferro-home__button" data-fa-refresh>Actualizar</button></div><p class="fa-live-status" role="status" aria-live="polite" data-fa-live-status>Preparando consulta…</p><div data-fa-live></div>',true)+'</div>'+
      '<div class="fa-group-head" data-fa-act="4"><p class="fa-act__kicker">En las grandes ciudades</p><h3>¿Cómo se mueve la gente en las grandes ciudades?</h3><p class="fa-act__conclusion" data-fa-conclusion="4"></p><p>ECEPOV 2021 del INE: '+fmt(data.cities.count)+' municipios de más de 50.000 habitantes y capitales de provincia. Medio principal y duración diaria de los desplazamientos al trabajo o estudio, en personas de 16 años o más.</p><div class="fa-controls fa-controls--compact">'+
      field('Sexo','citySex',data.cities.sexes,state.citySex)+field('Edad','cityAge',data.cities.ages,state.cityAge)+'<label class="fa-field fa-field--grow">Buscar municipio<input type="search" data-fa-control="cityQuery" placeholder="Nombre del municipio"></label><button type="button" class="ferro-home__button" data-fa-toggle="cityAll">Mostrar todos</button></div></div>'+
      '<div data-fa-city-kpis></div><div class="fa-grid">'+
      card('cityindex','Comparar municipios con la mediana','Índice 100 = mediana de los municipios con dato. Permite comparar ciudades de tamaño muy distinto con la misma vara.','<div class="fa-controls fa-controls--compact">'+field('Ordenar por','cityIndex',[['public','Transporte público'],['car','Coche'],['walking','Andando'],['long','60 min o más'],['gap','Brecha generacional en transporte público']],state.cityIndex)+'</div><div data-fa-city-index></div>',true)+
      card('cityrail','Ferrocarril en las grandes ciudades','Estaciones con servicio, paradas programadas y destinos directos de cada municipio, frente al uso del transporte público para ir a trabajar o estudiar.','<div data-fa-city-rail></div><div class="fa-controls fa-controls--compact">'+field('Ordenar la tabla por','cityRail',[['per10k','Paradas por 10.000 habitantes'],['destinations','Destinos directos'],['stations','Estaciones'],['calls','Paradas en un laborable'],['population','Población']],state.cityRail)+'</div><div data-fa-city-rail-table></div>',true)+
      card('public','Más transporte público','Porcentaje cuyo medio principal es el transporte público.','<div data-fa-city="public"></div>')+
      card('walking','Más se va andando','Porcentaje que va andando al trabajo o al lugar de estudio.','<div data-fa-city="walking"></div>')+
      card('long','Más tiempo en desplazamientos','Porcentaje que dedica al menos 60 minutos diarios a desplazarse. La encuesta no mide cuánto de ese tiempo sería evitable.','<div data-fa-city="long"></div>')+
      card('car','Más dependencia del coche','Porcentaje cuyo medio principal es el coche; se distingue de la moto, la bicicleta y otros vehículos.','<div data-fa-city="car"></div>')+'</div></div>';
    var root=container.querySelector('.ferro-analysis');
    tip=container.querySelector('[data-fa-tip]');
    // Matriz a pantalla completa: un <dialog> modal con la misma matriz, dibujada para que quepa entera.
    var matrixModel=null,matrixOrigin=null;
    container.addEventListener('click',function(ev){
      var open=ev.target.closest&&ev.target.closest('[data-fa-matrix-open]');if(!open||!matrixModel)return;
      var dlg=container.querySelector('.fa-od-dialog'),home=tip.parentElement;
      if(!dlg){dlg=document.createElement('dialog');dlg.className='fa-od-dialog';dlg.setAttribute('aria-labelledby','fa-od-dialog-title');root.appendChild(dlg);
        dlg.addEventListener('click',function(e){if(e.target===dlg||e.target.closest('[data-fa-matrix-close]'))dlg.close();});
        dlg.addEventListener('close',function(){hideTip();dlg.__home.appendChild(tip);var b=container.querySelector('[data-fa-matrix-open]');if(b)b.focus();});}
      dlg.__home=home;dlg.innerHTML='<div class="fa-od-dialog__head"><h4 id="fa-od-dialog-title">Matriz origen–destino entre capitales</h4><div data-fa-dialog-legend></div><button type="button" class="ferro-home__button" data-fa-matrix-close>Cerrar</button></div><div class="fa-od-dialog__body" data-fa-dialog-matrix></div>';
      dlg.appendChild(tip);dlg.showModal();drawDialogMatrix();
    });
    stampCards();arrangeActs();
    // Todo el bloque 2 dentro de un contenedor: la barra fija acompaña mientras se recorre y se va con él.
    var filterbar=container.querySelector('[data-fa-filterbar]'),zone2=document.createElement('div');
    (function(){var head=container.querySelector('#fa-oferta'),next=head;zone2.className='fa-zone';head.before(zone2);
      while(next&&!next.matches('[data-fa-act="3"]')){var after=next===head?zone2.nextElementSibling.nextElementSibling:next.nextElementSibling;zone2.appendChild(next);next=after;}})();

    /* ── Tooltip común: cerca del punto, sin salirse del bloque, compacto ── */
    function showTip(html, clientX, clientY, from) {
      if(!tip)return;tip.innerHTML=html;tip.hidden=false;
      // La caja no sale de la tarjeta (ni de la ventana): se coloca arriba a la derecha del cursor y cambia de lado si no cabe.
      var box=(tip.parentElement.closest('dialog')||root).getBoundingClientRect(),host=from&&from.closest&&from.closest('dialog,.fa-card'),lim=host?host.getBoundingClientRect():box;
      var x0=Math.max(lim.left,0)+8,x1=Math.min(lim.right,document.documentElement.clientWidth)-8,y0=Math.max(lim.top,0)+8,y1=Math.min(lim.bottom,innerHeight)-8;
      tip.style.setProperty('--fa-tip-max',Math.max(160,Math.round(Math.min(352,x1-x0)))+'px');
      var w=tip.offsetWidth,h=tip.offsetHeight,x=clientX+14,y=clientY-h-12;
      if(x+w>x1)x=clientX-w-14;if(x<x0)x=Math.max(x0,Math.min(x1-w,clientX-w/2));
      if(y<y0)y=clientY+18;if(y+h>y1)y=Math.max(y0,Math.min(y1-h,clientY-h/2));
      tip.style.setProperty('--fa-tip-x',Math.round(x-box.left)+'px');tip.style.setProperty('--fa-tip-y',Math.round(y-box.top)+'px');
    }
    function hideTip() { if(tip)tip.hidden=true; }
    // Variaciones en el tooltip: verde si empiezan por «+», rojo si por «−»/«-» (el signo se mantiene).
    function signCls(v) { return v>0.0499?'fa-pos':v<-0.0499?'fa-neg':''; }
    function ppSpan(v) { return numeric(v)?'<span'+signClass(signed.format(v))+'>'+signed.format(v)+' p. p.</span>':'—'; }
    function signClass(text) { var t=String(text || '').trim();return /^\+\d/.test(t)?' class="fa-pos"':/^[-−]\d/.test(t)?' class="fa-neg"':''; }
    function tipRow(cls, name, value, extra) { return '<tr><th scope="row"><span class="fa-tip__swatch'+(cls?' '+cls:'')+'" aria-hidden="true"></span>'+esc(name)+'</th><td><span'+signClass(value)+'>'+esc(value)+'</span>'+(extra?'<small'+signClass(extra)+'>'+esc(extra)+'</small>':'')+'</td></tr>'; }
    function tipHTML(title, rows, foot) { return '<p class="fa-tip__title">'+esc(title)+'</p><table class="fa-tip__table">'+rows.join('')+'</table>'+(foot?'<p class="fa-tip__foot">'+esc(foot)+'</p>':''); }

    /* ── Series temporales ── */
    function periodRows(points,id) { var range=state.ranges[id];if(!range||range==='all'||!points.length)return points;var last=Number(points.at(-1)[0].slice(0,4)),first=last-Number(range)+1;return points.filter(function (p) {return Number(p[0].slice(0,4))>=first;}); }
    function makeSeries(id) {
      var series,unit,foot,diff=null,bands=false,extremes=false,meta=null,format=dec;
      if(id==='highspeed'){
        bands=true;extremes=true;format=nf;
        if(state.hsMeasure==='dedicated'&&europe){
          var hs=europe.highspeedDedicated;meta=new Map(hs.map(function(p){return [p[0],p[3]];}));
          series=[{name:'España · líneas dedicadas',short:'España',flag:'ES',points:hs.map(function(p){return [p[0],p[1]];})},{name:'Media UE-27 · países con líneas dedicadas',short:'Media UE',flag:'EU',points:hs.map(function(p){return [p[0],p[2]];})}];diff=[0,1];
          unit='km de línea de alta velocidad dedicada';foot='<em>Eurostat · rail_if_line_sp · líneas dedicadas (RL_DHSPD). Media simple de los Estados de la UE-27 con más de 0 km y dato ese año; el número de países varía (p. ej., Alemania no publica desde 2022). Las líneas «adaptadas» se excluyen porque cada país las define de forma distinta. Cada punto es la red a 31 de diciembre; las franjas marcan la fecha de toma de posesión de cada presidente (PSOE en rojo, PP en azul) y no atribuyen las aperturas a un Gobierno.</em>';
        } else {series=[{name:'España · dedicadas + adaptadas',short:'España',flag:'ES',points:data.eurostat.highspeed.map(function(p){return [p[0],p[1]];})}];unit='km de línea de alta velocidad';foot='<em>Eurostat · rail_if_line_sp · líneas dedicadas + adaptadas. Sin comparación europea: las adaptadas no son homogéneas entre países.</em>';}
      }
      if(id==='passengers'){
        if(state.passMode==='modal'&&europe){series=[{name:'España',short:'España',flag:'ES',points:europe.modalShare.map(function(p){return [p[0],p[1]];})},{name:'UE-27',short:'UE-27',flag:'EU',points:europe.modalShare.map(function(p){return [p[0],p[2]];})}];diff=[0,1];unit='% de los pasajeros-km terrestres';format=dec;foot='<em>Eurostat · tran_hv_psmod · tren sobre coche, autobús y tren. Mismo indicador y definición para España y la UE-27: la comparación es directa.</em>';}
        else {series=[{name:'Viajes en tren',short:'España',flag:'ES',points:data.eurostat.passengers}];unit='millones de viajes';extremes=true;foot='<em>Eurostat · rail_pa_total · viajes en ferrocarril en España.</em>';}
      }
      if(id==='services'){series=[['av','Alta velocidad','AV'],['rest_ld','Resto de larga distancia','Resto LD'],['md','Media distancia','MD']].map(function(row){return {name:row[1],short:row[2],points:state.modes[id]==='annual'?yearly(data.ine[row[0]].points):data.ine[row[0]].points};});unit='millones de viajes';format=dec2;foot='<em>INE · Estadística de Transporte de Viajeros · AV y resto de larga distancia son categorías disjuntas.</em>';}
      if(id==='air'&&state.airView==='corridor'&&corridorsData){var cp=corridorPoints(state.airCorridor),cname=state.airCorridor==='all'?'Los cinco corredores':corridorsData.rows.find(function(r){return r.key===state.airCorridor;}).name;
        series=[{name:'Alta velocidad · '+cname,short:'AV',points:cp.map(function(p){return [p[0],p[1]];})},{name:'Avión · '+cname,short:'Avión',points:cp.map(function(p){return [p[0],p[2]];})}];diff=[0,1];unit='millones de viajeros al año';format=dec2;
        foot='<em>CNMC Data · ds_24521 (viajeros de larga distancia AV por corredor, CC BY-SA 4.0) y Eurostat · avia_par_es (pasajeros transportados entre Madrid-Barajas y '+(state.airCorridor==='all'?'Barcelona, Valencia, Alicante, Sevilla, Málaga y Granada':corridorsData.rows.find(function(r){return r.key===state.airCorridor;}).airports.slice(1).join(' + '))+', ambos sentidos). Solo años completos en las dos fuentes.</em>';}
      else if(id==='air'){series=[['av','Alta velocidad','AV'],[state.airSeries,state.airSeries==='air_peninsula'?'Avión peninsular':'Avión interior total','Avión']].map(function(row){return {name:row[1],short:row[2],points:state.modes[id]==='annual'?yearly(data.ine[row[0]].points):data.ine[row[0]].points};});diff=[0,1];unit='millones de viajes';format=dec2;foot='<em>INE · tráfico aéreo '+(state.airSeries==='air_peninsula'?'peninsular':'interior, incluidos enlaces insulares')+'. Ninguno de los dos ámbitos es por sí solo el mercado de los corredores de alta velocidad.</em>';}
      if(id==='airtypes'){series=airTypes().filter(function(r){return state.airShow==='all'||r[0]!=='international';}).map(function(r){return {name:r[1],short:r[2],points:state.modes[id]==='annual'?yearly(r[3]):r[3]};});unit='millones de pasajeros';format=dec2;
        foot='<em>'+link('INE · tráfico aéreo interior','https://www.ine.es/jaxiT3/Tabla.htm?t=20239')+' (nacional = peninsular + insular; insular incluye los vuelos entre la Península y las islas y los interinsulares) y '+link('Aena · estadísticas de tráfico',data.aena.source)+'. Internacional es un cálculo: pasajeros totales de los aeropuertos de Aena menos dos veces el tráfico interior del INE, porque Aena cuenta a quien vuela dentro de España al salir y al llegar. Incluye tránsitos y otros tráficos menores. Frente al dato internacional de Eurostat, la diferencia es de un 0,3–0,4 % desde 2022 y de hasta un 3 % en los años anteriores.</em>';}
      if(id==='punctuality'){var at=data.monthly.thresholds.indexOf(Number(state.monthlyThreshold));series=['av','avant','regional','cercanias'].map(function(kind){var rows=data.monthly.rows.filter(function(r){return r.kind===kind&&r.scope==='service';}).sort(function(a,b){return a.month.localeCompare(b.month);});var name=kind==='av'?'AVE y LD':kind==='cercanias'?'Cercanías':kind==='avant'?'Avant':'Regional';return {name:name,short:name,points:rows.map(function(r){return [r.month,100*r.onTime[at]/r.trains];})};});unit='% de trenes bajo '+state.monthlyThreshold+' min';format=pct1;foot='<em>Renfe · informes mensuales de puntualidad · llegada a destino final · umbral estrictamente inferior.</em>';}
      series.forEach(function(s){s.points=periodRows(s.points,id);});
      var keys=Array.from(new Set(series.flatMap(function(s){return s.points.map(function(p){return p[0];});}))).sort();
      if(id==='services'||id==='air'){var first=series.map(function(s){return s.points.find(function(p){return numeric(p[1]);});}).filter(Boolean).map(function(p){return p[0];}).sort().at(-1);var last=series.map(function(s){return s.points.filter(function(p){return numeric(p[1]);}).at(-1);}).filter(Boolean).map(function(p){return p[0];}).sort()[0];keys=keys.filter(function(k){return k>=first&&k<=last;});}
      var maps=series.map(function(s){return new Map(s.points.map(function(p){return [p[0],p[1]];}));});
      return {id:id,unit:unit,foot:foot,format:format,diff:diff,bands:bands,extremes:extremes,meta:meta,series:series.map(function(s){return {name:s.name,short:s.short || s.name,flag:s.flag};}),points:keys.map(function(k){return [k].concat(maps.map(function(m){return m.has(k)?m.get(k):null;}));})};
    }
    // Tráfico aéreo por tipo de vuelo: el orden fija el color, aunque se oculte el internacional.
    function airTypes() { return [['air_domestic','Nacional','Nacional',data.ine.air_domestic.points],['air_peninsula','Peninsular','Peninsular',data.ine.air_peninsula.points],['air_islands','Insular','Insular',data.ine.air_islands.points],['international','Internacional','Internacional',data.aena.international]]; }
    function renderAirStrip() {
      var slot=container.querySelector('[data-fa-airstrip]');if(!slot||!data.aena||!data.ine.air_islands)return;
      var end=airTypes().map(function(r){return lastWith(r[3]);}).sort()[0],pts=data.aena.total.filter(function(p){return numeric(p[1]);}),last=pts[pts.length-1],ago=pts.find(function(p){return p[0]===(+last[0].slice(0,4)-1)+last[0].slice(4);});
      slot.innerHTML='<p class="fa-note">Pasajeros en los 12 meses hasta '+esc(month(end))+'.'+(last[0]>end?' El total de Aena ya llega a '+esc(month(last[0]))+': '+dec2.format(last[1])+' millones de pasajeros en sus aeropuertos'+(ago?' ('+idxSpan(change(last[1],ago[1]))+' interanual)':'')+'.':'')+'</p><ul class="fa-pstrip">'+airTypes().map(function(r,j){var w=calWindow(r[3],12,end),o=calWindow(r[3],12,'2019-12'),c=w&&change(w.now,w.before),c19=w&&o&&change(w.now,o.now);
        return '<li><span class="fa-pstrip__name"><i class="fa-swatch-'+j+'" aria-hidden="true"></i>'+esc(r[1])+'</span><strong>'+(w?pct1.format(w.now)+' M':'—')+'</strong><span'+(numeric(c)?' class="'+signCls(c)+'"':'')+'>'+(numeric(c)?signed.format(c)+' % interanual':'—')+'</span><small>'+(numeric(c19)?signed.format(c19)+' % frente a 2019':'')+'</small></li>';}).join('')+'</ul>';
    }
    function yearFloat(dateText) { var d=new Date(dateText+'T12:00:00Z'),y=d.getUTCFullYear();return y+(d-Date.UTC(y,0,1))/(Date.UTC(y+1,0,1)-Date.UTC(y,0,1)); }
    function renderChart(id) {
      var previous=charts[id],activeDate=previous&&previous.points[previous.active]&&previous.points[previous.active][0],oldRoot=container.querySelector('[data-fa-chart="'+id+'"]'),focused=oldRoot&&oldRoot.getRootNode().activeElement===oldRoot;
      var model=makeSeries(id),first=model.points.findIndex(function(p){return p.slice(1).some(numeric);}),last=model.points.findLastIndex(function(p){return p.slice(1).some(numeric);}),points=first<0?[]:model.points.slice(first,last+1);model.points=points;
      var slot=container.querySelector('[data-fa-chart-slot="'+id+'"]'),big=container.querySelector('[data-fa-big="'+id+'"]');
      if(!points.length){slot.innerHTML='<p class="fa-note">No hay observaciones completas en este periodo.</p>';if(big)big.innerHTML='';return;}
      var values=points.flatMap(function(p){return p.slice(1).filter(numeric);}),max=Math.max.apply(null,values),min=Math.min.apply(null,values),base=id==='punctuality'?Math.max(0,Math.floor((min-5)/10)*10):0,scale=id==='punctuality'?{step:100-base>50?20:10,top:100}:niceScale(max),top=scale.top,format=model.format;
      var width=Math.max(220,Math.round(slot.clientWidth)-PLOT_INSET),narrow=width<420,left=48,right=narrow?64:96,plotWidth=width-left-right,plotTop=model.bands?54:30,bottom=242;
      var x=function(i){return left+(points.length===1?.5:i/(points.length-1))*plotWidth;},y=function(v){return bottom-(v-base)/(top-base)*(bottom-plotTop);};
      var svg='<text class="fa-chart__axis fa-chart__unit" x="0" y="'+(model.bands?plotTop-8:12)+'">'+esc(model.unit)+'</text>';
      for(var value=base;value<=top+1e-9;value+=scale.step){var at=y(value);svg+='<line class="fa-chart__grid" x1="'+left+'" x2="'+(width-right)+'" y1="'+at+'" y2="'+at+'"></line><text class="fa-chart__axis" x="'+(left-8)+'" y="'+(at+4)+'" text-anchor="end">'+esc(precise.format(Math.round(value*1e6)/1e6))+'</text>';}
      // Con bandas de gobierno el eje es de tiempo real: el dato anual de Eurostat es la red a 31 de diciembre, así que el
      // punto del año Y cae en la marca del 1 de enero de Y + 1 y las tomas de posesión quedan en su fecha.
      var endOfYear=model.bands&&/^\d{4}$/.test(points[0][0]);model.endOfYear=endOfYear;
      periodTicks(points,plotWidth).forEach(function(i){svg+='<line class="fa-chart__tick" x1="'+x(i)+'" x2="'+x(i)+'" y1="'+bottom+'" y2="'+(bottom+5)+'"></line><text class="fa-chart__axis" x="'+x(i)+'" y="'+(bottom+20)+'" text-anchor="middle">'+esc(endOfYear?String(Number(points[i][0])+1):shortPeriod(points[i][0]))+'</text>';});
      if(model.bands&&/^\d{4}$/.test(points[0][0])){
        // Un dato anual de Eurostat es la red a 31 de diciembre: el año Y se sitúa al final de Y.
        var y0=Number(points[0][0])+1,xt=function(t){return left+Math.max(0,Math.min(points.length-1,t-y0))/(Math.max(1,points.length-1))*plotWidth;};
        // Franja con el color del partido (PSOE rojo, PP azul) y el nombre encima; la línea punteada marca la toma de posesión.
        GOVERNMENTS.forEach(function(g){var a=xt(yearFloat(g[1])),b=xt(g[2]?yearFloat(g[2]):y0+points.length);if(b-a<1)return;
          svg+='<rect class="fa-band fa-band--'+g[3].toLowerCase()+'" x="'+a.toFixed(1)+'" y="18" width="'+Math.max(1,b-a-1).toFixed(1)+'" height="5" rx="1"><title>'+esc(g[0]+' ('+g[3]+') · desde '+g[1].slice(0,4))+'</title></rect><line class="fa-band__rule" x1="'+a.toFixed(1)+'" x2="'+a.toFixed(1)+'" y1="18" y2="'+bottom+'"></line>'+
            (b-a>30?'<text class="fa-band__label" x="'+((a+b)/2).toFixed(1)+'" y="13" text-anchor="middle">'+esc(b-a>92?g[0]+' · '+g[3]:b-a>56?g[0]:g[0].slice(0,3)+'.')+'</text>':'');});
      }
      if(model.diff){var A=model.diff[0]+1,B=model.diff[1]+1,run=[];var flush=function(){if(run.length>1){var d='M'+run.map(function(i){return x(i).toFixed(1)+','+y(points[i][A]).toFixed(1);}).join('L')+'L'+run.slice().reverse().map(function(i){return x(i).toFixed(1)+','+y(points[i][B]).toFixed(1);}).join('L')+'Z';svg+='<path class="fa-diff" d="'+d+'"></path>';}run=[];};
        points.forEach(function(p,i){if(numeric(p[A])&&numeric(p[B]))run.push(i);else flush();});flush();}
      svg+=model.series.map(function(_,j){var path='',open=false;points.forEach(function(p,i){if(!numeric(p[j+1])){open=false;return;}path+=(open?'L':'M')+x(i).toFixed(2)+','+y(p[j+1]).toFixed(2);open=true;});return '<path class="fa-chart__line fa-series-'+j+'" d="'+path+'"></path>';}).join('');
      if(model.extremes){var vals=points.map(function(p,i){return [i,p[1]];}).filter(function(r){return numeric(r[1]);});if(vals.length>2){var hi=vals.reduce(function(a,b){return b[1]>a[1]?b:a;}),lo=vals.reduce(function(a,b){return b[1]<a[1]?b:a;});
        [[hi,'máx.',-10],[lo,'mín.',model.series.length>1?-34:18]].forEach(function(e){var px=x(e[0][0]),py=y(e[0][1]),anchor=px>left+plotWidth*.8?'end':px<left+plotWidth*.2?'start':'middle';svg+='<circle class="fa-extreme" cx="'+px.toFixed(1)+'" cy="'+py.toFixed(1)+'" r="3.5"></circle><text class="fa-extreme__label" x="'+(anchor==='start'?px+(model.series.length>1?-4:8):px).toFixed(1)+'" y="'+Math.max(plotTop+10,Math.min(bottom-4,py+e[2])).toFixed(1)+'" text-anchor="'+anchor+'">'+esc(e[1]+' '+format.format(e[0][1])+(model.series.length>1&&e[0][0]===0?'':' · '+(endOfYear?'31 dic '+points[e[0][0]][0]:shortPeriod(points[e[0][0]][0]))))+'</text>';});}}
      // Etiquetas directas al final de cada línea (sin leyenda): se separan si se solapan.
      var ends=model.series.map(function(s,j){var i=points.findLastIndex(function(p){return numeric(p[j+1]);});return i<0?null:{j:j,i:i,y:y(points[i][j+1]),s:s};}).filter(Boolean).sort(function(a,b){return a.y-b.y;});
      for(var e1=1;e1<ends.length;e1++)if(ends[e1].y-ends[e1-1].y<15)ends[e1].y=ends[e1-1].y+15;
      ends.forEach(function(e){var lx=x(e.i)+8;svg+=(e.s.flag?flag(e.s.flag,lx,e.y-5):'')+'<text class="fa-end-label fa-end-label--'+e.j+'" x="'+(lx+(e.s.flag?16:0))+'" y="'+(e.y+4).toFixed(1)+'">'+esc(narrow?e.s.short.slice(0,9):e.s.short)+'</text>';});
      svg+='<line class="fa-chart__cursor" data-fa-cursor x1="0" x2="0" y1="'+plotTop+'" y2="'+bottom+'"></line>'+model.series.map(function(_,j){return '<circle class="fa-chart__dot fa-series-'+j+'" data-fa-dot="'+j+'" r="4" cx="0" cy="0" visibility="hidden"></circle>';}).join('');
      var latest=points.at(-1),show=function(v){return numeric(v)?format.format(v):'—';};
      if(big){
        if(id==='highspeed'||id==='passengers'){var v0=latest[1],prevRow=points.slice(0,-1).reverse().find(function(p){return numeric(p[1]);}),ch=prevRow?change(v0,prevRow[1]):null,cmp=model.diff&&numeric(latest[2])?(v0-latest[2]):null;
          big.innerHTML='<p class="fa-big"><strong>'+show(v0)+'</strong> '+esc(model.unit)+' <span>'+esc(latest[0])+(numeric(ch)?' · '+signed.format(ch)+' % frente a '+esc(prevRow[0]):'')+(numeric(cmp)?' · '+(state.passMode==='modal'&&id==='passengers'?signed.format(cmp)+' p. p.':signed.format(Math.round(cmp))+' km')+' frente a '+esc(model.series[1].short):'')+'</span></p>';}
        else big.innerHTML='';
      }
      slot.innerHTML='<div class="fa-plot"><div class="fa-chart" data-fa-chart="'+id+'" tabindex="0" role="group" aria-label="Gráfico de '+esc(model.unit)+'. Usa las flechas izquierda y derecha para recorrer los periodos."><svg viewBox="0 0 '+width+' 272" role="img" aria-label="Evolución de '+esc(model.series.map(function(s){return s.name;}).join(', '))+'"><desc>Las cifras se pueden consultar al pasar el cursor, con las flechas o en la tabla de datos.</desc>'+svg+'</svg><p class="fa-sr-only" data-fa-readout role="status" aria-live="polite"></p></div></div>'+
        source(model.foot+' · Último periodo: '+esc(periodLabel(latest[0])))+access(id,['Periodo'].concat(model.series.map(function(s){return s.name;})).concat(model.diff?['Diferencia']:[]),points.slice().reverse().map(function(p){return '<tr>'+nameCell(p[0])+p.slice(1).map(function(v){return cell(show(v));}).join('')+(model.diff?cell(numeric(p[model.diff[0]+1])&&numeric(p[model.diff[1]+1])?signed.format(p[model.diff[0]+1]-p[model.diff[1]+1]):'—'):'')+'</tr>';}),model.unit);
      model.x=x;model.y=y;model.width=width;model.left=left;model.plotWidth=plotWidth;model.active=points.length-1;charts[id]=model;
      exports[id]=[['Periodo'].concat(model.series.map(function(s){return s.name+' ('+model.unit+')';}))].concat(points);
      var previousIndex=activeDate?points.findIndex(function(p){return p[0]===activeDate;}):-1;activateChart(id,previousIndex<0?model.active:previousIndex);
      if(focused)container.querySelector('[data-fa-chart="'+id+'"]').focus({preventScroll:true});
      if(id==='air')renderAirExtra();
      if(id==='airtypes')renderAirStrip();
      if(id==='punctuality')renderPunctStrip(model);
    }
    /* Cuota del tren por corredor: AV ÷ (AV + avión) en el último año completo de las dos fuentes, frente a 2019. */
    function renderAirExtra() {
      var slot=container.querySelector('[data-fa-air-extra]');if(!slot)return;
      if(state.airView!=='corridor'||!corridorsData){renderAirShare(slot);return;}
      var years=corridorsData.years,last=years.at(-1),base=years.indexOf('2019')>=0?'2019':years[0];
      function at(points,y){var p=points.find(function(q){return q[0]===y;});return p&&numeric(p[1])&&numeric(p[2])?{train:p[1],air:p[2],share:100*p[1]/(p[1]+p[2])}:null;}
      var pp=ppSpan;
      function pc(a,b){if(!a||!b)return '—';var v=(a/b-1)*100;return '<span'+signClass(signed.format(v))+'>'+signed.format(v)+' %</span>';}
      var list=corridorsData.rows.map(function(r){return {key:r.key,name:r.name,now:at(r.points,last),then:at(r.points,base)};});
      var total={key:'all',name:'Los cinco corredores',now:at(corridorPoints('all'),last),then:at(corridorPoints('all'),base),total:true};
      list.sort(function(a,b){return (b.now?b.now.share:-1)-(a.now?a.now.share:-1);});
      var rows=list.concat([total]).map(function(r){var n=r.now,o=r.then;return '<tr'+(r.total?' class="is-total"':r.key===state.airCorridor?' class="is-active"':'')+'>'+nameCell(r.name)+
        cell(n?dec2.format(n.train):'—')+cell(n?dec2.format(n.air):'—')+
        '<td class="fa-share"><span class="fa-share__bar" data-w="'+(n?n.share.toFixed(1):0)+'"><span></span></span>'+(n?pct1.format(n.share)+' %':'—')+'</td>'+
        cell(n&&o?pp(n.share-o.share):'—')+cell(n&&o?pc(n.train,o.train):'—')+cell(n&&o?pc(n.air,o.air):'—')+'</tr>';});
      var gained=list.filter(function(r){return r.now&&r.then;}),up=gained.filter(function(r){return r.now.air>r.then.air;}).map(function(r){return r.name;});
      var drop=gained.slice().sort(function(a,b){return (a.now.air/a.then.air)-(b.now.air/b.then.air);})[0];
      var lead=total.now&&total.then?'<p class="fa-insight">En '+esc(last)+' el tren lleva el <strong>'+pct1.format(total.now.share)+' %</strong> de los viajeros de tren y avión en los cinco corredores ('+(total.now.share>=total.then.share?'+':'−')+pct1.format(Math.abs(total.now.share-total.then.share))+' p. p. frente a '+esc(base)+'). '+
        (drop?'Donde más cae el avión es '+esc(drop.name)+' ('+signed.format((drop.now.air/drop.then.air-1)*100)+' %)':'')+(up.length?'; '+(up.length===1?'solo crece en ':'crece en ')+esc(up.length>1?up.slice(0,-1).join(', ')+' y '+up.at(-1):up[0])+', donde el avión también recoge viajeros que enlazan con otros vuelos en Barajas.':'.')+'</p>':'';
      slot.innerHTML='<h5 class="fa-subhead">Cuota del tren por corredor · '+esc(last)+' frente a '+esc(base)+'</h5>'+lead+
        table(['Corredor','AV '+last+' (M)','Avión '+last+' (M)','Cuota del tren','Var. cuota','Var. AV','Var. avión'],rows,'Cuota del tren por corredor','fa-table--corridors')+
        source('<em>Cuota = viajeros AV ÷ (AV + avión). Sobrestima el peso del tren de extremo a extremo: la CNMC cuenta todos los viajes del corredor, también los intermedios (Madrid–Zaragoza suma en Madrid–Barcelona), y Eurostat solo los vuelos entre los dos aeropuertos, incluidos los pasajeros que enlazan en Barajas. Sirve para comparar corredores y ver la tendencia, no como cuota de mercado exacta. Último año con las dos fuentes: '+esc(last)+' (Eurostat publica el tráfico aéreo con un año de retraso).</em>')+exportButton('air-corridors');
      slot.querySelectorAll('[data-w]').forEach(function(el){el.style.setProperty('--w',el.dataset.w+'%');});
      exports['air-corridors']=[['Corredor','Año','Viajeros AV (M)','Pasajeros avión (M)','Cuota del tren (%)']].concat(corridorsData.rows.flatMap(function(r){return r.points.map(function(p){return [r.name,p[0],p[1],p[2],numeric(p[1])&&numeric(p[2])?Math.round(1000*p[1]/(p[1]+p[2]))/10:''];});}));
    }
    /* Reparto entre los dos modos: AV ÷ (AV + avión peninsular) con la serie mensual del INE.
       Siempre con el avión peninsular, sea cual sea el selector del gráfico: el tráfico interior total incluye las islas, sin tren posible. */
    function airShareData() {
      var air=new Map(data.ine.air_peninsula.points.filter(function(p){return numeric(p[1]);}));
      return data.ine.av.points.filter(function(p){return numeric(p[1])&&air.has(p[0]);}).map(function(p){var a=air.get(p[0]);return {m:p[0],av:p[1],air:a,share:100*p[1]/(p[1]+a)};});
    }
    // Meses de calendario: una ventana de n meses solo vale si están todos (un hueco no se rellena con el mes anterior).
    function shiftMonth(ym, k) { var t=(+ym.slice(0,4))*12+(+ym.slice(5))-1+k;return Math.floor(t/12)+'-'+String(t%12+1).padStart(2,'0'); }
    function calWindow(points, n, end) {
      var map=new Map(points.filter(function(p){return numeric(p[1]);}).map(function(p){return [p[0],p[1]];}));
      if(!end){var ks=Array.from(map.keys()).sort();end=ks[ks.length-1];}if(!end)return null;
      var sum=function(o){var t=0;for(var k=0;k<n;k++){var v=map.get(shiftMonth(end,-(o+k)));if(!numeric(v))return null;t+=v;}return t;},now=sum(0);
      return now===null?null:{last:end,now:now,before:sum(n)};
    }
    function lastMonths(pts, n) { if(pts.length<n)return null;var t=pts.slice(-n);return t[0].m===shiftMonth(t[n-1].m,-(n-1))?t:null; }
    function shareSum(list) { var a=0,b=0;list.forEach(function(p){a+=p.av;b+=p.air;});return {av:a,air:b,share:a+b?100*a/(a+b):null,n:list.length}; }
    function airShareYears(pts) {
      var groups=[];pts.forEach(function(p){var y=p.m.slice(0,4),g=groups[groups.length-1];if(!g||g.y!==y){g={y:y,list:[]};groups.push(g);}g.list.push(p);});
      return groups.map(function(g){var r=shareSum(g.list),lastM=g.list[g.list.length-1].m.slice(5),prevY=String(+g.y-1);
        var prev=pts.filter(function(p){return p.m.slice(0,4)===prevY&&p.m.slice(5)<=lastM;});
        r.y=g.y;r.last=g.list[g.list.length-1].m;r.prev=prev.length===g.list.length?shareSum(prev):null;return r;});
    }
    function renderAirShare(slot) {
      var pts=airShareData();if(!pts.length){slot.innerHTML='';exports['air-share']=null;return;}
      var fix2=new Intl.NumberFormat('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2}),sign1=new Intl.NumberFormat('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1,signDisplay:'exceptZero'});
      var last=pts[pts.length-1],prevKey=(+last.m.slice(0,4)-1)+last.m.slice(4),prev=pts.find(function(p){return p.m===prevKey;});
      var l12=lastMonths(pts,12)?shareSum(lastMonths(pts,12)):null,years=airShareYears(pts),base=years.find(function(r){return r.y==='2019'&&r.n===12;});
      var lead='<p class="fa-insight">En '+esc(month(last.m))+' la alta velocidad lleva el <strong>'+pct1.format(last.share)+' %</strong> de los viajes entre los dos modos'+(prev?' ('+sign1.format(last.share-prev.share)+' p. p. frente a '+esc(month(prevKey))+')':'')+'.'+
        (l12?' En los últimos 12 meses, el '+pct1.format(l12.share)+' %'+(base?'; en 2019, el '+pct1.format(base.share)+' %':'')+'.':'')+'</p>';
      var rows=years.slice().reverse().map(function(r){var label=r.n<12?r.y+' (ene–'+new Intl.DateTimeFormat('es-ES',{month:'short',timeZone:'UTC'}).format(new Date(r.last+'-01T12:00:00Z')).replace('.','')+')':r.y;
        var bar='<td class="fa-share"><span class="fa-share__bar" data-w="'+r.share.toFixed(1)+'"><span></span></span>'+pct1.format(r.share)+' %</td>';
        var change=r.prev?'<span'+signClass(sign1.format(r.share-r.prev.share))+'>'+sign1.format(r.share-r.prev.share)+' p. p.</span>':'—';
        return '<tr>'+nameCell(label)+bar+cell(change)+cell(fix2.format(r.av))+cell(fix2.format(r.air))+'</tr>';});
      slot.innerHTML='<h5 class="fa-subhead">Reparto entre los dos modos · alta velocidad y avión peninsular</h5>'+lead+
        table(['Año','Reparto AV','Var. reparto','AV (M)','Avión peninsular (M)'],rows,'Reparto entre alta velocidad y avión peninsular por año','fa-table--share')+
        source('<em>INE · viajeros de alta velocidad y pasajeros de avión dentro de la Península, mensual. Reparto = AV ÷ (AV + avión peninsular). No es una cuota de mercado: el avión peninsular incluye rutas sin alternativa en alta velocidad y la AV incluye trayectos en los que no hay vuelo. Sirve para ver la tendencia. Un año incompleto se compara con los mismos meses del anterior. Esta tabla usa siempre el avión peninsular, aunque el gráfico muestre el tráfico interior total.</em>')+exportButton('air-share');
      slot.querySelectorAll('[data-w]').forEach(function(el){el.style.setProperty('--w',el.dataset.w+'%');});
      exports['air-share']=[['Mes','Viajes AV (M)','Pasajeros avión peninsular (M)','Reparto AV (%)']].concat(pts.map(function(p){return [p.m,p.av,p.air,Math.round(p.share*10)/10];}));
    }
    // Resumen de la evolución: último mes de cada servicio, variación frente al mes anterior y mejor y peor mes.
    function renderPunctStrip(m) {
      var slot=container.querySelector('[data-fa-punct-strip]');if(!slot)return;
      slot.innerHTML='<ul class="fa-pstrip">'+m.series.map(function(s,j){var pts=m.points.filter(function(p){return numeric(p[j+1]);});if(!pts.length)return '';var last=pts.at(-1),prev=pts.at(-2),d=prev?last[j+1]-prev[j+1]:null,best=pts.reduce(function(a,b){return b[j+1]>a[j+1]?b:a;}),worst=pts.reduce(function(a,b){return b[j+1]<a[j+1]?b:a;});
        return '<li><span class="fa-pstrip__name"><i class="fa-swatch-'+j+'" aria-hidden="true"></i>'+esc(s.name)+'</span><strong>'+pct1.format(last[j+1])+' %</strong><span'+(numeric(d)?' class="'+signCls(d)+'"':'')+'>'+(numeric(d)?signed.format(d)+' p. p. frente a '+esc(shortPeriod(prev[0])):'—')+'</span><small>Mejor: '+esc(shortPeriod(best[0]))+' ('+pct1.format(best[j+1])+' %) · peor: '+esc(shortPeriod(worst[0]))+' ('+pct1.format(worst[j+1])+' %)</small></li>';}).join('')+'</ul>';
    }
    function chartTip(m) {
      var p=m.points[m.active],prev=m.active>0?m.points[m.active-1]:null,rows=m.series.map(function(s,j){var v=p[j+1],c=prev?change(v,prev[j+1]):null;return tipRow('fa-swatch-'+j,s.name,numeric(v)?m.format.format(v):'Sin dato',numeric(c)?signed.format(c)+' % vs '+shortPeriod(prev[0]):'');});
      if(m.diff){var a=p[m.diff[0]+1],b=p[m.diff[1]+1];if(numeric(a)&&numeric(b))rows.push(tipRow('fa-swatch-diff','Diferencia',m.format.format(a-b),b?signed.format((a-b)/Math.abs(b)*100)+' % sobre '+m.series[m.diff[1]].short:''));}
      if(m.meta&&m.meta.has(p[0]))rows.push(tipRow('','Países en la media',String(m.meta.get(p[0]))));
      return tipHTML(m.endOfYear?'Red a 31 de diciembre de '+p[0]:periodLabel(p[0]),rows,m.unit);
    }
    function activateChart(id,index,pointer) {var m=charts[id];if(!m)return;m.active=Math.max(0,Math.min(m.points.length-1,index));var p=m.points[m.active],chartRoot=container.querySelector('[data-fa-chart="'+id+'"]'),cursor=chartRoot.querySelector('[data-fa-cursor]');cursor.setAttribute('x1',m.x(m.active));cursor.setAttribute('x2',m.x(m.active));
      chartRoot.querySelector('[data-fa-readout]').textContent=periodLabel(p[0])+' · '+m.series.map(function(s,j){return s.name+': '+(numeric(p[j+1])?m.format.format(p[j+1]):'—');}).join(' · ')+' · '+m.unit;
      chartRoot.querySelectorAll('[data-fa-dot]').forEach(function(dot,j){var v=p[j+1];dot.setAttribute('visibility',pointer!==undefined&&numeric(v)?'visible':'hidden');if(numeric(v)){dot.setAttribute('cx',m.x(m.active));dot.setAttribute('cy',m.y(v));}});
      if(pointer){showTip(chartTip(m),pointer.x,pointer.y,chartRoot);}
    }

    /* ── Viajes por habitante: barras y media UE ── */
    /* ── Tipo de dato y periodo de cada tarjeta ── */
    // Se calculan de los propios datos: si cambia el último mes publicado, cambia la etiqueta.
    function lastWith(points) { var v=(points||[]).filter(function(p){return numeric(p[1]);}); return v.length?v[v.length-1][0]:''; }
    function cardMeta() {
      var ine=lastWith(data.ine.total.points),air=lastWith(data.ine[state.airSeries].points),week=shortDay(data.offer.dates[0])+' – '+shortDay(data.offer.dates[data.offer.dates.length-1]);
      var survey=['survey','INE · ECEPOV '+data.cities.year+' · encuesta por muestreo'],plan=['plan','Horarios GTFS · semana del '+week];
      var rail=data.citiesRail,railDay=rail&&rail.scheduleDays.length?String(rail.scheduleDays[0]).split(' · ').pop():'';
      return {
        inhabitant:['annual','Eurostat · último año comparable entre países: '+data.eurostat.comparisonYear],
        highspeed:['annual','Eurostat · hasta '+lastWith(data.eurostat.highspeed)],
        passengers:['annual','Eurostat · hasta '+lastWith(data.eurostat.passengers)],
        services:['monthly','INE · hasta '+month(ine)],
        air:['monthly','INE mensual hasta '+month(air)+' · por corredor: anual (CNMC y Eurostat)'+(data.aena?' · Aena hasta '+month(lastWith(data.aena.total)):'')],
        viajeros:['monthly','INE · hasta '+month(ine)],
        matrix:plan,connmap:plan,stations:plan,connections:plan,madrid:plan,
        hours:['plan','Tabla de rutas del visor · horarios GTFS de una semana, con Cercanías'],
        monthly:['monthly','Informe de Renfe · '+month(monthsList[0])+' – '+month(monthsList[monthsList.length-1])],
        history:['own','Tiempo real de Renfe guardado cada 5 min · el día en curso no está cerrado'],
        current:['live','Tiempo real de Renfe · cambia con cada consulta'],
        cityrail:['mixed','Horarios de un laborable'+(railDay?' de '+month(railDay.slice(0,7)):'')+' · población '+(rail?rail.populationDate.slice(0,4):'')+' · ECEPOV '+data.cities.year],
        cityindex:survey,public:survey,walking:survey,long:survey,car:survey
      };
    }
    function stampCards() {
      var meta=cardMeta();
      container.querySelectorAll('.fa-card__head > h4').forEach(function(h){var m=meta[h.id.replace('fa-title-','')];if(!m)return;
        h.insertAdjacentHTML('afterend','<p class="fa-meta"><span class="fa-meta__kind fa-meta__kind--'+m[0]+'">'+esc(META_KIND[m[0]])+'</span><span>'+esc(m[1])+'</span></p>');});
    }
    /* ── Cuatro bloques: la tarjeta principal a la vista y el resto plegado ── */
    // Las tarjetas plegadas se dibujan con el ancho mínimo; al abrir el bloque se redibuja todo (redrawAll).
    function arrangeActs() {
      var ACT_MAIN={1:'viajeros',2:'connmap',3:'monthly',4:'cityrail'};
      Object.keys(ACT_MAIN).forEach(function(n){
        var main=container.querySelector('#fa-title-'+ACT_MAIN[n]);main=main&&main.closest('.fa-card');if(!main)return;
        var grid=main.parentElement,rest=Array.from(grid.children).filter(function(c){return c!==main;});if(!rest.length)return;
        grid.insertBefore(main,grid.firstChild);
        var more=document.createElement('div');more.className='fa-more';more.id='fa-more-'+n;more.hidden=true;
        var inner=document.createElement('div');inner.className='fa-grid';rest.forEach(function(c){inner.appendChild(c);});more.appendChild(inner);
        var button=document.createElement('button');button.type='button';button.className='ferro-home__button fa-more-toggle';button.dataset.faMore=n;
        button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls',more.id);button.dataset.count=rest.length;button.textContent=moreLabel(rest.length,false);
        grid.after(button);button.after(more);
      });
    }
    function moreLabel(n, open) { return (open?'Ocultar las ':'Ver las ')+n+' tarjetas restantes del bloque'; }
    function openAct(n, open) {
      var button=container.querySelector('[data-fa-more="'+n+'"]'),more=container.querySelector('#fa-more-'+n);if(!button||!more)return;
      more.hidden=!open;button.setAttribute('aria-expanded',String(open));button.textContent=moreLabel(button.dataset.count,open);
      if(open){cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(function(){if(alive)redrawAll();});}
    }
    function redrawAll() { Object.keys(charts).filter(function(k){return k!=='__bars';}).forEach(renderChart);renderCountry();renderCities();renderOffer();renderPassengers(); }
    /* ── Conclusión de cada bloque: calculada aquí, nunca escrita a mano ── */
    function renderConclusions() {
      var more_less=function(v,unit){return pct1.format(Math.abs(v))+unit+(v>0?' más':v<0?' menos':'');};
      var put=function(n,text){var el=container.querySelector('[data-fa-conclusion="'+n+'"]');if(el)el.textContent=text;};
      var wt=calWindow(data.ine.total.points,12),wa=wt&&calWindow(data.ine.av.points,12,wt.last),wl=wt&&calWindow(data.ine.ld.points,12,wt.last);
      if(wt&&wt.before!==null)put(1,'En los 12 meses hasta '+month(wt.last)+' se hicieron '+pct1.format(wt.now)+' millones de viajes interurbanos en tren, un '+more_less(change(wt.now,wt.before),' %')+' que en los 12 anteriores.'+(wa&&wl?' La alta velocidad fue el '+pct(wa.now*100/wl.now)+' de los viajes de larga distancia.':''));
      var period=offerPeriod(),st=period.stations.slice().sort(function(a,b){return b.trains-a.trains;})[0],cn=period.connections.slice().sort(function(a,b){return b.trains-a.trains;})[0];
      var days=data.offer.dates.map(function(d){return data.offer.days[d]&&data.offer.days[d].trains;}).filter(numeric);
      if(st&&cn&&days.length)put(2,'En un día medio de la semana programada salen unos '+fmt(Math.round(days.reduce(function(a,b){return a+b;},0)/days.length))+' trenes sin contar Cercanías. '+st.name+' es la estación con más trenes ('+fmt(round(st.trains))+' al día) y '+cn.from+' – '+cn.to+', la conexión con más trenes directos ('+fmt(round(cn.trains))+' al día, ida y vuelta).');
      var lastM=monthsList[monthsList.length-1],prevM=monthsList[monthsList.length-2],row=function(m,k){return data.monthly.rows.find(function(r){return r.month===m&&r.kind===k&&r.scope==='service';});},rate=function(r){return r&&r.trains?100*r.onTime[0]/r.trains:null;};
      var a=row(lastM,'av'),ap=row(prevM,'av'),c=row(lastM,'cercanias');
      if(a)put(3,'En '+month(lastM)+', el '+pct(rate(a))+' de los AVE y Larga Distancia llegó con menos de 5 minutos de retraso'+(ap?' ('+more_less(rate(a)-rate(ap),' puntos')+' que en '+month(prevM)+')':'')+(c?'; en Cercanías, el '+pct(rate(c)):'')+'. Solo Renfe publica estos datos.');
      var g=data.cities.groups['Ambos Sexos|Total']||[],car=median(g.map(function(r){return r.car;})),pub=median(g.map(function(r){return r.public;})),more=g.filter(function(r){return numeric(r.public)&&numeric(r.car)&&r.public>r.car;}).map(function(r){return placeName(r.name);});
      if(g.length)put(4,'En el municipio mediano de los '+fmt(g.length)+', el '+pct(car)+' va en coche a trabajar o estudiar y el '+pct(pub)+' en transporte público. El transporte público supera al coche en '+(more.length?fmt(more.length)+': '+more.join(', '):'ninguno')+'. Encuesta de '+data.cities.year+'.');
    }
    /* ── Título-mensaje de cada tarjeta principal (IBCS): qué dice el dato, calculado desde datos.json ── */
    // Se calcula una vez con la vista por defecto; los controles de la tarjeta no lo cambian (el periodo y la fuente van en la etiqueta de arriba).
    function cardMessages() {
      var out={},t=data.ine.total.points.filter(function(p){return numeric(p[1]);});
      if(t.length){var hi=t.reduce(function(a,b){return b[1]>a[1]?b:a;}),last=t[t.length-1],ref=t.find(function(p){return p[0]==='2019'+last[0].slice(4);});
        out.viajeros='Máximo de la serie en '+month(hi[0])+': '+dec2.format(hi[1])+' millones de viajes interurbanos en tren'+(ref?'. '+month(last[0]).replace(/^./,function(c){return c.toUpperCase();})+' va un '+pct1.format(Math.abs(change(last[1],ref[1])))+' % '+(last[1]>=ref[1]?'por encima':'por debajo')+' del mismo mes de 2019, antes de la pandemia.':'.');}
      var links=new Map();offerPeriod().connections.forEach(function(c){[[c.from,c.to],[c.to,c.from]].forEach(function(x){var set=links.get(x[0])||new Set();set.add(x[1]);links.set(x[0],set);});});
      var rank=Array.from(links.entries()).map(function(e){return [e[0],e[1].size];}).sort(function(a,b){return b[1]-a[1]||a[0].localeCompare(b[0],'es');});
      if(rank.length>1)out.connmap=rank[0][0]+' enlaza sin transbordo con '+fmt(rank[0][1])+' de las otras '+fmt(capitals.length-1)+' capitales que tienen algún tren directo; la siguiente, '+rank[1][0]+', con '+fmt(rank[1][1])+'.';
      var av=monthsList.map(function(m){return data.monthly.rows.find(function(r){return r.month===m&&r.kind==='av'&&r.scope==='service';});}).filter(function(r){return r&&r.trains;}).map(function(r){return {m:r.month,v:100*r.onTime[0]/r.trains};});
      if(av.length>1){var best=av.reduce(function(a,b){return b.v>a.v?b:a;}),worst=av.reduce(function(a,b){return b.v<a.v?b:a;}),lastA=av[av.length-1];
        var oneYear=av.every(function(r){return r.m.slice(0,4)===lastA.m.slice(0,4);}),mn=function(m){return oneYear?month(m).replace(/ de \d{4}$/,''):month(m);};
        out.monthly='AVE y Larga Distancia'+(oneYear?' en '+lastA.m.slice(0,4):'')+', llegadas con menos de 5 min de retraso: del '+pct1.format(worst.v)+' % de '+mn(worst.m)+' al '+pct1.format(best.v)+' % de '+mn(best.m)+'. En '+mn(lastA.m)+', '+pct1.format(lastA.v)+' %.';}
      var R=data.citiesRail,g=data.cities.groups['Ambos Sexos|Total']||[];
      if(R&&g.length){var pub=new Map(g.map(function(r){return [r.name,r.public];})),both=R.rows.filter(function(r){return r.population&&numeric(pub.get(r.name));});
        var rho=spearman(both.map(function(r){return r.calls/r.population*1e4;}),both.map(function(r){return pub.get(r.name);}));
        if(numeric(rho)){var a=Math.abs(rho),strength=a<0.1?'apenas hay relación':a<0.3?'la relación es débil':a<0.5?'la relación es moderada':'la relación es fuerte';
          out.cityrail=(a<0.1?'Entre paradas de tren por habitante y uso del transporte público '+strength:'Donde hay más paradas de tren por habitante se usa '+(rho>0?'más':'menos')+' el transporte público, pero '+strength)+' (Spearman '+dec2.format(rho)+', '+fmt(both.length)+' municipios). Es asociación, no causa.';}}
      // Tarjetas plegadas. Las de ciudades se calculan con el total (ambos sexos, 16 años o más) y lo dicen.
      var cap=function(x){return x.charAt(0).toUpperCase()+x.slice(1);},s1=new Intl.NumberFormat('es-ES',{minimumFractionDigits:1,maximumFractionDigits:1,signDisplay:'exceptZero'});
      var cs=countryStats(data.eurostat.comparisonYear),es=cs.spain;
      if(es)out.inhabitant='España: '+fmt(es.value,true)+' viajes en tren por habitante en '+data.eurostat.comparisonYear+', puesto '+es.rank+' de '+cs.rows.length+' países'+(numeric(cs.euMean)?', '+(es.value>=cs.euMean?'por encima':'por debajo')+' de la media de la UE-27 ('+fmt(cs.euMean,true)+')':'')+'.';
      var hs=data.europe&&data.europe.highspeedDedicated?data.europe.highspeedDedicated.filter(function(p){return numeric(p[1])&&numeric(p[2]);}):[],hl=hs[hs.length-1];
      if(hl)out.highspeed='En '+hl[0]+' España tenía '+nf.format(hl[1])+' km de líneas de alta velocidad dedicadas, '+pct1.format(hl[1]/hl[2])+' veces la media de los '+fmt(hl[3])+' países de la UE-27 que las tienen.';
      var ps=data.eurostat.passengers.filter(function(p){return numeric(p[1]);});
      if(ps.length){var pl=ps[ps.length-1],pmax=ps.reduce(function(a,b){return b[1]>a[1]?b:a;}),p19=ps.find(function(p){return p[0]==='2019';});
        out.passengers='En '+pl[0]+', '+nf.format(pl[1])+' millones de viajes en tren'+(pmax[0]===pl[0]?', el máximo de la serie desde '+ps[0][0]:'; el máximo sigue siendo '+pmax[0]+' ('+nf.format(pmax[1])+' M)')+(p19&&pl[0]!=='2019'?', un '+pct1.format(Math.abs(change(pl[1],p19[1])))+' % '+(pl[1]>=p19[1]?'más':'menos')+' que en 2019':'')+'.';}
      var l12=function(k,end){var w=calWindow(data.ine[k].points,12,end);return w&&w.before!==null?{now:w.now,ch:change(w.now,w.before),last:w.last}:null;};
      var sAv=l12('av'),sRest=sAv&&l12('rest_ld',sAv.last),sMd=sAv&&l12('md',sAv.last);
      if(sAv&&sRest&&sMd)out.services='En los 12 meses hasta '+month(sAv.last)+', la alta velocidad suma '+pct1.format(sAv.now)+' M de viajes ('+s1.format(sAv.ch)+' %), el resto de larga distancia '+pct1.format(sRest.now)+' M ('+s1.format(sRest.ch)+' %) y la media distancia '+pct1.format(sMd.now)+' M ('+s1.format(sMd.ch)+' %), frente a los 12 anteriores.';
      var sp=airShareData();
      if(lastMonths(sp,12)){var s12=shareSum(lastMonths(sp,12)),y19=airShareYears(sp).find(function(r){return r.y==='2019'&&r.n===12;});
        out.air='En los 12 meses hasta '+month(sp[sp.length-1].m)+', la alta velocidad lleva el '+pct1.format(s12.share)+' % de los viajes entre AV y avión peninsular'+(y19?'; en 2019, el '+pct1.format(y19.share)+' %':'')+'.';}
      var per=offerPeriod(),capsP=new Set();per.connections.forEach(function(c){capsP.add(c.from);capsP.add(c.to);});
      var possible=capsP.size*(capsP.size-1)/2;
      if(possible)out.matrix=fmt(per.connections.length)+' de los '+fmt(possible)+' pares posibles entre '+fmt(capsP.size)+' capitales ('+pct(per.connections.length*100/possible)+') tienen al menos un tren directo.';
      var stl=per.stations.slice().sort(function(a,b){return b.trains-a.trains;}),stTot=stl.reduce(function(a,r){return a+r.trains;},0);
      if(stl.length>10&&stTot)out.stations='Las 10 estaciones con más trenes reúnen el '+pct(stl.slice(0,10).reduce(function(a,r){return a+r.trains;},0)*100/stTot)+' de las paradas de las '+fmt(stl.length)+' estaciones; la primera, '+stl[0].name+', con '+fmt(round(stl[0].trains))+' trenes al día.';
      var cnl=per.connections.slice().sort(function(a,b){return b.trains-a.trains;});
      if(cnl.length>=10)out.connections='La conexión con más trenes directos es '+cnl[0].from+' – '+cnl[0].to+' ('+fmt(round(cnl[0].trains))+' al día, ida y vuelta); la décima, '+cnl[9].from+' – '+cnl[9].to+', tiene '+fmt(round(cnl[9].trains))+'.';
      var fast=new Map();offerDates.forEach(function(d){var o=data.offer.days[d];(o&&o.madrid||[]).forEach(function(r){if(r.fastest&&numeric(r.fastest.minutes)&&(!fast.has(r.name)||r.fastest.minutes<fast.get(r.name)))fast.set(r.name,r.fastest.minutes);});});
      var reachM=per.connections.filter(function(c){return c.from==='Madrid'||c.to==='Madrid';}).length,quick=Array.from(fast.values()).filter(function(m){return m<120;}).length;
      if(reachM&&fast.size)out.madrid='Desde Madrid hay tren directo a '+fmt(reachM)+' capitales; a '+fmt(quick)+' de ellas se llega en menos de 2 horas con el tren más rápido de la semana.';
      var gt=data.cities.groups['Ambos Sexos|Total']||[];
      if(gt.length){var medOf=function(k){return median(gt.map(function(r){return r[k];}).filter(numeric));},mp=medOf('public');
        var dbl=gt.filter(function(r){return numeric(r.public)&&r.public>=2*mp;}),topI=gt.filter(function(r){return numeric(r.public);}).sort(function(a,b){return b.public-a.public;})[0];
        if(mp&&topI)out.cityindex='En '+fmt(dbl.length)+' de '+fmt(gt.length)+' municipios el uso del transporte público dobla la mediana (índice 200 o más); el más alto, '+placeName(topI.name)+', con índice '+nf.format(topI.public/mp*100)+'. Total, ambos sexos.';
        [['public','usa el transporte público'],['walking','va andando'],['long','dedica 60 minutos o más al día a desplazarse'],['car','va en coche']].forEach(function(k){var v=gt.filter(function(r){return numeric(r[k[0]]);}).sort(function(a,b){return b[k[0]]-a[k[0]];});if(!v.length)return;
          out[k[0]]=cap(placeName(v[0].name))+' encabeza la lista: el '+pct(v[0][k[0]])+' '+k[1]+', frente al '+pct(medOf(k[0]))+' del municipio mediano. Total, ambos sexos.';});}
      return out;
    }
    // Mensaje que llega después (tarjetas con datos que se cargan aparte): sustituye al anterior si lo hay.
    function setMessage(id, text) {
      var h=container.querySelector('#fa-title-'+id);if(!h)return;var old=h.parentNode.querySelector('.fa-message');if(old)old.remove();if(!text)return;
      var after=h.nextElementSibling&&h.nextElementSibling.classList.contains('fa-meta')?h.nextElementSibling:h,p=document.createElement('p');p.className='fa-message';p.dataset.faMessage=id;p.textContent=text;after.insertAdjacentElement('afterend',p);
    }
    function renderMessages() {
      var msgs=cardMessages();
      Object.keys(msgs).forEach(function(id){setMessage(id,msgs[id]);});
    }
    /* ── Resumen: cuatro cifras con el mismo cálculo que su tarjeta ── */
    function renderSummary() {
      var slot=container.querySelector('[data-fa-summary]');if(!slot)return;
      var tiles=[],cs=countryStats(data.eurostat.comparisonYear),es=cs.spain;
      if(es)tiles.push({goto:'inhabitant',value:fmt(es.value,true),label:'viajes en tren por habitante en España',detail:'Puesto '+es.rank+' de '+cs.rows.length+' países'+(numeric(cs.euMean)?' · '+signed.format(es.value-cs.euMean)+' frente a la media UE-27':''),src:'Eurostat · '+data.eurostat.comparisonYear});
      var pts=data.ine.total.points,li=-1;for(var i=pts.length-1;i>=0;i--){if(numeric(pts[i][1])){li=i;break;}}
      if(li>=12){var yoy=change(pts[li][1],pts[li-12][1]);tiles.push({goto:'viajeros',value:dec2.format(pts[li][1])+' M',label:'viajes en tren interurbano en '+month(pts[li][0]),detail:numeric(yoy)?signed.format(yoy)+' % frente al mismo mes del año anterior':'',src:'INE · mensual'});}
      var period=offerPeriod(),reach=period.connections.filter(function(c){return c.from==='Madrid'||c.to==='Madrid';}).length;
      if(capitals.indexOf('Madrid')>=0)tiles.push({goto:'madrid',value:fmt(reach)+' de '+fmt(capitals.length-1),label:'capitales con tren directo desde Madrid',detail:'Sin transbordo, en un día medio de la semana programada',src:'Horarios GTFS · '+shortDay(data.offer.dates[0])+' – '+shortDay(data.offer.dates[data.offer.dates.length-1])});
      var lastM=monthsList[monthsList.length-1],ave=data.monthly.rows.find(function(r){return r.month===lastM&&r.kind==='av';});
      if(ave&&ave.trains)tiles.push({goto:'monthly',value:pct(100*ave.onTime[0]/ave.trains),label:'de los AVE y Larga Distancia llegan con menos de 5 min de retraso',detail:fmt(ave.trains)+' circulaciones en '+month(lastM),src:'Informe de puntualidad de Renfe · mensual'});
      slot.innerHTML=tiles.map(function(t){return '<div class="fa-summary__item"><p class="fa-summary__value">'+esc(t.value)+'</p><p class="fa-summary__label">'+esc(t.label)+'</p>'+(t.detail?'<p class="fa-summary__detail">'+esc(t.detail)+'</p>':'')+'<p class="fa-summary__src">'+esc(t.src)+'</p><button type="button" class="fa-summary__go" data-fa-goto="'+esc(t.goto)+'">Ver la tarjeta</button></div>';}).join('');
    }
    // Ranking de un año: lo comparten la tarjeta y el resumen de arriba, para que den la misma cifra.
    function countryStats(year) {
      var rows=data.eurostat.countries.map(function(c){var p=c.points.find(function(p){return p[0]===year;});return {code:c.code,name:countries.of(c.code==='EL'?'GR':c.code==='UK'?'GB':c.code)||c.name,value:p&&p[1],flag:p&&p[2]};}).filter(function(r){return numeric(r.value);}).sort(function(a,b){return b.value-a.value;});
      rows.forEach(function(r,i){r.rank=i+1;});
      var eu=rows.filter(function(r){return EU27.indexOf(r.code)>=0;});
      return {rows:rows,eu:eu,spain:rows.find(function(r){return r.code==='ES';}),euMean:eu.length?eu.reduce(function(a,r){return a+r.value;},0)/eu.length:null};
    }
    function renderCountry() {
      var cs=countryStats(state.countryYear),rows=cs.rows,eu=cs.eu,spain=cs.spain,euMean=cs.euMean,shown=rows.slice(0,10);if(spain&&!shown.includes(spain))shown.push(spain);
      var slot=container.querySelector('[data-fa-country]'),width=Math.max(220,Math.round(slot.clientWidth)-PLOT_INSET),rankW=26,labelW=width<380?104:136,valueW=52,barW=width-rankW-labelW-valueW-8,rowH=28,top=22;
      var gap=spain&&spain.rank>10,max=Math.max.apply(null,shown.map(function(r){return r.value;}).concat(euMean||0))||1,height=top+shown.length*rowH+(gap?14:0);
      var bars=shown.map(function(r,i){var yy=top+i*rowH+(gap&&i===shown.length-1?14:0),w=Math.max(1,r.value/max*barW),name=r.name.length>17&&width<380?r.name.slice(0,16)+'…':r.name,es=r.code==='ES';
        return '<g class="fa-bar'+(es?' fa-bar--es':'')+'" data-fa-bar="'+esc(r.code)+'"><text class="fa-bar__rank" x="'+(rankW-6)+'" y="'+(yy+18)+'" text-anchor="end">'+r.rank+'</text><text class="fa-bar__label" x="'+(rankW+labelW-8)+'" y="'+(yy+18)+'" text-anchor="end">'+esc(name)+'</text>'+
          '<rect class="fa-bar__rect" x="'+(rankW+labelW)+'" y="'+(yy+5)+'" width="'+w.toFixed(1)+'" height="17" rx="2"></rect><text class="fa-bar__value" x="'+(rankW+labelW+w+6).toFixed(1)+'" y="'+(yy+18)+'">'+fmt(r.value,true)+(r.flag?' '+esc(r.flag):'')+'</text></g>';}).join('');
      if(gap)bars+='<line class="fa-chart__grid" x1="'+rankW+'" x2="'+(width-valueW)+'" y1="'+(top+10*rowH+7)+'" y2="'+(top+10*rowH+7)+'"></line>';
      if(numeric(euMean)){var mx=rankW+labelW+euMean/max*barW;bars+='<line class="fa-mean" x1="'+mx.toFixed(1)+'" x2="'+mx.toFixed(1)+'" y1="16" y2="'+height+'"></line>'+flag('EU',Math.min(mx-6,width-70),2)+'<text class="fa-mean__label" x="'+(Math.min(mx-6,width-70)+16).toFixed(1)+'" y="10">Media UE-27: '+fmt(euMean,true)+'</text>';}
      var big=container.querySelector('[data-fa-big="inhabitant"]');
      big.innerHTML='<p class="fa-big"><strong>'+fmt(spain&&spain.value,true)+'</strong> viajes por habitante en España <span>'+(spain?'Puesto '+spain.rank+' de '+rows.length+' países · '+esc(state.countryYear):esc(state.countryYear))+(spain&&numeric(euMean)?' · '+signed.format(spain.value-euMean)+' frente a la media UE-27':'')+'</span></p>';
      slot.innerHTML='<div class="fa-plot"><svg class="fa-bars" data-fa-bars viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+esc('Viajes en tren por habitante en '+state.countryYear+': '+shown.map(function(r){return r.name+' '+fmt(r.value,true);}).join(', ')+(numeric(euMean)?'. Media UE-27 '+fmt(euMean,true):''))+'">'+bars+'</svg></div>'+
        source('<em>Eurostat · Viajes por habitante · '+esc(state.countryYear)+' · Diez primeros de '+rows.length+' países con dato'+(gap?' y España':'')+'. Media UE-27: media simple de los '+eu.length+' Estados miembros con dato ese año (cada país pesa lo mismo, sea cual sea su población).</em>')+
        access('habitante',['Puesto','País','Viajes / hab.'],rows.map(function(r){return '<tr'+(r.code==='ES'?' class="fa-row-highlight"':'')+'>'+cell(fmt(r.rank))+nameCell(r.name)+cell(fmt(r.value,true),esc(r.flag||''))+'</tr>';}),'Viajes en tren por habitante en '+state.countryYear);
      exports.habitante=[['Año','Puesto','País','Viajes por habitante','Marca Eurostat']].concat(rows.map(function(r){return [state.countryYear,r.rank,r.name,r.value,r.flag];})).concat([[state.countryYear,'','Media simple UE-27 ('+eu.length+' países)',euMean,'']]);
      charts.__bars={rows:rows,euMean:euMean};
    }

    /* ── Análisis de viajeros (INE mensual) ── */
    function pxPoints(key) {
      if(key!=='cer')return data.ine[key].points;
      // Cercanías = total interurbano − media distancia − larga distancia (TV1102 − TV1100 − TV1099). Comprobado: las cuatro
      // series del INE suman el total con una diferencia de redondeo inferior a 0,001 %.
      var md=new Map(data.ine.md.points),ld=new Map(data.ine.ld.points);
      return data.ine.total.points.map(function(p){var a=md.get(p[0]),b=ld.get(p[0]);return [p[0],numeric(p[1])&&numeric(a)&&numeric(b)?Math.round((p[1]-a-b)*1000)/1000:null];});
    }
    function idxSpan(v) { return '<span class="'+signCls(v)+'">'+signed.format(v)+' %</span>'; }
    function renderPassengers() {
      var raw=pxPoints(state.pxSeries),grain=state.pxGrain,pts=grain==='annual'?yearly(raw):grain==='quarterly'?quarterly(raw):raw;
      pts=pts.filter(function(p){return p[0].slice(0,4)>=state.pxFrom;});
      var valid=pts.filter(function(p){return numeric(p[1]);}),kp=container.querySelector('[data-fa-px-kpis]'),slot=container.querySelector('[data-fa-px]'),name=pxSeries.find(function(s){return s[0]===state.pxSeries;})[1];
      if(!valid.length){kp.innerHTML='';slot.innerHTML='<p class="fa-note">No hay periodos completos con esta selección.</p>';return;}
      var lag=grain==='monthly'?12:grain==='quarterly'?4:1,byKey=new Map(pts.map(function(p,i){return [p[0],i];}));
      var rows=pts.map(function(p,i){var prev=i>0?pts[i-1]:null,yo=i>=lag?pts[i-lag]:null;return {k:p[0],v:p[1],prev:prev&&prev[1],abs:prev&&numeric(p[1])&&numeric(prev[1])?p[1]-prev[1]:null,pc:prev?change(p[1],prev[1]):null,yoy:yo?change(p[1],yo[1]):null,py:yo&&numeric(yo[1])?yo[1]:null};});
      var last=rows.filter(function(r){return numeric(r.v);}).at(-1),hi=valid.reduce(function(a,b){return b[1]>a[1]?b:a;}),lo=valid.reduce(function(a,b){return b[1]<a[1]?b:a;});
      kp.innerHTML='<dl class="fa-stats fa-stats--4">'+stat(dec2.format(last.v)+' M','viajes · '+periodLabel(last.k))+stat(numeric(last.pc)?signed.format(last.pc)+' %':'—','frente al periodo anterior',numeric(last.pc)?signClass(signed.format(last.pc)):'')+stat(numeric(last.yoy)?signed.format(last.yoy)+' %':'—',grain==='annual'?'interanual':'frente al mismo periodo del año anterior',numeric(last.yoy)?signClass(signed.format(last.yoy)):'')+stat(dec2.format(hi[1])+' M','máximo · '+periodLabel(hi[0]))+'</dl>';
      var html='';
      if(grain==='monthly'){
        // Mapa de calor año × mes: estacionalidad y tendencia a la vez. Escala secuencial sobre el rango mostrado.
        var years=Array.from(new Set(pts.map(function(p){return p[0].slice(0,4);}))).sort(),min=lo[1],max=hi[1];
        // Índice estacional: media de cada mes en los años completos ÷ media mensual de esos años (100 = mes medio).
        var yearSum=function(y){var s=0;for(var mi=0;mi<12;mi++){var r=rows[byKey.get(y+'-'+String(mi+1).padStart(2,'0'))];if(!r||!numeric(r.v))return null;s+=r.v;}return s;};
        var complete=years.filter(function(y){return numeric(yearSum(y));}),full=complete.filter(function(y){return y!=='2020'&&y!=='2021';});if(!full.length)full=complete;var covid=full.length<complete.length;
        var seasonal=MONTHS.map(function(_,mi){if(!full.length)return null;var avg=full.reduce(function(a,y){return a+rows[byKey.get(y+'-'+String(mi+1).padStart(2,'0'))].v;},0)/full.length,all=full.reduce(function(a,y){return a+yearSum(y);},0)/(12*full.length);return (avg/all-1)*100;});
        var hasIdx=seasonal.every(numeric),peak=hasIdx?seasonal.indexOf(Math.max.apply(null,seasonal)):-1,trough=hasIdx?seasonal.indexOf(Math.min.apply(null,seasonal)):-1;
        var pendingMonths=last.k.slice(5)!=='12';var bestYear=complete.length?complete.reduce(function(a,y){return yearSum(y)>yearSum(a)?y:a;}):null;
        html+='<h5>Estacionalidad · millones de viajes por mes</h5>'+(hasIdx?'<p class="fa-insight">Con '+full.length+' años completos ('+esc(full[0])+'–'+esc(full.at(-1))+(covid?', sin 2020 ni 2021 por la pandemia':'')+'), el mes más fuerte es <strong>'+esc(MONTH_NAMES[peak])+'</strong> ('+idxSpan(seasonal[peak])+' frente al mes medio) y el más flojo, <strong>'+esc(MONTH_NAMES[trough])+'</strong> ('+idxSpan(seasonal[trough])+'). Año con más viajes: <strong>'+esc(bestYear)+'</strong> ('+dec.format(yearSum(bestYear))+' M).</p>':'')+
          '<p class="fa-note fa-heat__explain"><strong>Cómo leer el índice estacional</strong> (última fila): compara cada mes con el mes medio de los años completos. +10 % = un 10 % más de viajes que un mes medio; −10 % = un 10 % menos. Sirve para separar la estacionalidad (agosto siempre baja) de la tendencia (cada año hay más viajes).</p>'+
          (pendingMonths?'<p class="fa-note">Último mes publicado por el INE: <strong>'+esc(month(last.k))+'</strong>. Los meses marcados con «pendiente» aún no se han publicado: el INE da cada mes unas seis semanas después de que termine.</p>':'')+
          '<div class="fa-heat-wrap" tabindex="0" role="region" aria-label="Mapa de calor de viajeros por año y mes"><table class="fa-heat fa-heat--premium"><caption class="fa-sr-only">Viajeros por año y mes, '+esc(name)+'</caption><thead><tr><th scope="col">Año</th>'+MONTHS.map(function(m){return '<th scope="col">'+m+'</th>';}).join('')+'<th scope="col" class="fa-heat__sum">Total</th><th scope="col" class="fa-heat__sum">Var.</th></tr></thead><tbody>'+
          years.map(function(y){var ys=yearSum(y),prevSum=yearSum(String(Number(y)-1)),yv=numeric(ys)&&numeric(prevSum)?(ys/prevSum-1)*100:null;return '<tr><th scope="row">'+y+'</th>'+MONTHS.map(function(_,mi){var k=y+'-'+String(mi+1).padStart(2,'0'),i=byKey.get(k),r=i==null?null:rows[i];if(!r||!numeric(r.v))return k>last.k&&y===last.k.slice(0,4)?'<td class="fa-heat__empty fa-heat__pending">pendiente</td>':'<td class="fa-heat__empty">·</td>';var lvl=max>min?Math.min(4,Math.floor((r.v-min)/(max-min)*5)):2,mark=k===hi[0]?' fa-heat__max':k===lo[0]?' fa-heat__min':'';
            return '<td class="fa-heat__cell fa-heat--'+lvl+mark+'" data-fa-tipcell="'+esc(JSON.stringify({t:month(k),r:[[name,dec2.format(r.v)+' M'],['Mes anterior',numeric(r.pc)?signed.format(r.pc)+' %':'—'],['Interanual',numeric(r.yoy)?signed.format(r.yoy)+' %':'—']].concat(hasIdx?[['Índice estacional del mes',signed.format(seasonal[mi])+' %']]:[])}))+'">'+dec.format(r.v)+'</td>';}).join('')+
            '<td class="fa-heat__sum">'+(numeric(ys)?dec.format(ys):'<span class="fa-secondary">parcial</span>')+'</td><td class="fa-heat__sum'+(numeric(yv)?' '+signCls(yv):'')+'">'+(numeric(yv)?signed.format(yv)+' %':'—')+'</td></tr>';}).join('')+'</tbody>'+
          (hasIdx?'<tfoot><tr><th scope="row">Índice estacional</th>'+seasonal.map(function(s,mi){return '<td class="fa-heat__idx '+signCls(s)+(mi===peak||mi===trough?' is-extreme':'')+'">'+signed.format(s)+' %</td>';}).join('')+'<td class="fa-heat__sum" colspan="2"></td></tr></tfoot>':'')+'</table></div>'+
          '<p class="fa-heat__legend"><span>Menos viajes</span><span class="fa-heat__scale" aria-hidden="true"><i class="fa-heat--0"></i><i class="fa-heat--1"></i><i class="fa-heat--2"></i><i class="fa-heat--3"></i><i class="fa-heat--4"></i></span><span>Más viajes</span><span>· Recuadro: máximo y mínimo del periodo · Índice: diferencia con el mes medio de los años completos (verde, por encima; rojo, por debajo) · Var.: frente al año anterior completo</span></p>';
      } else {
        html+=ibcsPanel(rows,name,grain,slot);
      }
      // Reparto por tipo de servicio en los últimos 12 meses publicados (solo desde 2015: AV y resto de LD se separan entonces).
      var parts=[['av','Alta velocidad'],['rest_ld','Resto de larga distancia'],['md','Media distancia'],['cer','Cercanías (derivada)']].map(function(r){var p=pxPoints(r[0]).filter(function(x){return numeric(x[1]);}).slice(-12);return {name:r[1],key:r[0],v:p.length===12?p.reduce(function(a,x){return a+x[1];},0):null,from:p[0]&&p[0][0],to:p.at(-1)&&p.at(-1)[0]};});
      var total=parts.every(function(p){return numeric(p.v);})?parts.reduce(function(a,p){return a+p.v;},0):null;
      if(numeric(total))html+='<h5>Distribución por tipo de servicio · '+esc(shortPeriod(parts[0].from))+'–'+esc(shortPeriod(parts[0].to))+'</h5><div class="fa-stack" role="img" aria-label="'+esc(parts.map(function(p){return p.name+' '+pct1.format(p.v/total*100)+' %';}).join(', '))+'">'+parts.map(function(p,i){return '<span class="fa-stack__part fa-stack--'+i+'" data-w="'+Math.round(p.v/total*1000)/10+'"></span>';}).join('')+'</div><ul class="fa-stack__legend">'+parts.map(function(p,i){return '<li><i class="fa-stack--'+i+'" aria-hidden="true"></i>'+esc(p.name)+' <strong>'+pct1.format(p.v/total*100)+' %</strong> <span>'+dec.format(p.v)+' M</span></li>';}).join('')+'</ul>';
      html+=access('viajeros',['Periodo','Millones','Anterior','Variación','Var. %','Interanual'],rows.slice().reverse().map(function(r){return '<tr>'+nameCell(periodLabel(r.k))+cell(numeric(r.v)?dec2.format(r.v):'—')+cell(numeric(r.prev)?dec2.format(r.prev):'—')+cell(numeric(r.abs)?signed.format(r.abs):'—','',numeric(r.abs)?signCls(r.abs):'')+cell(numeric(r.pc)?signed.format(r.pc)+' %':'—','',numeric(r.pc)?signCls(r.pc):'')+cell(numeric(r.yoy)?signed.format(r.yoy)+' %':'—','',numeric(r.yoy)?signCls(r.yoy):'')+'</tr>';}),'Viajeros, '+name);
      slot.innerHTML=html;sizeBars(slot);
      exports.viajeros=[['Periodo','Serie','Millones de viajes','Periodo anterior','Variación %','Interanual %']].concat(rows.map(function(r){return [r.k,name,r.v,r.prev,r.pc,r.yoy];}));
    }
    /* Panel IBCS de periodos completos: columnas AC con el PY detrás, diferencia absoluta (ΔPY, a la misma escala que las
       columnas) y relativa (ΔPY %, alfileres), alineadas en el mismo eje de tiempo. Sin ejes ni rejilla: el dato va rotulado. */
    function ibcsPanel(rows, name, grain, slot) {
      var list=rows.filter(function(r){return numeric(r.v);}),n=list.length,width=Math.max(250,Math.round(slot.clientWidth)-PLOT_INSET),narrow=width<520,left=narrow?38:56,cw=(width-left)/n,year=grain==='annual';
      var bw=Math.min(44,cw*.6),off=Math.min(7,cw*.16),cx=function(i){return left+cw*(i+.5);},flat=cw>=34,turned=!flat&&cw>=14;
      list.forEach(function(r){r.d=numeric(r.py)?r.v-r.py:null;});
      var vmax=Math.max.apply(null,list.map(function(r){return Math.max(r.v,r.py||0);}).concat(1)),H=narrow?150:190,k=H/vmax,f1=new Intl.NumberFormat('es-ES',{minimumFractionDigits:vmax<100?1:0,maximumFractionDigits:vmax<100?1:0,useGrouping:'always'}),s1=new Intl.NumberFormat('es-ES',{minimumFractionDigits:vmax<100?1:0,maximumFractionDigits:vmax<100?1:0,signDisplay:'exceptZero'}),sp=new Intl.NumberFormat('es-ES',{maximumFractionDigits:0,signDisplay:'exceptZero'});
      var maxOf=function(key,sign){return Math.max.apply(null,list.map(function(r){return Math.max(0,sign*(r[key]||0));}).concat(0));};
      // Alfileres: escala recortada al 40 %; lo que la supera (2020–2021) lleva punta de flecha y su cifra real.
      var CAP=Math.min(40,Math.max(8,maxOf('yoy',1),maxOf('yoy',-1))),pk=44/CAP,pc=function(v){return Math.max(-CAP,Math.min(CAP,v))*pk;};
      var lab=flat?16:turned?34:16,pUp=Math.min(CAP,maxOf('yoy',1))*pk,pDown=Math.min(CAP,maxOf('yoy',-1))*pk,dUp=maxOf('d',1)*k,dDown=maxOf('d',-1)*k;
      var y1=lab+6+pUp,y2=y1+pDown+lab+14+lab+dUp,y3=y2+dDown+lab+14+lab+H,height=y3+(year?22:36);
      var iMax=list.reduce(function(a,r,i){return r.v>list[a].v?i:a;},0),iMin=list.reduce(function(a,r,i){return r.v<list[a].v?i:a;},0),sparse=function(i,key){if(flat||turned)return true;if(i===n-1)return true;if(key==='v')return i===iMax||i===iMin;return false;};
      if(!flat&&!turned&&n-1-iMax<4)iMax=n-1;if(!flat&&!turned&&n-1-iMin<4)iMin=n-1;
      var label=function(i,y,up,text,cls){var x=cx(i);if(turned)return '<text class="fa-ibcs__val'+(cls||'')+'" transform="translate('+(x+4).toFixed(1)+','+(up?y-4:y+4).toFixed(1)+') rotate(-90)" text-anchor="'+(up?'start':'end')+'">'+esc(text)+'</text>';return '<text class="fa-ibcs__val'+(cls||'')+'" x="'+(!flat&&i===n-1?Math.min(width,x+cw/2):x).toFixed(1)+'" y="'+(up?y-5:y+13).toFixed(1)+'" text-anchor="'+(!flat&&i===n-1?'end':'middle')+'">'+esc(text)+'</text>';};
      var rect=function(x,y,w,h,cls){return '<rect class="'+cls+'" x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+Math.max(.5,h).toFixed(1)+'"></rect>';};
      var base=function(y,t1,t2){return '<line class="fa-ibcs__base" x1="'+left+'" x2="'+width+'" y1="'+y.toFixed(1)+'" y2="'+y.toFixed(1)+'"></line><text class="fa-ibcs__row" x="0" y="'+(y-(t2?9:-4)).toFixed(1)+'">'+t1+'</text>'+(t2?'<text class="fa-ibcs__row fa-ibcs__row--sub" x="0" y="'+(y+4).toFixed(1)+'">'+t2+'</text>':'');};
      var svg='',hits='';
      // Separación de años en trimestres: una línea fina une los cuatro trimestres en los tres niveles.
      if(!year)list.forEach(function(r,i){var first=i===0||list[i-1].k.slice(0,4)!==r.k.slice(0,4);if(!first)return;var end=i;while(end+1<n&&list[end+1].k.slice(0,4)===r.k.slice(0,4))end++;
        if(i)svg+='<line class="fa-ibcs__sep" x1="'+(left+cw*i).toFixed(1)+'" x2="'+(left+cw*i).toFixed(1)+'" y1="0" y2="'+(y3+32).toFixed(1)+'"></line>';
        if((end-i+1)*cw>=30)svg+='<text class="fa-ibcs__lab fa-ibcs__lab--year" x="'+(left+cw*(i+end+1)/2).toFixed(1)+'" y="'+(y3+(cw>=16?31:18)).toFixed(1)+'" text-anchor="middle">'+r.k.slice(0,4)+'</text>';
        else if((end-i+1)*cw>=15)svg+='<text class="fa-ibcs__lab fa-ibcs__lab--year" x="'+(left+cw*(i+end+1)/2).toFixed(1)+'" y="'+(y3+18).toFixed(1)+'" text-anchor="middle">'+"'"+r.k.slice(2,4)+'</text>';});
      list.forEach(function(r,i){var x=cx(i),good=r.yoy>=0;
        if(numeric(r.yoy)){var h=pc(r.yoy),cut=Math.abs(r.yoy)>CAP+.01,tipY=y1-h,cls=good?'is-pos':'is-neg',pw=Math.min(3,Math.max(1.5,cw*.12)),hs=Math.min(7,Math.max(3,cw*.34));
          svg+=rect(x-pw/2,Math.min(y1,tipY),pw,Math.abs(h),'fa-ibcs__pin '+cls)+(cut?'<path class="fa-ibcs__pin '+cls+'" d="M'+(x-hs).toFixed(1)+','+(tipY+(good?hs:-hs)).toFixed(1)+'L'+x.toFixed(1)+','+(tipY-(good?2:-2)).toFixed(1)+'L'+(x+hs).toFixed(1)+','+(tipY+(good?hs:-hs)).toFixed(1)+'Z"></path>':rect(x-hs/2,tipY-hs/2,hs,hs,'fa-ibcs__head'));
          if(sparse(i,'yoy'))svg+=label(i,flat||turned?(good?tipY-hs/2:tipY+hs/2):y1,flat||turned?good:!good,flat?signed.format(r.yoy)+(cw>=46?' %':''):sp.format(r.yoy),good?' is-pos':' is-neg');
          svg+=rect(x-bw/2,good?y2-r.d*k:y2,bw,Math.abs(r.d)*k,'fa-ibcs__delta '+cls);if(sparse(i,'d'))svg+=label(i,flat||turned?y2-r.d*k:y2,flat||turned?good:!good,s1.format(r.d),good?' is-pos':' is-neg');}
        if(numeric(r.py))svg+=rect(x-bw/2-off,y3-r.py*k,bw,r.py*k,'fa-ibcs__py');
        svg+=rect(x-bw/2+(numeric(r.py)?off*.4:0),y3-r.v*k,bw,r.v*k,'fa-ibcs__ac');if(sparse(i,'v'))svg+=label(i,y3-Math.max(r.v,r.py||0)*k,true,f1.format(r.v),' is-main');
        if(year){if(cw>=32||(n-1-i)%Math.ceil(32/cw)===0)svg+='<text class="fa-ibcs__lab" x="'+Math.min(x,width-13).toFixed(1)+'" y="'+(y3+17).toFixed(1)+'" text-anchor="middle">'+esc(r.k)+'</text>';}
        else if(cw>=16)svg+='<text class="fa-ibcs__lab" x="'+x.toFixed(1)+'" y="'+(y3+16).toFixed(1)+'" text-anchor="middle">'+esc(cw>=22?r.k.slice(5):r.k.slice(6))+'</text>';
        hits+='<rect class="fa-ibcs__hit" x="'+(left+cw*i).toFixed(1)+'" y="0" width="'+cw.toFixed(1)+'" height="'+height.toFixed(1)+'" data-fa-tipcell="'+esc(JSON.stringify({t:periodLabel(r.k),r:[['Viajes (AC)',dec2.format(r.v)+' M'],['Un año antes (PY)',numeric(r.py)?dec2.format(r.py)+' M':'—'],['Diferencia (ΔPY)',numeric(r.d)?signed.format(r.d)+' M':'—'],['Crecimiento (ΔPY %)',numeric(r.yoy)?signed.format(r.yoy)+' %':'—']]}))+'"></rect>';});
      svg=base(y1,'ΔPY','%')+base(y2,'ΔPY','mill.')+base(y3,'AC',narrow?'':'mill.')+svg+hits;
      var last=list[n-1],word=year?'año':'trimestre',clipped=list.some(function(r){return numeric(r.yoy)&&Math.abs(r.yoy)>CAP+.01;}),wait=rows.filter(function(r){return !numeric(r.v)&&r.k>last.k;});
      return '<h5>Millones de viajes por '+word+' y crecimiento interanual</h5><div class="fa-plot fa-ibcs"><p class="fa-ibcs__title"><strong>'+esc(name)+' · España</strong><span>Viajes en millones, por '+word+' · '+esc(shortPeriod(list[0].k))+' – '+esc(shortPeriod(last.k))+'</span></p>'+
        '<ul class="fa-ibcs__legend"><li><i class="is-ac" aria-hidden="true"></i>AC · dato real</li><li><i class="is-py" aria-hidden="true"></i>PY · mismo '+(year?'dato del año anterior':'trimestre del año anterior')+'</li><li><i class="is-pos" aria-hidden="true"></i>ΔPY · más que un año antes</li><li><i class="is-neg" aria-hidden="true"></i>ΔPY · menos</li></ul>'+
        '<svg class="fa-ibcs__svg" viewBox="0 0 '+width+' '+height.toFixed(0)+'" role="img" aria-label="'+esc(name+', millones de viajes y variación interanual: '+list.map(function(r){return shortPeriod(r.k)+' '+dec.format(r.v)+' M'+(numeric(r.yoy)?' ('+signed.format(r.yoy)+' %)':'');}).join(', '))+'">'+svg+'</svg>'+
        '<p class="fa-ibcs__note">Las diferencias en millones usan la misma escala que las columnas.'+(clipped?' La flecha indica una variación superior al '+fmt(CAP)+' %: la marca está recortada, la cifra no.':'')+(wait.length?' '+wait.map(function(r){return shortPeriod(r.k);}).join(', ')+' no aparece: aún faltan meses por publicar.':'')+'</p></div>';
    }
    // Anchos por clase (la CSP no permite estilos en línea): data-w en % → variable CSS por CSSOM.
    function sizeBars(scope) { scope.querySelectorAll('[data-w]').forEach(function(el){el.style.setProperty('--w',el.dataset.w+'%');}); scope.querySelectorAll('[data-h]').forEach(function(el){el.style.setProperty('--h',el.dataset.h+'%');}); }

    /* ── Oferta programada: periodo (día, media diaria, semana, mes o año), perfil de lunes a domingo y variaciones ── */
    var HOLIDAYS=['01-01','01-06','05-01','08-15','10-12','11-01','12-06','12-08','12-25'],DOW=['L','M','X','J','V','S','D'];
    var offerDates=data.offer.dates.slice();
    function dowIndex(d) { return (new Date(d+'T12:00:00Z').getUTCDay()+6)%7; }
    var workIdx=offerDates.map(function(d,i){return i;}).filter(function(i){return dowIndex(offerDates[i])<5&&HOLIDAYS.indexOf(offerDates[i].slice(5))<0;});
    var wkndIdx=offerDates.map(function(d,i){return i;}).filter(function(i){return dowIndex(offerDates[i])>=5;});
    var holidayDates=offerDates.filter(function(d){return HOLIDAYS.indexOf(d.slice(5))>=0;});
    var stationProfile=new Map(),linkProfile=new Map(),operatorsOf=new Map();
    offerDates.forEach(function(d,i){var o=data.offer.days[d];if(!o)return;
      o.stations.forEach(function(s){if(!stationProfile.has(s.id))stationProfile.set(s.id,offerDates.map(function(){return 0;}));stationProfile.get(s.id)[i]=s.trains;var ops=operatorsOf.get(s.id)||new Set();s.operators.forEach(function(x){ops.add(x);});operatorsOf.set(s.id,ops);});
      o.connections.forEach(function(c){var k=c.from+'|'+c.to;if(!linkProfile.has(k))linkProfile.set(k,offerDates.map(function(){return 0;}));linkProfile.get(k)[i]=c.trains;});});
    var weeksArchive=(Array.isArray(data.offerWeeks)?data.offerWeeks:[]).slice().sort(function(a,b){return a.week.localeCompare(b.week);});
    function weekFromDays() {
      var st=new Map(),ln=new Map();
      offerDates.forEach(function(d){var o=data.offer.days[d];if(!o)return;o.stations.forEach(function(s){var r=st.get(s.id)||[s.id,s.name,0,0];r[2]+=s.trains;r[3]+=s.av;st.set(s.id,r);});
        o.connections.forEach(function(c){var k=c.from+'|'+c.to,r=ln.get(k)||[c.from,c.to,0,0,0,0];r[2]+=c.trains;r[3]+=c.av;r[4]+=c.forward;r[5]+=c.reverse;ln.set(k,r);});});
      return {week:offerDates[0],days:offerDates.length,stations:Array.from(st.values()),connections:Array.from(ln.values())};
    }
    var weeks=weeksArchive.length?weeksArchive:[weekFromDays()];
    var MONTH_FACTOR=30.4375/7,YEAR_FACTOR=365.25/7;
    function periodOptions() {
      return [['mean','Media diaria de la semana'],['week','Total de la semana'],['month','Media mensual'],['year','Media anual']].concat(data.offer.dates.map(function(d){return [d,'Día · '+day(d)];}));
    }
    function weekRange(w) { var a=new Date(w+'T12:00:00Z'),b=new Date(a.getTime()+6*864e5);return shortDay(a.toISOString().slice(0,10))+' – '+shortDay(b.toISOString().slice(0,10)); }
    // Devuelve estaciones y conexiones del periodo con los mismos campos que un día del horario.
    function offerPeriod() {
      var p=state.offerPeriod,o=data.offer.days[p];
      if(o)return {kind:'day',label:day(p),note:day(p),stations:o.stations,connections:o.connections,weeks:0};
      var n=p==='month'?Math.min(weeks.length,4):p==='year'?Math.min(weeks.length,52):1,use=weeks.slice(-n),f=p==='mean'?1/(use[0].days||7):p==='week'?1:p==='month'?MONTH_FACTOR:YEAR_FACTOR;
      var st=new Map(),ln=new Map();
      use.forEach(function(w){w.stations.forEach(function(s){var r=st.get(s[0])||{id:s[0],name:s[1],trains:0,av:0};r.trains+=s[2]*f/n;r.av+=s[3]*f/n;st.set(s[0],r);});
        w.connections.forEach(function(c){var k=c[0]+'|'+c[1],r=ln.get(k)||{from:c[0],to:c[1],trains:0,av:0,forward:0,reverse:0};r.trains+=c[2]*f/n;r.av+=c[3]*f/n;r.forward+=c[4]*f/n;r.reverse+=c[5]*f/n;ln.set(k,r);});});
      var stations=Array.from(st.values()).map(function(s){s.operators=Array.from(operatorsOf.get(s.id)||[]).sort();return s;}).sort(function(a,b){return b.trains-a.trains||a.name.localeCompare(b.name,'es');});
      var connections=Array.from(ln.values()).sort(function(a,b){return b.trains-a.trains;});
      var span=n===1?'semana del '+weekRange(use[0].week):n+' semanas ('+weekRange(use[0].week).split(' – ')[0]+' – '+weekRange(use.at(-1).week).split(' – ')[1]+')';
      var label=p==='mean'?'Media diaria · '+span:p==='week'?'Total semanal · '+span:p==='month'?'Media mensual · '+span:'Media anual · '+span;
      var note=p==='month'?'Mes = media semanal × 4,35 con las '+n+' últimas semanas archivadas'+(n<4?' (el mes se completa con 4)':''):p==='year'?'Año = media semanal × 52,18 con las '+n+' últimas semanas archivadas'+(n<52?' (el año se completa con 52)':''):label;
      return {kind:p,label:label,note:note,stations:stations,connections:connections,weeks:n};
    }
    function round(v) { return Math.round(v); }
    function spark(values) {
      if(!values)return '<td class="fa-spark-cell">—</td>';
      var max=Math.max.apply(null,values.concat(1));
      return '<td class="fa-spark-cell"><svg class="fa-spark" viewBox="0 0 76 20" role="img" aria-label="'+esc(values.map(function(v,i){return DOW[dowIndex(offerDates[i])]+' '+v;}).join(', '))+'">'+values.map(function(v,i){var h=Math.max(1,Math.round(v/max*18)),cls=holidayDates.indexOf(offerDates[i])>=0?'is-hol':dowIndex(offerDates[i])>=5?'is-wknd':'';return '<rect x="'+(i*11)+'" y="'+(20-h)+'" width="8" height="'+h+'" rx="1.5"'+(cls?' class="'+cls+'"':'')+'></rect>';}).join('')+'</svg></td>';
    }
    function mean(values, idx) { var v=idx.map(function(i){return values[i];});return v.length?v.reduce(function(a,b){return a+b;},0)/v.length:null; }
    function weekendDiff(values) { if(!values)return null;var w=mean(values,workIdx),e=mean(values,wkndIdx);return w?(e/w-1)*100:null; }
    function signedCell(v, unit) { return numeric(v)?'<td class="'+signCls(v)+'">'+signed.format(v)+(unit||' %')+'</td>':'<td>—</td>'; }
    // Variación frente a la semana anterior archivada (solo con dos semanas o más).
    var prevWeek=weeksArchive.length>=2?weeksArchive.at(-2):null,lastWeek=weeksArchive.length?weeksArchive.at(-1):null;
    var prevStation=prevWeek?new Map(prevWeek.stations.map(function(s){return [s[0],s[2]];})):null,lastStation=lastWeek?new Map(lastWeek.stations.map(function(s){return [s[0],s[2]];})):null;
    var prevLink=prevWeek?new Map(prevWeek.connections.map(function(c){return [c[0]+'|'+c[1],c[2]];})):null,lastLink=lastWeek?new Map(lastWeek.connections.map(function(c){return [c[0]+'|'+c[1],c[2]];})):null;
    function weekChange(prev,last,key) { if(!prev)return null;var a=last.get(key),b=prev.get(key);return numeric(a)&&b?(a/b-1)*100:null; }
    function offerFoot(period) { return 'Fin de semana: media de sábado y domingo frente a la media de los laborables'+(holidayDates.length?' (sin el festivo del '+holidayDates.map(shortDay).join(', ')+')':'')+'. Barras: lunes a domingo de la semana del horario'+(holidayDates.length?'; en gris claro, el festivo':'')+'.'+(prevWeek?'':' La variación frente a la semana anterior aparece cuando el archivo tiene dos semanas.'); }
    /* Operadores por estación: presencia en la semana del horario, no reparto de trenes (el agregado no los separa por operador). */
    function operatorStations() {
      var days=offerDates.filter(function(d){return data.offer.days[d];}).length||1,names=new Map(),capOf=new Map();
      offerDates.forEach(function(d){var o=data.offer.days[d];if(o)o.stations.forEach(function(s){names.set(s.id,s.name);if(s.capital)capOf.set(s.id,s.capital);});});
      return Array.from(operatorsOf.entries()).map(function(e){var prof=stationProfile.get(e[0])||[];return {id:e[0],name:names.get(e[0])||e[0],capital:capOf.get(e[0])||null,ops:Array.from(e[1]).sort(function(a,b){return a.localeCompare(b,'es');}),trains:prof.reduce(function(a,b){return a+b;},0)/days};});
    }
    // Capital × operador: en cuántas estaciones de la capital (a 12 km o menos, el criterio del generador) para cada operador esa semana.
    function operatorCapitals(all, every) {
      var capName=new Map();offerDates.forEach(function(d){var o=data.offer.days[d];(o&&o.connections||[]).forEach(function(c){capName.set(c.a,c.from);capName.set(c.b,c.to);});});
      var by=new Map();all.forEach(function(r){if(!r.capital)return;var c=by.get(r.capital)||{id:r.capital,name:capName.get(r.capital)||r.capital,stations:0,per:{},ops:new Set()};c.stations++;r.ops.forEach(function(o){c.per[o]=(c.per[o]||0)+1;c.ops.add(o);});by.set(r.capital,c);});
      return Array.from(by.values()).map(function(c){c.ops=every.filter(function(o){return c.ops.has(o);});return c;}).sort(function(a,b){return b.ops.length-a.ops.length||a.name.localeCompare(b.name,'es');});
    }
    function renderOperators() {
      var slot=container.querySelector('[data-fa-operators]');if(!slot)return;
      var all=operatorStations(),multi=all.filter(function(r){return r.ops.length>1;}).sort(function(a,b){return b.trains-a.trains||a.name.localeCompare(b.name,'es');});
      var every=Array.from(new Set(all.flatMap(function(r){return r.ops;}))).sort(function(a,b){return a.localeCompare(b,'es');}),full=multi.filter(function(r){return r.ops.length===every.length;}).length;
      var single=Array.from(new Set(all.filter(function(r){return r.ops.length===1;}).map(function(r){return r.ops[0];})));
      var week=shortDay(offerDates[0])+' – '+shortDay(offerDates[offerDates.length-1]);
      function list(a){return a.length>1?a.slice(0,-1).join(', ')+' y '+a[a.length-1]:a[0]||'';}
      if(!multi.length){slot.innerHTML='';exports.operadores=null;exports['operadores-estaciones']=null;return;}
      var caps=operatorCapitals(all,every),html='';
      if(caps.length){
        var count=function(n){return caps.filter(function(c){return c.ops.length===n;}).length;},none=numeric(data.offer.capitals)?data.offer.capitals-caps.length:0,only=caps.filter(function(c){return c.ops.length===1;}).map(function(c){return c.ops[0];});
        var onlyOne=Array.from(new Set(only));
        html+='<h5 class="fa-subhead">Operadores por capital · semana del '+esc(week)+'</h5>'+
          '<p class="fa-insight">De las '+fmt(caps.length)+' capitales con alguna estación con tren, <strong>'+fmt(count(every.length))+'</strong> tienen trenes de los '+(every.length===3?'tres':fmt(every.length))+' operadores, '+fmt(caps.length-count(every.length)-count(1))+' de dos y '+fmt(count(1))+(onlyOne.length===1?' solo de '+esc(onlyOne[0]):' de uno solo')+'.'+(none>0?' Otras '+fmt(none)+' no tienen ninguna estación con tren a 12 km o menos.':'')+'</p>'+
          table(['Capital'].concat(every,['Estaciones']),caps.map(function(c){return '<tr>'+nameCell(c.name)+every.map(function(o){return cell(c.per[o]?fmt(c.per[o]):'—');}).join('')+cell(fmt(c.stations))+'</tr>';}),'Estaciones de cada capital donde para cada operador','fa-table--share')+
          source('<em>Cada celda: estaciones de la capital donde para al menos un tren del operador esa semana. Una capital agrupa sus estaciones a 12 km o menos del centro (las de Cercanías incluidas), con el mismo criterio que la matriz origen–destino. No dice cuántos trenes son de cada operador.</em>')+exportButton('operadores');
        exports.operadores=[['Capital'].concat(every.map(function(o){return 'Estaciones con '+o;}),['Estaciones con tren'])].concat(caps.map(function(c){return [c.name].concat(every.map(function(o){return c.per[o]||0;}),[c.stations]);}));
      } else exports.operadores=null;
      html+='<details class="fa-data"'+(caps.length?'':' open')+'><summary>Estaciones con más de un operador ('+fmt(multi.length)+')</summary>'+
        '<p class="fa-insight">Paran trenes de más de un operador en <strong>'+fmt(multi.length)+'</strong> de '+fmt(all.length)+' estaciones'+(every.length>2?': '+fmt(full)+' con los '+(every.length===3?'tres':fmt(every.length))+' ('+esc(list(every))+') y '+fmt(multi.length-full)+' con dos':'')+'. '+
        (single.length===1?'En el resto solo paran trenes de '+esc(single[0])+'.':'El resto tiene un solo operador.')+'</p>'+
        table(['Estación','Operadores','Trenes / día'],multi.map(function(r){return '<tr>'+nameCell(r.name)+cell(esc(r.ops.join(' · ')))+cell(fmt(round(r.trains)))+'</tr>';}),'Estaciones con trenes de más de un operador','fa-table--offer')+'</details>'+
        source('<em>Horarios GTFS de Renfe, OUIGO e iryo · semana del '+esc(week)+'. Un operador está presente si al menos uno de sus trenes para en la estación esa semana. No dice cuántos trenes son de cada uno: el horario agregado por estación no los separa. Trenes / día: media de la semana, todos los operadores juntos.</em>')+exportButton('operadores-estaciones');
      slot.innerHTML=html;
      exports['operadores-estaciones']=[['Estación','Capital','Operadores','Trenes / día (media de la semana)']].concat(multi.map(function(r){var c=caps.find(function(x){return x.id===r.capital;});return [r.name,c?c.name:'',r.ops.join(' · '),Math.round(r.trains*10)/10];}));
    }
    function setOrigin(name) { if(name===state.origin)return;state.origin=name;hideTip();updateOffer(); }
    // Al cambiar un filtro desde abajo cambia la altura de las tablas de arriba: la tarjeta que se está leyendo no se mueve.
    function updateOffer() {
      var line=filterbar.getBoundingClientRect().bottom,card=Array.from(zone2.querySelectorAll('.fa-card')).find(function(c){var b=c.getBoundingClientRect();return b.height&&b.bottom>line+60;}),before=card&&card.getBoundingClientRect().top;
      renderOffer();
      if(card&&before<line+60){var move=card.getBoundingClientRect().top-before;if(Math.abs(move)>1)global.scrollBy({top:move,behavior:'instant'});}
    }
    function syncFilter() {
      var sel=container.querySelector('[data-fa-control="origin"]'),query=container.querySelector('[data-fa-control="offerQuery"]'),on=state.origin||state.offerQuery;if(sel.value!==state.origin)sel.value=state.origin;if(query.value!==state.offerQuery)query.value=state.offerQuery;
      container.querySelector('[data-fa-clear]').hidden=!on;
      filterbar.classList.toggle('is-filtered',!!on);
    }
    function renderOffer() {
      var period=offerPeriod(),q=norm(state.offerQuery),limit=state.offerAll?Infinity:10,origin=state.origin,isDay=period.kind==='day';
      var unit=isDay?'Trenes':period.kind==='mean'?'Trenes / día':period.kind==='week'?'Trenes / semana':period.kind==='month'?'Trenes / mes':'Trenes / año';
      var stations=period.stations.filter(function(r){return !q||norm(r.name).includes(q);});
      var links=period.connections.filter(function(r){return (!origin||r.from===origin||r.to===origin)&&(!q||norm(r.from+' '+r.to).includes(q));});
      var weekCol=!!prevWeek;
      container.querySelector('[data-fa-offer="stations"]').innerHTML=table(['Estación',unit,'% AV + Avant','L – D','Fin de semana'].concat(weekCol?['vs semana anterior']:[]),stations.slice(0,limit).map(function(r){var prof=stationProfile.get(r.id);return '<tr>'+nameCell(r.name,(r.operators||[]).join(' · '))+cell(fmt(round(r.trains)))+cell(pct(r.trains?r.av*100/r.trains:null))+spark(prof)+signedCell(weekendDiff(prof))+(weekCol?signedCell(weekChange(prevStation,lastStation,r.id)):'')+'</tr>';}),'Trenes que paran por estación','fa-table--offer')+
        source('<em>'+esc(period.note)+' · '+Math.min(stations.length,limit)+' de '+stations.length+' estaciones. '+esc(offerFoot(period))+'</em>')+exportButton('estaciones');
      container.querySelector('[data-fa-offer="connections"]').innerHTML=table(['Conexión directa',unit,'% AV + Avant','L – D','Fin de semana'].concat(weekCol?['vs semana anterior']:[]),links.slice(0,limit).map(function(r){var k=r.from+'|'+r.to,prof=linkProfile.get(k);return '<tr>'+nameCell(r.from+' ↔ '+r.to)+cell(fmt(round(r.trains)),fmt(round(r.forward))+' + '+fmt(round(r.reverse))+' por sentido')+cell(pct(r.trains?r.av*100/r.trains:null))+spark(prof)+signedCell(weekendDiff(prof))+(weekCol?signedCell(weekChange(prevLink,lastLink,k)):'')+'</tr>';}),'Conexiones entre capitales en los dos sentidos','fa-table--offer')+
        source('<em>'+esc(period.note)+' · '+Math.min(links.length,limit)+' de '+links.length+' conexiones'+(origin?' desde '+esc(origin):'')+'. '+esc(offerFoot(period))+'</em>')+exportButton('conexiones');
      var slot=container.querySelector('[data-fa-offer="madrid"]');
      if(!origin){slot.innerHTML='<p class="fa-note">Elige un origen para ver su oferta directa hacia cada capital.</p>';exports.madrid=null;}
      else {
        var fastest=new Map();if(origin==='Madrid')offerDates.forEach(function(d){var o=data.offer.days[d];(o&&o.madrid||[]).forEach(function(m){if(m.fastest&&(!fastest.has(m.name)||m.fastest.minutes<fastest.get(m.name).minutes))fastest.set(m.name,m.fastest);});});
        var dest=period.connections.filter(function(c){return c.from===origin||c.to===origin;}).map(function(c){var out=c.from===origin;return {name:out?c.to:c.from,trains:c.trains,av:c.av,outbound:out?c.forward:c.reverse,inbound:out?c.reverse:c.forward,key:c.from+'|'+c.to};}).filter(function(r){return !q||norm(r.name).includes(q);});
        var reach=dest.length,all=capitals.length-1,top=dest[0];
        slot.innerHTML='<dl class="fa-stats fa-stats--4 fa-stats--plain">'+stat(fmt(reach)+' de '+fmt(all),'capitales con tren directo')+stat(top?top.name:'—','destino con más trenes'+(top?' · '+fmt(round(top.trains)):''))+stat(fmt(round(dest.reduce(function(a,r){return a+r.trains;},0))),unit.toLowerCase()+' a todas, ida y vuelta')+stat(pct(dest.reduce(function(a,r){return a+r.trains;},0)?dest.reduce(function(a,r){return a+r.av;},0)*100/dest.reduce(function(a,r){return a+r.trains;},0):null),'en alta velocidad o Avant')+'</dl>'+
          table(['Capital de destino',unit,'% AV + Avant','L – D'].concat(origin==='Madrid'?['Viaje más rápido']:[]),dest.map(function(r){var f=fastest.get(r.name);return '<tr>'+nameCell(r.name)+cell(fmt(round(r.trains)),fmt(round(r.outbound))+' ida · '+fmt(round(r.inbound))+' vuelta')+cell(pct(r.trains?r.av*100/r.trains:null))+spark(linkProfile.get(r.key))+(origin==='Madrid'?cell(f?esc(duration(f.minutes)):'—',f?esc(f.product===f.operator?f.product:f.product+' · '+f.operator):''):'')+'</tr>';}),'Oferta directa desde '+origin,'fa-table--offer')+
          source('<em>'+esc(period.note)+'. Trenes directos en los dos sentidos.'+(origin==='Madrid'?' Viaje más rápido: el mejor tiempo Madrid → destino en cualquier día de la semana del horario.':' El viaje más rápido solo se calcula desde Madrid.')+'</em>')+exportButton('madrid');
        exports.madrid=[['Periodo','Origen','Destino','Trenes (ambos sentidos)','Ida','Vuelta','Alta velocidad y Avant','Minutos del viaje más rápido']].concat(dest.map(function(r){var f=fastest.get(r.name);return [period.label,origin,r.name,round(r.trains),round(r.outbound),round(r.inbound),round(r.av),f?f.minutes:''];}));
      }
      renderMatrix(period);renderConnMap(period);syncFilter();
      exports.estaciones=[['Periodo','Estación','Trenes sin Cercanías','Alta velocidad y Avant','Fin de semana frente a laborables (%)']].concat(stations.map(function(r){var w=weekendDiff(stationProfile.get(r.id));return [period.label,r.name,round(r.trains),round(r.av),numeric(w)?Math.round(w*10)/10:''];}));
      exports.conexiones=[['Periodo','Capital A','Capital B','Trenes ambos sentidos','Alta velocidad y Avant','A a B','B a A']].concat(links.map(function(r){return [period.label,r.from,r.to,round(r.trains),round(r.av),round(r.forward),round(r.reverse)];}));
    }
    /* ── Matriz origen–destino ── */
    function trainsText(v, period) { return period.kind==='mean'&&v<10?dec.format(v):fmt(round(v)); }
    function periodWords(period) { return period.kind==='day'?'trenes ese día':period.kind==='mean'?'trenes al día':period.kind==='week'?'trenes a la semana':period.kind==='month'?'trenes al mes':'trenes al año'; }
    function buildMatrix(period) {
      var flows=new Map(),pairs=new Map(),info=new Map(),get=function(n){var g=info.get(n);if(!g){g={name:n,out:0,trains:0,dest:0,code:String(capitalCode.get(n)||'').slice(0,2)};info.set(n,g);}return g;};
      period.connections.forEach(function(c){var a=get(c.from),b=get(c.to);a.trains+=c.trains;b.trains+=c.trains;a.out+=c.forward;b.out+=c.reverse;if(c.forward>0)a.dest++;if(c.reverse>0)b.dest++;flows.set(c.from+'→'+c.to,c.forward);flows.set(c.to+'→'+c.from,c.reverse);pairs.set(c.from+'→'+c.to,c);pairs.set(c.to+'→'+c.from,c);});
      var nodes=Array.from(info.values()),mode=state.matrixSort,groups=[],byName=function(a,b){return shortName(a.name).localeCompare(shortName(b.name),'es');};
      if(mode==='zone'){var sorted=[];
        ZONES.forEach(function(z){var list=nodes.filter(function(n){return z[1].indexOf(n.code)>=0;}).sort(function(a,b){return z[1].indexOf(a.code)-z[1].indexOf(b.code);});if(list.length){groups.push({name:z[0],from:sorted.length,n:list.length});sorted=sorted.concat(list);}});
        var rest=nodes.filter(function(n){return sorted.indexOf(n)<0;}).sort(byName);if(rest.length){groups.push({name:'Otras',from:sorted.length,n:rest.length});sorted=sorted.concat(rest);}nodes=sorted;}
      else nodes.sort(mode==='name'?byName:function(a,b){return b.trains-a.trains||byName(a,b);});
      // Cortes fijos y legibles, en trenes por sentido; en semana, mes y año se multiplican por sus días.
      var f=period.kind==='week'?7:period.kind==='month'?30:period.kind==='year'?365:1,cuts=[1,3,6,11,21].map(function(v){return v*f;});
      var names=f===1?['Menos de 1','1–2','3–5','6–10','11–20','21 o más']:cuts.map(function(v,i){return i?fmt(cuts[i-1])+'–'+fmt(v-1):'Menos de '+fmt(v);}).concat([fmt(cuts[4])+' o más']);
      return {period:period,nodes:nodes,groups:groups,flows:flows,pairs:pairs,cuts:cuts,names:names,unit:periodWords(period)};
    }
    function matrixClass(m, v) { if(!(v>0))return -1;if(v<m.cuts[0])return 0;var n=Math.round(v),k=1;while(k<5&&n>=m.cuts[k])k++;return k; }
    function matrixLegend(m) {
      if(state.matrixMode==='link')return '<ul class="fa-mx__legend"><li><i class="fa-mx__none" aria-hidden="true"></i>Sin tren directo</li><li><i class="fa-mx__on" aria-hidden="true"></i>Con algún tren directo</li></ul>';
      return '<ul class="fa-mx__legend"><li class="fa-mx__legend-title">'+esc(cap1(m.unit))+', por sentido</li><li><i class="fa-mx__none" aria-hidden="true"></i>Sin tren directo</li>'+m.names.map(function(t,i){return '<li><i class="fa-mx__c'+i+'" aria-hidden="true"></i>'+esc(t)+'</li>';}).join('')+'</ul>';
    }
    // Dos SVG: los nombres de fila quedan quietos y el cuerpo se desplaza en horizontal cuando no cabe (móvil).
    // Las celdas van agrupadas en un trazado por color (2.209 celdas, una docena de elementos).
    function matrixSVG(m, width, fit) {
      var n=m.nodes.length,origin=m.nodes.findIndex(function(x){return x.name===state.origin;}),gap=m.groups.length?7:0,gaps=gap*Math.max(0,m.groups.length-1),L=(m.groups.length?20:0)+(width<640?82:96),R=width<640?54:78,T=86;
      var cw=Math.max(fit?9:15,(width-L-R-gaps-2)/n),ch=fit?Math.max(9,Math.min(cw,(fit-T*2-gaps-6)/n)):Math.max(15,Math.min(20,cw*.82)),fs=Math.min(11,Math.max(8.5,ch*.72)),fx=Math.min(11,Math.max(8.5,cw*.72));
      var shift=m.nodes.map(function(_,i){var k=0;m.groups.forEach(function(g,j){if(g.from<=i)k=j;});return k*gap;}),X=function(j){return 1+j*cw+shift[j];},Y=function(i){return T+i*ch+shift[i];},W=X(n-1)+cw,H=Y(n-1)+ch,bw=R-30,maxDest=Math.max.apply(null,m.nodes.map(function(x){return x.dest;}).concat(1));
      var box=function(i,j){return 'M'+(X(j)+.5).toFixed(1)+' '+(Y(i)+.5).toFixed(1)+'h'+(cw-1).toFixed(1)+'v'+(ch-1).toFixed(1)+'h-'+(cw-1).toFixed(1)+'z';};
      var layer={rest:{},sel:{}},nums='';
      for(var i=0;i<n;i++)for(var j=0;j<n;j++){
        var v=m.flows.get(m.nodes[i].name+'→'+m.nodes[j].name)||0,k=i===j?'self':v>0?(state.matrixMode==='link'?'on':'c'+matrixClass(m,v)):'none',where=origin>=0&&(i===origin||j===origin)?'sel':'rest';layer[where][k]=(layer[where][k]||'')+box(i,j);
        if(where==='sel'&&v>0&&cw>=16&&ch>=11){var t=v<.5?'<1':fmt(round(v));if(t.length<=3)nums+='<text class="fa-mx__num'+(state.matrixMode==='link'||matrixClass(m,v)>2?' is-inv':'')+'" x="'+(X(j)+cw/2).toFixed(1)+'" y="'+(Y(i)+ch/2+3.2).toFixed(1)+'">'+esc(t)+'</text>';}}
      var paths=function(o){return Object.keys(o).map(function(k){return '<path class="fa-mx__'+k+'" d="'+o[k]+'"></path>';}).join('');};
      var linked=function(x){return origin>=0&&((m.flows.get(state.origin+'→'+x.name)||0)>0||(m.flows.get(x.name+'→'+state.origin)||0)>0);},cls=function(x,i){return 'fa-mx__lab'+(i===origin?' is-origin':linked(x)?' is-linked':origin>=0?' is-off':'');};
      var left=m.groups.map(function(g){var a=Y(g.from),b=Y(g.from+g.n-1)+ch;return '<line class="fa-mx__zone-rule" x1="15" x2="15" y1="'+(a+1).toFixed(1)+'" y2="'+(b-1).toFixed(1)+'"></line>'+((b-a)>=g.name.length*5.2?'<text class="fa-mx__zone" transform="translate(10,'+((a+b)/2).toFixed(1)+') rotate(-90)" text-anchor="middle">'+esc(g.name)+'</text>':'');}).join('')+
        m.nodes.map(function(x,i){return '<text class="'+cls(x,i)+'" data-r="'+i+'" data-fa-origin="'+esc(x.name)+'" font-size="'+fs.toFixed(1)+'" x="'+(L-6)+'" y="'+(Y(i)+ch/2+fs*.35).toFixed(1)+'" text-anchor="end">'+esc(shortName(x.name))+'</text>';}).join('')+'<text class="fa-mx__axis" x="'+(L-6)+'" y="'+(T-24)+'" text-anchor="end">Llegada →</text><text class="fa-mx__axis" x="'+(L-6)+'" y="'+(T-9)+'" text-anchor="end">Salida ↓</text>';
      var cols=function(y,up){return m.nodes.map(function(x,j){return '<text class="'+cls(x,j)+'" data-c="'+j+'" data-fa-origin="'+esc(x.name)+'" font-size="'+fx.toFixed(1)+'" transform="translate('+(X(j)+cw/2+fx*.35).toFixed(1)+','+y.toFixed(1)+') rotate(-90)" text-anchor="'+(up?'start':'end')+'">'+esc(shortName(x.name))+'</text>';}).join('');};
      var margin='<text class="fa-mx__axis" x="'+(W+8).toFixed(1)+'" y="'+(T-21)+'">Destinos</text><text class="fa-mx__axis" x="'+(W+8).toFixed(1)+'" y="'+(T-9)+'">directos</text>'+m.nodes.map(function(x,i){var w=x.dest/maxDest*bw;return '<rect class="fa-mx__bar'+(i===origin?' is-origin':'')+'" x="'+(W+8).toFixed(1)+'" y="'+(Y(i)+ch*.22).toFixed(1)+'" width="'+w.toFixed(1)+'" height="'+(ch*.56).toFixed(1)+'"></rect><text class="fa-mx__count" font-size="'+Math.min(10.5,fs).toFixed(1)+'" x="'+(W+12+w).toFixed(1)+'" y="'+(Y(i)+ch/2+fs*.35).toFixed(1)+'">'+x.dest+'</text>';}).join('');
      var band=origin<0?'':'<rect class="fa-mx__band" x="1" y="'+Y(origin).toFixed(1)+'" width="'+(W-1).toFixed(1)+'" height="'+ch.toFixed(1)+'"></rect><rect class="fa-mx__band" x="'+X(origin).toFixed(1)+'" y="'+T+'" width="'+cw.toFixed(1)+'" height="'+(H-T).toFixed(1)+'"></rect>';
      var hl='<rect class="fa-mx__hl" data-hl="r" x="1" width="'+(W-1).toFixed(1)+'" height="'+ch.toFixed(1)+'" visibility="hidden"></rect><rect class="fa-mx__hl" data-hl="c" y="'+T+'" width="'+cw.toFixed(1)+'" height="'+(H-T).toFixed(1)+'" visibility="hidden"></rect>';
      var full=Math.ceil(H+T),total=Math.ceil(W+R),name='Matriz de '+n+' capitales por '+n+', '+m.unit+' por sentido'+(origin>=0?'. Destacada: '+state.origin+', con '+m.nodes[origin].dest+' destinos directos':'')+'. La tabla de datos de debajo resume cada capital.';
      return {html:'<div class="fa-mx" data-fa-mx tabindex="0" role="group" aria-label="Matriz origen–destino. Usa las flechas para recorrer las celdas e Intro para fijar la fila como origen."><svg class="fa-mx__left" width="'+L+'" height="'+full+'" viewBox="0 0 '+L+' '+full+'" aria-hidden="true">'+left+'</svg><div class="fa-mx__scroll"><svg class="fa-mx__body" width="'+total+'" height="'+full+'" viewBox="0 0 '+total+' '+full+'" role="img" aria-label="'+esc(name)+'">'+
          '<g'+(origin>=0?' class="fa-mx__rest"':'')+'>'+paths(layer.rest)+'</g>'+paths(layer.sel)+nums+band+hl+cols(T-7,true)+cols(H+7,false)+margin+'</svg></div><p class="fa-sr-only" role="status" aria-live="polite" data-fa-mx-read></p></div>',
        geo:{n:n,X:X,Y:Y,cw:cw,ch:ch,m:m}};
    }
    function renderMatrix(period) {
      var m=matrixModel=buildMatrix(period),slot=container.querySelector('[data-fa-offer="matrix"]'),linked=period.connections.length,n=m.nodes.length,possible=n*(n-1)/2,origin=m.nodes.find(function(x){return x.name===state.origin;}),text;
      if(!n){slot.innerHTML='<p class="fa-note">Sin conexiones en este periodo.</p>';return;}
      if(origin){
        var to=m.nodes.map(function(x){return {name:x.name,v:m.flows.get(origin.name+'→'+x.name)||0};}).filter(function(x){return x.v>0;}).sort(function(a,b){return b.v-a.v;}),miss=m.nodes.filter(function(x){return x!==origin&&!(m.flows.get(origin.name+'→'+x.name)>0);}).map(function(x){return shortName(x.name);});
        text='Desde <strong>'+esc(shortName(origin.name))+'</strong> salen trenes directos a <strong>'+fmt(origin.dest)+'</strong> de las otras '+fmt(n-1)+' capitales. Con más trenes: '+to.slice(0,3).map(function(x){return esc(shortName(x.name))+' ('+trainsText(x.v,period)+')';}).join(', ')+'.'+(miss.length&&miss.length<=6?' Sin tren directo: '+esc(miss.join(', '))+'.':'');}
      else {var rank=m.nodes.slice().sort(function(a,b){return b.dest-a.dest||b.trains-a.trains;});text='<strong>'+fmt(linked)+'</strong> de '+fmt(possible)+' pares posibles ('+pct(possible?linked*100/possible:null)+') tienen algún tren directo. Más destinos: '+rank.slice(0,3).map(function(x){return esc(shortName(x.name))+' ('+x.dest+')';}).join(', ')+'.';}
      var old=slot.querySelector('[data-fa-mx]'),focused=old&&old.getRootNode().activeElement===old,side=old?old.querySelector('.fa-mx__scroll').scrollLeft:0,drawn=matrixSVG(m,Math.max(280,slot.clientWidth-PLOT_INSET));
      slot.innerHTML='<p class="fa-insight">'+text+'</p>'+matrixLegend(m)+'<div class="fa-plot fa-mx-wrap">'+drawn.html+'</div>'+
        source('<em>'+esc(period.note)+' · Conexión directa = un mismo tren permite subir en una capital y bajar en la otra. Una capital agrupa sus estaciones hasta 12 km del centro. Sin Cercanías.</em>')+
        access('matriz',['Capital','Destinos directos','Salidas hacia otras capitales','Destino con más trenes'],m.nodes.slice().sort(function(a,b){return b.dest-a.dest||b.out-a.out;}).map(function(x){var best=m.nodes.reduce(function(a,y){var v=m.flows.get(x.name+'→'+y.name)||0;return v>a.v?{name:y.name,v:v}:a;},{name:'',v:0});return '<tr'+(x===origin?' class="fa-row-highlight"':'')+'>'+nameCell(x.name)+cell(fmt(x.dest))+cell(trainsText(x.out,period))+cell(best.v?esc(shortName(best.name)):'—',best.v?trainsText(best.v,period):'')+'</tr>';}),'Resumen de la matriz por capital');
      var el=slot.querySelector('[data-fa-mx]');el.__geo=drawn.geo;var view=el.querySelector('.fa-mx__scroll'),at=m.nodes.indexOf(origin);
      // Si la matriz no cabe, al elegir otro origen su columna queda a la vista.
      view.scrollLeft=origin&&matrixOrigin!==state.origin?drawn.geo.X(at)-view.clientWidth/2:side;matrixOrigin=state.origin;if(focused)el.focus({preventScroll:true});
      exports.matriz=[['Periodo','Origen','Destino','Trenes directos']].concat(m.nodes.flatMap(function(a){return m.nodes.filter(function(b){return a!==b;}).map(function(b){var v=m.flows.get(a.name+'→'+b.name)||0;return [period.label,a.name,b.name,period.kind==='mean'?Math.round(v*10)/10:round(v)];});}));
      drawDialogMatrix();
    }
    function drawDialogMatrix() {
      var dlg=container.querySelector('.fa-od-dialog');if(!dlg||!dlg.open||!matrixModel)return;
      dlg.querySelector('[data-fa-dialog-legend]').innerHTML=matrixLegend(matrixModel);
      var body=dlg.querySelector('[data-fa-dialog-matrix]'),drawn=matrixSVG(matrixModel,body.clientWidth-34,body.clientWidth<640?0:body.clientHeight-26);body.innerHTML=drawn.html;body.querySelector('[data-fa-mx]').__geo=drawn.geo;
    }
    // Celda activa (ratón o teclado): cruceta, nombres de fila y columna, y cifra en los dos sentidos.
    function matrixCell(el, i, j, x, y) {
      var g=el.__geo;if(!g)return;var show=i>=0&&j>=0&&i<g.n&&j<g.n,r=el.querySelector('[data-hl="r"]'),c=el.querySelector('[data-hl="c"]');
      el.querySelectorAll('.is-hot').forEach(function(t){t.classList.remove('is-hot');});r.setAttribute('visibility',show?'visible':'hidden');c.setAttribute('visibility',show?'visible':'hidden');
      if(!show){el.__at=null;hideTip();return;}
      r.setAttribute('y',g.Y(i).toFixed(1));c.setAttribute('x',g.X(j).toFixed(1));el.querySelectorAll('[data-r="'+i+'"],[data-c="'+j+'"]').forEach(function(t){t.classList.add('is-hot');});
      var a=g.m.nodes[i].name,b=g.m.nodes[j].name,v=g.m.flows.get(a+'→'+b)||0,back=g.m.flows.get(b+'→'+a)||0,pair=g.m.pairs.get(a+'→'+b),val=function(n){return n>0?trainsText(n,g.m.period):'Ninguno';};el.__at={i:i,j:j,name:a};
      var rows=i===j?[tipRow('','Destinos directos',fmt(g.m.nodes[i].dest))]:[tipRow('',shortName(a)+' → '+shortName(b),val(v)),tipRow('',shortName(b)+' → '+shortName(a),val(back))].concat(pair&&pair.trains?[tipRow('','En alta velocidad o Avant',pct(pair.av*100/pair.trains))]:[]);
      showTip(tipHTML(i===j?shortName(a):cap1(g.m.unit),rows,a===state.origin?'':'Pulsa para fijar '+shortName(a)+' como origen'),x,y,el);
      el.querySelector('[data-fa-mx-read]').textContent=i===j?shortName(a):shortName(a)+' a '+shortName(b)+': '+val(v)+(v>0?' '+g.m.unit:'')+'. Sentido contrario: '+val(back)+'.';
    }
    function matrixAt(el, ev) {
      var g=el.__geo;if(!g)return null;var b=el.querySelector('.fa-mx__body').getBoundingClientRect(),s=el.querySelector('.fa-mx__scroll').getBoundingClientRect(),x=ev.clientX-b.left,y=ev.clientY-b.top,i=-1,j=-1;
      if(ev.clientX>=s.left)for(var k=0;k<g.n;k++){if(x>=g.X(k)&&x<g.X(k)+g.cw)j=k;if(y>=g.Y(k)&&y<g.Y(k)+g.ch)i=k;}
      return {i:i,j:j};
    }
    function loadRoutes() {
      if(routesState!=='idle')return;routesState='loading';
      var get=opts.routesData?opts.routesData():opts.routesUrl?fetch(opts.routesUrl,{credentials:'same-origin'}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}):Promise.reject(new Error('Sin tabla de rutas'));
      get.then(function(value){if(!alive)return;routesData=value;routesState='ok';renderHours();loadHistory();}).catch(function(){if(!alive)return;routesState='error';container.querySelector('[data-fa-hours]').innerHTML='<p class="fa-note">No se ha podido cargar la tabla de rutas.</p>';loadHistory();});
    }
    function renderHours() {
      var slot=container.querySelector('[data-fa-hours]');if(!routesData){return;}
      var fam=state.hourFamily,routes=routesData.rutas.filter(function(r){return !fam||r.fam===fam;}),ref=routesData.referencia || {};
      // Trenes por día de la semana (lunes a domingo) de la tabla de rutas, con Cercanías.
      var perDay=[0,0,0,0,0,0,0];routes.forEach(function(r){(r.dias||[]).forEach(function(v,i){if(i<7)perDay[i]+=v||0;});});
      var weekStart=ref.semana||offerDates[0],dates=perDay.map(function(_,i){return new Date(new Date(weekStart+'T12:00:00Z').getTime()+i*864e5).toISOString().slice(0,10);});
      var work=dates.map(function(d,i){return i;}).filter(function(i){return i<5&&HOLIDAYS.indexOf(dates[i].slice(5))<0;}),workMean=work.length?work.reduce(function(a,i){return a+perDay[i];},0)/work.length:0;
      // Salidas por hora y día: del horario de la semana (sin Cercanías) si la edición lo trae; si no, solo el laborable de la tabla de rutas.
      var byDay=offerDates.every(function(d){return data.offer.days[d]&&data.offer.days[d].hours;})&&fam!=='Cercanías'?offerDates.map(function(d){var h=data.offer.days[d].hours,out=new Array(24).fill(0);Object.keys(h).forEach(function(f){if(!fam||f===fam)h[f].forEach(function(v,i){out[i]+=v;});});return out;}):null;
      var lab=new Array(24).fill(0);routes.forEach(function(r){(r.sal||[]).forEach(function(s){lab[Math.floor(s[0]/60)%24]++;});});
      var profile=byDay?work.map(function(i){return byDay[i];}).reduce(function(a,h){return a.map(function(v,j){return v+h[j]/work.length;});},new Array(24).fill(0)):lab;
      var active=profile.map(function(v,h){return [h,v];}).filter(function(r){return r[1]>0;}),peak=active.reduce(function(a,b){return b[1]>a[1]?b:a;},[0,0]),valley=active.filter(function(r){return r[0]>=7&&r[0]<=21;}).reduce(function(a,b){return b[1]<a[1]?b:a;},[0,Infinity]);
      if(!fam&&peak[1]&&workMean)setMessage('hours','En un laborable, la hora con más salidas es la de las '+String(peak[0]).padStart(2,'0')+':00, con '+fmt(Math.round(peak[1]))+(byDay?', sin contar Cercanías; contándolas, el domingo salen un ':' salidas; el domingo salen un ')+pct1.format(Math.abs(change(perDay[6],workMean)))+' % '+(perDay[6]>=workMean?'más':'menos')+' trenes que en un laborable medio.');
      var sunday=perDay[6],html='<dl class="fa-stats fa-stats--4">'+stat(fmt(Math.round(perDay.reduce(function(a,b){return a+b;},0))),'trenes en la semana'+(fam?'':', con Cercanías'))+stat(String(peak[0]).padStart(2,'0')+':00','hora punta laborable · '+fmt(Math.round(peak[1]))+' salidas'+(byDay&&!fam?', sin Cercanías':''))+stat(isFinite(valley[1])?String(valley[0]).padStart(2,'0')+':00':'—','hora valle entre 7 y 21 h')+stat(workMean?signed.format(change(sunday,workMean))+' %':'—','domingo frente a la media laborable'+(fam?'':', con Cercanías'),workMean?signClass(signed.format(change(sunday,workMean))):'')+'</dl>';
      if(byDay){
        // Rejilla a todo el ancho: una columna por hora con servicio, el perfil del laborable medio arriba y el total del día a la derecha.
        var max=Math.max.apply(null,byDay.flat().concat(1)),used=byDay[0].map(function(_,h){return byDay.some(function(d){return d[h]>0;});}),h0=Math.max(0,used.indexOf(true)),h1=used.lastIndexOf(true),hoursList=[];for(var hh=h0;hh<=h1;hh++)hoursList.push(hh);
        var two=function(h){return String(h).padStart(2,'0');},span=function(h){return two(h)+':00–'+two(h)+':59';},pmax=Math.max.apply(null,profile.concat(1)),tots=byDay.map(function(d){return d.reduce(function(a,b){return a+b;},0);}),tmax=Math.max.apply(null,tots.concat(1));
        html+='<h5>Salidas por hora y día · '+esc(weekRange(offerDates[0]))+(fam?' · '+esc(fam):' · sin Cercanías')+'</h5><div class="fa-heat-wrap fa-hd-wrap" tabindex="0" role="region" aria-label="Salidas por hora y día"><table class="fa-heat fa-hd"><caption class="fa-sr-only">Salidas programadas por hora y día de la semana</caption><thead><tr class="fa-hd__profile"><th scope="row">Laborable medio</th>'+
          hoursList.map(function(h){return '<td data-fa-tipcell="'+esc(JSON.stringify({t:'Laborable medio · '+span(h),r:[['Salidas',dec.format(profile[h])]]}))+'"><i'+(h===peak[0]?' class="is-peak"':'')+' data-h="'+(profile[h]/pmax*100).toFixed(1)+'"></i><span class="fa-sr-only">'+fmt(Math.round(profile[h]))+'</span></td>';}).join('')+'<td></td></tr><tr><th scope="col">Día</th>'+
          hoursList.map(function(h){return '<th scope="col"'+(h===peak[0]?' class="is-peak"':'')+'>'+two(h)+'<span class="fa-sr-only"> h</span></th>';}).join('')+'<th scope="col" class="fa-hd__total">Total del día</th></tr></thead><tbody>'+
          byDay.map(function(hs,i){var tot=tots[i],hol=holidayDates.indexOf(offerDates[i])>=0,best=Math.max.apply(null,hs);
            return (i&&dowIndex(offerDates[i])===5?'</tbody><tbody>':'')+'<tr><th scope="row">'+esc(cap1(shortDay(offerDates[i])))+(hol?'<small>festivo</small>':'')+'</th>'+
              hoursList.map(function(h){var v=hs[h],lvl=v?Math.min(4,Math.floor(v/max*5)):-1;return '<td class="fa-heat__cell '+(lvl<0?'fa-heat__empty':'fa-heat--'+lvl)+(v&&v===best?' is-best':'')+'" data-fa-tipcell="'+esc(JSON.stringify({t:day(offerDates[i])+' · '+span(h),r:[['Salidas',fmt(v)],['Del día',pct(tot?v*100/tot:null)]]}))+'">'+(v||'·')+'</td>';}).join('')+
              '<td class="fa-hd__total"><span class="fa-hd__bar" data-w="'+(tot/tmax*100).toFixed(1)+'"></span><b>'+fmt(tot)+'</b></td></tr>';}).join('')+'</tbody></table></div>'+
          '<p class="fa-heat__legend"><span>Menos salidas</span><span class="fa-heat__scale" aria-hidden="true"><i class="fa-heat--0"></i><i class="fa-heat--1"></i><i class="fa-heat--2"></i><i class="fa-heat--3"></i><i class="fa-heat--4"></i></span><span>Más salidas</span><span>· Recuadro: hora con más salidas de cada día'+(h0>0?' · Sin salidas de 00:00 a '+two(h0)+':00':'')+'</span></p>';
      } else {
        var mx=Math.max.apply(null,lab.concat(1)),total=lab.reduce(function(a,b){return a+b;},0);
        html+='<h5>Salidas por hora · laborable del '+esc(ref.laborable?shortDay(ref.laborable):'')+'</h5><div class="fa-plot"><div class="fa-hours" role="img" aria-label="'+esc('Salidas por hora: '+lab.map(function(v,h){return h+' h '+v;}).join(', '))+'">'+lab.map(function(v,h){return '<span class="fa-hours__bar'+(h===peak[0]?' is-peak':'')+'" data-w="'+Math.round(v/mx*1000)/10+'" data-fa-tipcell="'+esc(JSON.stringify({t:String(h).padStart(2,'0')+':00–'+String(h).padStart(2,'0')+':59',r:[['Salidas',fmt(v)],['Del día',pct(total?v*100/total:null)]]}))+'"><i></i><b>'+(h%3===0?h:'')+'</b></span>';}).join('')+'</div></div>';
      }
      html+='<h5>Trenes por día de la semana'+(fam?'':' · con Cercanías')+'</h5>'+table(['Día','Trenes','Frente a la media laborable','Del total semanal'],perDay.map(function(v,i){var c=workMean?change(v,workMean):null,hol=HOLIDAYS.indexOf(dates[i].slice(5))>=0;return '<tr>'+nameCell(day(dates[i]),hol?'festivo nacional':i>=5?'fin de semana':'')+cell(fmt(v))+signedCell(c)+cell(pct(v*100/(perDay.reduce(function(a,b){return a+b;},0)||1)))+'</tr>';}),'Trenes por día de la semana','fa-table--offer');
      html+=source('<em>Tabla de rutas del visor (horarios GTFS de Renfe, OUIGO e iryo, con Cercanías) · semana del '+esc(weekRange(weekStart))+'. Cuenta salidas en el origen de cada tren, no trenes que pasan por una estación. Media laborable: lunes a viernes'+(work.length<5?' sin festivos':'')+'.'+(byDay?' Mapa por hora y día: horario de la semana sin Cercanías.':' El mapa de salidas por hora y día llega con la próxima edición semanal del horario (cada lunes); hasta entonces solo hay horas del laborable.')+'</em>')+exportButton('horas');
      slot.innerHTML=html;sizeBars(slot);
      exports.horas=[['Día','Hora','Salidas programadas','Servicio']].concat(byDay?byDay.flatMap(function(hs,i){return hs.map(function(v,h){return [offerDates[i],h,v,fam||'Todos'];});}):lab.map(function(v,h){return [ref.laborable||'laborable',h,v,fam || 'Todos'];}));
    }

    /* ── Puntualidad mensual ── */
    function heatClass(value) { return !numeric(value)?'':value>=30?' fa-hot-4':value>=20?' fa-hot-3':value>=10?' fa-hot-2':value>=5?' fa-hot-1':''; }
    function renderMonthly() {
      var all=data.monthly.rows.filter(function(r){return r.month===state.monthlyMonth;}),ave=all.find(function(r){return r.kind==='av';}),prevMonth=monthsList[monthsList.indexOf(state.monthlyMonth)-1];
      var prevRows=new Map(data.monthly.rows.filter(function(r){return r.month===prevMonth;}).map(function(r){return [r.kind+'|'+r.scope+'|'+r.name,r];}));
      var rows=all.filter(function(r){return r.scope===state.monthlyScope;}).map(function(r){var late=r.onTime.map(function(n){return r.trains-n;}),p=prevRows.get(r.kind+'|'+r.scope+'|'+r.name),prev5=p?(p.trains-p.onTime[0])*100/p.trains:null;
        // Trenes con alguna demora, derivado de las dos medias publicadas: retraso total = media de todos × circulaciones = media de los demorados × demorados.
        var delayed=numeric(r.meanAll)&&numeric(r.meanDelayed)&&r.meanDelayed>0?Math.round(r.trains*r.meanAll/r.meanDelayed):null;
        return {r:r,late:late,rates:late.map(function(n){return n*100/r.trains;}),delayed:delayed,d5:numeric(prev5)?late[0]*100/r.trains-prev5:null};});
      var sorters={name:function(a,b){return a.r.name.localeCompare(b.r.name,'es');},trains:function(a,b){return b.r.trains-a.r.trains;},rate5:function(a,b){return b.rates[0]-a.rates[0];},rate15:function(a,b){return b.rates[1]-a.rates[1];},rate30:function(a,b){return b.rates[2]-a.rates[2];},rate60:function(a,b){return b.rates[3]-a.rates[3];},mean:function(a,b){return (b.r.meanDelayed||0)-(a.r.meanDelayed||0);}};
      rows.sort(sorters[state.monthlySort] || sorters.rate5);
      var head=function(key,label){return {html:'<button type="button" class="fa-sort'+(state.monthlySort===key?' is-active':'')+'" data-fa-sort="'+key+'" aria-label="Ordenar por '+esc(label)+'">'+esc(label)+'</button>'};};
      var slot=container.querySelector('[data-fa-monthly]'),wasOpen=!!slot.querySelector('details[open]');
      // Los umbrales publicados son acumulativos; aquí se restan entre sí para tener tramos disjuntos que suman el total con 5 min o más.
      var bands=['de 5 a 15 min','de 15 a 30 min','de 30 a 60 min','60 min o más'],ceil=Math.max.apply(null,rows.map(function(x){return Math.max(x.rates[0],numeric(x.d5)?x.rates[0]-x.d5:0);}).concat(5)),step=ceil>60?20:ceil>20?10:5,max=Math.ceil(ceil/step)*step,ticks=[];
      for(var tk=0;tk<=max;tk+=step)ticks.push(tk);
      var chartRows=rows.map(function(x){var r=x.r,before=numeric(x.d5)?x.rates[0]-x.d5:null,parts=x.rates.map(function(v,i){return i<3?v-x.rates[i+1]:v;}),from=0;
        var tipData={t:r.name+' · '+month(r.month),r:[['Menos de 5 min',pct(100-x.rates[0])]].concat(parts.map(function(v,i){return [cap1(bands[i]),pct(v)+' · '+fmt(i<3?x.late[i]-x.late[i+1]:x.late[i])];}),numeric(before)?[['5 min o más en '+month(prevMonth),pct(before)]]:[]),f:fmt(r.trains)+' circulaciones'};
        return '<li class="fa-late__row" data-fa-tipcell="'+esc(JSON.stringify(tipData))+'"><span class="fa-late__name">'+esc(r.name)+'<small>'+fmt(r.trains)+' trenes</small></span>'+
          '<span class="fa-late__track">'+ticks.map(function(t){return '<i class="fa-late__grid" data-x="'+(100*t/max)+'"></i>';}).join('')+parts.map(function(v,i){var h='<i class="fa-late__seg fa-late__seg--'+i+'" data-x="'+(100*from/max).toFixed(3)+'" data-w="'+(100*v/max).toFixed(3)+'"></i>';from+=v;return h;}).join('')+(numeric(before)?'<i class="fa-late__prev" data-x="'+(100*before/max).toFixed(3)+'"></i>':'')+'</span>'+
          '<strong class="fa-late__value">'+pct(x.rates[0])+'</strong><span class="fa-late__delta">'+(numeric(x.d5)?'<span class="fa-trend'+(x.d5>0.05?' is-worse':x.d5<-0.05?' is-better':'')+'">'+(x.d5>0.05?'▲':x.d5<-0.05?'▼':'=')+' '+signed.format(x.d5)+' p. p.</span>':'—')+'</span><span class="fa-late__mean">'+fmt(r.meanDelayed,true)+' min</span></li>';}).join('');
      var ranked=rows.slice().sort(sorters.rate5),top=ranked[0],low=ranked.at(-1),worse=rows.filter(function(x){return x.d5>0.05;}).length,better=rows.filter(function(x){return x.d5<-0.05;}).length,unitName=state.monthlyScope==='service'?'servicios':'núcleos';
      var insight=top?'<p class="fa-insight">En '+esc(month(state.monthlyMonth))+', <strong>'+nf.format(Math.round(top.rates[0]))+' de cada 100</strong> trenes de '+esc(top.r.name)+' llegaron con 5 minutos o más de retraso; en '+esc(low.r.name)+', '+nf.format(Math.round(low.rates[0]))+'.'+(prevMonth?' Frente a '+esc(month(prevMonth).replace(/ de \d{4}$/,''))+', '+(worse?worse+' de '+rows.length+' '+unitName+' empeoran':'ninguno empeora')+' y '+better+(better===1?' mejora.':' mejoran.'):'')+'</p>':'';
      slot.innerHTML=insight+'<div class="fa-late"><ul class="fa-late__legend" aria-hidden="true">'+bands.map(function(t,i){return '<li><i class="fa-late__seg--'+i+'"></i>'+esc(t)+'</li>';}).join('')+(prevMonth?'<li><i class="fa-late__key"></i>total de '+esc(month(prevMonth))+'</li>':'')+'</ul>'+
        '<div class="fa-late__head" aria-hidden="true"><span></span><span class="fa-late__axis">'+ticks.map(function(t){return '<b data-x="'+(100*t/max)+'">'+t+(t===max?' %':'')+'</b>';}).join('')+'</span><span>5 min o más</span><span>'+(prevMonth?'vs. '+esc(shortPeriod(prevMonth)):'')+'</span><span>Media con demora</span></div>'+
        '<ol class="fa-late__rows" aria-label="Porcentaje de trenes con 5 minutos o más de retraso, por '+(state.monthlyScope==='service'?'servicio':'núcleo de Cercanías')+'">'+chartRows+'</ol></div>'+
        '<div class="fa-access"><details class="fa-data"'+(wasOpen?' open':'')+'><summary>Ver tabla de datos</summary><p class="fa-note">Umbrales acumulativos, como los publica Renfe: un tren con 40 min cuenta en ≥ 5, ≥ 15 y ≥ 30. No se suman entre sí.</p>'+
        table([head('name',state.monthlyScope==='service'?'Servicio':'Núcleo'),head('trains','Circulaciones'),{html:'Con demora<sup>*</sup>'},head('rate5','≥ 5 min'),head('rate15','≥ 15 min'),head('rate30','≥ 30 min'),head('rate60','≥ 60 min'),head('mean','Media (min)')],
          rows.map(function(x){var r=x.r;return '<tr>'+nameCell(r.name)+cell(fmt(r.trains))+cell(fmt(x.delayed),numeric(x.delayed)?pct(x.delayed*100/r.trains):'')+
            x.late.map(function(n,i){return cell(fmt(n),pct(x.rates[i])+(i===0&&numeric(x.d5)?' · <span class="fa-trend'+(x.d5>0?' is-worse':x.d5<0?' is-better':'')+'">'+(x.d5>0?'▲':x.d5<0?'▼':'=')+' '+signed.format(x.d5)+' p. p.</span>':''),'fa-num'+heatClass(x.rates[i]));}).join('')+
            cell(fmt(r.meanDelayed,true),'todos: '+fmt(r.meanAll,true))+'</tr>';}),'Informe oficial mensual de puntualidad','fa-table--punctuality')+'</details>'+exportButton('puntualidad-mensual')+'</div>'+
        source('<em>Renfe · '+link('informes mensuales de puntualidad','https://grupo.renfe.com/es/es/gobierno-y-transparencia/puntualidad-en-los-servicios')+' · '+esc(month(state.monthlyMonth))+'. ▲▼: variación en puntos frente a '+esc(prevMonth?month(prevMonth):'el mes anterior')+' (≥ 5 min). Media: retraso medio de los trenes con demora y, debajo, de todas las circulaciones. AVE y Larga Distancia se publican juntos; Cercanías y sus núcleos no se suman. * Con demora: estimación derivada (circulaciones × media de todos ÷ media de los demorados); Renfe no publica ese recuento, pendiente de validar con su metodología.</em>');
      slot.querySelectorAll('.fa-late [data-x]').forEach(function(el){el.style.setProperty('--x',el.dataset.x+'%');if(el.dataset.w)el.style.setProperty('--w',el.dataset.w+'%');});
      exports['puntualidad-mensual']=[['Mes','Ámbito','Circulaciones','Con demora (derivado)','>= 5 min','>= 15 min','>= 30 min','>= 60 min','% >= 5','% >= 15','% >= 30','% >= 60','Retraso medio con demora (min)','Retraso medio total (min)']].concat(rows.map(function(x){return [x.r.month,x.r.name,x.r.trains,x.delayed].concat(x.late,x.rates.map(function(v){return Math.round(v*100)/100;}),[x.r.meanDelayed,x.r.meanAll]);}));
      renderChart('punctuality');
      renderDecomp();
    }
    /* ── Descomposición del cambio en los minutos de retraso entre el mes elegido y el anterior ──
       Minutos = circulaciones × retraso medio de todas = N × p × m, con p = parte con demora (derivada: media de todas ÷ media de las demoradas)
       y m = retraso medio de las demoradas. Reparto aditivo LMDI-I: los tres efectos suman exactamente la variación, sin residuo. */
    function decompose(a, b) {
      if(!a||!b||![a.trains,a.meanAll,a.meanDelayed,b.trains,b.meanAll,b.meanDelayed].every(function(v){return numeric(v)&&v>0;}))return null;
      var d0=a.trains*a.meanAll/60,d1=b.trains*b.meanAll/60,w=d0===d1?d0:(d1-d0)/(Math.log(d1)-Math.log(d0)),p0=a.meanAll/a.meanDelayed,p1=b.meanAll/b.meanDelayed;
      return {d0:d0,d1:d1,volume:w*Math.log(b.trains/a.trains),frequency:w*Math.log(p1/p0),magnitude:w*Math.log(b.meanDelayed/a.meanDelayed),n0:a.trains,n1:b.trains,p0:100*p0,p1:100*p1,m0:a.meanDelayed,m1:b.meanDelayed};
    }
    function renderDecomp() {
      var slot=container.querySelector('[data-fa-decomp]');if(!slot)return;
      var cur=state.monthlyMonth,prev=monthsList[monthsList.indexOf(cur)-1],row=function(m,k){return data.monthly.rows.find(function(r){return r.month===m&&r.kind===k&&r.scope==='service';});};
      if(!prev){slot.innerHTML='<p class="fa-note">'+esc(cap1(month(cur)))+' es el primer mes del informe: no hay mes anterior con el que comparar.</p>';exports['puntualidad-cascada']=null;return;}
      var h=function(v){return nf.format(Math.round(v))+' h';},sh=function(v){var r=Math.round(v);return (r>0?'+':r<0?'−':'')+nf.format(Math.abs(r))+' h';};
      var all=DECOMP_KINDS.map(function(k){var a=row(prev,k[0]),b=row(cur,k[0]);return {kind:k[0],name:k[1],x:decompose(a,b)};}).filter(function(r){return r.x;});
      var sel=all.find(function(r){return r.kind===state.monthlyDecomp;});
      if(!all.length){slot.innerHTML='<p class="fa-note">Faltan datos de '+esc(month(prev))+' o de '+esc(month(cur))+' para descomponer el cambio.</p>';exports['puntualidad-cascada']=null;return;}
      var lead,items=[];
      if(sel){
      var x=sel.x,steps=[['Trenes que circulan',x.volume,fmt(x.n0)+' → '+fmt(x.n1)+' circulaciones'],['Trenes con demora',x.frequency,pct(x.p0)+' → '+pct(x.p1)+' de las circulaciones (derivado)'],['Duración de la demora',x.magnitude,fmt(x.m0,true)+' → '+fmt(x.m1,true)+' min de media']];
      var acc=x.d0,pts=[x.d0];steps.forEach(function(st){acc+=st[1];pts.push(acc);});var max=Math.max.apply(null,pts.concat([x.d1]))||1;
      // Cada barra arranca donde acaba la anterior (hilo punteado hacia la siguiente); la cifra va pegada al extremo.
      var bar=function(from,to,cls,label,value,detail,next){var lo=100*Math.min(from,to)/max,hi=100*Math.max(from,to)/max;return '<li class="fa-wf__row"><span class="fa-wf__label">'+esc(label)+(detail?'<small>'+esc(detail)+'</small>':'')+'</span><span class="fa-wf__track"><i class="fa-wf__grid"></i><i class="fa-wf__bar '+cls+'" data-x="'+lo.toFixed(2)+'" data-w="'+Math.max(0.4,hi-lo).toFixed(2)+'"></i>'+(next==null?'':'<i class="fa-wf__link" data-x="'+(100*next/max).toFixed(2)+'"></i>')+'<span class="fa-wf__value" data-x="'+hi.toFixed(2)+'">'+esc(value)+'</span></span></li>';};
      var c=x.d0;items=[bar(0,x.d0,'fa-wf__bar--before',cap1(month(prev)),h(x.d0),'retraso acumulado del mes',x.d0)];
      steps.forEach(function(st){items.push(bar(c,c+st[1],st[1]>0?'fa-wf__bar--up':'fa-wf__bar--down',st[0],sh(st[1]),st[2],c+st[1]));c+=st[1];});
      items.push(bar(0,x.d1,'fa-wf__bar--total',cap1(month(cur)),h(x.d1),'retraso acumulado del mes'));
      var order=steps.slice().sort(function(a,b){return Math.abs(b[1])-Math.abs(a[1]);}),total=x.d1-x.d0;
      var what={'Trenes que circulan':['más trenes','menos trenes'],'Trenes con demora':['más trenes con demora','menos trenes con demora'],'Duración de la demora':['demoras más largas','demoras más cortas']};
      var span=prev.slice(0,4)===cur.slice(0,4)?month(prev).replace(/ de \d{4}$/,'')+' a '+month(cur):month(prev)+' a '+month(cur);
      var lead='<p class="fa-insight">De '+esc(span)+', el retraso acumulado de '+esc(sel.name)+' '+(total>=0?'sube':'baja')+' <strong>'+h(Math.abs(total))+'</strong> ('+signed.format(change(x.d1,x.d0))+' %). De más a menos peso: '+esc(what[order[0][0]][order[0][1]>0?0:1])+' ('+sh(order[0][1])+'), '+esc(what[order[1][0]][order[1][1]>0?0:1])+' ('+sh(order[1][1])+') y '+esc(what[order[2][0]][order[2][1]>0?0:1])+' ('+sh(order[2][1])+').</p>';
      } else lead='<p class="fa-note">Faltan datos de '+esc((DECOMP_KINDS.find(function(k){return k[0]===state.monthlyDecomp;})||['',''])[1])+' en '+esc(month(prev))+' o en '+esc(month(cur))+' para descomponer su cambio. Los demás servicios, en la tabla.</p>';
      // Aquí + es más retraso (peor): rojo; − es menos retraso: verde. Al revés que signClass.
      var eff=function(v){var t=sh(v),r=Math.round(v);return '<span'+(r>0?' class="fa-neg"':r<0?' class="fa-pos"':'')+'>'+t+'</span>';};
      var rows=all.map(function(r){var y=r.x;return '<tr'+(r===sel?' class="is-active"':'')+'>'+nameCell(r.name)+cell(h(y.d0))+cell(eff(y.volume))+cell(eff(y.frequency))+cell(eff(y.magnitude))+cell(h(y.d1))+'</tr>';});
      // Todos los servicios con la misma escala en horas: se ve de un vistazo dónde está el cambio y por qué vía llega.
      var peak=Math.max.apply(null,all.flatMap(function(r){return [r.x.volume,r.x.frequency,r.x.magnitude,r.x.d1-r.x.d0].map(Math.abs);}))||1;
      var cellBar=function(v,label){return '<span class="fa-dv__cell"><small>'+esc(label)+'</small><span class="fa-dv__track"><i class="'+(v>0?'is-up':'is-down')+'" data-w="'+(50*Math.abs(v)/peak).toFixed(2)+'"></i></span><b>'+eff(v)+'</b></span>';};
      var compare='<p class="fa-dv__title">Los cuatro servicios, a la misma escala <span>horas de retraso: a la derecha suma, a la izquierda resta · elige un servicio para ver su cascada</span></p><div class="fa-dv"><div class="fa-dv__head" aria-hidden="true"><span></span><span>Trenes que circulan</span><span>Trenes con demora</span><span>Duración de la demora</span><span>Cambio total</span></div>'+
        all.map(function(r){var y=r.x;return '<button type="button" class="fa-dv__row'+(r===sel?' is-active':'')+'" data-fa-decomp-pick="'+r.kind+'" aria-pressed="'+(r===sel)+'"><span class="fa-dv__name">'+esc(r.name)+'</span>'+cellBar(y.volume,'Trenes que circulan')+cellBar(y.frequency,'Trenes con demora')+cellBar(y.magnitude,'Duración de la demora')+cellBar(y.d1-y.d0,'Cambio total')+'</button>';}).join('')+'</div>';
      var wasOpen=!!slot.querySelector('details[open]');
      slot.innerHTML=lead+(sel?'<ol class="fa-wf" aria-label="'+esc('Descomposición de los minutos de retraso de '+sel.name+', '+month(prev)+' a '+month(cur))+'">'+items.join('')+'</ol>':'')+compare+'<div class="fa-access"><details class="fa-data"'+(wasOpen?' open':'')+'><summary>Ver tabla de datos</summary>'+
        table(['Servicio',cap1(month(prev)),'Trenes que circulan','Trenes con demora','Duración de la demora',cap1(month(cur))],rows,'Descomposición del retraso acumulado por servicio, en horas','fa-table--share')+'</details>'+exportButton('puntualidad-cascada')+'</div>'+
        source('<em>Renfe · informes mensuales de puntualidad. Retraso acumulado = circulaciones × retraso medio de todas, en horas. El cambio se reparte en tres efectos que suman exactamente la variación (método LMDI). «Trenes con demora» usa el recuento derivado de la tabla del informe (Renfe no lo publica); el efecto de los trenes que circulan sale solo de datos publicados. Describe qué parte del cambio va por cada vía, no sus causas (obras, meteorología, incidencias). Cercanías se suma como un único servicio.</em>');
      slot.querySelectorAll('[data-x],[data-w]').forEach(function(el){if(el.dataset.x)el.style.setProperty('--x',el.dataset.x+'%');if(el.dataset.w)el.style.setProperty('--w',el.dataset.w+'%');});
      exports['puntualidad-cascada']=[['Servicio','Mes anterior','Mes','Horas mes anterior','Efecto trenes que circulan (h)','Efecto trenes con demora (h)','Efecto duración de la demora (h)','Horas mes']].concat(all.map(function(r){var y=r.x,k=function(v){return Math.round(v*10)/10;};return [r.name,prev,cur,k(y.d0),k(y.volume),k(y.frequency),k(y.magnitude),k(y.d1)];}));
    }

    /* ── Histórico propio del tiempo real ── */
    function routeIndex() { var m=new Map();if(routesData)routesData.rutas.forEach(function(r){m.set(r.id,{fam:r.fam,marca:r.fam==='Cercanías'?(r.nuc?r.nuc+' · ':'')+r.marca:r.marca,linea:r.fam==='Cercanías'?(r.nuc?r.nuc+' · ':'')+r.marca+(r.linea?' · '+r.linea:''):(r.linea || ((routesData.estaciones[r.o]||{}).n+' – '+(routesData.estaciones[r.d]||{}).n))});});return m; }
    function loadHistory() {
      if(historyState!=='idle')return;historyState='loading';
      var base=opts.delaysUrl;if(!base){historyState='error';renderHistory();return;}
      fetch(base,{credentials:'same-origin',cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}).then(function(summary){
        if(!summary.primero){return {summary:summary,months:[]};}
        var list=[],d=new Date(summary.primero.slice(0,7)+'-01T12:00:00Z'),end=summary.ultimo.slice(0,7);
        while(d.toISOString().slice(0,7)<=end){list.push(d.toISOString().slice(0,7));d.setUTCMonth(d.getUTCMonth()+1);}
        var dir=base.replace(/retrasos\.json(\?.*)?$/,'retrasos/');
        return Promise.all(list.map(function(mo){return fetch(dir+mo+'.json',{credentials:'same-origin',cache:'no-cache'}).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;});})).then(function(months){return {summary:summary,months:months,missing:list.filter(function(_,i){return !months[i];})};});
      }).then(function(value){if(!alive)return;var days={};value.months.forEach(function(M){if(M&&M.dias)Object.assign(days,M.dias);});history={summary:value.summary,days:days,missing:value.missing || []};historyState='ok';
        var dayKeys=Object.keys(days).sort();state.histYear=dayKeys.length?dayKeys.at(-1).slice(0,4):'';state.heatMonth=dayKeys.length?dayKeys.at(-1).slice(0,7):'';renderHistory();renderDayHeat();
      }).catch(function(){if(!alive)return;historyState='error';renderHistory();renderDayHeat();});
    }
    function integrity() {
      var days=Object.keys(history.days).sort(),out={days:days.length,valid:{ld:0,cer:0},captures:0,gaps:[]};
      days.forEach(function(d){var v=history.days[d].validez || {};['ld','cer'].forEach(function(f){var x=v[f];if(!x)return;out.captures+=x.n || 0;if(x.valido)out.valid[f]++;else out.gaps.push(d+' ('+(f==='ld'?'AV/LD/MD':'Cercanías')+': '+(x.n || 0)+' capturas'+(numeric(x.hueco)?', hueco de '+x.hueco+' min':'')+')');});});
      if(days.length>1){for(var t=new Date(days[0]+'T12:00:00Z');t.toISOString().slice(0,10)<=days.at(-1);t.setUTCDate(t.getUTCDate()+1)){var k=t.toISOString().slice(0,10);if(!history.days[k])out.gaps.push(k+' (sin día cerrado)');}}
      return out;
    }
    function renderHistory() {
      var slot=container.querySelector('[data-fa-history]');
      if(historyState==='error'||!history){slot.innerHTML=historyState==='loading'||historyState==='idle'?'<p class="fa-note">Cargando el histórico…</p>':'<p class="fa-note">No se ha podido cargar el histórico de retrasos.</p>';return;}
      var dayKeys=Object.keys(history.days).sort(),sources='<em>Renfe · GTFS-RT trip_updates (AV/LD/MD y Cercanías), CC BY 4.0 · Origen de los datos: Renfe Operadora. Captura cada 5 min con GitHub Actions (tools/rutas/retrasos.mjs); iryo y OUIGO no publican tiempo real.</em>';
      if(!dayKeys.length){slot.innerHTML='<div class="fa-trace"><p><strong>Captura activa, sin días cerrados todavía.</strong> Un día se cierra a las 07:00 del día siguiente; desde entonces se acumula por día, semana, mes y año.</p></div>'+source(sources);return;}
      var I=integrity(),routes=routeIndex(),all=historyRows(history.days,routes,state.histFamily),totals=historyTotals(all,state.histBy).reverse();
      var trace='<div class="fa-trace"><dl class="fa-stats fa-stats--4">'+stat(shortDay(dayKeys.at(-1)),'último día cerrado')+stat(fmt(I.days),'días acumulados desde el '+shortDay(dayKeys[0]))+stat(fmt(I.captures),'capturas registradas')+stat(fmt(I.valid.ld)+' / '+fmt(I.valid.cer),'días válidos AV/LD/MD · Cercanías')+'</dl>'+
        (I.gaps.length?'<details class="fa-data"><summary>'+fmt(I.gaps.length)+' días o feeds sin cobertura suficiente (no cuentan)</summary><ul class="fa-list">'+I.gaps.map(function(g){return '<li>'+esc(g)+'</li>';}).join('')+'</ul></details>':'<p class="fa-note">Todos los días acumulados superan el control de integridad.</p>')+(history.missing.length?'<p class="fa-note">Meses sin archivo: '+esc(history.missing.join(', '))+'.</p>':'')+'</div>';
      var families=Array.from(new Set(all.map(function(r){return r.fam;}).concat(historyRows(history.days,routes,'').map(function(r){return r.fam;})))).sort();
      var controls='<div class="fa-controls fa-controls--compact">'+field('Agregar por','histBy',[['day','Día'],['week','Semana'],['month','Mes'],['year','Año']],state.histBy)+field('Tipo de tren','histFamily',[['','Todos']].concat(families),state.histFamily)+'</div>';
      var tot=table(['Periodo','Programados','Vistos en tiempo real','≥ 5 min','≥ 15 min','Cancelados'],totals.map(function(g){var clickable=state.histBy==='day';return '<tr'+(g.key===state.histDay?' class="fa-row-highlight"':'')+'>'+(clickable?'<th scope="row"><button type="button" class="fa-linklike" data-fa-histday="'+esc(g.key)+'" aria-pressed="'+(g.key===state.histDay)+'">'+esc(shortDay(g.key))+'</button></th>':nameCell(periodLabel(g.key),g.days+' días válidos'))+cell(fmt(g.prog))+cell(fmt(g.vistos),pct(g.seen)+' de los programados')+cell(fmt(g.ret5),pct(g.rate5)+' de los vistos con retraso informado','fa-num'+heatClass(g.rate5))+cell(fmt(g.ret15),pct(g.rate15))+cell(fmt(g.canc))+'</tr>';}),'Totales de retrasos por periodo');
      var detail='';
      if(state.histBy==='day'&&state.histDay&&history.days[state.histDay]){var dayRows=all.filter(function(r){return r.day===state.histDay;});
        detail='<h5>Detalle del '+esc(day(state.histDay))+'</h5><div class="fa-grid fa-grid--inner">'+['product','line'].map(function(k){var rk=historyRanking(dayRows,k,1).slice(0,15);return '<section class="fa-live-group"><h5>'+(k==='product'?'Por producto':'Por línea')+'</h5>'+table([k==='product'?'Producto':'Línea','≥ 5 min','% con retraso informado'],rk.map(function(g){return '<tr>'+nameCell(g.name,fmt(g.conret)+' con retraso informado de '+fmt(g.prog)+' programados')+cell(fmt(g.ret5))+cell(pct(g.rate5),'','fa-num'+heatClass(g.rate5))+'</tr>';}),'Retrasos por '+(k==='product'?'producto':'línea'))+'</section>';}).join('')+'</div>';}
      // Top 20 anual con tasa por tren visto (evita que el volumen sesgue el ranking); mínimo de trenes vistos para entrar.
      var years=Array.from(new Set(dayKeys.map(function(d){return d.slice(0,4);}))).sort().reverse(),yearRows=all.filter(function(r){return r.day.slice(0,4)===state.histYear;}),minSeen=Math.max(30,Math.round(I.days*2));
      var top='<h5>Top 20 del año</h5><div class="fa-controls fa-controls--compact">'+field('Año','histYear',years,state.histYear)+'</div><div class="fa-grid fa-grid--inner">'+['product','line'].map(function(k){var rk=historyRanking(yearRows,k,minSeen).slice(0,20);exports[k==='product'?'top-producto':'top-linea']=[['Año',k==='product'?'Producto':'Línea','Trenes vistos','Retrasos >= 5 min','% sobre vistos','Retrasos >= 15 min']].concat(rk.map(function(g){return [state.histYear,g.name,g.vistos,g.ret5,Math.round(g.rate5*100)/100,g.ret15];}));
        return '<section class="fa-live-group"><h5>'+(k==='product'?'Productos con más retrasos':'Líneas con más retrasos')+'</h5>'+table(['#',k==='product'?'Producto':'Línea','% ≥ 5 min'],rk.map(function(g,i){return '<tr>'+cell(String(i+1))+nameCell(g.name,fmt(g.ret5)+' de '+fmt(g.conret)+' trenes con retraso informado')+cell(pct(g.rate5),'','fa-num'+heatClass(g.rate5))+'</tr>';}),'Top 20')+exportButton(k==='product'?'top-producto':'top-linea')+'</section>';}).join('')+'</div><p class="fa-note">Ordenado por la tasa sobre trenes vistos con retraso informado, no por el número absoluto: así una línea con muchos trenes no aparece arriba solo por volumen. Entran los que suman al menos '+fmt(minSeen)+' trenes con retraso informado. Renfe no publica el retraso de Cercanías desde el 18-12-2026: esos días no cuentan.</p>';
      // Dumbbell: tasa ≥ 5 min por tipo de tren, mes actual frente al anterior. Pregunta: ¿qué servicio empeora?
      var monthsH=Array.from(new Set(dayKeys.map(function(d){return d.slice(0,7);}))).sort(),dumb='';
      if(monthsH.length>1){var mA=monthsH.at(-2),mB=monthsH.at(-1),fams=historyRows(history.days,routes,''),rate=function(mo,f){var r=fams.filter(function(x){return x.day.slice(0,7)===mo&&x.fam===f;}),v=r.reduce(function(a,x){return a+x.v[HV.conret];},0),l=r.reduce(function(a,x){return a+x.v[HV.ret5];},0);return v?l*100/v:null;};
        var famList=Array.from(new Set(fams.map(function(x){return x.fam;}))).sort(),dmax=Math.max.apply(null,famList.flatMap(function(f){return [rate(mA,f),rate(mB,f)];}).filter(numeric).concat(1));
        dumb='<h5>¿Qué servicio empeora? '+esc(month(mA))+' → '+esc(month(mB))+'</h5><ul class="fa-dumbbell">'+famList.map(function(f){var a=rate(mA,f),b=rate(mB,f);if(!numeric(a)||!numeric(b))return '';var lo=Math.min(a,b)/dmax*100,hi=Math.max(a,b)/dmax*100;return '<li><span>'+esc(f)+'</span><span class="fa-dumbbell__track"><i class="fa-dumbbell__bar'+(b>a?' is-worse':' is-better')+'" data-l="'+lo.toFixed(1)+'" data-w="'+(hi-lo).toFixed(1)+'"></i><b class="fa-dumbbell__a" data-l="'+(a/dmax*100).toFixed(1)+'"></b><b class="fa-dumbbell__b" data-l="'+(b/dmax*100).toFixed(1)+'"></b></span><span>'+pct(a)+' → '+pct(b)+'</span></li>';}).join('')+'</ul><p class="fa-note">Punto hueco: mes anterior; punto lleno: último mes. % de trenes vistos con 5 min o más.</p>';}
      slot.innerHTML=trace+controls+tot+detail+dumb+top+source(sources+' <em>Visto: ≥ 2 capturas en circulación. El retraso es el último informado, no la llegada definitiva. Sin dato ≠ cancelado. Por hora: no disponible todavía, el archivo diario guarda totales por ruta y día.</em>')+exportButton('historico');
      slot.querySelectorAll('[data-l]').forEach(function(el){el.style.setProperty('--l',el.dataset.l+'%');});sizeBars(slot);
      exports.historico=[['Periodo','Programados','Vistos','>= 5 min','>= 15 min','Cancelados','% >= 5 sobre vistos con retraso informado','Días válidos','Con retraso informado']].concat(totals.map(function(g){return [g.key,g.prog,g.vistos,g.ret5,g.ret15,g.canc,g.rate5,g.days,g.conret];}));
    }
    function renderDayHeat() {
      var slot=container.querySelector('[data-fa-dayheat]');
      if(!history){slot.innerHTML='<p class="fa-note">'+(historyState==='error'?'No se ha podido cargar el histórico del tiempo real.':'Cargando el histórico del tiempo real…')+'</p>';return;}
      var dayKeys=Object.keys(history.days).sort();
      if(!dayKeys.length){slot.innerHTML='<p class="fa-note">El informe oficial de Renfe es mensual y no trae días. El mapa de calor diario sale del histórico propio del tiempo real, que aún no tiene días cerrados.</p>';return;}
      var monthsH=Array.from(new Set(dayKeys.map(function(d){return d.slice(0,7);}))).sort().reverse();if(monthsH.indexOf(state.heatMonth)<0)state.heatMonth=monthsH[0];
      var rows=historyRows(history.days,routeIndex(),'').filter(function(r){return r.day.slice(0,7)===state.heatMonth;}),fams=Array.from(new Set(rows.map(function(r){return r.fam;}))).sort(),days=dayKeys.filter(function(d){return d.slice(0,7)===state.heatMonth;});
      var get=function(f,d){var r=rows.filter(function(x){return x.fam===f&&x.day===d;}),v=r.reduce(function(a,x){return a+x.v[HV.vistos];},0),c=r.reduce(function(a,x){return a+x.v[HV.conret];},0),l=r.reduce(function(a,x){return a+x.v[HV.ret5];},0),l15=r.reduce(function(a,x){return a+x.v[HV.ret15];},0);return {v:v,c:c,l:l,l15:l15,rate:c?l*100/c:null};};
      slot.innerHTML='<div class="fa-controls fa-controls--compact">'+field('Mes','heatMonth',monthsH.map(function(m){return [m,month(m)];}),state.heatMonth)+'</div><div class="fa-heat-wrap" tabindex="0" role="region" aria-label="Retrasos por día y servicio"><table class="fa-heat fa-dayheat"><caption class="fa-sr-only">% de trenes vistos con 5 min o más por día y tipo de servicio</caption><thead><tr><th scope="col">Servicio</th>'+days.map(function(d){return '<th scope="col">'+Number(d.slice(8))+'</th>';}).join('')+'</tr></thead><tbody>'+
        fams.map(function(f){return '<tr><th scope="row">'+esc(f)+'</th>'+days.map(function(d){var g=get(f,d);if(!numeric(g.rate))return '<td class="fa-heat__empty">·</td>';return '<td class="fa-heat__cell fa-hot-cell'+heatClass(g.rate)+'" data-fa-tipcell="'+esc(JSON.stringify({t:f+' · '+day(d),r:[['≥ 5 min',fmt(g.l)+' ('+pct(g.rate)+')'],['≥ 15 min',fmt(g.l15)],['Trenes vistos',fmt(g.v)],['Con retraso informado',fmt(g.c)]]}))+'"><span class="fa-sr-only">'+pct(g.rate)+'</span></td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div>'+
        '<p class="fa-heat__legend"><span>% de trenes vistos con retraso informado y ≥ 5 min:</span><span class="fa-heat__scale" aria-hidden="true"><i class="fa-hot-cell"></i><i class="fa-hot-cell fa-hot-1"></i><i class="fa-hot-cell fa-hot-2"></i><i class="fa-hot-cell fa-hot-3"></i><i class="fa-hot-cell fa-hot-4"></i></span><span>&lt; 5 · 5 · 10 · 20 · ≥ 30 %</span></p>'+
        source('<em>Histórico propio del tiempo real de Renfe (no es el informe oficial). Solo días con captura válida; las celdas «·» no tienen dato.</em>')+exportButton('puntualidad-diaria');
      exports['puntualidad-diaria']=[['Día','Servicio','Trenes vistos','>= 5 min','>= 15 min','% >= 5']].concat(fams.flatMap(function(f){return days.map(function(d){var g=get(f,d);return [d,f,g.v,g.l,g.l15,g.rate];});}));
    }

    /* ── Grandes ciudades ── */
    function median(values) { var v=values.filter(numeric).sort(function(a,b){return a-b;});if(!v.length)return null;var m=Math.floor(v.length/2);return v.length%2?v[m]:(v[m-1]+v[m])/2; }
    function renderCities() {
      var source0=data.cities.groups[state.citySex+'|'+state.cityAge] || [],q=norm(state.cityQuery),limit=state.cityAll?Infinity:10;
      var med={};['public','walking','long','car'].forEach(function(k){med[k]=median(source0.map(function(r){return r[k];}));});
      var spread=function(k){var v=source0.map(function(r){return r[k];}).filter(numeric).sort(function(a,b){return a-b;});return v.length?v.at(-1)/Math.max(.1,v[0]):null;};
      container.querySelector('[data-fa-city-kpis]').innerHTML='<dl class="fa-stats fa-stats--4 fa-stats--plain">'+stat(pct(med.public),'mediana en transporte público')+stat(pct(med.car),'mediana en coche')+stat(numeric(med.car)&&numeric(med.public)&&med.public?dec.format(med.car/med.public)+' ×':'—','coche frente a transporte público (medianas)')+stat(numeric(spread('public'))?nf.format(spread('public'))+' ×':'—','distancia entre el municipio que más y el que menos usa el transporte público')+'</dl>';
      var credits=source('<em>INE · ECEPOV 2021 · '+link('medio principal','https://www.ine.es/jaxi/Tabla.htm?tpx=55377')+', '+link('tipo de vehículo','https://www.ine.es/jaxi/Tabla.htm?tpx=55378')+' y '+link('tiempo diario','https://www.ine.es/jaxi/Tabla.htm?tpx=55379')+'. Estimaciones de la encuesta; cada porcentaje usa el total de su propia tabla y grupo.</em>');
      ['public','walking','long','car'].forEach(function(key){var rows=source0.filter(function(r){return numeric(r[key])&&(!q||norm(r.name).includes(q));}).sort(function(a,b){return b[key]-a[key]||a.name.localeCompare(b.name,'es');});var first=rows[0];
        container.querySelector('[data-fa-city="'+key+'"]').innerHTML='<p class="fa-big"><strong>'+pct(first&&first[key])+'</strong>'+(first?' '+esc(placeName(first.name)):' Sin datos')+'<span>Mediana: '+pct(med[key])+'</span></p>'+table(['Municipio','Porcentaje','Índice (mediana = 100)'],rows.slice(0,limit).map(function(r){return '<tr>'+nameCell(placeName(r.name))+cell(pct(r[key]))+cell(med[key]?nf.format(r[key]/med[key]*100):'—')+'</tr>';}),'Ranking municipal ECEPOV 2021')+
          source('<em>2021 · '+esc(state.citySex)+' · '+esc(state.cityAge)+' · '+Math.min(rows.length,limit)+' de '+rows.length+' municipios con dato.</em>')+exportButton('ciudades-'+key);
        exports['ciudades-'+key]=[['Año','Sexo','Edad','Municipio','Porcentaje']].concat(rows.map(function(r){return [2021,state.citySex,state.cityAge,placeName(r.name),r[key]];}));});
      // Índices y brecha generacional: % en transporte público de menores de 30 menos el de 50 y más (mismo sexo).
      var young=new Map((data.cities.groups[state.citySex+'|Menos de 30 años'] || []).map(function(r){return [r.name,r.public];})),old=new Map((data.cities.groups[state.citySex+'|De 50 y más años'] || []).map(function(r){return [r.name,r.public];}));
      var idx=source0.filter(function(r){return !q||norm(r.name).includes(q);}).map(function(r){var g=numeric(young.get(r.name))&&numeric(old.get(r.name))?young.get(r.name)-old.get(r.name):null;return {name:placeName(r.name),public:r.public,car:r.car,walking:r.walking,long:r.long,gap:g};});
      var k=state.cityIndex;idx=idx.filter(function(r){return numeric(r[k]);}).sort(function(a,b){return b[k]-a[k]||a.name.localeCompare(b.name,'es');});
      var ix=function(v,m){return numeric(v)&&m?nf.format(v/m*100):'—';};
      container.querySelector('[data-fa-city-index]').innerHTML=table(['Municipio','Transporte público','Coche','Andando','60 min o más','Brecha joven − 50+'],idx.slice(0,state.cityAll?Infinity:15).map(function(r){return '<tr>'+nameCell(r.name)+cell(ix(r.public,med.public),pct(r.public),'fa-num'+(r.public>=med.public*1.5?' fa-index-high':''))+cell(ix(r.car,med.car),pct(r.car),'fa-num'+(r.car>=med.car*1.2?' fa-index-high':''))+cell(ix(r.walking,med.walking),pct(r.walking))+cell(ix(r.long,med.long),pct(r.long))+cell(numeric(r.gap)?signed.format(r.gap)+' p. p.':'—')+'</tr>';}),'Índices frente a la mediana')+
        source('<em>Índice: porcentaje del municipio ÷ mediana de los '+fmt(source0.length)+' municipios × 100. Brecha: % de menores de 30 años que usan el transporte público menos el de 50 años y más, en '+esc(state.citySex.toLowerCase())+'. '+(state.cityAge!=='Total'?'La brecha siempre compara esos dos grupos de edad. ':'')+'Correlación no es causa: una cifra alta puede deberse a la oferta, al tamaño o a la estructura urbana.</em>')+credits+exportButton('ciudades-indice');
      renderCityRail(source0,q);
      exports['ciudades-indice']=[['Municipio','% transporte público','% coche','% andando','% 60 min o más','Brecha joven - 50+ (p. p.)','Mediana transporte público','Mediana coche']].concat(idx.map(function(r){return [r.name,r.public,r.car,r.walking,r.long,r.gap,med.public,med.car];}));
    }

    // Mapa de conectividad: misma proyección y contorno que el mapa de las fichas de estación (catálogo).
    var capitalCode=new Map();Object.values(data.offer.days).forEach(function(d){d.connections.forEach(function(c){capitalCode.set(c.from,c.a.split(':')[1]);capitalCode.set(c.to,c.b.split(':')[1]);});});
    function viaOf(a, b) {
      var v=data.offer.via&&data.offer.via[[a,b].sort().join('|')];if(!v)return null;
      var stops=v.from===a?v.stops:v.stops.slice().reverse();return {stops:stops,list:[a].concat(stops,[b]),trains:v.trains,total:v.total,patterns:v.patterns};
    }
    var MAP_BOX=[165,20,440,340],mapView=MAP_BOX.slice();
    function setMapView(svg, box) {
      var w=Math.min(MAP_BOX[2],Math.max(MAP_BOX[2]/6,box[2])),h=w*MAP_BOX[3]/MAP_BOX[2];
      var x=Math.min(MAP_BOX[0]+MAP_BOX[2]-w,Math.max(MAP_BOX[0],box[0])),y=Math.min(MAP_BOX[1]+MAP_BOX[3]-h,Math.max(MAP_BOX[1],box[1]));
      mapView=[x,y,w,h];svg.setAttribute('viewBox',mapView.map(function(n){return n.toFixed(1);}).join(' '));
      var k=MAP_BOX[2]/w;svg.style.setProperty('--fa-zoom',k.toFixed(3));
      var wrap=svg.closest('.fa-net-wrap');if(wrap){wrap.classList.toggle('is-zoomed',k>1.01);var out=wrap.querySelector('[data-fa-zoom="out"]'),rs=wrap.querySelector('[data-fa-zoom="reset"]');if(out)out.disabled=k<=1.01;if(rs)rs.disabled=k<=1.01;wrap.classList.toggle('is-deep',k>1.7);}
    }
    function zoomMap(svg, factor, cx, cy) {
      var w=mapView[2]/factor,h=mapView[3]/factor;if(cx==null){cx=mapView[0]+mapView[2]/2;cy=mapView[1]+mapView[3]/2;}
      setMapView(svg,[cx-(cx-mapView[0])/factor,cy-(cy-mapView[1])/factor,w,h]);
    }
    function bindMapZoom(slot) {
      var svg=slot.querySelector('.fa-net');if(!svg)return;setMapView(svg,mapView);
      slot.querySelectorAll('[data-fa-zoom]').forEach(function(b){b.addEventListener('click',function(){var z=b.dataset.faZoom;if(z==='reset')setMapView(svg,MAP_BOX.slice());else zoomMap(svg,z==='in'?1.5:1/1.5);});});
      var toUser=function(ev){var r=svg.getBoundingClientRect();return [mapView[0]+(ev.clientX-r.left)/r.width*mapView[2],mapView[1]+(ev.clientY-r.top)/r.height*mapView[3]];};
      svg.addEventListener('dblclick',function(ev){var p=toUser(ev);zoomMap(svg,ev.shiftKey?1/1.5:1.5,p[0],p[1]);});
      svg.addEventListener('wheel',function(ev){if(!(ev.ctrlKey||ev.metaKey))return;ev.preventDefault();var p=toUser(ev);zoomMap(svg,ev.deltaY<0?1.25:1/1.25,p[0],p[1]);},{passive:false});
      var drag=null;
      // Al pasar por una capital, un arco o una fila del panel se destacan sus conexiones y el resto se atenúa.
      var focusOn=function(node,key){var any=false;svg.querySelectorAll('.fa-net__link').forEach(function(l){var hit=key?l.dataset.k===key:!!node&&(l.dataset.a===node||l.dataset.b===node);l.classList.toggle('is-focus',hit);any=any||hit;});svg.classList.toggle('has-focus',any);};
      var over=function(ev){var n=ev.target.closest('[data-n]'),k=ev.target.closest('[data-k]');focusOn(n&&n.dataset.n,!n&&k&&k.dataset.k);},clear=function(){focusOn();};
      svg.addEventListener('pointerover',over);svg.addEventListener('pointerleave',clear);
      var side=slot.querySelector('.fa-net__side');if(side){side.addEventListener('pointerover',over);side.addEventListener('pointerleave',clear);side.addEventListener('focusin',over);side.addEventListener('focusout',clear);}
      svg.addEventListener('pointerdown',function(ev){if(mapView[2]>=MAP_BOX[2]-.5||ev.button!==0||ev.target.closest('[data-n]'))return;drag={x:ev.clientX,y:ev.clientY,v:mapView.slice()};svg.setPointerCapture(ev.pointerId);svg.classList.add('is-dragging');});
      svg.addEventListener('pointermove',function(ev){if(!drag)return;var r=svg.getBoundingClientRect();setMapView(svg,[drag.v[0]-(ev.clientX-drag.x)/r.width*drag.v[2],drag.v[1]-(ev.clientY-drag.y)/r.height*drag.v[3],drag.v[2],drag.v[3]]);});
      var end=function(){drag=null;svg.classList.remove('is-dragging');};svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end);
    }
    function renderConnMap(period) {
      var slot=container.querySelector('[data-fa-offer="map"]'),R=data.citiesRail;if(!slot)return;
      if(!R||!R.capitals||!R.mapPath){slot.innerHTML='<p class="fa-note">Sin posiciones de las capitales en esta edición.</p>';return;}
      var P=function(name){var c=R.capitals[capitalCode.get(name)];return c?[157.5+(c.location[0]+9.8)/14.5*445,(44.5-c.location[1])/9.5*360]:null;},key=function(c){return c.from+'|'+c.to;},num=function(v){return trainsText(v,period);},isFast=function(c){return c.av/c.trains>=.5;};
      var unit=period.kind==='day'?'Trenes':period.kind==='mean'?'Trenes / día':period.kind==='week'?'Trenes / semana':period.kind==='month'?'Trenes / mes':'Trenes / año',words=periodWords(period),origin=state.origin;
      var links=period.connections.filter(function(c){return c.trains>0&&P(c.from)&&P(c.to);}),max=Math.max.apply(null,links.map(function(c){return c.trains;}).concat(1)),nodes=new Map();
      links.forEach(function(c){[c.from,c.to].forEach(function(n){var g=nodes.get(n)||{name:n,trains:0,links:0};g.trains+=c.trains;g.links++;nodes.set(n,g);});});
      if(origin&&!nodes.has(origin))origin='';
      var nmax=Math.max.apply(null,Array.from(nodes.values()).map(function(n){return n.trains;}).concat(1)),mine=links.filter(function(c){return origin&&(c.from===origin||c.to===origin);}).sort(function(a,b){return b.trains-a.trains;}),near=new Set(mine.map(function(c){return c.from===origin?c.to:c.from;}));
      var wide=function(t){return .7+4.6*Math.sqrt(t/max);},touches=function(c){return c.from===origin||c.to===origin;};
      // Arco suave, siempre hacia el mismo lado: separa las relaciones que en línea recta quedarían una encima de otra.
      var arc=function(a,b){if(a[0]>b[0]){var t=a;a=b;b=t;}var dx=b[0]-a[0],dy=b[1]-a[1],k=.11;return 'M'+a[0].toFixed(1)+' '+a[1].toFixed(1)+'Q'+((a[0]+b[0])/2+dy*k).toFixed(1)+' '+((a[1]+b[1])/2-dx*k).toFixed(1)+' '+b[0].toFixed(1)+' '+b[1].toFixed(1);};
      var lines='',hits='';
      links.slice().sort(function(a,b){return (origin?touches(a)-touches(b):0)||a.trains-b.trains;}).forEach(function(c){var on=!origin||touches(c),d=arc(P(c.from),P(c.to));
        lines+='<path class="fa-net__link'+(isFast(c)?' is-fast':'')+(on?'':' fa-net__link--off')+'" data-k="'+esc(key(c))+'" data-a="'+esc(c.from)+'" data-b="'+esc(c.to)+'" d="'+d+'" stroke-width="'+(on?wide(c.trains):.6).toFixed(2)+'"></path>';
        if(!on)return;
        var tipData={t:shortName(c.from)+' ↔ '+shortName(c.to),r:[[cap1(words)+', ida y vuelta',num(c.trains)],['Por sentido',num(c.forward)+' + '+num(c.reverse)],['Alta velocidad o Avant',pct(c.av*100/c.trains)]]},v=viaOf(c.from,c.to);
        if(v){tipData.s=v.list;tipData.f=v.stops.length?'Paradas del recorrido más habitual ('+fmt(v.trains)+' de '+fmt(v.total)+' trenes de la semana'+(v.patterns>1?'; hay '+fmt(v.patterns)+' recorridos distintos':'')+'):':'Sin paradas intermedias en el recorrido más habitual ('+fmt(v.trains)+' de '+fmt(v.total)+' trenes de la semana).';}
        hits+='<path class="fa-net__hit" data-k="'+esc(key(c))+'" d="'+d+'" data-fa-tipcell="'+esc(JSON.stringify(tipData))+'"></path>';});
      // Etiquetas a 11 px reales sea cual sea el ancho. Se prueban ocho posiciones; la que pisa otra aparece al acercar el mapa.
      var mapWidth=Math.max(240,Math.min(900,slot.clientWidth-(slot.clientWidth>=880?320:0)-18)),fs=11*440/mapWidth,ranked=Array.from(nodes.values()).sort(function(a,b){return b.trains-a.trains;});
      var radius=function(n){return n.name===origin?6:1.6+3.4*Math.sqrt(n.trains/nmax);},taken=ranked.filter(function(n){return !origin||n.name===origin||near.has(n.name);}).map(function(n){var p=P(n.name),q=radius(n);return [p[0]-q,p[0]+q,p[1]-q,p[1]+q];});
      var order=origin?[nodes.get(origin)].concat(mine.map(function(c){return nodes.get(c.from===origin?c.to:c.from);})):ranked,texts='';
      order.forEach(function(n){
        var p=P(n.name),q=radius(n)+fs*.3,t=shortName(n.name),w=t.length*fs*.57,h=fs*.95,spots=[[q,h*.35,'start'],[-q,h*.35,'end'],[0,-q-fs*.15,'middle'],[0,q+h*.8,'middle'],[q*.7,-q*.6,'start'],[q*.7,q*.6+h*.7,'start'],[-q*.7,-q*.6,'end'],[-q*.7,q*.6+h*.7,'end']],spot=null;
        for(var i=0;i<spots.length&&!spot;i++){var s=spots[i],x0=p[0]+s[0]-(s[2]==='end'?w:s[2]==='middle'?w/2:0),b=[x0,x0+w,p[1]+s[1]-h*.8,p[1]+s[1]+h*.15];
          if(b[0]<MAP_BOX[0]||b[1]>MAP_BOX[0]+MAP_BOX[2]||b[2]<MAP_BOX[1])continue;
          if(!taken.some(function(o){return b[0]<o[1]&&b[1]>o[0]&&b[2]<o[3]&&b[3]>o[2];})){spot=s;taken.push(b);}}
        var extra=!spot;spot=spot||spots[0];texts+='<text class="fa-net__label'+(n.name===origin?' is-origin':'')+(extra?' is-extra':'')+'" x="'+(p[0]+spot[0]).toFixed(1)+'" y="'+(p[1]+spot[1]).toFixed(1)+'" text-anchor="'+spot[2]+'">'+esc(t)+'</text>';});
      var dots=ranked.slice().reverse().map(function(n){
        var p=P(n.name),on=!origin||n.name===origin||near.has(n.name),link=mine.find(function(c){return c.from===n.name||c.to===n.name;});
        var tipData={t:n.name,r:(origin&&n.name!==origin?[['Con '+shortName(origin),link?num(link.trains)+' '+words:'Sin tren directo']]:[]).concat([['Capitales sin transbordo',fmt(n.links)+' de '+fmt(nodes.size-1)],['Suma de sus conexiones',num(n.trains)+' '+words],['Estación de referencia',R.capitals[capitalCode.get(n.name)].station]]),f:n.name===origin?'':'Pulsa para verla como origen'};
        return '<circle class="fa-net__node'+(n.name===origin?' fa-net__node--origin':'')+(on?'':' fa-net__node--off')+'" data-n="'+esc(n.name)+'" data-fa-origin="'+esc(n.name)+'" cx="'+p[0].toFixed(1)+'" cy="'+p[1].toFixed(1)+'" r="'+radius(n).toFixed(1)+'" data-fa-tipcell="'+esc(JSON.stringify(tipData))+'"></circle>';}).join('');
      var halo=origin?'<circle class="fa-net__halo" cx="'+P(origin)[0].toFixed(1)+'" cy="'+P(origin)[1].toFixed(1)+'" r="9.5"></circle>':'';
      var top=links.slice().sort(function(a,b){return b.trains-a.trains;}),list=origin?mine:top,shown=list.slice(0,13),smax=shown.length?shown[0].trains:1,sumT=mine.reduce(function(a,c){return a+c.trains;},0),sumA=mine.reduce(function(a,c){return a+c.av;},0),fact=function(v,label){return '<div><dt>'+esc(label)+'</dt><dd>'+v+'</dd></div>';};
      var side='<aside class="fa-net__side" aria-label="'+esc(origin?'Destinos desde '+shortName(origin):'Conexiones con más trenes')+'"><p class="fa-net__side-title">'+esc(origin?'Desde '+shortName(origin):'Toda la red')+'</p><dl class="fa-net__facts">'+
        (origin?fact(fmt(mine.length)+' <small>de '+fmt(nodes.size-1)+'</small>','capitales sin transbordo')+fact(fmt(round(sumT)),words+', ida y vuelta')+fact(pct(sumT?sumA*100/sumT:null),'en alta velocidad o Avant')
          :fact(fmt(links.length),'conexiones directas')+fact(fmt(nodes.size),'capitales con tren')+fact(pct(links.length?links.filter(isFast).length*100/links.length:null),'de ellas, con mayoría de alta velocidad o Avant'))+'</dl>'+
        '<p class="fa-net__side-sub">'+(origin?'Destinos con más trenes':'Conexiones con más trenes')+'</p><ol class="fa-net__rank">'+shown.map(function(c){var other=origin&&c.from===origin?c.to:c.from;
          return '<li><button type="button" data-k="'+esc(key(c))+'" data-fa-origin="'+esc(other)+'" title="'+esc('Ver '+shortName(other)+' como origen')+'"><span class="fa-net__rank-name">'+esc(origin?shortName(other):shortName(c.from)+' – '+shortName(c.to))+'</span><span class="fa-net__rank-value">'+num(c.trains)+'</span><span class="fa-net__rank-bar'+(isFast(c)?' is-fast':'')+'" data-w="'+(c.trains/smax*100).toFixed(1)+'"></span></button></li>';}).join('')+'</ol>'+
        (list.length>shown.length?'<p class="fa-net__more">Y '+fmt(list.length-shown.length)+(origin?' destinos más, en la tarjeta «Desde el origen elegido».':' conexiones más.')+'</p>':'')+'</aside>';
      var steps=[max/20,max/4,max].map(function(v){var u=v>=1000?100:v>=100?10:1;return Math.max(1,Math.round(v/u)*u);}).filter(function(v,i,a){return a.indexOf(v)===i;});
      var legend='<ul class="fa-net__legend"><li><i class="is-fast" aria-hidden="true"></i>Mayoría de alta velocidad o Avant</li><li><i aria-hidden="true"></i>Mayoría de tren convencional</li><li class="fa-net__legend-size"><span>'+esc(cap1(words))+':</span>'+steps.map(function(v){return '<span><svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true"><line x1="6" x2="20" y1="6" y2="6" stroke-width="'+(wide(v)*mapWidth/440).toFixed(1)+'"></line></svg>'+fmt(v)+'</span>';}).join('')+'</li><li>Círculo: suma de trenes de la capital</li></ul>';
      var active=slot.getRootNode().activeElement,hadFocus=active&&slot.contains(active);
      slot.innerHTML='<div class="fa-net-layout"><div class="fa-plot fa-net-wrap"><div class="fa-net__zoom" role="group" aria-label="Zoom del mapa"><button type="button" class="fa-net__zoombtn" data-fa-zoom="in" aria-label="Acercar">+</button><button type="button" class="fa-net__zoombtn" data-fa-zoom="out" aria-label="Alejar">−</button><button type="button" class="fa-net__zoombtn fa-net__zoombtn--text" data-fa-zoom="reset">Ver toda España</button></div><svg class="fa-net'+(origin?' has-origin':'')+'" viewBox="165 20 440 340" role="img" aria-label="'+esc('Mapa de '+links.length+' conexiones directas entre '+nodes.size+' capitales'+(top[0]?'. La de más trenes: '+top[0].from+' – '+top[0].to+', '+num(top[0].trains)+' '+words:'')+(origin?'. Destacadas las '+mine.length+' de '+origin:'')+'. La tabla de datos de debajo contiene los mismos datos.')+'"><path class="fa-net__land" d="'+esc(R.mapPath)+'"></path>'+lines+hits+halo+dots+texts+'</svg>'+legend+'</div>'+side+'</div>'+
        source('<em>'+esc(period.note)+' · '+fmt(links.length)+' conexiones directas entre '+fmt(nodes.size)+' capitales, sin Cercanías. Los arcos muestran relaciones, no el trazado de la vía; al pasar por uno se ven las paradas de su recorrido más habitual. Zoom con los botones, doble clic o Ctrl + rueda; con zoom, arrastra para moverte.</em>')+
        access('connmap',['Capital',unit+' (suma de sus conexiones)','Capitales conectadas sin transbordo','Estación de referencia'],ranked.map(function(n){return '<tr>'+nameCell(n.name)+cell(fmt(round(n.trains)))+cell(fmt(n.links))+cell(esc(R.capitals[capitalCode.get(n.name)].station))+'</tr>';}),'Capitales del mapa de conectividad');
      sizeBars(slot);bindMapZoom(slot);slot.querySelector('.fa-net').style.setProperty('--fa-label',fs.toFixed(1)+'px');
      if(hadFocus){var first=slot.querySelector('.fa-net__rank button');if(first)first.focus({preventScroll:true});}
      exports.connmap=[['Capital',unit+' (suma de sus conexiones)','Capitales conectadas sin transbordo','Estación de referencia']].concat(ranked.map(function(n){return [n.name,Math.round(n.trains*10)/10,n.links,R.capitals[capitalCode.get(n.name)].station];}));
    }

    // Spearman: correlación de Pearson entre rangos (empates con rango medio). Mide asociación monótona, no causa.
    function spearman(xs, ys) {
      function ranks(v){var o=v.map(function(x,i){return [x,i];}).sort(function(a,b){return a[0]-b[0];}),r=new Array(v.length);for(var i=0;i<o.length;){var j=i;while(j+1<o.length&&o[j+1][0]===o[i][0])j++;for(var k=i;k<=j;k++)r[o[k][1]]=(i+j)/2+1;i=j+1;}return r;}
      if(xs.length<3)return null;var a=ranks(xs),b=ranks(ys),n=a.length,ma=a.reduce(function(s,x){return s+x;},0)/n,mb=b.reduce(function(s,x){return s+x;},0)/n,num=0,da=0,db=0;
      for(var i=0;i<n;i++){num+=(a[i]-ma)*(b[i]-mb);da+=(a[i]-ma)*(a[i]-ma);db+=(b[i]-mb)*(b[i]-mb);}return da&&db?num/Math.sqrt(da*db):null;
    }
    function renderCityRail(source0, q) {
      var slot=container.querySelector('[data-fa-city-rail]'),tslot=container.querySelector('[data-fa-city-rail-table]'),R=data.citiesRail;if(!slot)return;
      if(!R){slot.innerHTML='<p class="fa-note">Sin datos de estaciones por municipio en esta edición.</p>';tslot.innerHTML='';return;}
      var pub=new Map(source0.map(function(r){return [r.name,r.public];}));
      var rows=R.rows.map(function(r){return {name:r.name,label:placeName(r.name),population:r.population,stations:r.stations,calls:r.calls,destinations:r.destinations,networks:r.networks,per10k:r.population?r.calls/r.population*1e4:null,public:pub.get(r.name)};});
      var served=rows.filter(function(r){return r.stations>0;}),both=rows.filter(function(r){return numeric(r.per10k)&&numeric(r.public);});
      var rho=spearman(both.map(function(r){return r.per10k;}),both.map(function(r){return r.public;})),most=served.slice().sort(function(a,b){return b.destinations-a.destinations;})[0];
      var rhoText=!numeric(rho)?'—':dec2.format(rho);
      var kpis='<dl class="fa-stats fa-stats--4 fa-stats--plain">'+stat(fmt(served.length)+' de '+fmt(rows.length),'municipios con alguna estación con servicio')+stat(fmt(median(served.map(function(r){return r.per10k;})),true),'paradas por 10.000 habitantes (mediana, con estación)')+stat(most?fmt(most.destinations)+' · '+most.label:'—','más destinos directos sin transbordo')+stat(rhoText,'asociación entre paradas por habitante y uso del transporte público (Spearman, '+fmt(both.length)+' municipios)')+'</dl>';
      // Municipios en columnas por nivel de oferta, no en un eje continuo: la oferta va de 0,2 a 254 y uno de cada cinco no tiene
      // estación, así que en un eje los puntos se amontonan a la izquierda. Cortes fijos; dentro de cada columna la posición horizontal solo evita solapes.
      var groups=[['Sin estación',0,0],['Menos de 5',0,5],['5 a 10',5,10],['10 a 20',10,20],['20 a 40',20,40],['40 o más',40,Infinity]].map(function(d,i){var list=both.filter(function(r){return i?r.per10k>0&&r.per10k>=d[1]&&r.per10k<d[2]:r.per10k===0;});return {name:d[0],list:list,median:median(list.map(function(r){return r.public;}))};});
      var width=Math.max(280,Math.round(slot.clientWidth)-PLOT_INSET),narrow=width<620,L=narrow?30:46,T=narrow?46:52,B=narrow?56:62,height=narrow?400:460,ph=height-T-B,cw=(width-L-4)/groups.length;
      var ymax=Math.max(10,Math.ceil(Math.max.apply(null,both.map(function(r){return r.public;}).concat(10))/10)*10),Y=function(v){return T+ph-v/ymax*ph;},mid=function(i){return L+cw*(i+.5);};
      var popMax=Math.max.apply(null,both.map(function(r){return r.population||0;}))||1,radius=function(r){return (narrow?2.2:3.2)+(narrow?6:11)*Math.sqrt((r.population||0)/popMax);};
      var hits=q?both.filter(function(r){return norm(r.name).includes(q);}):[];
      var labelled=new Set((hits.length?hits.slice(0,6):both.slice().sort(function(a,b){return b.population-a.population;}).slice(0,narrow?2:5).concat(groups.filter(function(d){return d.list.length;}).map(function(d){return d.list.reduce(function(a,b){return b.public>a.public?b:a;});}))).map(function(r){return r.name;}));
      var g='';groups.forEach(function(d,i){if(i%2===0)g+='<rect class="fa-scatter__band" x="'+(L+cw*i).toFixed(1)+'" y="'+T+'" width="'+cw.toFixed(1)+'" height="'+ph+'"></rect>';});
      for(var yv=0;yv<=ymax;yv+=10)g+='<line class="fa-chart__grid" x1="'+L+'" x2="'+(width-4)+'" y1="'+Y(yv).toFixed(1)+'" y2="'+Y(yv).toFixed(1)+'"></line><text class="fa-chart__axis" x="'+(L-6)+'" y="'+(Y(yv)+4).toFixed(1)+'" text-anchor="end">'+yv+(narrow?'':' %')+'</text>';
      g+='<text class="fa-chart__axis" x="'+L+'" y="12">'+(narrow?'Mediana, % en transporte público':'Mediana de cada grupo, % que usa el transporte público')+'</text>';
      g+=groups.map(function(d,i){var words=narrow&&d.name.indexOf(' ')>0&&d.name.length>7?[d.name.slice(0,d.name.lastIndexOf(' ')),d.name.slice(d.name.lastIndexOf(' ')+1)]:[d.name];
        return '<text class="fa-scatter__median-value" x="'+mid(i).toFixed(1)+'" y="'+(T-14)+'" text-anchor="middle">'+(numeric(d.median)?narrow?pct1.format(d.median):pct(d.median):'—')+'</text>'+words.map(function(w,j){return '<text class="fa-scatter__group" x="'+mid(i).toFixed(1)+'" y="'+(T+ph+16+j*12)+'" text-anchor="middle">'+esc(w)+'</text>';}).join('')+(narrow?'':'<text class="fa-chart__axis" x="'+mid(i).toFixed(1)+'" y="'+(T+ph+32)+'" text-anchor="middle">'+d.list.length+' municipios</text>');}).join('');
      g+='<text class="fa-chart__axis" x="'+(L+(width-L)/2)+'" y="'+(height-6)+'" text-anchor="middle">'+(narrow?'Paradas de tren por 10.000 hab.':'Paradas de tren por 10.000 habitantes en un laborable')+'</text>';
      var dots='',names='',boxes=[],pending=[];
      groups.forEach(function(d,i){var put=[],half=cw/2-(narrow?1:4);
        d.list.slice().sort(function(a,b){return b.population-a.population;}).forEach(function(r){var R0=radius(r),y=Y(r.public),best=0,free=false;
          for(var o=0;o<=half-R0&&!free;o+=1)for(var sg=1;sg>=-1;sg-=2){var dx=o*sg;if(!put.some(function(c){return Math.hypot(c.x-dx,c.y-y)<c.r+R0+.8;})){best=dx;free=true;break;}}
          if(!free)best=((put.length*7)%Math.max(1,Math.floor(2*(half-R0))))-(half-R0);
          put.push({x:best,y:y,r:R0});var hit=labelled.has(r.name),x=mid(i)+best;
          var tipData={t:r.label,r:[['Población',fmt(r.population)],['Estaciones con servicio',fmt(r.stations)],['Paradas en un laborable',fmt(r.calls)],['Paradas por 10.000 hab.',fmt(r.per10k,true)],['Destinos directos',fmt(r.destinations)],['Transporte público 2021',pct(r.public)]]};
          dots+='<circle class="fa-scatter__dot'+(hit?' fa-scatter__dot--hit':hits.length?' fa-scatter__dot--dim':'')+'" cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="'+R0.toFixed(1)+'" data-fa-tipcell="'+esc(JSON.stringify(tipData))+'"></circle>';
          if(hit){pending.push({r:r,x:x,y:y,R0:R0});boxes.push([x-R0,x+R0,y-R0,y+R0]);}});});
      pending.forEach(function(d){var r=d.r,x=d.x,y=d.y,R0=d.R0,w=r.label.length*(narrow?5.4:6.2)+4,opts=[[R0+4,4,'start'],[-R0-4,4,'end'],[0,-R0-5,'middle'],[0,R0+13,'middle']];
          for(var k=0;k<opts.length;k++){var p=opts[k],x0=x+p[0]-(p[2]==='end'?w:p[2]==='middle'?w/2:0),bx=[x0,x0+w,y+p[1]-10,y+p[1]+3];if(x0<L||bx[1]>width-2||bx[2]<T-6||boxes.some(function(c){return bx[0]<c[1]&&bx[1]>c[0]&&bx[2]<c[3]&&bx[3]>c[2];}))continue;
            boxes.push(bx);names+='<text class="fa-scatter__label" x="'+(x+p[0]).toFixed(1)+'" y="'+(y+p[1]).toFixed(1)+'" text-anchor="'+p[2]+'">'+esc(r.label)+'</text>';break;}});
      var medians=groups.map(function(d,i){return numeric(d.median)?'<line class="fa-scatter__median" x1="'+(L+cw*i+3).toFixed(1)+'" x2="'+(L+cw*(i+1)-3).toFixed(1)+'" y1="'+Y(d.median).toFixed(1)+'" y2="'+Y(d.median).toFixed(1)+'"></line>':'';}).join('');
      var few=both.filter(function(r){return r.per10k>0&&r.per10k<20;}),many=both.filter(function(r){return r.per10k>=20;}),mf=median(few.map(function(r){return r.public;})),mm=median(many.map(function(r){return r.public;}));
      var insight=numeric(mf)&&numeric(mm)?'<p class="fa-insight">Con <strong>20 paradas o más</strong> por cada 10.000 habitantes, la mediana de uso del transporte público es del <strong>'+pct(mm)+'</strong> ('+many.length+' municipios); con menos de 20, del '+pct(mf)+' ('+few.length+'). '+(numeric(groups[0].median)?'Los '+groups[0].list.length+' sin estación quedan en el '+pct(groups[0].median)+': el dato también cuenta el autobús y el metro.':'')+'</p>':'';
      var plot='<h5>¿Más trenes por habitante, más uso del transporte público?</h5>'+insight+'<div class="fa-plot"><p class="fa-scatter__key"><i aria-hidden="true"></i>un municipio (a más población, punto más grande) <i class="is-median" aria-hidden="true"></i>mediana del grupo</p><svg class="fa-scatter" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+esc('Uso del transporte público en '+both.length+' municipios agrupados por paradas de tren por 10.000 habitantes. Medianas: '+groups.map(function(d){return d.name+', '+pct(d.median);}).join('; ')+'. Asociación de Spearman '+rhoText+'. La tabla siguiente contiene los mismos datos.')+'">'+g+dots+medians+names+'</svg></div>';
      var key=state.cityRail,list=rows.filter(function(r){return !q||norm(r.name).includes(q);}).sort(function(a,b){return (numeric(b[key])?b[key]:-1)-(numeric(a[key])?a[key]:-1)||a.label.localeCompare(b.label,'es');});
      var tbl=table(['Municipio','Población','Estaciones','Paradas (laborable)','Por 10.000 hab.','Destinos directos','Transporte público 2021'],list.slice(0,state.cityAll?Infinity:15).map(function(r){return '<tr>'+nameCell(r.label,r.networks.length?r.networks.join(', '):'Sin estación con servicio')+cell(fmt(r.population))+cell(fmt(r.stations))+cell(fmt(r.calls))+cell(fmt(r.per10k,true))+cell(fmt(r.destinations))+cell(pct(r.public))+'</tr>';}),'Ferrocarril por municipio');
      var days=R.scheduleDays.map(function(d){var p=d.split(' · ');return p[0]+' '+shortDay(p[1]);}).join('; ');
      slot.innerHTML=kpis+plot;tslot.innerHTML=tbl+source('<em>Estaciones, paradas y destinos: catálogo de estaciones del manual ('+esc(R.catalogUpdated)+'; red estatal y redes autonómicas, sin metro, tranvía ni autobús), laborable de referencia de cada red ('+esc(days)+'). Cada estación se asigna al municipio cuyo término del INE la contiene; los cortes de los grupos son fijos y la posición horizontal dentro de cada columna solo evita que los puntos se tapen. El corte de 20 paradas del texto se ha elegido al ver los datos: describe esta muestra, no es un umbral demostrado. Una parada es un tren que para en una estación: el que para en dos estaciones del municipio cuenta dos veces. Población: INE, 1 de enero de '+esc(R.populationDate.slice(0,4))+'. Transporte público: ECEPOV 2021, '+esc(state.citySex.toLowerCase())+' · '+esc(state.cityAge.toLowerCase())+'; incluye autobús y metro. Asociación no es causa: el tamaño y la densidad de la ciudad pueden explicar a la vez más trenes y más transporte público. '+Math.min(list.length,state.cityAll?Infinity:15)+' de '+list.length+' municipios.</em>')+exportButton('ciudades-tren');
      exports['ciudades-tren']=[['Municipio','Código INE','Población','Estaciones con servicio','Paradas en un laborable','Paradas por 10.000 hab.','Destinos directos','Redes','% transporte público 2021']].concat(rows.map(function(r){var o=R.rows.find(function(x){return x.name===r.name;});return [r.label,o.code,r.population,r.stations,r.calls,numeric(r.per10k)?Math.round(r.per10k*100)/100:'',r.destinations,r.networks.join(' / '),numeric(r.public)?r.public:''];}));
    }

    /* ── Retrasos ahora ── */
    function renderLive() {
      var slot=container.querySelector('[data-fa-live]'),status=container.querySelector('[data-fa-live-status]'),refresh=container.querySelector('[data-fa-refresh]');
      if(!opts.request){refresh.disabled=true;status.textContent='La consulta actual está disponible en la versión en línea del manual.';slot.innerHTML='<p class="fa-note"><a href="https://borjamora.es/area-privada.html#/estudio" target="_blank" rel="noopener">Abrir el manual en línea para consultar los retrasos actuales ↗</a></p>';return;}
      refresh.disabled=false;refresh.setAttribute('aria-disabled',String(inFlight));refresh.setAttribute('aria-busy',String(inFlight));
      if(!snapshot){status.textContent=liveError || (inFlight?'Consultando Renfe…':'La consulta se activa al llegar a este panel.');slot.innerHTML='';return;}
      var result=currentRows(snapshot,data.live),threshold=Number(state.liveThreshold),q=norm(state.liveQuery),rows=result.rows.filter(function(r){return (!state.liveFamily||r.family===state.liveFamily)&&(!q||norm(r.product+' '+r.line+' '+r.number).includes(q));});
      if(!result.available){status.textContent='Renfe no ha proporcionado datos actuales válidos. Pulsa Actualizar para reintentar.';slot.innerHTML='';return;}
      var known=rows.filter(function(r){return numeric(r.seconds);}),late=known.filter(function(r){return r.seconds>=threshold*60;}),mean=known.length?known.reduce(function(a,r){return a+r.seconds;},0)/known.length/60:null;
      var stamps=result.stamps.map(function(s){return new Intl.DateTimeFormat('es-ES',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Europe/Madrid'}).format(new Date(s*1000));}).join(' / ');
      var missing=['national','commuter'].filter(function(k){return !snapshot.sources[k]||snapshot.sources[k].status!=='ok';}).map(function(k){return k==='national'?'AV, larga y media distancia':'Cercanías';});
      status.textContent=(liveError?'No se ha podido actualizar. Se conserva la consulta anterior. ':'')+(result.available<2?'Cobertura parcial: sin datos actuales de '+missing.join(' y ')+'. ':'')+'Hora de los feeds de Renfe: '+stamps+'. Actualización cada minuto mientras este panel está visible.';
      function grouped(key,title){var groups=aggregate(rows,key,threshold),shown=state.liveAll?groups:groups.slice(0,10);exports['actual-'+key]=[['Consulta','Grupo','Servicios conciliados','Con demora informada','Demora >= '+threshold+' min','Porcentaje sobre los que tienen dato','Demora media estimada (min)']].concat(groups.map(function(g){return [snapshot.fetchedAt,g.name,g.total,g.known,g.known?g.late:null,g.percent,g.mean];}));return '<section class="fa-live-group"><h5>'+title+'</h5>'+table(['Grupo','Retrasos ≥ '+threshold+' min','Demora media'],shown.map(function(g){return '<tr>'+nameCell(g.name,fmt(g.known)+' con dato de '+fmt(g.total)+' observados')+cell(g.known?fmt(g.late):'—',fmt(g.percent,true)+(numeric(g.percent)?' %':''))+cell(fmt(g.mean,true)+(numeric(g.mean)?' min':''))+'</tr>';}),title) +exportButton('actual-'+key)+'</section>';}
      var worst=known.slice().sort(function(a,b){return b.seconds-a.seconds;}).slice(0,state.liveAll?100:10);
      slot.innerHTML='<dl class="fa-stats">'+stat(fmt(rows.length),'servicios conciliados en esta consulta')+stat(known.length?fmt(late.length):'—','con demora estimada ≥ '+threshold+' min')+stat(numeric(mean)?fmt(mean,true)+' min':'—','demora estimada media con dato')+'</dl><p class="fa-note">'+fmt(known.length)+' de '+fmt(rows.length)+' servicios conciliados tienen demora informada. Sin conciliar con el horario: '+fmt(result.unmatched)+'. Autobuses excluidos: '+fmt(result.buses)+'. AV, larga y media distancia: servicios de hoy del feed, que pueden haber finalizado. Cercanías: posiciones recientes. Las demoras ausentes no se cuentan como puntualidad.</p><button class="ferro-home__button" type="button" data-fa-toggle="liveAll">'+(state.liveAll?'Mostrar los diez primeros':'Ampliar las tablas')+'</button><div class="fa-grid fa-grid--inner">'+grouped('product','Por producto')+grouped('line','Por línea')+'</div><h5>Los que llevan más retraso</h5><p class="fa-note">Último retraso estimado comunicado; no equivale a una llegada definitiva.</p>'+table(['Tren y producto','Relación','Demora estimada'],worst.map(function(r){return '<tr>'+nameCell(r.number,r.product)+cell(esc(r.line),r.stop?'Referencia: '+esc(r.stop):'')+cell(fmt(r.seconds/60,true)+' min')+'</tr>';}),'Trenes con más retraso estimado en la consulta actual')+
        source('<em>'+link('Renfe Data','https://data.renfe.com/')+' · tiempo real, CC BY 4.0 · Origen de los datos: Renfe Operadora. Esta consulta no se guarda: el histórico de arriba lo acumula la tarea programada.</em>');
    }
    function refreshLive() {if(!alive||!opts.request||inFlight)return;inFlight=true;liveError='';renderLive();opts.request('/functions/v1/teleindicador?delays=1').then(function(value){if(!alive)return;if(!value||value.version!==1||!value.sources)throw new Error('Respuesta no válida');snapshot=value;}).catch(function(){if(alive)liveError='No se ha podido consultar Renfe. Pulsa Actualizar para reintentar.';}).finally(function(){if(!alive)return;inFlight=false;renderLive();});}

    /* ── Eventos ── */
    function onControl(event) {
      var input=event.target;if(!input.matches('[data-fa-control]'))return;if(event.type==='input'&&input.tagName==='SELECT'||event.type==='change'&&input.tagName!=='SELECT')return;
      var key=input.dataset.faControl,value=input.value;
      if(key.startsWith('range:')){state.ranges[key.slice(6)]=value;renderChart(key.slice(6));return;}
      if(key.startsWith('mode:')){state.modes[key.slice(5)]=value;renderChart(key.slice(5));return;}
      state[key]=value;
      if(key==='countryYear')renderCountry();else if(key==='airSeries')renderChart('air');else if(key==='airShow')renderChart('airtypes');else if(key==='airView'||key==='airCorridor'){var ctl=container.querySelector('[data-fa-air-ctl]');ctl.innerHTML=airControls();renderChart('air');var back=ctl.querySelector('[data-fa-control="'+key+'"]');if(back)back.focus({preventScroll:true});}else if(key==='hsMeasure')renderChart('highspeed');else if(key==='passMode')renderChart('passengers');
      else if(key.startsWith('px'))renderPassengers();else if(key==='offerPeriod'||key==='offerQuery'||key==='origin')updateOffer();else if(key==='matrixSort'||key==='matrixMode')renderMatrix(offerPeriod());else if(key==='hourFamily')renderHours();
      else if(key==='monthlyThreshold')renderChart('punctuality');else if(key.startsWith('monthly'))renderMonthly();else if(key==='heatMonth')renderDayHeat();
      else if(key.startsWith('hist')){if(key!=='histYear')state.histDay='';renderHistory();}else if(key.startsWith('city'))renderCities();else if(key.startsWith('live'))renderLive();
    }
    function onClick(event) {
      var pick=event.target.closest('[data-fa-origin]'),grid=event.target.closest('[data-fa-mx]');
      if(pick){setOrigin(pick.getAttribute('data-fa-origin'));return;}
      if(grid){var cellAt=matrixAt(grid,event);if(cellAt&&cellAt.i>=0&&cellAt.j>=0){if(event.pointerType==='touch')matrixCell(grid,cellAt.i,cellAt.j,event.clientX,event.clientY);else setOrigin(grid.__geo.m.nodes[cellAt.i].name);}return;}
      var button=event.target.closest('button');if(!button||!container.contains(button))return;
      if(button.hasAttribute('data-fa-refresh'))refreshLive();
      if(button.hasAttribute('data-fa-clear')){state.origin='';state.offerQuery='';updateOffer();container.querySelector('[data-fa-control="origin"]').focus({preventScroll:true});}
      if(button.dataset.faMore)openAct(button.dataset.faMore,button.getAttribute('aria-expanded')!=='true');
      if(button.dataset.faGoto){var dest=container.querySelector('#fa-title-'+button.dataset.faGoto);dest=dest&&dest.closest('.fa-card');var fold=dest&&dest.closest('.fa-more');if(fold&&fold.hidden)openAct(fold.id.replace('fa-more-',''),true);if(dest){dest.setAttribute('tabindex','-1');dest.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});dest.focus({preventScroll:true});}}
      if(button.dataset.faSort){state.monthlySort=button.dataset.faSort;renderMonthly();var again=container.querySelector('[data-fa-sort="'+button.dataset.faSort+'"]');if(again)again.focus({preventScroll:true});}
      if(button.dataset.faDecompPick){state.monthlyDecomp=button.dataset.faDecompPick;container.querySelector('[data-fa-control="monthlyDecomp"]').value=state.monthlyDecomp;renderDecomp();container.querySelector('[data-fa-decomp-pick="'+state.monthlyDecomp+'"]').focus({preventScroll:true});}
      if(button.dataset.faHistday){state.histDay=state.histDay===button.dataset.faHistday?'':button.dataset.faHistday;renderHistory();var b=container.querySelector('[data-fa-histday="'+state.histDay+'"]');if(b)b.focus({preventScroll:true});}
      if(button.dataset.faToggle){var key=button.dataset.faToggle;state[key]=!state[key];if(key==='offerAll'){button.textContent=state[key]?'Mostrar los diez primeros':'Mostrar todas';updateOffer();}if(key==='cityAll'){button.textContent=state[key]?'Mostrar los diez primeros':'Mostrar todos';renderCities();}if(key==='liveAll'){renderLive();container.querySelector('[data-fa-toggle="liveAll"]').focus({preventScroll:true});}}
      if(button.dataset.faExport){var rows=exports[button.dataset.faExport];if(!rows)return;var csv='﻿'+rows.map(function(row){return row.map(function(v){var s=v==null?'':String(v);if(typeof v==='string'&&/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}).join(';');}).join('\r\n'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');urls.add(url);a.href=url;a.download='ferrocarril-'+button.dataset.faExport+'.csv';a.click();setTimeout(function(){URL.revokeObjectURL(url);urls.delete(url);},1000);}}
    function cellTip(el, x, y) { try{var o=JSON.parse(el.dataset.faTipcell);showTip(tipHTML(o.t,o.r.map(function(r){return tipRow('',r[0],r[1]);}),o.f)+(o.s?'<ol class="fa-tip__stops">'+o.s.map(function(n,i){return '<li'+(i===0||i===o.s.length-1?' class="is-end"':'')+'>'+esc(n)+'</li>';}).join('')+'</ol>':''),x,y,el);}catch(e){hideTip();} }
    function onPointer(event) {
      var mx=event.target.closest&&event.target.closest('[data-fa-mx]');
      if(mx){var hit=matrixAt(mx,event);if(hit)matrixCell(mx,hit.i,hit.j,event.clientX,event.clientY);return;}
      var target=event.target.closest('[data-fa-chart]');
      if(target){var svg=target.querySelector('svg'),box=svg.getBoundingClientRect(),m=charts[target.dataset.faChart];if(m){var at=((event.clientX-box.left)/box.width*m.width-m.left)/m.plotWidth;activateChart(m.id,Math.round(Math.max(0,Math.min(1,at))*(m.points.length-1)),{x:event.clientX,y:event.clientY});}return;}
      var c=event.target.closest('[data-fa-tipcell]');if(c){cellTip(c,event.clientX,event.clientY);return;}
      var bar=event.target.closest('[data-fa-bar]');if(bar&&charts.__bars){var r=charts.__bars.rows.find(function(x){return x.code===bar.dataset.faBar;}),eu=charts.__bars.euMean;if(r){showTip(tipHTML(r.name+' · '+state.countryYear,[tipRow(r.code==='ES'?'fa-swatch-0':'fa-swatch-bar','Viajes por habitante',fmt(r.value,true)),tipRow('','Puesto',r.rank+' de '+charts.__bars.rows.length)].concat(numeric(eu)?[tipRow('fa-swatch-1','Frente a la media UE-27',signed.format(r.value-eu),signed.format((r.value-eu)/eu*100)+' %')]:[])),event.clientX,event.clientY,bar);}return;}
      hideTip();
    }
    function onLeave(event) { if(!event.relatedTarget || !root.contains(event.relatedTarget))hideTip(); }
    function onOut(event) { var from=event.target.closest&&event.target.closest('[data-fa-chart],[data-fa-tipcell],[data-fa-bar],[data-fa-mx]');if(from&&!(event.relatedTarget&&from.contains(event.relatedTarget))){if(from.matches('[data-fa-mx]'))matrixCell(from,-1,-1);hideTip();var ch=from.matches('[data-fa-chart]')&&charts[from.dataset.faChart];if(ch)from.querySelectorAll('[data-fa-dot]').forEach(function(d){d.setAttribute('visibility','hidden');});} }
    function onKey(event) {
      if(event.key==='Escape'){hideTip();return;}
      var mx=event.target.closest('[data-fa-mx]');
      if(mx&&mx.__geo){var g=mx.__geo,o=Math.max(0,g.m.nodes.findIndex(function(x){return x.name===state.origin;})),p=mx.__at||{i:o,j:-1},step={ArrowLeft:[0,-1],ArrowRight:[0,1],ArrowUp:[-1,0],ArrowDown:[1,0]}[event.key];
        if(event.key==='Enter'&&mx.__at){event.preventDefault();setOrigin(mx.__at.name);return;}
        if(step){event.preventDefault();var ni=Math.max(0,Math.min(g.n-1,p.i+step[0])),nj=Math.max(0,Math.min(g.n-1,p.j+step[1])),wrap=mx.querySelector('.fa-mx__scroll'),cx=g.X(nj);
          if(cx<wrap.scrollLeft)wrap.scrollLeft=cx-20;else if(cx+g.cw>wrap.scrollLeft+wrap.clientWidth)wrap.scrollLeft=cx+g.cw-wrap.clientWidth+20;
          var b=mx.querySelector('.fa-mx__body').getBoundingClientRect();matrixCell(mx,ni,nj,b.left+cx+g.cw,b.top+g.Y(ni));}
        return;}
      var target=event.target.closest('[data-fa-chart]');if(!target)return;var m=charts[target.dataset.faChart],keys={ArrowLeft:m.active-1,ArrowRight:m.active+1,Home:0,End:m.points.length-1};
      if(Object.hasOwn(keys,event.key)){event.preventDefault();var svg=target.querySelector('svg').getBoundingClientRect(),i=Math.max(0,Math.min(m.points.length-1,keys[event.key]));activateChart(m.id,i,{x:svg.left+m.x(i)/m.width*svg.width,y:svg.top+svg.height*.3});}
    }
    function onBlur(event) { if(event.target.closest&&event.target.closest('[data-fa-chart],[data-fa-mx]'))hideTip(); }
    container.addEventListener('change',onControl);container.addEventListener('input',onControl);container.addEventListener('click',onClick);container.addEventListener('pointermove',onPointer);container.addEventListener('pointerout',onOut);container.addEventListener('pointerleave',onLeave);container.addEventListener('keydown',onKey);container.addEventListener('focusout',onBlur);
    renderCountry();['highspeed','passengers','services','air'].concat(data.aena&&data.ine.air_islands?['airtypes']:[]).forEach(renderChart);renderPassengers();renderOffer();renderOperators();renderMonthly();renderCities();renderLive();renderHistory();renderDayHeat();renderSummary();renderConclusions();renderMessages();
    // La tabla de rutas (≈ 0,8 MB) y el histórico se piden al acercarse a «Oferta y conectividad».
    var lazy=null;if(global.IntersectionObserver){lazy=new IntersectionObserver(function(entries){if(entries.some(function(e){return e.isIntersecting;})){lazy.disconnect();lazy=null;loadRoutes();}},{rootMargin:'600px'});lazy.observe(zone2);}else loadRoutes();
    function onVisibility(){if(document.visibilityState==='visible'&&liveVisible)refreshLive();}
    document.addEventListener('visibilitychange',onVisibility);
    if(global.ResizeObserver){lastWidth=container.clientWidth;resizeObserver=new ResizeObserver(function(){var width=container.clientWidth;if(Math.abs(width-lastWidth)<1)return;lastWidth=width;cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(function(){if(alive)redrawAll();});});resizeObserver.observe(container);}
    if(opts.request){var liveCard=container.querySelector('[aria-labelledby="fa-title-current"]');if(global.IntersectionObserver){observer=new IntersectionObserver(function(entries){liveVisible=entries.some(function(e){return e.isIntersecting;});if(liveVisible&&!snapshot)refreshLive();},{rootMargin:'300px'});observer.observe(liveCard);}else{liveVisible=true;refreshLive();}timer=setInterval(function(){if(liveVisible&&document.visibilityState==='visible')refreshLive();},60000);}
    container.setAttribute('aria-busy','false');
    var controller={destroy:function(){alive=false;clearInterval(timer);cancelAnimationFrame(resizeFrame);if(observer)observer.disconnect();if(lazy)lazy.disconnect();if(resizeObserver)resizeObserver.disconnect();document.removeEventListener('visibilitychange',onVisibility);container.removeEventListener('change',onControl);container.removeEventListener('input',onControl);container.removeEventListener('click',onClick);container.removeEventListener('pointermove',onPointer);container.removeEventListener('pointerout',onOut);container.removeEventListener('pointerleave',onLeave);container.removeEventListener('keydown',onKey);container.removeEventListener('focusout',onBlur);urls.forEach(function(url){URL.revokeObjectURL(url);});delete container.__ferroAnalysis;}};container.__ferroAnalysis=controller;return controller;
  }
  var api={mount:mount,yearly:yearly,quarterly:quarterly,currentRows:currentRows,aggregate:aggregate,isoWeek:isoWeek,historyRows:historyRows,historyTotals:historyTotals,historyRanking:historyRanking};global.FerroAnalysis=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
