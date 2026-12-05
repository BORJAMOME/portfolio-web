/* Reutiliza los trayectos del PDF oficial ya conciliados por el visor. */
import {mkdirSync,writeFileSync} from 'node:fs';
import {ouigoFromAtlas} from '../build-rutas.mjs';
mkdirSync('.cache/inicio-analisis',{recursive:true});
const data=ouigoFromAtlas();
writeFileSync('.cache/inicio-analisis/ouigo.json',JSON.stringify(data.trains,(_,value)=>value instanceof Set?[...value]:value));
console.log(data.trains.length+' patrones comerciales de OUIGO con su calendario.');
