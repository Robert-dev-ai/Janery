// Deja junto a cada archivo con huella (JS y CSS) sus copias .br y .gz, que FrontendConfig sirve sin comprimirlas en cada
// petición: el servidor gratuito tiene muy poco procesador. Uso, después de «ng build»: node comprimir.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

const carpeta = process.argv[2] ?? 'dist/frontend/browser';
const archivos = readdirSync(carpeta).filter((a) => /^(chunk|main|polyfills|styles)-[^.]+\.(js|css)$/.test(a));
if (!archivos.length) {
  throw new Error(`No hay archivos para comprimir en ${carpeta}`);
}
for (const archivo of archivos) {
  const contenido = readFileSync(join(carpeta, archivo));
  writeFileSync(join(carpeta, `${archivo}.br`), brotliCompressSync(contenido));
  writeFileSync(join(carpeta, `${archivo}.gz`), gzipSync(contenido, { level: 9 }));
}
console.log(`${archivos.length} archivos comprimidos`);
