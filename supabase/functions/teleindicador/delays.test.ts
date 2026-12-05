import { createCurrentReader, normalizeCurrent, normalizeToday } from './delays.ts';
const equal=(actual:unknown,expected:unknown)=>{if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(JSON.stringify({actual,expected}));};
const now=Date.parse('2026-12-05T12:00:00Z')/1000;
const feed=(entity:any[],stamp=now)=>({header:{timestamp:String(stamp)},entity});
const position=(trip:string,stamp=now)=>({vehicle:{trip:{tripId:trip},timestamp:stamp,vehicle:{label:trip}}});
const update=(trip:string,delay?:number)=>({tripUpdate:{trip:{tripId:trip},...(delay===undefined?{}:{delay})}});

Deno.test('La demora cero es un dato y la ausencia queda sin dato',()=>{
 const d=normalizeCurrent(feed([update('a',0),update('b')]),feed([position('a'),position('b')]),now);
 equal(d.active,2);equal(d.withDelay,1);equal(d.observations.map(o=>o.seconds),[0,null]);
});
Deno.test('Posiciones antiguas y cancelados no se cuentan como circulación reciente',()=>{
 const cancelled={tripUpdate:{trip:{tripId:'c',scheduleRelationship:'CANCELED'},delay:900}};
 const d=normalizeCurrent(feed([update('a',120),cancelled]),feed([position('a',now-601),position('c')]),now);
 equal(d.observations,[]);equal(d.active,0);
});
Deno.test('No se toma el máximo histórico de una parada como retraso actual',()=>{
 const d=normalizeCurrent(feed([{tripUpdate:{trip:{tripId:'a'},delay:0,stopTimeUpdate:[{stopId:'x',arrival:{delay:1800,time:now-600}}]}}]),feed([position('a')]),now);
 equal(d.observations[0].seconds,0);
 const p=normalizeCurrent(feed([{tripUpdate:{trip:{tripId:'a'},stopTimeUpdate:[{stopId:'x',arrival:{delay:1800,time:now-600}},{stopId:'y',arrival:{delay:60,time:now+5}}]}}]),feed([position('a')]),now);
 equal(p.observations[0].seconds,60);
});
Deno.test('Los identificadores repetidos en un feed se cuentan una vez',()=>{
 const d=normalizeCurrent(feed([update('a',0),update('a',0)]),feed([position('a'),position('a')]),now);
 equal(d.observations.length,1);
});
Deno.test('Las fuentes caducadas o futuras se rechazan, sin fabricar ceros',()=>{
 for(const stamp of [now-301,now+121,0]){
  let failed=false;try{normalizeCurrent(feed([],stamp),feed([]),now);}catch{failed=true;}equal(failed,true);
 }
});
Deno.test('AV/LD/MD: solo viajes fechados hoy en Madrid; no exige un GPS obsoleto',()=>{
 const d=normalizeToday(feed([update('0019212026-12-05',60),update('0019212026-12-04',1800),update('sin-fecha',300)]),now);
 equal(d.scope,'today-updates');equal(d.observations.length,1);equal(d.observations[0].seconds,60);
 const midnight=Date.parse('2026-12-04T23:30:00Z')/1000;
 equal(normalizeToday(feed([update('0019212026-12-05',0)],midnight),midnight).observations.length,1);
});
Deno.test('Caché compartida de 30 s y fallo parcial independiente por fuente',async()=>{
 let calls=0,clock=now*1000;
 const fetcher=((url:string)=>{calls++;return Promise.resolve(new Response(JSON.stringify(url.includes('vehicle_positions')?feed([position('a')]):feed([update(url.includes('_LD')?'0019212026-12-05':'a',0)])),{status:200}));}) as typeof fetch;
 const read=createCurrentReader(fetcher,()=>clock);
 const [a,b]=await Promise.all([read(),read()]);equal(a,b);equal(calls,3);
 clock+=31000;await read();equal(calls,6);
 const partial=createCurrentReader(((url:string)=>url.includes('_LD')?Promise.resolve(new Response('',{status:503})):fetcher(url)) as typeof fetch,()=>now*1000);
 const value=await partial() as any;equal(value.sources.national.status,'unavailable');equal(value.sources.national.observations,null);equal(value.sources.commuter.status,'ok');
});
