/* Copia verificable de los componentes comunes al manual local. */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = process.argv.find(a => a.startsWith('--manual='));
if (!arg) throw new Error('Indica --manual=<carpeta del manual local>');
const manual = resolve(process.cwd(), arg.slice(9));
if (!existsSync(resolve(manual, 'content.js'))) throw new Error('No es una carpeta de manual');
const check = process.argv.includes('--check');
const shared = [['ferro-home.js', 'ferro-home.js'], ['css/ferro-home.css', 'ferro-home.css']];
shared.push(['ferro-stations.js', 'ferro-stations.js'], ['estaciones/catalogo.js', 'estaciones/catalogo.js'], ['estaciones/catalogo.json', 'estaciones/catalogo.json']);
for (const file of readdirSync(resolve(root, 'estaciones/redes'))) shared.push(['estaciones/redes/' + file, 'estaciones/redes/' + file]);
shared.push(['ferro-analysis.js', 'ferro-analysis.js'], ['inicio-analisis/datos.js', 'inicio-analisis/datos.js'], ['inicio-analisis/datos.json', 'inicio-analisis/datos.json']);
for (const id of ['ave', 'avlo', 'avant', 'intercity', 'regional', 'cercanias']) {
  shared.push(['img/manuales/trenes-renfe/' + id + '.png', 'visuales/trenes-renfe/' + id + '.png']);
  shared.push(['img/manuales/trenes-renfe/' + id + '-transparent.png', 'visuales/trenes-renfe/' + id + '-transparent.png']);
  const logo = 'logo-' + id + (id === 'avant' ? '.png' : '.svg');
  shared.push(['img/manuales/trenes-renfe/' + logo, 'visuales/trenes-renfe/' + logo]);
}
shared.push(['img/manuales/trenes-renfe/mercancias-transparent.png', 'visuales/trenes-renfe/mercancias-transparent.png']);
for (const name of ['al-andalus', 'costa-verde-express', 'expreso-la-robla', 'transcantabrico']) {
  shared.push(['img/manuales/trenes-renfe/turisticos/' + name + '-transparent.png', 'visuales/trenes-renfe/turisticos/' + name + '-transparent.png']);
}
for (const name of ['s100', 's102-112', 's103', 's104', 's106', 's114', 's120', 's121', 's130', 's730', 's446', 's447', 's450-451', 'r448', 'r449', 'r470', 'r592', 'r594', 'r599', 'civia', 's253', 's251']) {
  shared.push(['img/manuales/trenes-renfe/series/' + name + '.png', 'visuales/trenes-renfe/series/' + name + '.png']);
}
for (const [source, target] of shared) {
  const content = readFileSync(resolve(root, source));
  const dest = resolve(manual, target);
  if (check) {
    if (!existsSync(dest) || !content.equals(readFileSync(dest))) throw new Error('Componente no sincronizado: ' + target);
  } else {
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, content);
  }
}
const indexPath = resolve(manual, 'index.html');
const index = readFileSync(indexPath, 'utf8');
let versioned = index;
for (const asset of ['app.js', 'ferro-home.css', 'ferro-home.js', 'ferro-stations.js', 'estaciones/catalogo.js', 'ferro-analysis.js', 'inicio-analisis/datos.js', 'mapa/capas/inicio-resumen.js']) {
  const hash = createHash('sha256').update(readFileSync(resolve(manual, asset))).digest('hex').slice(0, 10);
  const pattern = new RegExp('((?:href|src)="' + asset.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?:\\?v=[^"#]*)?"', 'g');
  versioned = versioned.replace(pattern, '$1?v=' + hash + '"');
}
if (check) {
  if (versioned !== index) throw new Error('Versiones locales desactualizadas; ejecuta la sincronización.');
} else if (versioned !== index) writeFileSync(indexPath, versioned);
console.log(check ? 'Componentes comunes idénticos.' : 'Componentes comunes sincronizados.');
