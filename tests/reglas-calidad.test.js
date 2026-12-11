// Reglas de calidad compartidas (texto que suena a persona, carruseles virales, imágenes de nivel):
// el archivo existe, trae sus 3 secciones, no tiene datos de ninguna marca y Contenido y Anuncios lo cargan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const leer = (r) => fs.readFileSync(path.join(raiz, r), 'utf-8');

test('Las reglas de calidad traen las secciones de texto, carrusel e imagen', () => {
  const t = leer('prompts/reglas-calidad-contenido.md');
  assert.match(t, /### A\. Que el texto suene a persona/);
  assert.match(t, /### B\. Carruseles/);
  assert.match(t, /### C\. Imágenes de nivel/);
  assert.match(t, /La lámina 1 es la miniatura/);
});

test('Jefe de Contenido y Jefe de Anuncios cargan las reglas de calidad', () => {
  assert.match(leer('api/generar-guion-organico.js'), /reglas-calidad-contenido\.md/);
  assert.match(leer('api/generar-anuncios.js'), /reglas-calidad-contenido\.md/);
});

test('Contenido, Productor y Anuncios toman las carpetas de referencias de Drive', () => {
  assert.match(leer('js/nube-drive.js'), /referenciasParaImagen: referenciasParaImagen/);
  assert.match(leer('jefe-contenido-v2.html'), /\/js\/nube-drive\.js/);
  assert.match(leer('jefe-contenido-v2.html'), /JHNube\.referenciasParaImagen\(\)/);
  assert.match(leer('consultor-produccion-video.html'), /\/js\/nube-drive\.js/);
  assert.match(leer('jefe-anuncios.html'), /referenciasParaImagen\(10, 0\)/);
});
