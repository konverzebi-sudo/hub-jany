const test = require('node:test');
const assert = require('node:assert');
const { sumarMedio } = require('../api/_lib/uso-mensual');

test('Créditos por herramienta: suma imágenes y segundos por mes y por herramienta', () => {
  let r = sumarMedio(null, { proveedor: 'openai', imagenes: 1, date: '2026-12-09T18:00:00Z' });
  r = sumarMedio(r, { proveedor: 'openai', imagenes: 1, date: '2026-12-10T18:00:00Z' });
  r = sumarMedio(r, { proveedor: 'gemini', segundos: 8, date: '2026-12-10T18:00:00Z' });
  assert.deepStrictEqual(r.meses['2026-12'].openai, { usos: 2, imagenes: 2, segundos: 0, caracteres: 0 });
  assert.strictEqual(r.meses['2026-12'].gemini.segundos, 8);
});

test('Créditos por herramienta: ignora herramientas desconocidas', () => {
  const r = sumarMedio({}, { proveedor: 'otra', imagenes: 3 });
  assert.deepStrictEqual(r, {});
});
