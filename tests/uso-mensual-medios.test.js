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

test('Costo en dólares: suma por herramienta, guarda el más barato, el más caro y el detalle', () => {
  const { usdImagen, usdVideoSegundo } = require('../api/_lib/uso-mensual');
  let r = sumarMedio(null, { proveedor: 'openai', imagenes: 1, usd: usdImagen('low'), tipo: 'imagen-low', date: '2026-12-09T18:00:00Z' });
  r = sumarMedio(r, { proveedor: 'openai', imagenes: 1, usd: usdImagen('high'), tipo: 'imagen-high', date: '2026-12-10T18:00:00Z' });
  r = sumarMedio(r, { proveedor: 'openai', imagenes: 1, usd: usdImagen('medium'), tipo: 'imagen-medium', date: '2026-12-10T18:00:00Z' });
  const o = r.meses['2026-12'].openai;
  assert.strictEqual(o.usd, 0.21);
  assert.strictEqual(o.usdMin, 0.005);
  assert.strictEqual(o.usdMax, 0.165);
  assert.strictEqual(o.detalle['imagen-high'].usd, 0.165);
  assert.strictEqual(usdImagen('rara'), 0.04, 'calidad desconocida = media');
  assert.strictEqual(usdVideoSegundo('veo-3.1-lite-generate'), 0.05);
  assert.strictEqual(usdVideoSegundo('veo-3.1-fast-generate-preview'), 0.10);
  assert.strictEqual(usdVideoSegundo('veo-3.1-generate-preview'), 0.40);
});

test('Costo en dólares: si no se conoce el costo no suma cero ni inventa uno', () => {
  const r = sumarMedio(null, { proveedor: 'higgsfield', segundos: 5, usd: null, tipo: 'video-higgsfield', date: '2026-12-10T18:00:00Z' });
  const h = r.meses['2026-12'].higgsfield;
  assert.strictEqual(h.usos, 1);
  assert.strictEqual(h.usd, undefined);
});
