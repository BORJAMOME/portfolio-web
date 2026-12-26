/* Banco local de ambos motores. La sesión y Supabase se simulan en memoria;
   ningún contenido privado ni credencial se escribe en este repositorio. */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, extname, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { loadSource, toRows } from '../manual-estudio/publish.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.geojson':'application/geo+json', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.woff2':'font/woff2', '.pdf':'application/pdf' };
const sample = [
  {kind:'meta', pos:0, data:{title:'Manual de ferrocarriles', edition:'prueba'}},
  {kind:'block', pos:0, data:{id:'b1', n:1, t:'Capítulos de prueba', s:'Datos de prueba'}},
  {kind:'topic', pos:0, data:{id:'demo',num:1,b:'b1',t:'Capítulo de prueba',q:'Pregunta de prueba',one:'Texto de prueba',nsec:1,clean:true,entries:[],vocab:[],rec:[]}},
  {kind:'chunk', pos:0, data:{t:'demo',i:0,html:'<h3 class="s1" id="s1">Apartado de prueba</h3><p>Texto para verificar la lectura.</p>',secs:[{id:'s1',t:'Apartado de prueba',lvl:1}]}}
];
export async function createPreview({manual, port = 0, axePath, title} = {}) {
  const manualRoot = manual ? resolve(manual) : null;
  const rows = manualRoot ? toRows(loadSource(manualRoot)) : structuredClone(sample); // copia: cambiar el título no debe afectar a otras instancias
  if (title) rows.find(row => row.kind === 'meta').data.title = title;
  const requests = [];
  const fixture = `(function(){
    var original=window.fetch;
    sessionStorage.setItem('bm_ap_session', JSON.stringify({access_token:'prueba-local',refresh_token:'prueba-local',expires_at:Math.floor(Date.now()/1000)+3600,email:'prueba@example.invalid'}));
    window.fetch=function(input,init){
      var u=new URL(typeof input==='string'?input:input.url,location.href);
      if(!u.hostname.endsWith('.supabase.co'))return original(input,init);
      var json=function(v){return Promise.resolve(new Response(JSON.stringify(v),{status:200,headers:{'content-type':'application/json'}}));};
      if(u.pathname.indexOf('/auth/v1/')===0)return json({id:'00000000-0000-0000-0000-000000000001',email:'prueba@example.invalid',access_token:'prueba-local',refresh_token:'prueba-local',expires_in:3600});
      if(u.pathname==='/rest/v1/me_docs')return original('/__inicio_docs'+u.search,init);
      if(u.pathname==='/rest/v1/me_notas')return original('/__inicio_notas'+u.search,init);
      if(u.pathname==='/functions/v1/teleindicador'){
        if(u.searchParams.has('delays')){
          window.__analysisLiveCalls=(window.__analysisLiveCalls||0)+1;
          if(window.__analysisLiveMode==='error')return Promise.reject(new Error('Fallo de prueba'));
          var data=window.FerroAnalysisData.live,stamp=Math.floor(Date.now()/1000),national=Object.keys(data.nationalExact).slice(0,4),commuter=Object.keys(data.commuter).filter(function(k){return data.routes[data.commuter[k][0]].family==='Cercanías';}).slice(0,3);
          var snapshot={version:1,fetchedAt:new Date().toISOString(),sources:{national:{status:'ok',stamp:stamp,active:4,withDelay:3,observations:national.map(function(k,i){return{trip:k,seconds:[0,300,1200,null][i],stop:null,at:null,number:null};})},commuter:{status:'ok',stamp:stamp,active:3,withDelay:2,observations:commuter.map(function(k,i){return{trip:k,seconds:[180,600,null][i],stop:null,at:null,number:null};})}}};
          if(window.__analysisLiveMode==='missing')Object.values(snapshot.sources).forEach(function(s){s.withDelay=0;s.observations.forEach(function(o){o.seconds=null;});});
          if(window.__analysisLiveMode==='partial')snapshot.sources.commuter={status:'unavailable',observations:null,active:null,stamp:null};
          return json(snapshot);
        }
        if(u.searchParams.get('stations'))return json([{id:'60000',name:'Madrid-Puerta de Atocha'},{id:'17000',name:'Madrid-Chamartín-Clara Campoamor'},{id:'71801',name:'Barcelona-Sants'}]);
        var dep=u.searchParams.get('kind')==='dep',p=dep?['Barcelona-Sants','Sevilla-Santa Justa','Valencia-Joaquín Sorolla','Málaga-María Zambrano','Toledo','Alicante/Alacant-Terminal','Ourense','Zaragoza-Delicias']:['Sevilla-Santa Justa','Barcelona-Sants','Toledo','Valencia-Joaquín Sorolla','Málaga-María Zambrano','Granada','Huesca','Badajoz'];
        return json({station:'Madrid-Puerta de Atocha',kind:dep?'dep':'arr',now:'12:00',feedTime:'11:59:40',feedAgeS:20,rtError:null,rows:p.map(function(n,i){return{time:(12+Math.floor(i*20/60))+':'+String(i*20%60).padStart(2,'0'),place:n,product:['AVE','AVANT','Alvia','Intercity'][i%4],number:String(2100+i*37).padStart(5,'0'),live:i<6,est:i===1?'12:31':'',delayMin:i===1?11:0};})});
      }
      return json([]);
    };
  })();`;
  const pv = {notas:new Map(), notasFallo:0, docs:[], rows, espera:null, docsFallo:0};   // espera y docsFallo: solo la descarga completa   // tabla me_notas en memoria, común a todos los navegadores que abran este banco
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    requests.push(url.pathname);
    if(url.pathname === '/__inicio_axe.js' && axePath) { res.setHeader('content-type','text/javascript');return res.end(readFileSync(axePath)); }
    if(url.pathname === '/__inicio_notas') {
      let body = ''; req.on('data', x => { body += x; });
      req.on('end', () => {
        res.setHeader('content-type','application/json');
        if (pv.notasFallo) { res.writeHead(pv.notasFallo); return res.end('{}'); }
        if (req.method === 'POST') { for (const r of JSON.parse(body)) if (!(pv.notas.get(r.id)?.mod > r.mod)) pv.notas.set(r.id, r); return res.end(); }
        const desde = +url.searchParams.get('offset');
        res.end(JSON.stringify([...pv.notas.values()].sort((a,b) => a.id < b.id ? -1 : 1).slice(desde, desde + +url.searchParams.get('limit'))));
      });
      return;
    }
    if(url.pathname === '/__inicio_docs') {   // comprimido y con los filtros que usa el Manual, como responde Supabase
      let sale = rows; const kind = url.searchParams.get('kind'), t = url.searchParams.get('data->>t');
      if (kind) sale = sale.filter(r => /^in\./.test(kind) ? kind.slice(4,-1).split(',').includes(r.kind) : kind === 'eq.' + r.kind);
      if (t) sale = sale.filter(r => t === 'eq.' + r.data.t);
      pv.docs.push(url.search); if (!kind) await pv.espera; if (!kind && pv.docsFallo) { res.writeHead(pv.docsFallo);return res.end('{}'); } res.setHeader('content-type','application/json');res.setHeader('content-encoding','gzip');return res.end(gzipSync(JSON.stringify(sale)));
    }
    if(url.pathname === '/__inicio_fixture.js') { res.setHeader('content-type','text/javascript');return res.end(fixture); }
    const isWeb = url.pathname.startsWith('/portfolio/');
    const base = isWeb ? root : manualRoot;
    if (!base) { res.writeHead(404);return res.end('No hay manual local en este banco.'); }
    let file;
    try { file = resolve(base, '.' + decodeURIComponent(isWeb ? url.pathname.slice(10) : url.pathname)); }
    catch { res.writeHead(400);return res.end(); }
    if (file !== base && !file.startsWith(base + sep)) { res.writeHead(403);return res.end(); }
    if (existsSync(file) && statSync(file).isDirectory()) file = resolve(file,'index.html');
    if(!existsSync(file)) { res.writeHead(404);return res.end('404'); }
    let body = readFileSync(file);
    if (isWeb && file === resolve(root,'area-privada.html')) body = Buffer.from(body.toString('utf8').replace('</head>','<script src="/__inicio_fixture.js"></script></head>'));
    res.setHeader('content-type', mime[extname(file)] || 'application/octet-stream');
    res.setHeader('cache-control','no-store');
    res.end(body);
  });
  await new Promise((resolveListen,reject) => { server.once('error',reject);server.listen(port,'127.0.0.1',resolveListen); });
  return Object.assign(pv, {server,requests,base:'http://127.0.0.1:' + server.address().port});
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const manual = process.argv.find(arg => arg.startsWith('--manual='));
  const {base} = await createPreview({manual:manual?.slice(9),port:8768});
  console.log(base + '/index.html');
  console.log(base + '/portfolio/area-privada.html#/estudio');
}
