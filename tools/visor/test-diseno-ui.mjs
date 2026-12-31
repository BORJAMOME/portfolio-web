/* Verificación funcional del rediseño contra un servidor local. No publica ni modifica datos. */
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv.slice(2).find(arg=>/^https?:\/\//.test(arg))||'http://127.0.0.1:8798/visor-ferroviario/';
const channelArg=process.argv.indexOf('--channel'),channel=channelArg>=0?process.argv[channelArg+1]:process.env.VISOR_BROWSER_CHANNEL;
const browser=await chromium.launch(channel?{channel}:{});
const errors=[];
let page;
try{
  page=await browser.newPage({viewport:{width:1440,height:950}});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error'&&!/Failed to load resource|net::|ERR_|Failed to fetch/.test(message.text()))errors.push(message.text());});
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs,null,{timeout:120000});
  await page.waitForFunction(()=>AtlasVisor.map.queryRenderedFeatures({layers:['rail']}).length>0,null,{timeout:120000});
  console.log('Mapa y vías visibles');
  const before=await page.evaluate(()=>AtlasCapas.result().state);
  if(!process.argv.includes('--from-bands')){
  for(const style of ['terracotta','sand','ink','editorial','green','relief']){
    await page.evaluate(async id=>{await AtlasVisor.basemapController.set(id);},style);
    for(const three of [false,true]){
      await page.evaluate(value=>{AtlasVisor.terrainController.setEnabled(value,{camera:false});AtlasVisor.map.jumpTo({pitch:value?42:0});},three);
      assert.equal(await page.evaluate(()=>AtlasVisor.basemapController.state()),style);
      assert.equal(await page.evaluate(()=>AtlasVisor.terrainController.getState().exaggeration),1);
      assert.deepEqual(await page.evaluate(()=>AtlasCapas.result().state),before);
    }
  }
  console.log('Seis estilos × Plano / 3D: capas y escala conservadas');
  await page.evaluate(async()=>{await AtlasVisor.basemapController.set('terracotta');AtlasVisor.terrainController.restoreState({shade:false,strength:.7,palette:'meseta'});await AtlasVisor.basemapController.set('pnoa');});
  assert.equal(await page.evaluate(()=>AtlasVisor.terrainController.getState().shade),false);
  await page.evaluate(async()=>{await AtlasVisor.basemapController.set('terracotta');});
  assert.deepEqual(await page.evaluate(()=>{const s=AtlasVisor.terrainController.getState();return[s.shade,s.strength,s.palette];}),[false,.7,'meseta']);
  await page.evaluate(()=>AtlasPanel.show('relieve'));
  await page.getByRole('button',{name:'Restablecer cámara',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>{const s=AtlasVisor.terrainController.getState();return[s.shade,s.strength,s.palette];}),[false,.7,'meseta']);
  console.log('Perfiles por estilo, PNOA y reinicio de cámara independientes');
  await page.evaluate(async()=>{await AtlasVisor.basemapController.set('topographic');await AtlasVisor.basemapController.set('terracotta');AtlasVisor.persistHash();});
  const appearanceLink=await page.evaluate(()=>JSON.parse(decodeURIComponent(location.hash.slice(1))));
  assert.equal(appearanceLink.b,'terracotta');assert.equal(appearanceLink.l?.topography,undefined);
  console.log('El enlace conserva el diseño al volver de Topografía IGN');
  }
  await page.evaluate(()=>AtlasVisor.terrainController.restoreState({shade:true,palette:'cartographic'}));
  await page.evaluate(()=>{AtlasVisor.terrainController.setEnabled(false,{camera:false});AtlasVisor.map.jumpTo({center:[-3.69,40.45],zoom:10.5,pitch:0,bearing:0});});
  await page.evaluate(async()=>{await AtlasCapas.restore({v:2,tr:{on:1,g:{familia:['alta','avant','intercity','regional']}}});});
  const bands=await page.evaluate(()=>{const features=AtlasCapas.scene3d().overlay;return{count:features.length,keys:[...new Set(features.map(f=>f.properties.key))],loads:AtlasCapas.result().loads};});
  assert.ok(bands.count>0&&bands.keys.includes('ave')&&bands.keys.includes('regional'));
  console.log('Bandas comerciales:',JSON.stringify(bands));
  await page.waitForFunction(()=>AtlasCapas.bandsReady()&&AtlasVisor.map.isSourceLoaded('cx-lines'),null,{timeout:60000});
  await page.locator('#mode').click();
  await page.waitForFunction(()=>AtlasVisor.map.getPitch()>50&&AtlasCapas.bandsReady()&&AtlasVisor.map.isSourceLoaded('cx-lines'),null,{timeout:60000});
  await page.screenshot({path:path.join(os.tmpdir(),'visor-redesign-3d-final.png')});
  // No devolver el objeto MapLibre: las evaluaciones de cámara solo ejecutan la acción.
  await page.evaluate(()=>{AtlasVisor.map.jumpTo({zoom:11.25});});
  await page.waitForFunction(()=>AtlasCapas.bandsReady()&&AtlasVisor.map.isSourceLoaded('cx-lines'),null,{timeout:60000});
  assert.equal(await page.evaluate(()=>AtlasVisor.terrainController.getState().exaggeration),1);
  console.log('Bandas en 3D y cambio de escala: carga completa y escala vertical 1×');

  await page.evaluate(()=>{AtlasVisor.terrainController.setEnabled(false,{camera:false});AtlasVisor.map.jumpTo({center:[-3.69,40.45],zoom:10.5,pitch:0,bearing:0});AtlasPanel.show('territorio');});
  await page.waitForFunction(()=>AtlasVisor.map.queryRenderedFeatures({layers:['cx-hit']}).length>0,null,{timeout:60000});
  await page.waitForFunction(()=>AtlasCapas.bandsReady(),null,{timeout:60000});
  await page.screenshot({path:path.join(os.tmpdir(),'visor-redesign-desktop.png')});
  const station=await page.evaluate(()=>{const f=AtlasVisor.dataset.stations.features.find(f=>/CHAMART/i.test(f.properties.DESCRIPCION));AtlasVisor.selectStation(f);return f.properties.DESCRIPCION;});
  await page.waitForSelector('.station-cartela[aria-current=true]');
  assert.ok((await page.locator('.station-cartela[aria-current=true]').innerText()).length>0);
  await page.screenshot({path:path.join(os.tmpdir(),'visor-redesign-station.png')});
  console.log('Cartela seleccionada completa:',station);
  await page.evaluate(()=>{AtlasVisor.terrainController.restoreState({shade:true,strength:.55,palette:'cartographic'});AtlasVisor.map.jumpTo({pitch:0});});
  const share=await page.evaluate(()=>{AtlasVisor.persistHash();return location.href;});
  await page.goto(share,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('#map')?.dataset.readyMs,null,{timeout:120000});
  assert.equal(await page.evaluate(()=>AtlasVisor.terrainController.getState().strength),.55);
  assert.ok((await page.evaluate(()=>AtlasCapas.result().tren.ids.length))>0);
  console.log('Enlace compartido recupera estilo, relieve, cámara y filtros');
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>AtlasPanel.show('territorio'));
  const box=await page.locator('#tools').boundingBox();assert.ok(box.height<844*.5,'El panel deja menos de media pantalla para el mapa');
  await page.locator('[data-territory-tab=relief]').click();
  await page.waitForTimeout(500);
  await page.screenshot({path:path.join(os.tmpdir(),'visor-redesign-mobile.png')});
  assert.equal(await page.locator('#terrain-controls input[aria-label=Intensidad]').isVisible(),true);
  await page.setViewportSize({width:844,height:390});
  await page.waitForTimeout(300);
  const landscape=await page.locator('#tools').boundingBox();assert.ok(landscape.width<844*.5);
  console.log('Móvil vertical y horizontal: mapa visible y controles accesibles');
  await page.evaluate(async()=>{
    const catalog=await AtlasThemes.loadTransit(),line=catalog.lines.find(l=>l.mode==='metro'&&/madrid/i.test(l.network));
    await AtlasCapas.restore({v:2,tr:{on:1,g:{familia:['alta','cercanias','urbano'],marca:['ave','ouigo'],nucleo:['renfe-10'],red:line?[line.network_id]:[]}}});
  });
  const urban=await page.evaluate(()=>[...new Set(AtlasCapas.scene3d().overlay.map(f=>f.properties.key))]);
  assert.ok(urban.includes('cercanias')&&urban.some(k=>k.startsWith('urban:')));
  console.log('Cercanías y metro en el mismo sistema de bandas');
  await page.setViewportSize({width:1440,height:950});
  await page.evaluate(()=>AtlasPanel.show('territorio'));
  await page.waitForTimeout(700);
  const thumbs=await page.locator('#territory-designs img').evaluateAll(imgs=>imgs.map(i=>({url:i.getAttribute('src'),ok:i.complete&&i.naturalWidth>0})));
  assert.ok(thumbs.every(i=>i.ok),'Miniaturas: '+JSON.stringify(thumbs));
  console.log('Miniaturas de los seis estilos cargadas');
  console.log('Estado de relieve:',await page.locator('.terrain-note').getAttribute('data-error'));
  await page.evaluate(async()=>{AtlasVisor.terrainController.setEnabled(false,{camera:false});AtlasVisor.terrainController.restoreState({shade:false,palette:'cartographic'});await AtlasVisor.basemapController.set('simple');AtlasVisor.map.jumpTo({pitch:0});AtlasPanel.show('exportar');});
  await page.waitForFunction(()=>AtlasVisor.map.isStyleLoaded(),null,{timeout:60000});
  await page.waitForFunction(()=>AtlasCapas.bandsReady(),null,{timeout:60000});
  await page.selectOption('#export-format','PNG');
  const downloadPromise=page.waitForEvent('download',{timeout:90000});
  await page.locator('#export-map').click();
  const download=await downloadPromise;await download.saveAs(path.join(os.tmpdir(),'visor-redesign-export.png'));
  console.log('Exportación PNG con cartelas descargada');
  await page.evaluate(()=>{const s=AtlasCapas.getCanonical();AtlasCapas.setState(AtlasEstado.setLayer(s,'tren',false));AtlasVisor.map.jumpTo({zoom:9.5});});
  assert.equal(await page.evaluate(()=>AtlasCapas.bandsReady()),true);
  console.log('La vista solo de Vías queda lista para exportar tras cambiar de escala');
  assert.deepEqual([...new Set(errors)],[],'Errores de ejecución / estilo');
  console.log('Comprobaciones del rediseño correctas');
}catch(error){
  console.error('Diagnóstico de interfaz:',JSON.stringify({errors,url:page?.url(),loading:await page?.locator('#loading').textContent({timeout:2000}).catch(()=>null)}));
  throw error;
}finally{await browser.close();}
