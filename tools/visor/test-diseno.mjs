import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const D=require('../../visor-ferroviario/territory-design.js');
const V=require('../../visor-ferroviario/view-state.js');
const B=require('../../visor-ferroviario/service-bands.js');
const TX=require('../../visor-ferroviario/taxonomia.js');
const feature=coordinates=>({type:'Feature',properties:{},geometry:{type:'LineString',coordinates}});
const style=k=>({color:k==='ave'?'#001228':'#0096CA',width:3});
const atNode=feature=>[feature.geometry.coordinates[0],feature.geometry.coordinates.at(-1)].sort((a,b)=>Math.hypot(a[0]+3,a[1]-40)-Math.hypot(b[0]+3,b[1]-40))[0];
const close=(a,b)=>assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-9,`${a} ≠ ${b}`);
test('Seis diseños y valores de relieve independientes por diseño',()=>{
  assert.equal(D.ids.length,6);assert.equal(D.defaults('pnoa').shade,false);
  assert.equal(D.defaults('terracotta').shade,true);
  assert.notEqual(D.defaults('terracotta').strength,D.defaults('relief').strength);
  const raw={terracotta:{shade:false,strength:.65},pnoa:{shade:true},unknown:{shade:true}};
  assert.deepEqual(D.profiles(raw),{terracotta:{shade:false,strength:.65},pnoa:{shade:true}});
});
test('El estado compartido conserva perfiles, contexto y última inclinación; rechaza entradas inválidas',()=>{
  assert.deepEqual(V.terrain({profiles:{sand:{shade:false,palette:'meseta',strength:500}},lastPitch:38,exaggeration:1}),{exaggeration:1,lastPitch:38,profiles:{sand:{shade:false,palette:'meseta'}}});
  assert.deepEqual(V.terrain({lastPitch:900,profiles:[],exaggeration:'2'}),{});
  assert.deepEqual(V.territory({style:'ink',context:{roads:false,places:'false',rail:false}}),{style:'ink',context:{places:true,roads:false,water:true,vegetation:true,boundaries:true}});
});
test('El contexto no modifica capas ferroviarias ni propiedades de las geometrías',()=>{
  assert.equal(D.role({id:'rail',type:'line','source-layer':'railway'}),null);
  assert.equal(D.role({id:'highway',type:'line','source-layer':'transportation'}),'roads');
  assert.equal(D.paint({id:'building',type:'fill'},D.styles.ink)['fill-color'],D.styles.ink.built);
});
test('Una banda por familia, separación visible y geometrías originales intactas',()=>{
  const f=feature([[-4,40],[-3,40]]),before=JSON.stringify(f);
  const out=B.build(new Map([[1,new Set(['ave','ouigo'])]]),['ave','ouigo'],()=>f,style,10);
  assert.equal(out.length,2);assert.equal(JSON.stringify(f),before);
  const a=B.merc(out[0].geometry.coordinates[0]),b=B.merc(out[1].geometry.coordinates[0]);
  assert.ok(Math.abs(Math.hypot(a[0]-b[0],a[1]-b[1])*512*2**10-4.35)<.001);
  assert.ok(out.every(f=>f.properties.fid===1&&f.geometry.coordinates.every(p=>p.every(Number.isFinite))));
});
test('La topología de representación unifica los solapes GTFS y conserva los identificadores originales',()=>{
  const result=B.combine([{fid:12,keys:new Set(['ave']),geometry:feature([[-4,40],[-3,40],[-2,40]]).geometry},{fid:'line:C3',keys:new Set(['cercanias']),geometry:feature([[-3,40],[-4,40]]).geometry}]);
  const shared=[...result.features].find(([id])=>result.byEdge.get(id).size===2);
  assert.ok(shared);assert.deepEqual(shared[1].properties.fids,[12,'line:C3']);
  assert.equal([...result.byEdge.values()].filter(s=>s.size===2).length,1);
  const bands=B.build(result.byEdge,['ave','cercanias'],id=>result.features.get(id),style,11);
  assert.ok(bands.some(f=>f.properties.key==='cercanias'&&f.properties.fids.includes('line:C3')));
});
test('Los tramos digitalizados en sentidos opuestos conservan lado y empalme',()=>{
  const f={1:feature([[-4,40],[-3,40]]),2:feature([[-2,40],[-3,40]])};
  const out=B.build(new Map([[1,new Set(['ave','ouigo'])],[2,new Set(['ave','ouigo'])]]),['ave','ouigo'],id=>f[id],style,10);
  for(const key of ['ave','ouigo']){const parts=out.filter(f=>f.properties.key===key);close(atNode(parts[0]),atNode(parts[1]));}
});
test('Las bandas compensan el acortamiento de perspectiva en 3D y al girar',()=>{
  const by=new Map([[1,new Set(['ave','ouigo'])]]),f=feature([[-4,40],[-3,40]]);
  for(const [pitch,bearing]of [[60,0],[60,90],[0,30]]){
    const out=B.build(by,['ave','ouigo'],()=>f,style,10,{pitch,bearing});
    const a=B.merc(out[0].geometry.coordinates[0]),b=B.merc(out[1].geometry.coordinates[0]),dx=(b[0]-a[0])*512*2**10,dy=(b[1]-a[1])*512*2**10;
    const angle=bearing*Math.PI/180,cosine=Math.cos(pitch*Math.PI/180),nx=dx*Math.cos(angle)+dy*Math.sin(angle),ny=(-dx*Math.sin(angle)+dy*Math.cos(angle))*cosine;
    const tx=Math.cos(angle),ty=-Math.sin(angle)*cosine,separation=Math.abs(tx*ny-ty*nx)/Math.hypot(tx,ty);
    assert.ok(Math.abs(separation-4.35)<.002,'separación en perspectiva: '+separation);
  }
});
test('Las bifurcaciones y los cambios de número de bandas conectan sin huecos',()=>{
  const f={1:feature([[-4,40],[-3,40]]),2:feature([[-3,40],[-2,40]]),3:feature([[-3,40],[-2,41]])};
  const out=B.build(new Map([[1,new Set(['ave','ouigo'])],[2,new Set(['ave'])],[3,new Set(['ouigo'])]]),['ave','ouigo'],id=>f[id],style,10);
  for(const [key,id]of [['ave',2],['ouigo',3]])close(atNode(out.find(f=>f.properties.fid===1&&f.properties.key===key)),atNode(out.find(f=>f.properties.fid===id)));
});
test('La paleta de marcas coincide con las decisiones aprobadas',()=>{
  const colors={ave:'#001228','ave-euromed':'#001228',avlo:'#008A91',ouigo:'#0096CA',iryo:'#E20613',avant:'#507FB5',intercity:'#5B064B',regional:'#A45287',cercanias:'#F4323F'};
  for(const [id,color]of Object.entries(colors))assert.equal(TX.marca.find(m=>m.id===id).color,color);
});
test('Los colores oficiales claros se conservan y reciben contorno legible',()=>{
  assert.equal(B.casing('#FFFFFF'),'#657365');assert.equal(B.casing('#FFFF00'),'#657365');
  assert.equal(B.casing('#001228'),'#fffef9');
  const out=B.build(new Map([[1,new Set(['urban:R'])]]),[],()=>feature([[-4,40],[-3,40]]),()=>({color:'#FFFFFF',code:'R',width:2.6}));
  assert.equal(out[0].properties.color,'#FFFFFF');assert.equal(out[0].properties.code,'R');assert.equal(out[0].properties.casing,'#657365');
});
test('El trazado para el mapa quita solo puntos que no se distinguen y conserva bandas, extremos y propiedades; el detalle es el cálculo completo',()=>{
  // Curva con un punto cada pocos metros y un tramo recto, con dos marcas en la primera mitad.
  const curva=Array.from({length:400},(_,i)=>[-4+i*.002,40+.05*Math.sin(i/60)]),mitad=curva.slice(0,200),resto=curva.slice(199);
  const entries=[[1,1,['ave','ouigo'],{type:'LineString',coordinates:mitad}],[2,2,['ave'],{type:'LineString',coordinates:resto.slice().reverse()}]],styles={ave:style('ave'),ouigo:style('ouigo')};
  const s=B.session();s.set({entries,order:['ave','ouigo'],styles});
  for(const zoom of [6,11]){
    const topology=B.combine(entries.map(([,fid,keys,geometry])=>({fid,keys,geometry})));
    const todo=B.build(topology.byEdge,['ave','ouigo'],id=>topology.features.get(id),style,zoom),detalle=s.draw({zoom,detail:true}),mapa=s.draw({zoom});
    assert.deepEqual(detalle,todo);assert.deepEqual(mapa.map(f=>f.properties),todo.map(f=>f.properties));
    const scale=512*2**zoom,distancia=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)*scale;};
    mapa.forEach((f,i)=>{
      const q=f.geometry.coordinates.map(B.merc),full=todo[i].geometry.coordinates.map(B.merc);
      assert.ok(q.length<full.length/3,`${q.length} de ${full.length} puntos`);
      const max=Math.max(...full.map(p=>Math.min(...q.slice(1).map((b,k)=>distancia(p,q[k],b)))));assert.ok(max<.5,'desviación de '+max.toFixed(2)+' px');
    });
  }
  // La geometría solo se envía la primera vez: un segundo conjunto se dibuja con la ya recibida.
  const antes=s.draw({zoom:8});s.set({entries:entries.map(([k,fid,keys])=>[k,fid,keys]),order:['ave','ouigo'],styles});assert.deepEqual(s.draw({zoom:8}),antes);
});
