/* Horarios de las variantes ya trazadas del atlas. Emparejar paradas y permisos exactos evita
   asignar horas de otro ramal. Los recorridos nuevos quedan contabilizados para su conciliación. */
import {createHash} from 'node:crypto';
import {serviceDays,minutes} from './gtfs.mjs';

const brand=s=>String(s||'').trim().toUpperCase().replace(/\s+/g,' ')
  .replace(/^ALVIA$/,'INTERCITY').replace(/^(MEDIA DISTANCIA|MD)$/,'REGIONAL').replace(/^EUROMED$/,'AVE EUROMED');
export const scheduleKey=(source,name,calls)=>JSON.stringify([source,brand(name),calls.map(c=>[c.s,Boolean(c.p),Boolean(c.d)])]);
const dayNumber=iso=>Date.parse(iso+'T00:00:00Z')/864e5;
const iso=n=>new Date(n*864e5).toISOString().slice(0,10);

export function buildTimetable(services,feeds,previous,sourceMeta={}){
  const variants=new Map(),matched=[],coverage={},parents={},transfers=[],allDates=new Set();
  for(const v of services.variants){
    const key=scheduleKey(v.source,v.published_brand,v.calls);
    if(!variants.has(key))variants.set(key,[]);
    variants.get(key).push(v);
  }
  for(const [source,g] of Object.entries(feeds)){
    const days=serviceDays(g),routes=new Map(g.routes.map(r=>[r.route_id,r])),seq=new Map(),st=g.stop_times;
    const stat=coverage[source]={matched:0,unmatched:0,ambiguous:0};
    for(const s of g.stops)if(s.parent_station)parents[source+':'+s.stop_id]=source+':'+s.parent_station;
    for(let i=0;i<st.trip_id.length;i++){
      const pickup=st.pickup_type?.[i]||'0',dropoff=st.drop_off_type?.[i]||'0';
      if(pickup==='1'&&dropoff==='1')continue;
      const call={s:source+':'+st.stop_id[i],p:pickup==='1',d:dropoff==='1',
        seq:+st.stop_sequence[i],arr:minutes(st.arrival_time[i]||st.departure_time[i]),dep:minutes(st.departure_time[i]||st.arrival_time[i])};
      if(!seq.has(st.trip_id[i]))seq.set(st.trip_id[i],[]);
      seq.get(st.trip_id[i]).push(call);
    }
    for(const trip of g.trips){
      const dates=days.get(trip.service_id);if(!dates?.size)continue;
      const route=routes.get(trip.route_id),calls=seq.get(trip.trip_id);
      if(!route||!calls||calls.length<2){stat.unmatched++;continue;}
      calls.sort((a,b)=>a.seq-b.seq);
      const options=variants.get(scheduleKey(source,route.route_short_name||route.route_long_name,calls))||[];
      if(options.length!==1){stat[options.length?'ambiguous':'unmatched']++;continue;}
      // Horas imposibles (sale antes de llegar o llega antes de salir de la anterior): error de la fuente en ese viaje.
      // Se descarta y se cuenta, sin detener la actualización (p. ej. el 15045 de enero de 2027, que «sale» de 73100 a las
      // 19:59 tras llegar a las 18:57 y llega a la siguiente a las 19:02).
      if(calls.some((c,i)=>!Number.isFinite(c.arr)||!Number.isFinite(c.dep)||c.dep<c.arr||(i&&c.arr<calls[i-1].dep))){stat.incoherent=(stat.incoherent||0)+1;(stat.incoherent_trips||=[]).push(trip.trip_id);continue;}
      const t0=calls[0].dep,profile=[];
      for(let i=1;i<calls.length;i++){profile.push(calls[i].arr-t0);if(i<calls.length-1)profile.push(calls[i].dep-t0);}
      matched.push({vid:options[0].id,t0,profile,dates,number:trip.trip_short_name||null,
        trip:source+':'+trip.trip_id,route:source+':'+trip.route_id});
      for(const d of dates)allDates.add(d);
      stat.matched++;
    }
    if(services.variants.some(v=>v.source===source)&&!stat.matched)throw new Error(source+': ninguna variante del atlas coincide con las paradas del GTFS');
    const dates=[...days.values()].flatMap(d=>[...d]).sort();
    stat.from=dates[0]||null;stat.to=dates.at(-1)||null;
    for(const r of g.transfers||[]){
      const type=Number(r.transfer_type||0),raw=r.min_transfer_time;
      if(!Number.isInteger(type)||type<0||type>5)throw new Error('Tipo de transbordo GTFS inválido');
      const seconds=raw===''||raw==null?null:Number(raw);
      if((seconds!==null&&(!Number.isFinite(seconds)||seconds<0))||(type===2&&seconds===null))throw new Error('Tiempo de transbordo GTFS inválido');
      const item={type,source};
      for(const [field,key] of [['from_stop_id','from'],['to_stop_id','to'],['from_trip_id','fromTrip'],['to_trip_id','toTrip'],['from_route_id','fromRoute'],['to_route_id','toRoute']])if(r[field])item[key]=source+':'+r[field];
      if(seconds!==null)item.minutes=seconds/60;
      if(type<=3&&(!item.from||!item.to))throw new Error('Transbordo sin sus dos paradas');
      transfers.push(item);
    }
  }
  // El PDF de OUIGO conserva su edición, calendario y límites originales; no se prolonga su vigencia.
  const ouigo=[];
  for(const [sids,t0,p,cal,assumed] of previous?.ouigo||[]){
    if(!sids.every(s=>services.stations[s]))throw new Error('El horario OUIGO referencia una estación que ya no existe');
    const bits=Buffer.from(previous.days[cal],'base64'),dates=new Set(),first=dayNumber(previous.meta.start),last=dayNumber(previous.meta.end);
    for(let k=0;k<bits.length*8&&first+k<=last;k++)if(bits[k>>3]&(1<<(k&7))){const d=iso(first+k);dates.add(d);allDates.add(d);}
    if(dates.size)ouigo.push({sids,t0,profile:previous.patterns[p],dates,assumed});
  }
  if(!allDates.size)throw new Error('No hay días con servicio para el horario');
  const ordered=[...allDates].sort(),start=ordered[0],end=ordered.at(-1),span=dayNumber(end)-dayNumber(start)+1;
  const days=[],patterns=[],dayIndex=new Map(),patternIndex=new Map(),trips={},calls={};
  const calendar=dates=>{
    const bytes=Buffer.alloc(Math.ceil(span/8));
    for(const date of dates){const k=dayNumber(date)-dayNumber(start);if(k>=0&&k<span)bytes[k>>3]|=1<<(k&7);}
    const key=bytes.toString('base64');if(!dayIndex.has(key)){dayIndex.set(key,days.length);days.push(key);}return dayIndex.get(key);
  };
  const pattern=p=>{const key=JSON.stringify(p);if(!patternIndex.has(key)){patternIndex.set(key,patterns.length);patterns.push(p);}return patternIndex.get(key);};
  for(const r of matched){
    (trips[r.vid]??=[]).push([r.t0,pattern(r.profile),calendar(r.dates),r.number,r.trip,r.route]);
    if(!calls[r.vid]){const v=services.variants.find(v=>v.id===r.vid);calls[r.vid]=v.calls.map(c=>[c.s,c.p?1:0,c.d?1:0]);}
  }
  for(const runs of Object.values(trips))runs.sort((a,b)=>a[0]-b[0]||a[4].localeCompare(b[4]));
  const sources={},editions={};
  for(const source of Object.keys(feeds)){
    const meta=sourceMeta[source]||{};
    sources[source]='GTFS Renfe · '+(meta.downloaded?.slice(0,10)||'edición local');
    editions[source]={sha256:meta.sha256||null,downloaded:meta.downloaded||null,url:meta.url||null};
  }
  if(ouigo.length)sources.ouigo=previous.meta.sources.ouigo;
  return {meta:{start,end,sources,editions,coverage,ouigo_end:previous?.meta.ouigo_end||null,
    note:'Horarios de las variantes con paradas y permisos reconciliados; los recorridos nuevos requieren integrarse en el atlas.'},
    days,patterns,trips,calls,parents,transfers,ouigo:ouigo.map(r=>[r.sids,r.t0,pattern(r.profile),calendar(r.dates),r.assumed||0])};
}

export const fingerprint=bytes=>createHash('sha256').update(bytes).digest('hex');
